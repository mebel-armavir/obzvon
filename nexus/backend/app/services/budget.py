"""Budget Guardian: лимиты расходов на ИИ (день, месяц, агент, миссия) и экстренная остановка.

Проверка выполняется перед КАЖДЫМ вызовом модели. Расход фиксируется после вызова по фактическим токенам.
"""
from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..models import AgentSetting, Agent, ApiUsage, Mission
from . import settings as st
from .audit import notify


class BudgetBlocked(Exception):
    """Вызов ИИ запрещён: лимит исчерпан или включена экстренная остановка."""


def _tz(db: Session) -> ZoneInfo:
    try:
        return ZoneInfo(st.get(db, "timezone") or "UTC")
    except Exception:
        return ZoneInfo("UTC")


def period_starts(db: Session) -> tuple[datetime, datetime]:
    now = datetime.now(_tz(db))
    day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    month = day.replace(day=1)
    return day.astimezone(timezone.utc), month.astimezone(timezone.utc)


def spent_since(db: Session, since: datetime, agent_key: str | None = None) -> Decimal:
    q = db.query(func.coalesce(func.sum(ApiUsage.cost_usd), 0)).filter(ApiUsage.created_at >= since)
    if agent_key:
        q = q.filter(ApiUsage.agent_key == agent_key)
    return Decimal(str(q.scalar() or 0))


def agent_limit(db: Session, agent_key: str) -> Decimal | None:
    row = (db.query(AgentSetting).join(Agent).filter(Agent.key == agent_key).first())
    return Decimal(str(row.daily_limit_usd)) if row else None


def status(db: Session) -> dict:
    day, month = period_starts(db)
    d, m = spent_since(db, day), spent_since(db, month)
    dl, ml = Decimal(str(st.get(db, "daily_budget_usd"))), Decimal(str(st.get(db, "monthly_budget_usd")))
    return {
        "today_usd": float(d), "daily_limit_usd": float(dl),
        "month_usd": float(m), "monthly_limit_usd": float(ml),
        "emergency_stop": bool(st.get(db, "emergency_stop")),
        "budget_paused": bool(st.get(db, "budget_paused")),
    }


def check(db: Session, agent_key: str, mission: Mission | None = None, background: bool = False) -> None:
    if st.get(db, "emergency_stop"):
        raise BudgetBlocked("Включена экстренная остановка. Снимите её в настройках, чтобы продолжить.")
    if background and st.get(db, "budget_paused"):
        raise BudgetBlocked("Фоновая работа приостановлена Budget Guardian из-за исчерпания бюджета.")
    day, month = period_starts(db)
    dl = Decimal(str(st.get(db, "daily_budget_usd")))
    ml = Decimal(str(st.get(db, "monthly_budget_usd")))
    if spent_since(db, day) >= dl:
        raise BudgetBlocked(f"Дневной лимит ${dl} исчерпан.")
    if spent_since(db, month) >= ml:
        raise BudgetBlocked(f"Месячный лимит ${ml} исчерпан.")
    al = agent_limit(db, agent_key)
    if al is not None and spent_since(db, day, agent_key) >= al:
        raise BudgetBlocked(f"Дневной лимит агента «{agent_key}» (${al}) исчерпан.")
    if mission is not None and Decimal(str(mission.cost_usd or 0)) >= Decimal(str(mission.budget_usd)):
        raise BudgetBlocked(f"Бюджет миссии ${mission.budget_usd} исчерпан.")


def after_spend(db: Session) -> None:
    """Предупреждения при приближении к лимиту и автоматическая пауза фоновой работы при превышении."""
    s = status(db)
    ratio = Decimal(str(st.get(db, "budget_alert_ratio")))
    for label, spent, limit in (("Дневной", s["today_usd"], s["daily_limit_usd"]),
                                ("Месячный", s["month_usd"], s["monthly_limit_usd"])):
        if limit <= 0:
            continue
        flag = f"budget_alert_{label}_{period_starts(db)[0 if label == 'Дневной' else 1].date()}"
        if spent >= limit:
            if not st.get(db, "budget_paused"):
                st.set_(db, "budget_paused", True)
                notify(db, f"{label} бюджет на ИИ исчерпан", f"Потрачено ${spent:.2f} из ${limit:.2f}. "
                       "Фоновые миссии приостановлены.", "error", "/settings")
        elif Decimal(str(spent)) >= Decimal(str(limit)) * ratio and not st.get(db, flag):
            st.set_(db, flag, True)
            notify(db, f"{label} бюджет на ИИ израсходован на {int(ratio * 100)}%",
                   f"Потрачено ${spent:.2f} из ${limit:.2f}.", "warning", "/finance")


def maybe_unpause(db: Session) -> None:
    """Снять бюджетную паузу, когда начался новый день/месяц и лимиты снова позволяют работать."""
    if not st.get(db, "budget_paused"):
        return
    s = status(db)
    if s["today_usd"] < s["daily_limit_usd"] and s["month_usd"] < s["monthly_limit_usd"]:
        st.set_(db, "budget_paused", False)
