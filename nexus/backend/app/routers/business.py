"""Бизнес-возможности, исследования, конкуренты, CRM, создание сайтов, проекты."""
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..deps import current_user, owner
from ..models import LEAD_STAGES, Company, Competitor, Document, Finding, Lead, Opportunity, Project, ResearchSource
from ..services import approvals, crm, missions, opportunities
from ..services.audit import audit

router = APIRouter(prefix="/api", tags=["business"], dependencies=[Depends(current_user)])


def _404():
    raise HTTPException(404, "Не найдено")


# ───────────── Бизнес-возможности ─────────────

@router.get("/opportunities")
def list_opps(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Opportunity)
    if status:
        q = q.filter(Opportunity.status == status)
    return {"weights": opportunities.WEIGHTS, "weight_labels": opportunities.WEIGHT_LABELS,
            "items": [opportunities.opp_dict(o) for o in q.order_by(Opportunity.score.desc()).limit(300)]}


class OppStatusIn(BaseModel):
    status: str = Field(pattern="^(new|saved|rejected)$")


@router.patch("/opportunities/{oid}", dependencies=[Depends(owner)])
def set_opp_status(oid: int, body: OppStatusIn, db: Session = Depends(get_db)):
    o = db.get(Opportunity, oid) or _404()
    o.status = body.status
    audit(db, "owner", "opportunity.status", "opportunity", oid, {"status": body.status})
    db.commit()
    return opportunities.opp_dict(o)


@router.post("/opportunities/{oid}/validate", dependencies=[Depends(owner)])
def validate_opp(oid: int, db: Session = Depends(get_db)):
    o = db.get(Opportunity, oid) or _404()
    o.status = "validating"
    m = missions.create_mission(
        db, title=f"Проверка спроса: {o.title}", kind="research",
        description=f"Проверь реальный спрос на идею «{o.title}». {o.description}\nАудитория: {o.audience}. "
                    "Найди: поисковый интерес, объявления/заказы, отзывы с болью клиентов, цены конкурентов. "
                    "Каждый вывод — с источником. В конце: спрос подтверждён / не подтверждён / неясно.")
    db.commit()
    return missions.mission_dict(m)


@router.post("/opportunities/{oid}/project", dependencies=[Depends(owner)])
def opp_to_project(oid: int, db: Session = Depends(get_db)):
    o = db.get(Opportunity, oid) or _404()
    p = Project(name=o.title, description=o.description, opportunity_id=o.id)
    db.add(p)
    o.status = "project"
    db.flush()
    audit(db, "owner", "opportunity.to_project", "project", p.id)
    db.commit()
    return {"project_id": p.id}


class ScanIn(BaseModel):
    focus: str = Field(min_length=3, max_length=2000)
    budget_usd: float | None = Field(default=None, gt=0, le=20)


@router.post("/opportunities/scan", dependencies=[Depends(owner)])
def scan(body: ScanIn, db: Session = Depends(get_db)):
    m = missions.create_mission(db, title=f"Поиск возможностей: {body.focus[:80]}", kind="opportunity_scan",
                                description=body.focus, budget_usd=body.budget_usd)
    return missions.mission_dict(m)


# ───────────── Проекты ─────────────

@router.get("/projects")
def list_projects(db: Session = Depends(get_db)):
    return [{"id": p.id, "name": p.name, "description": p.description, "status": p.status,
             "created_at": p.created_at.isoformat()} for p in db.query(Project).order_by(Project.id.desc())]


class ProjectIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=5000)
    status: str = Field(default="active", pattern="^(active|done|archived)$")


@router.post("/projects", dependencies=[Depends(owner)])
def create_project(body: ProjectIn, db: Session = Depends(get_db)):
    p = Project(**body.model_dump())
    db.add(p)
    db.commit()
    return {"id": p.id}


@router.patch("/projects/{pid}", dependencies=[Depends(owner)])
def update_project(pid: int, body: ProjectIn, db: Session = Depends(get_db)):
    p = db.get(Project, pid) or _404()
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    db.commit()
    return {"ok": True}


# ───────────── Исследования ─────────────

class ResearchIn(BaseModel):
    question: str = Field(min_length=5, max_length=4000)
    kind: str = Field(default="research", pattern="^(research|general)$")
    budget_usd: float | None = Field(default=None, gt=0, le=20)


@router.post("/research", dependencies=[Depends(owner)])
def start_research(body: ResearchIn, db: Session = Depends(get_db)):
    m = missions.create_mission(db, title=f"Исследование: {body.question[:80]}", kind="research",
                                description=body.question, budget_usd=body.budget_usd)
    return missions.mission_dict(m)


@router.get("/research")
def research_overview(q: str = "", kind: str | None = None, db: Session = Depends(get_db)):
    fq = db.query(Finding)
    if kind:
        fq = fq.filter(Finding.kind == kind)
    if q:
        fq = fq.filter(or_(Finding.claim.ilike(f"%{q}%"), Finding.topic.ilike(f"%{q}%")))
    from ..models import Mission
    return {
        "findings": [{"id": f.id, "topic": f.topic, "claim": f.claim, "source_title": f.source_title, "source_url": f.source_url,
                      "published": f.published, "checked_at": f.checked_at.isoformat(), "confidence": f.confidence,
                      "kind": f.kind, "verified": f.verified_by_search, "mission_id": f.mission_id}
                     for f in fq.order_by(Finding.id.desc()).limit(300)],
        "history": [missions.mission_dict(m) for m in db.query(Mission).filter(Mission.kind.in_(["research", "opportunity_scan"]))
                    .order_by(Mission.id.desc()).limit(50)],
        "sources_total": db.query(ResearchSource).count(),
    }


@router.get("/competitors")
def list_competitors(db: Session = Depends(get_db)):
    return [{c: getattr(x, c) for c in ("id", "name", "website", "niche", "products", "prices", "strengths", "weaknesses",
                                        "opportunity", "sources", "mission_id")} | {"created_at": x.created_at.isoformat()}
            for x in db.query(Competitor).order_by(Competitor.id.desc()).limit(300)]


# ───────────── CRM ─────────────

class ContactIn(BaseModel):
    kind: str = Field(pattern="^(phone|whatsapp|email|telegram|site|vk|instagram)$")
    value: str = Field(min_length=2, max_length=300)
    source_url: str = Field(default="", max_length=1000)


class LeadIn(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    city: str = Field(default="", max_length=120)
    category: str = Field(default="", max_length=200)
    address: str = Field(default="", max_length=500)
    website: str | None = Field(default=None, max_length=500)
    source_url: str = Field(default="", max_length=1000)
    contacts: list[ContactIn] = []
    needs: str = Field(default="", max_length=5000)
    offered_service: str = Field(default="", max_length=2000)
    estimated_value: float | None = Field(default=None, ge=0)
    tags: list[str] = []
    notes: str = Field(default="", max_length=10000)


class LeadPatch(BaseModel):
    stage: str | None = None
    needs: str | None = Field(default=None, max_length=5000)
    offered_service: str | None = Field(default=None, max_length=2000)
    estimated_value: float | None = Field(default=None, ge=0)
    next_action: str | None = Field(default=None, max_length=2000)
    next_action_at: datetime | None = None
    tags: list[str] | None = None
    notes: str | None = Field(default=None, max_length=10000)
    score: int | None = Field(default=None, ge=0, le=100)


@router.get("/crm/leads")
def list_leads(q: str = "", stage: str | None = None, tag: str | None = None, city: str | None = None,
               sort: str = "updated", db: Session = Depends(get_db)):
    query = db.query(Lead).join(Company)
    if q:
        query = query.filter(or_(Company.name.ilike(f"%{q}%"), Company.category.ilike(f"%{q}%"),
                                 Company.address.ilike(f"%{q}%"), Lead.notes.ilike(f"%{q}%")))
    if stage:
        query = query.filter(Lead.stage == stage)
    if city:
        query = query.filter(Company.city == city)
    order = {"updated": Lead.updated_at.desc(), "score": Lead.score.desc(), "name": Company.name.asc(),
             "next_action": Lead.next_action_at.asc(), "created": Lead.created_at.desc()}.get(sort, Lead.updated_at.desc())
    rows = query.order_by(order).limit(1000).all()
    if tag:
        rows = [l for l in rows if tag in (l.tags or [])]
    return {"stages": [{"key": k, "label": crm.STAGE_LABELS[k]} for k in LEAD_STAGES],
            "items": [crm.lead_dict(l) for l in rows]}


@router.post("/crm/leads", dependencies=[Depends(owner)])
def create_lead(body: LeadIn, db: Session = Depends(get_db)):
    lead, created = crm.upsert_lead(db, **body.model_dump(exclude={"contacts"}),
                                    contacts=[c.model_dump() for c in body.contacts], stage="found")
    db.commit()
    return crm.lead_dict(lead, full=True) | {"created": created}


@router.get("/crm/leads/{lid}")
def get_lead(lid: int, db: Session = Depends(get_db)):
    from ..models import Approval, Proposal
    lead = db.get(Lead, lid) or _404()
    d = crm.lead_dict(lead, full=True)
    d["proposals"] = [{"id": p.id, "channel": p.channel, "text": p.text, "status": p.status, "created_at": p.created_at.isoformat()}
                      for p in db.query(Proposal).filter_by(lead_id=lid).order_by(Proposal.id.desc())]
    d["approvals"] = [{"id": a.id, "title": a.title, "status": a.status} for a in db.query(Approval).filter_by(lead_id=lid)]
    return d


@router.patch("/crm/leads/{lid}", dependencies=[Depends(owner)])
def update_lead(lid: int, body: LeadPatch, db: Session = Depends(get_db)):
    lead = db.get(Lead, lid) or _404()
    data = body.model_dump(exclude_unset=True)
    if "stage" in data:
        try:
            crm.set_stage(db, lead, data.pop("stage"))
        except ValueError as e:
            raise HTTPException(400, str(e))
    if "estimated_value" in data:
        v = data.pop("estimated_value")
        lead.estimated_value = Decimal(str(v)) if v is not None else None
    for k, v in data.items():
        setattr(lead, k, v)
    if "next_action" in data or "next_action_at" in data:
        crm.add_activity(db, lead, "reminder_set", f"Следующее действие: {lead.next_action} ({lead.next_action_at or 'без даты'})")
    db.commit()
    return crm.lead_dict(lead, full=True)


@router.delete("/crm/leads/{lid}", dependencies=[Depends(owner)])
def delete_lead(lid: int, db: Session = Depends(get_db)):
    lead = db.get(Lead, lid) or _404()
    company = lead.company
    audit(db, "owner", "lead.deleted", "lead", lid, {"name": company.name})
    db.delete(lead)
    db.delete(company)
    db.commit()
    return {"ok": True}


class ActivityIn(BaseModel):
    kind: str = Field(pattern="^(note|call|reply|meeting)$")
    text: str = Field(min_length=1, max_length=5000)


@router.post("/crm/leads/{lid}/activities", dependencies=[Depends(owner)])
def add_activity(lid: int, body: ActivityIn, db: Session = Depends(get_db)):
    lead = db.get(Lead, lid) or _404()
    crm.add_activity(db, lead, body.kind, body.text)
    if body.kind == "reply" and lead.stage == "contacted":
        crm.set_stage(db, lead, "replied")
    db.commit()
    return crm.lead_dict(lead, full=True)


class OutreachIn(BaseModel):
    text: str = Field(min_length=5, max_length=4000)
    reason: str = Field(default="", max_length=2000)
    channel: str = Field(default="whatsapp_link", pattern="^(whatsapp_link|send_whatsapp|send_email)$")


@router.post("/crm/leads/{lid}/outreach", dependencies=[Depends(owner)])
def create_outreach(lid: int, body: OutreachIn, db: Session = Depends(get_db)):
    lead = db.get(Lead, lid) or _404()
    try:
        prop, appr = approvals.draft_outreach(db, lead=lead, text=body.text, reason=body.reason or "Ручное сообщение",
                                              channel=body.channel)
    except approvals.ApprovalError as e:
        raise HTTPException(400, str(e))
    db.commit()
    return {"approval_id": appr.id, "proposal_id": prop.id}


@router.post("/crm/import-obzvon", dependencies=[Depends(owner)])
def import_obzvon(db: Session = Depends(get_db)):
    try:
        res = crm.import_obzvon_leads(db, get_settings().obzvon_leads_path)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    audit(db, "owner", "crm.import_obzvon", details=res)
    db.commit()
    return res


class HuntIn(BaseModel):
    niche: str = Field(min_length=2, max_length=200)
    city: str = Field(min_length=2, max_length=120)
    count: int = Field(default=10, ge=1, le=30)
    budget_usd: float | None = Field(default=None, gt=0, le=20)


@router.post("/crm/hunt", dependencies=[Depends(owner)])
def hunt(body: HuntIn, db: Session = Depends(get_db)):
    m = missions.create_mission(
        db, title=f"Поиск клиентов: {body.niche}, {body.city}", kind="client_hunt", budget_usd=body.budget_usd,
        description=f"Найди до {body.count} компаний ниши «{body.niche}» в городе {body.city}, которым нужен сайт. "
                    "Сохрани в CRM с источниками и публичными контактами, оцени каждую, подготовь персональные "
                    "сообщения лучшим (на подтверждение владельцу).")
    return missions.mission_dict(m)


# ───────────── Создание сайтов ─────────────

class SiteIn(BaseModel):
    brief: str = Field(min_length=10, max_length=8000)
    lead_id: int | None = None
    budget_usd: float | None = Field(default=None, gt=0, le=20)


@router.post("/sites", dependencies=[Depends(owner)])
def create_site(body: SiteIn, db: Session = Depends(get_db)):
    extra = ""
    if body.lead_id:
        lead = db.get(Lead, body.lead_id) or _404()
        c = lead.company
        extra = (f"\nДанные клиента из CRM (lead_id={lead.id}): {c.name}, {c.category}, {c.city}, {c.address}. "
                 f"Контакты: {', '.join(x.value for x in c.contacts)}.")
    m = missions.create_mission(db, title=f"Сайт: {body.brief[:80]}", kind="site", budget_usd=body.budget_usd or 1.5,
                                description=body.brief + extra + "\nСохрани готовый HTML через save_document(kind='site').")
    return missions.mission_dict(m)


@router.get("/sites")
def list_sites(db: Session = Depends(get_db)):
    return [{"id": d.id, "title": d.title, "mission_id": d.mission_id, "created_at": d.created_at.isoformat(), "size": len(d.content)}
            for d in db.query(Document).filter_by(kind="site").order_by(Document.id.desc()).limit(100)]


@router.post("/sites/{did}/publish", dependencies=[Depends(owner)])
def request_publish(did: int, db: Session = Depends(get_db)):
    d = db.get(Document, did) or _404()
    if d.kind != "site":
        raise HTTPException(400, "Это не сайт")
    a, created = approvals.request_approval(
        db, action_type="publish_site", title=f"Опубликовать сайт «{d.title}»",
        description=f"Сайт (документ #{d.id}, {len(d.content)} символов) будет сохранён в папку публикации.",
        consequences="Файлы сайта появятся в папке публикации; после загрузки на хостинг сайт станет виден всем. "
                     "Проверьте, что на нём нет выдуманных данных клиента.",
        payload={"document_id": d.id}, channel="publish", reason="Запрос владельца", cost_estimate="0 ₽",
        requested_by="owner")
    db.commit()
    return {"approval_id": a.id, "created": created}
