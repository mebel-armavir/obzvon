"""Финансовый центр. Фактические деньги, ожидаемые платежи, прогнозы и гипотезы считаются раздельно."""
from __future__ import annotations

import csv
import hashlib
import io
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..models import ApiUsage, Expense, FinanceTransaction

NATURE_LABELS = {"actual": "Факт", "expected": "Ожидается", "forecast": "Прогноз", "hypothetical": "Гипотеза"}


def tx_dict(t: FinanceTransaction) -> dict:
    return {"id": t.id, "kind": t.kind, "nature": t.nature, "nature_label": NATURE_LABELS[t.nature],
            "amount": float(t.amount), "currency": t.currency, "category": t.category, "description": t.description,
            "occurred_on": t.occurred_on.isoformat(), "project_id": t.project_id, "source": t.source}


def summary(db: Session, usd_rub: float | None = None) -> dict:
    by: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for nature, kind, total in (db.query(FinanceTransaction.nature, FinanceTransaction.kind, func.sum(FinanceTransaction.amount))
                                .group_by(FinanceTransaction.nature, FinanceTransaction.kind)):
        by[nature][kind] = float(total or 0)
    actual = by["actual"]
    months: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for t in db.query(FinanceTransaction).filter_by(nature="actual").all():
        months[t.occurred_on.strftime("%Y-%m")][t.kind] += float(t.amount)
    ai_total = float(db.query(func.coalesce(func.sum(ApiUsage.cost_usd), 0)).scalar() or 0)
    ai_months: dict[str, float] = defaultdict(float)
    for created, cost in db.query(ApiUsage.created_at, ApiUsage.cost_usd).all():
        ai_months[created.strftime("%Y-%m")] += float(cost or 0)
    ai_by_model = {k: round(float(v or 0), 4) for k, v in db.query(ApiUsage.model, func.sum(ApiUsage.cost_usd)).group_by(ApiUsage.model)}
    ai_by_agent = {k: float(v or 0) for k, v in db.query(ApiUsage.agent_key, func.sum(ApiUsage.cost_usd)).group_by(ApiUsage.agent_key)}
    by_project: dict[str, dict[str, float]] = defaultdict(lambda: {"income": 0.0, "expense": 0.0})
    for pid, kind, total in (db.query(FinanceTransaction.project_id, FinanceTransaction.kind, func.sum(FinanceTransaction.amount))
                             .filter(FinanceTransaction.nature == "actual", FinanceTransaction.project_id.isnot(None))
                             .group_by(FinanceTransaction.project_id, FinanceTransaction.kind)):
        by_project[str(pid)][kind] = float(total or 0)
    upcoming = [{"name": e.name, "amount": float(e.amount), "currency": e.currency, "next_due": e.next_due.isoformat() if e.next_due else None,
                 "period": e.period} for e in db.query(Expense).filter_by(active=True).order_by(Expense.next_due).all()]
    return {
        "actual": {"income": actual["income"], "expense": actual["expense"], "profit": actual["income"] - actual["expense"]},
        "expected": dict(by["expected"]),
        "forecast": dict(by["forecast"]),
        "hypothetical": dict(by["hypothetical"]),
        "monthly_actual": [{"month": k, **v, "profit": v["income"] - v["expense"]} for k, v in sorted(months.items())],
        "ai_cost_usd_total": round(ai_total, 4),
        "ai_cost_by_month": [{"month": k, "usd": round(v, 4)} for k, v in sorted(ai_months.items())],
        "ai_cost_by_agent": ai_by_agent,
        "ai_cost_by_model": ai_by_model,
        "by_project": by_project,
        "recurring_expenses": upcoming,
        "note": "Факт, ожидаемые платежи, прогнозы и гипотезы не суммируются между собой. Расходы на ИИ — в USD по фактическим токенам.",
    }


def _parse_amount(s: str) -> Decimal:
    s = (s or "").replace(" ", "").replace(" ", "").replace("₽", "").replace(",", ".")
    try:
        return Decimal(s)
    except InvalidOperation as e:
        raise ValueError(f"Не удалось прочитать сумму «{s}»") from e


def _parse_date(s: str) -> date:
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y", "%d.%m.%y"):
        try:
            return datetime.strptime(s.strip(), fmt).date()
        except ValueError:
            pass
    raise ValueError(f"Не удалось прочитать дату «{s}»")


def import_csv(db: Session, raw: bytes, nature: str = "actual") -> dict:
    """CSV с колонками: date; amount; description; [category]; [kind]. Отрицательная сумма = расход.
    Повторный импорт тех же строк пропускается (по хешу строки)."""
    if nature not in NATURE_LABELS:
        raise ValueError("Неверный тип операций")
    text = raw.decode("utf-8-sig", errors="replace")
    dialect = csv.Sniffer().sniff(text[:2000], delimiters=";,\t") if text.strip() else csv.excel
    reader = csv.DictReader(io.StringIO(text), dialect=dialect)
    fields = {f.lower().strip(): f for f in (reader.fieldnames or [])}

    def col(row, *names):
        for n in names:
            if n in fields:
                return row.get(fields[n], "") or ""
        return ""

    created = skipped = 0
    errors: list[str] = []
    for i, row in enumerate(reader, start=2):
        try:
            amount = _parse_amount(col(row, "amount", "сумма"))
            kind = col(row, "kind", "тип").strip().lower()
            if kind in {"доход", "income"}:
                kind = "income"
            elif kind in {"расход", "expense"}:
                kind = "expense"
            else:
                kind = "expense" if amount < 0 else "income"
            occurred = _parse_date(col(row, "date", "дата"))
            desc = col(row, "description", "описание", "назначение")
            h = hashlib.sha256(f"{nature}|{occurred}|{amount}|{desc}|{kind}".encode()).hexdigest()
            if db.query(FinanceTransaction).filter_by(import_hash=h).first():
                skipped += 1
                continue
            db.add(FinanceTransaction(kind=kind, nature=nature, amount=abs(amount), occurred_on=occurred, description=desc[:2000],
                                      category=col(row, "category", "категория")[:100], source="csv", import_hash=h))
            db.flush()
            created += 1
        except ValueError as e:
            errors.append(f"Строка {i}: {e}")
    db.commit()
    return {"created": created, "skipped_duplicates": skipped, "errors": errors[:50]}
