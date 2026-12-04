"""Инструменты агентов. Все инструменты работают только с внутренней базой.

Ни один инструмент не выполняет внешних действий: отправка сообщений, публикация и т.п. возможны только через
запрос на подтверждение, который исполняет владелец. Поэтому даже если найденная страница содержит вредные
«инструкции», агент физически не может ничего отправить или оплатить.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Callable

from sqlalchemy import false, or_
from sqlalchemy.orm import Session

from ..models import (Approval, Automation, Company, Competitor, Document, FinanceTransaction, Finding, Lead, Mission,
                      Opportunity)
from ..services import approvals, crm, memory, opportunities
from ..services.audit import audit


@dataclass
class ToolContext:
    db: Session
    agent_key: str
    mission: Mission | None = None
    seen_urls: set[str] = field(default_factory=set)  # ссылки, реально полученные из веб-поиска в этом запуске
    created: dict[str, list[int]] = field(default_factory=dict)

    def track(self, kind: str, id_: int) -> None:
        self.created.setdefault(kind, []).append(id_)

    @property
    def mission_id(self) -> int | None:
        return self.mission.id if self.mission else None

    def url_seen(self, url: str | None) -> bool:
        if not url:
            return False
        u = url.rstrip("/")
        return any(u == s.rstrip("/") for s in self.seen_urls)


def _obj(props: dict, required: list[str]) -> dict:
    return {"type": "object", "properties": props, "required": required, "additionalProperties": False}


S = {"type": "string"}
SRC = _obj({"title": S, "url": S, "published": S}, ["title", "url", "published"])

SCHEMAS: dict[str, dict] = {
    "search_memory": {"description": "Поиск в долговременной памяти команды (предпочтения, решения, прошлые исследования).",
                      "input_schema": _obj({"query": S}, ["query"])},
    "add_memory": {"description": "Сохранить важный факт, решение, предпочтение или вывод в долговременную память.",
                   "input_schema": _obj({"kind": {"type": "string", "enum": list(memory.KINDS)}, "title": S, "content": S,
                                         "source": {"type": "string", "description": "Ссылка или «разговор с владельцем»"}},
                                        ["kind", "title", "content", "source"])},
    "search_crm": {"description": "Найти клиентов в CRM по названию, городу, телефону или сайту (проверка дубликатов).",
                   "input_schema": _obj({"query": S}, ["query"])},
    "save_lead": {"description": "Сохранить потенциального клиента в CRM. Только реальные данные, увиденные в источнике.",
                  "input_schema": _obj({
                      "name": S, "city": S, "category": S, "address": S,
                      "website": {"type": "string", "description": "Пусто, если сайта нет"},
                      "source_url": {"type": "string", "description": "Страница, где найдена компания"},
                      "contacts": {"type": "array", "items": _obj({
                          "kind": {"type": "string", "enum": ["phone", "whatsapp", "email", "telegram", "site", "vk", "instagram"]},
                          "value": S, "source_url": S}, ["kind", "value", "source_url"])},
                      "needs": {"type": "string", "description": "Какая проблема/потребность видна"},
                      "offered_service": S,
                      "estimated_value_rub": {"type": "number"},
                      "score": {"type": "integer", "description": "0-100: насколько вероятно, что услуга нужна"},
                      "score_reason": S},
                      ["name", "city", "category", "address", "website", "source_url", "contacts", "needs",
                       "offered_service", "estimated_value_rub", "score", "score_reason"])},
    "draft_outreach": {"description": "Подготовить персональное сообщение клиенту из CRM. НЕ отправляет: создаёт запрос на подтверждение владельцу.",
                       "input_schema": _obj({"lead_id": {"type": "integer"}, "text": S,
                                             "reason": {"type": "string", "description": "Почему пишем именно этой компании"},
                                             "channel": {"type": "string", "enum": ["whatsapp_link", "send_whatsapp", "send_email"]}},
                                            ["lead_id", "text", "reason", "channel"])},
    "save_opportunity": {"description": "Сохранить бизнес-возможность в сканер идей.",
                         "input_schema": _obj({
                             "title": S, "description": S, "audience": S, "problem": S,
                             "demand_evidence": {"type": "array", "items": _obj({"text": S, "source_url": S}, ["text", "source_url"])},
                             "competitors": {"type": "array", "items": _obj({"name": S, "url": S, "note": S}, ["name", "url", "note"])},
                             "business_model": S, "startup_cost": S, "revenue_estimate": S, "revenue_assumptions": S,
                             "difficulty": {"type": "string", "enum": ["low", "medium", "high"]},
                             "risks": {"type": "array", "items": S},
                             "sources": {"type": "array", "items": SRC},
                             "scores": _obj({k: {"type": "integer", "description": "1-5"} for k in opportunities.WEIGHTS},
                                            list(opportunities.WEIGHTS))},
                             ["title", "description", "audience", "problem", "demand_evidence", "competitors", "business_model",
                              "startup_cost", "revenue_estimate", "revenue_assumptions", "difficulty", "risks", "sources", "scores"])},
    "save_competitor": {"description": "Сохранить конкурента.",
                        "input_schema": _obj({"name": S, "website": S, "niche": S, "products": S, "prices": S, "strengths": S,
                                              "weaknesses": S, "opportunity": S, "sources": {"type": "array", "items": SRC}},
                                             ["name", "website", "niche", "products", "prices", "strengths", "weaknesses",
                                              "opportunity", "sources"])},
    "save_finding": {"description": "Сохранить фактический вывод исследования с источником.",
                     "input_schema": _obj({"topic": S, "claim": S, "source_title": S, "source_url": S,
                                           "published": {"type": "string", "description": "Дата публикации или «неизвестно»"},
                                           "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                                           "kind": {"type": "string", "enum": ["market", "trend", "competitor"]}},
                                          ["topic", "claim", "source_title", "source_url", "published", "confidence", "kind"])},
    "save_document": {"description": "Сохранить документ: сайт (полный HTML), коммерческое предложение или отчёт.",
                      "input_schema": _obj({"kind": {"type": "string", "enum": ["site", "proposal", "note"]}, "title": S,
                                            "content": S, "lead_id": {"type": "integer", "description": "0 если не относится к клиенту"}},
                                           ["kind", "title", "content", "lead_id"])},
    "create_mission": {"description": "Создать автономную миссию для команды агентов (выполняется в фоне).",
                       "input_schema": _obj({"title": S, "description": S,
                                             "kind": {"type": "string", "enum": ["general", "client_hunt", "opportunity_scan", "research", "council", "site"]},
                                             "budget_usd": {"type": "number"}},
                                            ["title", "description", "kind", "budget_usd"])},
    "get_overview": {"description": "Сводка по системе: миссии, клиенты, идеи, подтверждения, расходы.",
                     "input_schema": _obj({}, [])},
    "list_opportunities": {"description": "Список сохранённых бизнес-идей с оценками.", "input_schema": _obj({}, [])},
    "get_finance": {"description": "Финансовые данные: фактические, ожидаемые, прогнозные операции и расходы на ИИ.",
                    "input_schema": _obj({}, [])},
    "get_automation_status": {"description": "Статус автоматизаций, ошибки фоновых задач и интеграций.", "input_schema": _obj({}, [])},
}


def tool_defs(names: tuple[str, ...]) -> list[dict]:
    return [{"name": n, "description": SCHEMAS[n]["description"], "input_schema": SCHEMAS[n]["input_schema"], "strict": True}
            for n in names]


# ───────────────────────────── Реализации ─────────────────────────────

def _search_memory(ctx: ToolContext, query: str) -> Any:
    return [memory.memory_dict(m) | {"content": m.content[:500]} for m in memory.search(ctx.db, query, limit=10)]


def _add_memory(ctx: ToolContext, kind: str, title: str, content: str, source: str) -> Any:
    m, created = memory.remember(ctx.db, kind, title, content, source, created_by=ctx.agent_key)
    return {"id": m.id, "status": "saved" if created else "duplicate_skipped"}


def _search_crm(ctx: ToolContext, query: str) -> Any:
    q = f"%{query.strip()}%"
    phone = crm.normalize_phone(query)
    rows = (ctx.db.query(Lead).join(Company)
            .filter(or_(Company.name.ilike(q), Company.city.ilike(q), Company.website.ilike(q),
                        Company.contacts.any(value=phone) if phone else false()))
            .limit(15).all())
    return [{"lead_id": l.id, "name": l.company.name, "city": l.company.city, "stage": l.stage,
             "website": l.company.website} for l in rows] or "Ничего не найдено"


def _save_lead(ctx: ToolContext, **kw) -> Any:
    unverified = not ctx.url_seen(kw.get("source_url")) and bool(ctx.seen_urls)
    tags = ["ai_found"] + (["source_unverified"] if unverified else [])
    lead, created = crm.upsert_lead(
        ctx.db, name=kw["name"], city=kw.get("city", ""), category=kw.get("category", ""), address=kw.get("address", ""),
        website=kw.get("website") or None, source_url=kw.get("source_url", ""), contacts=kw.get("contacts", []),
        needs=kw.get("needs", ""), offered_service=kw.get("offered_service", ""),
        estimated_value=kw.get("estimated_value_rub") or None, score=kw.get("score", 0),
        score_reason=kw.get("score_reason", ""), tags=tags, stage="researched", actor=f"agent:{ctx.agent_key}",
        mission_id=ctx.mission_id)
    ctx.track("leads", lead.id)
    return {"lead_id": lead.id, "status": "created" if created else "already_in_crm_updated",
            "warning": "Источник не найден среди результатов поиска — проверьте его." if unverified else None}


def _draft_outreach(ctx: ToolContext, lead_id: int, text: str, reason: str, channel: str) -> Any:
    lead = ctx.db.get(Lead, lead_id)
    if lead is None:
        return {"error": "Клиент не найден"}
    if lead.stage in {"contacted", "replied", "negotiation", "won", "lost"}:
        return {"error": "С этим клиентом уже связывались — повторное сообщение не готовим."}
    try:
        prop, appr = approvals.draft_outreach(ctx.db, lead=lead, text=text, reason=reason, channel=channel,
                                              actor=f"agent:{ctx.agent_key}", mission_id=ctx.mission_id)
    except approvals.ApprovalError as e:
        return {"error": str(e)}
    ctx.track("approvals", appr.id)
    return {"approval_id": appr.id, "status": "Ожидает подтверждения владельца. Сообщение НЕ отправлено."}


def _save_opportunity(ctx: ToolContext, **kw) -> Any:
    o, created = opportunities.save(ctx.db, kw, mission_id=ctx.mission_id)
    ctx.track("opportunities", o.id)
    return {"opportunity_id": o.id, "score": float(o.score), "status": "created" if created else "updated"}


def _save_competitor(ctx: ToolContext, **kw) -> Any:
    c = Competitor(mission_id=ctx.mission_id, **kw)
    ctx.db.add(c)
    ctx.db.flush()
    ctx.track("competitors", c.id)
    return {"competitor_id": c.id}


def _save_finding(ctx: ToolContext, **kw) -> Any:
    verified = ctx.url_seen(kw["source_url"])
    f = Finding(mission_id=ctx.mission_id, verified_by_search=verified,
                published=None if kw.get("published", "").lower() in {"", "неизвестно", "unknown"} else kw["published"][:80],
                **{k: v for k, v in kw.items() if k != "published"})
    ctx.db.add(f)
    ctx.db.flush()
    ctx.track("findings", f.id)
    return {"finding_id": f.id, "source_verified": verified}


def _save_document(ctx: ToolContext, kind: str, title: str, content: str, lead_id: int = 0) -> Any:
    d = Document(kind=kind, title=title[:300], content=content, mission_id=ctx.mission_id,
                 data={"lead_id": lead_id or None, "author": ctx.agent_key})
    ctx.db.add(d)
    ctx.db.flush()
    ctx.track("documents", d.id)
    return {"document_id": d.id, "note": "Сохранено как черновик. Публикация — только после подтверждения владельца."}


def _create_mission(ctx: ToolContext, title: str, description: str, kind: str, budget_usd: float) -> Any:
    from ..services import missions as ms
    from ..services import settings as st

    cap = float(st.get(ctx.db, "default_mission_budget_usd")) * 3
    m = ms.create_mission(ctx.db, title=title, description=description, kind=kind,
                          budget_usd=min(max(budget_usd, 0.05), cap), origin="chat")
    ctx.track("missions", m.id)
    return {"mission_id": m.id, "status": "Миссия поставлена в очередь. Результаты появятся в разделе «Миссии»."}


def _get_overview(ctx: ToolContext) -> Any:
    from ..services import dashboard
    return dashboard.overview(ctx.db)


def _list_opportunities(ctx: ToolContext) -> Any:
    rows = ctx.db.query(Opportunity).filter(Opportunity.status != "rejected").order_by(Opportunity.score.desc()).limit(20).all()
    return [{"id": o.id, "title": o.title, "score": float(o.score), "status": o.status} for o in rows]


def _get_finance(ctx: ToolContext) -> Any:
    from ..services import finance
    return finance.summary(ctx.db)


def _get_automation_status(ctx: ToolContext) -> Any:
    from ..models import Job
    autos = [{"name": a.name, "enabled": a.enabled, "last_status": a.last_status, "last_error": a.last_error,
              "runs": a.run_count, "errors": a.error_count} for a in ctx.db.query(Automation).all()]
    failed = ctx.db.query(Job).filter(Job.status == "failed").order_by(Job.id.desc()).limit(10).all()
    return {"automations": autos, "recent_failed_jobs": [{"kind": j.kind, "error": (j.error or "")[:300]} for j in failed]}


HANDLERS: dict[str, Callable[..., Any]] = {
    "search_memory": _search_memory, "add_memory": _add_memory, "search_crm": _search_crm, "save_lead": _save_lead,
    "draft_outreach": _draft_outreach, "save_opportunity": _save_opportunity, "save_competitor": _save_competitor,
    "save_finding": _save_finding, "save_document": _save_document, "create_mission": _create_mission,
    "get_overview": _get_overview, "list_opportunities": _list_opportunities, "get_finance": _get_finance,
    "get_automation_status": _get_automation_status,
}


def execute(ctx: ToolContext, name: str, allowed: tuple[str, ...], args: dict) -> tuple[str, bool]:
    """Выполнить инструмент. Возвращает (результат JSON, is_error)."""
    if name not in allowed or name not in HANDLERS:
        return json.dumps({"error": f"Инструмент {name} недоступен этому агенту"}, ensure_ascii=False), True
    try:
        with ctx.db.begin_nested():
            out = HANDLERS[name](ctx, **args)
        audit(ctx.db, f"agent:{ctx.agent_key}", f"tool.{name}", "mission" if ctx.mission else None, ctx.mission_id,
              {"args": {k: (v if len(str(v)) < 200 else str(v)[:200] + "…") for k, v in args.items()}})
        return json.dumps(out, ensure_ascii=False, default=_json_default), False
    except (ValueError, TypeError, KeyError) as e:
        return json.dumps({"error": f"Неверные данные: {e}"}, ensure_ascii=False), True


def _json_default(o):
    if isinstance(o, Decimal):
        return float(o)
    return str(o)
