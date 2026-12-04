"""Планировщик автономной работы. Вызывается воркером раз в ~30 секунд.

Защита от бесконечных циклов: каждое плановое действие имеет ключ периода (dedupe_key) и создаётся максимум один
раз за период; одновременно выполняется не больше одной автономной миссии; всё ограничено бюджетом.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from ..models import Automation, CrmActivity, Lead, Mission
from . import backup, budget, missions
from . import settings as st
from .audit import notify

AUTOMATIONS = [
    ("daily_report", "Ежедневный отчёт", "Собирает итоги дня и рекомендации NEXUS CORE.", "ежедневно в заданное время"),
    ("weekly_report", "Еженедельный отчёт", "Итоги недели, качество клиентов, новые эксперименты.", "раз в неделю"),
    ("autonomous_research", "Автономные исследования", "Поиск возможностей и клиентов по выбранным нишам и городам.",
     "каждые N часов (настройка)"),
    ("crm_reminders", "Напоминания CRM", "Уведомляет о запланированных действиях по клиентам.", "постоянно"),
    ("budget_watch", "Budget Guardian", "Следит за расходами и снимает паузу в новом периоде.", "постоянно"),
    ("local_backup", "Резервная копия", "Ежедневная копия локальной базы и опубликованных сайтов в папку резервных копий.",
     "ежедневно (локальная база SQLite)"),
]


def seed_automations(db: Session) -> None:
    for key, name, desc, sched in AUTOMATIONS:
        if not db.query(Automation).filter_by(key=key).first():
            db.add(Automation(key=key, name=name, description=desc, schedule=sched))
    db.flush()


def _mark(db: Session, key: str, ok: bool = True, error: str | None = None, at: datetime | None = None) -> None:
    a = db.query(Automation).filter_by(key=key).first()
    if a:
        a.last_run_at, a.last_status, a.last_error = at or datetime.now(timezone.utc), "ok" if ok else "error", error
        a.run_count += 1
        a.error_count += 0 if ok else 1


def _enabled(db: Session, key: str) -> bool:
    a = db.query(Automation).filter_by(key=key).first()
    return a is None or a.enabled


def tick(db: Session, now: datetime | None = None) -> list[str]:
    now = now or datetime.now(timezone.utc)
    actions: list[str] = []
    tz = ZoneInfo(st.get(db, "timezone") or "UTC")
    local = now.astimezone(tz)

    if _enabled(db, "budget_watch"):
        budget.maybe_unpause(db)
    # Резервная копия не использует ИИ, поэтому делается и при экстренной остановке.
    if _enabled(db, "local_backup") and backup.available():
        a = db.query(Automation).filter_by(key="local_backup").first()
        last = a.last_run_at if a else None
        if last is not None and last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)
        if last is None or last.astimezone(tz).date() != local.date():
            try:
                db.commit()  # снимок должен включать всё записанное
                path = backup.make_backup("auto")
                _mark(db, "local_backup", at=now)
                actions.append(f"backup:{path.name}")
            except Exception as e:  # noqa: BLE001 — ошибка копии не должна останавливать планировщик
                _mark(db, "local_backup", ok=False, error=str(e)[:500], at=now)
                notify(db, "Не удалось сделать резервную копию", str(e)[:500], "error", "/settings/#backups")
    if st.get(db, "emergency_stop"):
        db.commit()
        return actions

    hh, mm = (int(x) for x in str(st.get(db, "daily_report_time") or "08:30").split(":"))
    report_time_passed = (local.hour, local.minute) >= (hh, mm)
    if _enabled(db, "daily_report") and report_time_passed:
        if missions.enqueue(db, "daily_report", {}, dedupe_key=f"daily_report:{local.date()}"):
            actions.append("daily_report")
            _mark(db, "daily_report")
    if (_enabled(db, "weekly_report") and report_time_passed and local.weekday() == int(st.get(db, "weekly_report_day") or 0)):
        if missions.enqueue(db, "weekly_report", {}, dedupe_key=f"weekly_report:{local.strftime('%G-W%V')}"):
            actions.append("weekly_report")
            _mark(db, "weekly_report")

    if (_enabled(db, "autonomous_research") and st.get(db, "autonomy_enabled") and not st.get(db, "budget_paused")):
        busy = db.query(Mission).filter(Mission.origin == "schedule", Mission.status.in_(["pending", "running"])).count()
        hours = max(1, int(st.get(db, "research_interval_hours") or 24))
        slot = int(now.timestamp() // (hours * 3600))
        if not busy and missions.enqueue(db, "autonomous_cycle", {"slot": slot}, dedupe_key=f"autonomy:{hours}:{slot}"):
            actions.append("autonomous_cycle")
            _mark(db, "autonomous_research")

    if _enabled(db, "crm_reminders"):
        due = db.query(Lead).filter(Lead.next_action_at.isnot(None), Lead.next_action_at <= now).all()
        for lead in due:
            marker = f"Напоминание {lead.next_action_at.isoformat()}"
            if not db.query(CrmActivity).filter_by(lead_id=lead.id, kind="reminder", text=marker).first():
                db.add(CrmActivity(lead_id=lead.id, kind="reminder", text=marker, actor="system"))
                notify(db, f"Напоминание: {lead.company.name}", lead.next_action or "Запланированное действие", "info",
                       f"/crm?id={lead.id}")
                actions.append(f"reminder:{lead.id}")
    db.commit()
    return actions


def autonomous_cycle(db: Session, slot: int) -> list[int]:
    """Плановое исследование: по очереди перебирает ниши и города; создаёт поиск возможностей и поиск клиентов."""
    niches = st.get(db, "niches") or []
    cities = st.get(db, "cities") or []
    if not niches or not cities:
        return []
    niche = niches[slot % len(niches)]
    city = cities[(slot // len(niches)) % len(cities)]
    budget_each = float(st.get(db, "default_mission_budget_usd"))
    created = []
    m1 = missions.create_mission(
        db, title=f"Клиенты: {niche}, {city}", kind="client_hunt", origin="schedule", budget_usd=budget_each,
        description=f"Найди до 10 компаний ниши «{niche}» в городе {city}, которым нужен сайт (нет сайта или он устарел). "
                    "Сохрани их в CRM с источниками и подготовь персональные сообщения 3 лучшим (на подтверждение).")
    created.append(m1.id)
    m2 = missions.create_mission(
        db, title=f"Возможности: {niche}", kind="opportunity_scan", origin="schedule", budget_usd=budget_each,
        description=f"Найди 2–3 свежие возможности заработка, связанные с нишей «{niche}» и услугами владельца "
                    "(сайты, автоматизация, цифровые продукты). Проверь спрос по источникам.")
    created.append(m2.id)
    return created
