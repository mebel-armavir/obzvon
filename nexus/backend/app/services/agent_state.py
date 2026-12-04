"""Честное состояние агентов для интерфейса — только из реальных задач в базе, без имитации."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ..models import Mission, MissionStep, Task

STATE_LABELS = {
    "offline": "Не в сети", "ready": "Готов", "thinking": "Планирует", "working": "Работает",
    "completed": "Задача выполнена", "error": "Ошибка",
}


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def last_tasks(db: Session) -> dict[str, Task]:
    """Последняя задача каждого агента."""
    out: dict[str, Task] = {}
    for t in db.query(Task).order_by(Task.id.desc()).limit(500):
        out.setdefault(t.agent_key, t)
    return out


def planning_missions(db: Session) -> int:
    """Миссии, которые выполняются, но ещё не получили план: их планирует NEXUS CORE."""
    running = [m.id for m in db.query(Mission.id).filter(Mission.status == "running")]
    if not running:
        return 0
    with_steps = {mid for (mid,) in db.query(MissionStep.mission_id).filter(MissionStep.mission_id.in_(running)).distinct()}
    return len([m for m in running if m not in with_steps])


def state_for(key: str, enabled: bool, ai_ready: bool, last: Task | None, planning: int, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    if not enabled or not ai_ready:
        return "offline"
    if last and last.status == "running":
        return "working"
    if key == "core" and planning:
        return "thinking"
    if last and last.status == "failed" and (_aware(last.finished_at) or _aware(last.updated_at) or now) > now - timedelta(hours=24):
        return "error"
    if last and last.status == "done" and (_aware(last.finished_at) or now - timedelta(days=1)) > now - timedelta(minutes=15):
        return "completed"
    return "ready"


def task_brief(t: Task | None) -> dict | None:
    if t is None:
        return None
    return {"id": t.id, "status": t.status, "mission_id": t.mission_id, "instruction": t.instruction[:300],
            "error": (t.error or "")[:300] or None,
            "started_at": t.started_at.isoformat() if t.started_at else None,
            "finished_at": t.finished_at.isoformat() if t.finished_at else None}
