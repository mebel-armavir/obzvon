"""Главная панель, главный ИИ (чат), агенты, миссии, бизнес-совет."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..agents import registry
from ..agents.tools import SCHEMAS as TOOL_SCHEMAS
from ..agents.runner import MissionInterrupted
from ..ai import gateway
from ..ai.providers import LLMError
from ..db import get_db
from ..deps import current_user, owner
from ..models import Agent, AgentSetting, ApiUsage, Conversation, Mission, Task, TaskResult
from ..security import limiter
from ..services import agent_state, budget, chat, dashboard, missions
from ..services.audit import audit
from ..services.budget import BudgetBlocked

router = APIRouter(prefix="/api", tags=["core"], dependencies=[Depends(current_user)])


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    data = dashboard.overview(db)
    data["ai"] = gateway.provider_status(db)
    ai = data["ai"]
    ai_ready = ai["anthropic_configured"] if ai["provider"] == "anthropic" else ai["ollama_configured"]
    data["ai"]["ready"] = ai_ready
    data["ai"]["core_model"] = gateway.model_for(db, "power")
    last = agent_state.last_tasks(db)
    planning = agent_state.planning_missions(db)
    states = []
    for a in registry.AGENTS:
        row = db.query(Agent).filter_by(key=a.key).first()
        enabled = row.settings.enabled if row and row.settings else True
        states.append({"key": a.key, "name": a.name, "enabled": enabled,
                       "state": agent_state.state_for(a.key, enabled, ai_ready, last.get(a.key), planning)})
    data["agents"] = {"total": len(registry.AGENTS) + len(registry.COUNCIL), "team": states,
                      "enabled": sum(1 for x in states if x["enabled"]),
                      "working": sum(1 for x in states if x["state"] in ("working", "thinking"))}
    data["core_state"] = next(x["state"] for x in states if x["key"] == "core")
    names = {a.key: a.name for a in registry.AGENTS + registry.COUNCIL}
    data["recent_activity"] = [{"agent_key": t.agent_key, "agent": names.get(t.agent_key, t.agent_key)} | agent_state.task_brief(t)
                               for t in db.query(Task).order_by(Task.id.desc()).limit(8)]
    since = datetime.now(timezone.utc) - timedelta(days=14)
    rows = db.query(ApiUsage.created_at, ApiUsage.cost_usd).filter(ApiUsage.created_at >= since).all()
    by_day: dict[str, float] = {}
    for c, cost in rows:
        k = c.strftime("%m-%d")
        by_day[k] = by_day.get(k, 0) + float(cost or 0)
    data["ai_cost_daily"] = [{"day": (since + timedelta(days=i)).strftime("%m-%d"),
                              "usd": round(by_day.get((since + timedelta(days=i)).strftime("%m-%d"), 0), 4)} for i in range(15)]
    return data


# ───────────── Чат с NEXUS CORE ─────────────

class ChatIn(BaseModel):
    text: str = Field(min_length=1, max_length=8000)


@router.get("/conversations")
def list_conversations(db: Session = Depends(get_db)):
    return [{"id": c.id, "title": c.title, "updated_at": c.updated_at.isoformat()}
            for c in db.query(Conversation).order_by(Conversation.updated_at.desc()).limit(50)]


@router.post("/conversations", dependencies=[Depends(owner)])
def new_conversation(db: Session = Depends(get_db)):
    c = Conversation()
    db.add(c)
    db.commit()
    return {"id": c.id, "title": c.title}


@router.get("/conversations/{cid}")
def get_conversation(cid: int, db: Session = Depends(get_db)):
    c = db.get(Conversation, cid) or _404()
    return {"id": c.id, "title": c.title, "messages": [
        {"id": m.id, "role": m.role, "content": m.content, "meta": m.meta, "created_at": m.created_at.isoformat()}
        for m in c.messages]}


@router.delete("/conversations/{cid}", dependencies=[Depends(owner)])
def delete_conversation(cid: int, db: Session = Depends(get_db)):
    c = db.get(Conversation, cid) or _404()
    db.delete(c)
    db.commit()
    return {"ok": True}


@router.post("/conversations/{cid}/messages", dependencies=[Depends(owner)])
def send_message(cid: int, body: ChatIn, db: Session = Depends(get_db)):
    if not limiter.allow("chat", 30, 60):
        raise HTTPException(429, "Слишком много сообщений подряд")
    c = db.get(Conversation, cid) or _404()
    try:
        m = chat.send(db, c, body.text)
    except (LLMError, BudgetBlocked, MissionInterrupted) as e:
        db.rollback()
        raise HTTPException(503, str(e))
    return {"id": m.id, "role": m.role, "content": m.content, "meta": m.meta, "created_at": m.created_at.isoformat()}


# ───────────── Агенты ─────────────

class AgentSettingsIn(BaseModel):
    enabled: bool | None = None
    model_tier: str | None = Field(default=None, pattern="^(economy|standard|power)$")
    daily_limit_usd: float | None = Field(default=None, ge=0, le=100)
    max_iterations: int | None = Field(default=None, ge=1, le=30)


@router.get("/agents")
def list_agents(db: Session = Depends(get_db)):
    day, _ = budget.period_starts(db)
    spent = dict(db.query(ApiUsage.agent_key, func.sum(ApiUsage.cost_usd)).filter(ApiUsage.created_at >= day).group_by(ApiUsage.agent_key))
    total = dict(db.query(ApiUsage.agent_key, func.sum(ApiUsage.cost_usd)).group_by(ApiUsage.agent_key))
    calls = dict(db.query(ApiUsage.agent_key, func.count()).group_by(ApiUsage.agent_key))
    running = {t.agent_key for t in db.query(Task).filter_by(status="running")}
    tasks_done = dict(db.query(Task.agent_key, func.count()).filter(Task.status == "done").group_by(Task.agent_key))
    tasks_failed = dict(db.query(Task.agent_key, func.count()).filter(Task.status == "failed").group_by(Task.agent_key))
    last = agent_state.last_tasks(db)
    planning = agent_state.planning_missions(db)
    ai = gateway.provider_status(db)
    ai_ready = ai["anthropic_configured"] if ai["provider"] == "anthropic" else ai["ollama_configured"]
    out = []
    for a in registry.AGENTS + registry.COUNCIL:
        row = db.query(Agent).filter_by(key=a.key).first()
        s = row.settings if row else None
        out.append({"key": a.key, "name": a.name, "role": a.role, "group": a.group, "tools": list(a.tools), "web": a.web,
                    "enabled": s.enabled if s else True, "model_tier": s.model_tier if s else a.tier,
                    "model": gateway.model_for(db, s.model_tier if s else a.tier),
                    "daily_limit_usd": float(s.daily_limit_usd) if s else a.budget_usd,
                    "max_iterations": s.max_iterations if s else 8,
                    "spent_today_usd": float(spent.get(a.key) or 0), "spent_total_usd": float(total.get(a.key) or 0),
                    "calls": calls.get(a.key, 0), "tasks_done": tasks_done.get(a.key, 0), "tasks_failed": tasks_failed.get(a.key, 0),
                    "busy": a.key in running, "instructions": a.instructions,
                    "tool_info": [{"name": t, "description": TOOL_SCHEMAS[t]["description"]} for t in a.tools if t in TOOL_SCHEMAS],
                    "state": agent_state.state_for(a.key, s.enabled if s else True, ai_ready, last.get(a.key), planning),
                    "last_task": agent_state.task_brief(last.get(a.key))})
    return out


@router.patch("/agents/{key}", dependencies=[Depends(owner)])
def update_agent(key: str, body: AgentSettingsIn, db: Session = Depends(get_db)):
    row = db.query(Agent).filter_by(key=key).first() or _404()
    s = row.settings or AgentSetting(agent_id=row.id)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(s, k, Decimal(str(v)) if k == "daily_limit_usd" else v)
    row.settings = s
    audit(db, "owner", "agent.settings", "agent", row.id, body.model_dump(exclude_none=True))
    db.commit()
    return {"ok": True}


@router.get("/agents/{key}/history")
def agent_history(key: str, db: Session = Depends(get_db)):
    tasks = db.query(Task).filter_by(agent_key=key).order_by(Task.id.desc()).limit(30).all()
    res = []
    for t in tasks:
        r = db.query(TaskResult).filter_by(task_id=t.id).first()
        res.append({"id": t.id, "mission_id": t.mission_id, "instruction": t.instruction, "status": t.status, "error": t.error,
                    "started_at": t.started_at.isoformat() if t.started_at else None,
                    "result": r.content[:2000] if r else None, "tool_calls": r.tool_calls if r else []})
    return res


# ───────────── Миссии ─────────────

class MissionIn(BaseModel):
    title: str = Field(min_length=3, max_length=300)
    description: str = Field(min_length=3, max_length=8000)
    kind: str = Field(default="general", pattern="^(general|client_hunt|opportunity_scan|research|council|site)$")
    budget_usd: float | None = Field(default=None, gt=0, le=50)


@router.get("/missions")
def list_missions(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Mission)
    if status:
        q = q.filter(Mission.status == status)
    return [missions.mission_dict(m) for m in q.order_by(Mission.id.desc()).limit(200)]


@router.post("/missions", dependencies=[Depends(owner)])
def create_mission(body: MissionIn, db: Session = Depends(get_db)):
    m = missions.create_mission(db, title=body.title, description=body.description, kind=body.kind, budget_usd=body.budget_usd)
    return missions.mission_dict(m)


@router.get("/missions/{mid}")
def get_mission(mid: int, db: Session = Depends(get_db)):
    from ..models import Approval, Competitor, Document, Finding, Lead, Opportunity, ResearchSource
    m = db.get(Mission, mid) or _404()
    d = missions.mission_dict(m, full=True)
    d["results"] = {
        "leads": [{"id": l.id, "name": l.company.name, "city": l.company.city, "score": l.score} for l in db.query(Lead).filter_by(mission_id=mid)],
        "opportunities": [{"id": o.id, "title": o.title, "score": float(o.score)} for o in db.query(Opportunity).filter_by(mission_id=mid)],
        "findings": [{"id": f.id, "claim": f.claim, "source_url": f.source_url, "source_title": f.source_title,
                      "confidence": f.confidence, "verified": f.verified_by_search, "published": f.published}
                     for f in db.query(Finding).filter_by(mission_id=mid)],
        "competitors": [{"id": c.id, "name": c.name, "website": c.website} for c in db.query(Competitor).filter_by(mission_id=mid)],
        "sources": [{"title": s.title, "url": s.url, "published": s.published, "checked_at": s.checked_at.isoformat()}
                    for s in db.query(ResearchSource).filter_by(mission_id=mid).limit(200)],
        "approvals": [{"id": a.id, "title": a.title, "status": a.status} for a in db.query(Approval).filter_by(mission_id=mid)],
        "documents": [{"id": x.id, "title": x.title, "kind": x.kind} for x in db.query(Document).filter_by(mission_id=mid)],
    }
    return d


@router.post("/missions/{mid}/{action}", dependencies=[Depends(owner)])
def control_mission(mid: int, action: str, db: Session = Depends(get_db)):
    m = db.get(Mission, mid) or _404()
    fn = {"pause": missions.pause, "resume": missions.resume, "cancel": missions.cancel}.get(action)
    if fn is None:
        raise HTTPException(404, "Неизвестное действие")
    try:
        fn(db, m)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return missions.mission_dict(m)


class CouncilIn(BaseModel):
    title: str = Field(min_length=3, max_length=300)
    idea: str = Field(min_length=10, max_length=8000)
    budget_usd: float | None = Field(default=None, gt=0, le=20)


@router.post("/council", dependencies=[Depends(owner)])
def start_council(body: CouncilIn, db: Session = Depends(get_db)):
    m = missions.create_mission(db, title=body.title, description=body.idea, kind="council", budget_usd=body.budget_usd or 1.5)
    return missions.mission_dict(m)


def _404():
    raise HTTPException(404, "Не найдено")
