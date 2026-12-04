"""Подтверждения, финансы, память, отчёты, уведомления, автоматизация, настройки, экстренная остановка, журнал."""
from datetime import date
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..ai import gateway
from ..config import get_settings
from ..db import get_db
from ..deps import client_ip, current_user, owner
from ..models import (ApiUsage, Approval, AuditLog, Automation, Document, Expense, FinanceTransaction, Job, Memory, Mission,
                      Notification)
from ..services import approvals, backup, budget, finance, memory, missions, reports
from ..services import settings as st
from ..services.audit import audit, notify

router = APIRouter(prefix="/api", tags=["system"], dependencies=[Depends(current_user)])


def _404():
    raise HTTPException(404, "Не найдено")


# ───────────── Подтверждения ─────────────

def approval_dict(a: Approval) -> dict:
    return {c: getattr(a, c) for c in ("id", "action_type", "title", "description", "consequences", "recipient", "channel",
                                       "contact_source", "reason", "cost_estimate", "status", "requested_by", "result",
                                       "lead_id", "mission_id")} | {
        "action_label": approvals.ACTION_LABELS.get(a.action_type, a.action_type), "created_at": a.created_at.isoformat(),
        "decided_at": a.decided_at.isoformat() if a.decided_at else None}


@router.get("/approvals")
def list_approvals(status: str | None = "pending", db: Session = Depends(get_db)):
    q = db.query(Approval)
    if status and status != "all":
        q = q.filter(Approval.status == status)
    return [approval_dict(a) for a in q.order_by(Approval.id.desc()).limit(300)]


@router.post("/approvals/{aid}/approve", dependencies=[Depends(owner)])
def approve(aid: int, request: Request, db: Session = Depends(get_db)):
    try:
        a = approvals.approve_and_execute(db, aid, ip=client_ip(request))
    except approvals.ApprovalError as e:
        raise HTTPException(409, str(e))
    _refresh_mission(db, a.mission_id)
    return approval_dict(a)


class RejectIn(BaseModel):
    note: str = Field(default="", max_length=2000)


@router.post("/approvals/{aid}/reject", dependencies=[Depends(owner)])
def reject(aid: int, body: RejectIn, request: Request, db: Session = Depends(get_db)):
    try:
        a = approvals.reject(db, aid, body.note, ip=client_ip(request))
    except approvals.ApprovalError as e:
        raise HTTPException(409, str(e))
    _refresh_mission(db, a.mission_id)
    return approval_dict(a)


def _refresh_mission(db: Session, mission_id: int | None) -> None:
    if not mission_id:
        return
    m = db.get(Mission, mission_id)
    if m and m.status == "awaiting_approval" and not db.query(Approval).filter_by(mission_id=m.id, status="pending").count():
        m.status = "completed"
        db.commit()


# ───────────── Экстренная остановка ─────────────

class EmergencyIn(BaseModel):
    active: bool


@router.post("/emergency-stop", dependencies=[Depends(owner)])
def emergency(body: EmergencyIn, request: Request, db: Session = Depends(get_db)):
    st.set_(db, "emergency_stop", body.active)
    stopped = 0
    if body.active:
        for m in db.query(Mission).filter(Mission.status.in_(["pending", "running"])).all():
            m.status, m.error = "paused", "Экстренная остановка"
            stopped += 1
        for j in db.query(Job).filter(Job.status == "queued").all():
            j.status = "cancelled"
        notify(db, "ЭКСТРЕННАЯ ОСТАНОВКА включена", f"Остановлено миссий: {stopped}. Внешние действия заблокированы.", "error")
    else:
        notify(db, "Экстренная остановка снята", "Приостановленные миссии можно продолжить вручную.", "warning")
    audit(db, "owner", "emergency_stop", details={"active": body.active, "missions_stopped": stopped}, ip=client_ip(request))
    db.commit()
    return {"emergency_stop": body.active, "missions_stopped": stopped}


# ───────────── Финансы ─────────────

class TxIn(BaseModel):
    kind: str = Field(pattern="^(income|expense)$")
    nature: str = Field(default="actual", pattern="^(actual|expected|forecast|hypothetical)$")
    amount: float = Field(gt=0, le=1e10)
    currency: str = Field(default="RUB", pattern="^[A-Z]{3}$")
    category: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=2000)
    occurred_on: date
    project_id: int | None = None


@router.get("/finance")
def get_finance(db: Session = Depends(get_db)):
    return finance.summary(db)


@router.get("/finance/transactions")
def list_tx(nature: str | None = None, kind: str | None = None, date_from: date | None = None, date_to: date | None = None,
            db: Session = Depends(get_db)):
    q = db.query(FinanceTransaction)
    if nature:
        q = q.filter(FinanceTransaction.nature == nature)
    if kind:
        q = q.filter(FinanceTransaction.kind == kind)
    if date_from:
        q = q.filter(FinanceTransaction.occurred_on >= date_from)
    if date_to:
        q = q.filter(FinanceTransaction.occurred_on <= date_to)
    return [finance.tx_dict(t) for t in q.order_by(FinanceTransaction.occurred_on.desc(), FinanceTransaction.id.desc()).limit(1000)]


@router.post("/finance/transactions", dependencies=[Depends(owner)])
def add_tx(body: TxIn, db: Session = Depends(get_db)):
    t = FinanceTransaction(**body.model_dump() | {"amount": Decimal(str(body.amount))})
    db.add(t)
    db.flush()
    audit(db, "owner", "finance.add", "transaction", t.id, {"kind": t.kind, "amount": body.amount, "nature": t.nature})
    db.commit()
    return finance.tx_dict(t)


@router.delete("/finance/transactions/{tid}", dependencies=[Depends(owner)])
def del_tx(tid: int, db: Session = Depends(get_db)):
    t = db.get(FinanceTransaction, tid) or _404()
    audit(db, "owner", "finance.delete", "transaction", tid, finance.tx_dict(t))
    db.delete(t)
    db.commit()
    return {"ok": True}


@router.post("/finance/import", dependencies=[Depends(owner)])
async def import_csv(nature: str = "actual", file: UploadFile = File(...), db: Session = Depends(get_db)):
    raw = await file.read()
    if len(raw) > 5_000_000:
        raise HTTPException(413, "Файл больше 5 МБ")
    try:
        res = finance.import_csv(db, raw, nature)
    except ValueError as e:
        raise HTTPException(400, str(e))
    audit(db, "owner", "finance.import_csv", details=res | {"file": file.filename})
    db.commit()
    return res


class ExpenseIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    amount: float = Field(gt=0)
    currency: str = Field(default="RUB", pattern="^[A-Z]{3}$")
    period: str = Field(default="monthly", pattern="^(monthly|yearly|once)$")
    next_due: date | None = None


@router.post("/finance/expenses", dependencies=[Depends(owner)])
def add_expense(body: ExpenseIn, db: Session = Depends(get_db)):
    e = Expense(**body.model_dump() | {"amount": Decimal(str(body.amount))})
    db.add(e)
    db.commit()
    return {"id": e.id}


@router.get("/usage")
def usage(limit: int = 200, db: Session = Depends(get_db)):
    rows = db.query(ApiUsage).order_by(ApiUsage.id.desc()).limit(min(limit, 1000)).all()
    return {"budget": budget.status(db), "items": [
        {"id": u.id, "created_at": u.created_at.isoformat(), "provider": u.provider, "model": u.model, "agent_key": u.agent_key,
         "mission_id": u.mission_id, "purpose": u.purpose, "input_tokens": u.input_tokens, "output_tokens": u.output_tokens,
         "web_searches": u.web_searches, "cost_usd": float(u.cost_usd), "success": u.success, "error": u.error} for u in rows]}


# ───────────── Память ─────────────

class MemoryIn(BaseModel):
    kind: str = Field(pattern="^(" + "|".join(memory.KINDS) + ")$")
    title: str = Field(min_length=1, max_length=300)
    content: str = Field(min_length=1, max_length=20000)
    source: str = Field(default="owner", max_length=1000)
    tags: list[str] = []
    pinned: bool = False


class MemoryPatch(BaseModel):
    kind: str | None = Field(default=None, pattern="^(" + "|".join(memory.KINDS) + ")$")
    title: str | None = Field(default=None, max_length=300)
    content: str | None = Field(default=None, max_length=20000)
    source: str | None = Field(default=None, max_length=1000)
    tags: list[str] | None = None
    pinned: bool | None = None


@router.get("/memory")
def list_memory(q: str = "", kind: str | None = None, db: Session = Depends(get_db)):
    return {"kinds": memory.KINDS, "items": [memory.memory_dict(m) for m in memory.search(db, q, kind, limit=500)]}


@router.post("/memory", dependencies=[Depends(owner)])
def add_memory(body: MemoryIn, db: Session = Depends(get_db)):
    m, created = memory.remember(db, body.kind, body.title, body.content, body.source, body.tags)
    m.pinned = body.pinned
    db.commit()
    return memory.memory_dict(m) | {"duplicate": not created}


@router.patch("/memory/{mid}", dependencies=[Depends(owner)])
def edit_memory(mid: int, body: MemoryPatch, db: Session = Depends(get_db)):
    m = db.get(Memory, mid) or _404()
    memory.update_memory(db, m, **body.model_dump(exclude_unset=True))
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, "Такая запись уже есть в памяти")
    return memory.memory_dict(m)


@router.delete("/memory/{mid}", dependencies=[Depends(owner)])
def delete_memory(mid: int, db: Session = Depends(get_db)):
    m = db.get(Memory, mid) or _404()
    audit(db, "owner", "memory.delete", "memory", mid, {"title": m.title})
    db.delete(m)
    db.commit()
    return {"ok": True}


# ───────────── Документы и отчёты ─────────────

@router.get("/documents")
def list_documents(kind: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Document)
    if kind:
        q = q.filter(Document.kind.in_(kind.split(",")))
    return [{"id": d.id, "kind": d.kind, "title": d.title, "mission_id": d.mission_id, "period": d.period,
             "created_at": d.created_at.isoformat()} for d in q.order_by(Document.id.desc()).limit(300)]


@router.get("/documents/{did}")
def get_document(did: int, db: Session = Depends(get_db)):
    d = db.get(Document, did) or _404()
    return {"id": d.id, "kind": d.kind, "title": d.title, "content": d.content, "data": d.data, "mission_id": d.mission_id,
            "created_at": d.created_at.isoformat()}


class ReportIn(BaseModel):
    kind: str = Field(default="daily", pattern="^(daily|weekly)$")


@router.post("/reports/generate", dependencies=[Depends(owner)])
def generate_report(body: ReportIn, db: Session = Depends(get_db)):
    d = reports.generate(db, body.kind, background=False)
    return {"id": d.id, "title": d.title}


# ───────────── Уведомления ─────────────

@router.get("/notifications")
def list_notifications(db: Session = Depends(get_db)):
    return [{"id": n.id, "level": n.level, "title": n.title, "body": n.body, "link": n.link, "read": n.read,
             "created_at": n.created_at.isoformat()} for n in db.query(Notification).order_by(Notification.id.desc()).limit(100)]


@router.post("/notifications/read-all", dependencies=[Depends(owner)])
def read_all(db: Session = Depends(get_db)):
    db.query(Notification).filter_by(read=False).update({"read": True})
    db.commit()
    return {"ok": True}


# ───────────── Автоматизация ─────────────

@router.get("/automation")
def automation(db: Session = Depends(get_db)):
    jobs = db.query(Job).order_by(Job.id.desc()).limit(50).all()
    return {
        "automations": [{"key": a.key, "name": a.name, "description": a.description, "enabled": a.enabled, "schedule": a.schedule,
                         "last_run_at": a.last_run_at.isoformat() if a.last_run_at else None, "last_status": a.last_status,
                         "last_error": a.last_error, "run_count": a.run_count, "error_count": a.error_count}
                        for a in db.query(Automation).order_by(Automation.id)],
        "jobs": [{"id": j.id, "kind": j.kind, "status": j.status, "attempts": j.attempts, "error": j.error,
                  "payload": j.payload, "created_at": j.created_at.isoformat()} for j in jobs],
        "integrations": integrations(db),
    }


def integrations(db: Session) -> list[dict]:
    cfg = get_settings()
    if cfg.device_mode:  # версия для iPad: ключи вводятся в интерфейсе, часть каналов в браузере недоступна
        na = "недоступно в версии для iPad"
        return [
            {"key": "gemini", "name": "Google Gemini (бесплатный лимит)", "configured": bool(cfg.gemini_api_key),
             "need": "бесплатный ключ aistudio.google.com → «Настройки → Ключи»"},
            {"key": "groq", "name": "Groq (бесплатный лимит)", "configured": bool(cfg.groq_api_key),
             "need": "бесплатный ключ console.groq.com → «Настройки → Ключи»"},
            {"key": "openrouter", "name": "OpenRouter (бесплатные модели)", "configured": bool(cfg.openrouter_api_key),
             "need": "бесплатный ключ openrouter.ai → «Настройки → Ключи»"},
            {"key": "anthropic", "name": "Claude (Anthropic API), платно", "configured": bool(cfg.anthropic_api_key),
             "need": "ключ с console.anthropic.com → «Настройки → Ключи»"},
            {"key": "telegram", "name": "Уведомления в Telegram", "configured": bool(cfg.telegram_bot_token and cfg.telegram_owner_chat_id),
             "need": "токен бота и chat id → «Настройки → Ключи»"},
            {"key": "whatsapp", "name": "WhatsApp", "configured": False, "need": "ручной режим: wa.me с готовым текстом, отправляете сами"},
            {"key": "email", "name": "Почта (SMTP)", "configured": False, "need": na},
            {"key": "ollama", "name": "Ollama (локальная модель)", "configured": False, "need": na},
        ]
    return [
        {"key": "anthropic", "name": "Claude (Anthropic API)", "configured": bool(cfg.anthropic_api_key),
         "need": "ANTHROPIC_API_KEY — ключ с console.anthropic.com"},
        {"key": "ollama", "name": "Ollama (локальная модель)", "configured": bool(cfg.ollama_url), "need": "OLLAMA_URL"},
        {"key": "whatsapp", "name": "WhatsApp Business Platform", "configured": bool(cfg.whatsapp_token and cfg.whatsapp_phone_number_id),
         "need": "WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID (Meta for Developers). Без них — ручной режим wa.me."},
        {"key": "email", "name": "Почта (SMTP)", "configured": bool(cfg.smtp_host and cfg.smtp_from), "need": "SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM"},
        {"key": "telegram", "name": "Уведомления в Telegram", "configured": bool(cfg.telegram_bot_token and cfg.telegram_owner_chat_id),
         "need": "TELEGRAM_BOT_TOKEN, TELEGRAM_OWNER_CHAT_ID"},
    ]


class AutomationPatch(BaseModel):
    enabled: bool


@router.patch("/automation/{key}", dependencies=[Depends(owner)])
def toggle_automation(key: str, body: AutomationPatch, db: Session = Depends(get_db)):
    a = db.query(Automation).filter_by(key=key).first() or _404()
    a.enabled = body.enabled
    audit(db, "owner", "automation.toggle", "automation", a.id, {"enabled": body.enabled})
    db.commit()
    return {"ok": True}


@router.post("/jobs/{jid}/retry", dependencies=[Depends(owner)])
def retry_job(jid: int, db: Session = Depends(get_db)):
    j = db.get(Job, jid) or _404()
    if j.status not in {"failed", "cancelled"}:
        raise HTTPException(400, "Повторить можно только неудачную или отменённую задачу")
    j.status, j.attempts, j.error = "queued", 0, None
    db.commit()
    return {"ok": True}


# ───────────── Настройки ─────────────

EDITABLE = {
    "autonomy_enabled": bool, "research_interval_hours": int, "niches": list, "cities": list, "countries": list,
    "services": str, "owner_name": str, "daily_budget_usd": float, "monthly_budget_usd": float,
    "default_mission_budget_usd": float, "budget_alert_ratio": float, "model_tiers": dict, "provider": str, "free_model": str,
    "ollama_model": str, "timezone": str, "daily_report_time": str, "weekly_report_day": int, "notify_telegram": bool,
}


@router.get("/settings")
def get_settings_api(db: Session = Depends(get_db)):
    s = st.all_settings(db)
    return {"settings": {k: s[k] for k in EDITABLE} | {"emergency_stop": s["emergency_stop"], "budget_paused": s["budget_paused"]},
            "ai": gateway.provider_status(db), "integrations": integrations(db)}


@router.patch("/settings", dependencies=[Depends(owner)])
def patch_settings(body: dict[str, Any], db: Session = Depends(get_db)):
    from zoneinfo import ZoneInfo
    clean = {}
    for k, v in body.items():
        if k not in EDITABLE:
            raise HTTPException(400, f"Настройку «{k}» нельзя менять")
        typ = EDITABLE[k]
        if typ is float and isinstance(v, int):
            v = float(v)
        if not isinstance(v, typ) or (typ is int and isinstance(v, bool)):
            raise HTTPException(400, f"Неверный тип для «{k}»")
        if typ is float and not (0 <= v <= 10000):
            raise HTTPException(400, f"Недопустимое значение «{k}»")
        if k == "research_interval_hours" and not (1 <= v <= 24 * 30):
            raise HTTPException(400, "Частота: от 1 часа до 30 дней")
        if k == "daily_report_time":
            try:
                h, m = (int(x) for x in v.split(":"))
                assert 0 <= h < 24 and 0 <= m < 60
            except Exception:
                raise HTTPException(400, "Время в формате ЧЧ:ММ")
        if k == "timezone":
            try:
                ZoneInfo(v)
            except Exception:
                raise HTTPException(400, "Неизвестный часовой пояс")
        if k == "provider" and v not in {"anthropic", "ollama", "groq", "openrouter", "gemini"}:
            raise HTTPException(400, "Провайдер: anthropic, ollama, groq, openrouter или gemini")
        if k == "model_tiers" and not (set(v) <= {"economy", "standard", "power"} and all(isinstance(x, str) for x in v.values())):
            raise HTTPException(400, "Модели: economy/standard/power")
        if typ is list:
            v = [str(x).strip()[:100] for x in v if str(x).strip()][:30]
        clean[k] = v
    for k, v in clean.items():
        st.set_(db, k, v)
    audit(db, "owner", "settings.update", details=clean)
    db.commit()
    return get_settings_api(db)


@router.get("/audit")
def audit_log(limit: int = 200, db: Session = Depends(get_db)):
    return [{"id": a.id, "created_at": a.created_at.isoformat(), "actor": a.actor, "action": a.action, "entity": a.entity,
             "entity_id": a.entity_id, "details": a.details, "ip": a.ip}
            for a in db.query(AuditLog).order_by(AuditLog.id.desc()).limit(min(limit, 1000))]


# ───────────── Резервные копии (локальная база) ─────────────

def _backups_info() -> dict:
    cfg = get_settings()
    ok = backup.available()
    return {"available": ok, "dir": str(backup.backup_dir()) if ok else None, "keep_days": cfg.backup_keep_days,
            "database": str(backup.sqlite_path()) if ok else None, "items": backup.list_backups() if ok else []}


@router.get("/backups")
def list_backups_api():
    return _backups_info()


@router.post("/backups", dependencies=[Depends(owner)])
def make_backup_api(db: Session = Depends(get_db)):
    if not backup.available():
        raise HTTPException(400, "Встроенные копии доступны только для локальной базы SQLite")
    db.commit()
    try:
        path = backup.make_backup("manual")
    except RuntimeError as e:
        raise HTTPException(400, str(e)) from e
    audit(db, "owner", "backup.created", details={"file": path.name})
    db.commit()
    return {"file": path.name, **_backups_info()}
