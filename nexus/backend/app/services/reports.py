"""Ежедневный и еженедельный отчёты. Факты берутся из базы, рекомендации пишет NEXUS CORE (если ИИ доступен)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ..ai import gateway
from ..ai.providers import LLMError
from ..models import Approval, Document, Finding, Lead, Mission, Opportunity
from . import budget, finance
from .audit import notify
from .budget import BudgetBlocked
from .crm import STAGE_LABELS


def _facts(db: Session, since: datetime) -> tuple[str, dict]:
    opps = db.query(Opportunity).filter(Opportunity.created_at >= since).order_by(Opportunity.score.desc()).all()
    leads = db.query(Lead).filter(Lead.created_at >= since).order_by(Lead.score.desc()).all()
    done = db.query(Mission).filter(Mission.finished_at >= since, Mission.status.in_(["completed", "awaiting_approval"])).all()
    failed = db.query(Mission).filter(Mission.updated_at >= since, Mission.status.in_(["failed", "paused"])).all()
    findings = db.query(Finding).filter(Finding.created_at >= since).order_by(Finding.id.desc()).limit(15).all()
    approvals = db.query(Approval).filter_by(status="pending").all()
    due = db.query(Lead).filter(Lead.next_action_at.isnot(None), Lead.next_action_at <= datetime.now(timezone.utc) + timedelta(days=1)).all()
    fin = finance.summary(db)
    b = budget.status(db)

    def lst(items, fmt, empty="—"):
        return "\n".join(fmt(x) for x in items) if items else empty

    md = f"""## 1. Новые бизнес-возможности ({len(opps)})
{lst(opps[:10], lambda o: f"- **{o.title}** — оценка {float(o.score):.0f}/100")}

## 2. Найденные потенциальные клиенты ({len(leads)})
{lst(leads[:15], lambda l: f"- {l.company.name} ({l.company.city or '—'}) — {l.score}/100, {STAGE_LABELS[l.stage]}")}

## 3. Завершённые миссии ({len(done)})
{lst(done, lambda m: f"- {m.title} — ${float(m.cost_usd):.3f}")}

## 4. Неудачные и приостановленные задачи ({len(failed)})
{lst(failed, lambda m: f"- {m.title}: {m.error or m.status}")}

## 5. Изменения рынка (новые выводы с источниками: {len(findings)})
{lst(findings, lambda f: f"- {f.claim[:200]} — [{f.source_title or 'источник'}]({f.source_url}){'' if f.verified_by_search else ' ⚠ источник не подтверждён поиском'}")}

## 6. Финансовые показатели
- Факт (всё время): доход {fin['actual']['income']:.0f} ₽, расход {fin['actual']['expense']:.0f} ₽, прибыль {fin['actual']['profit']:.0f} ₽
- Расходы на ИИ: сегодня ${b['today_usd']:.3f} из ${b['daily_limit_usd']}, за месяц ${b['month_usd']:.3f} из ${b['monthly_limit_usd']}

## 7. Запросы на подтверждение ({len(approvals)})
{lst(approvals, lambda a: f"- {a.title}")}

## 8. Самые важные задачи
{lst(due, lambda l: f"- {l.company.name}: {l.next_action or 'следующее действие не указано'}", "- Напоминаний на сегодня нет")}
"""
    data = {"opportunities": len(opps), "leads": len(leads), "missions_done": len(done), "missions_failed": len(failed),
            "findings": len(findings), "approvals_pending": len(approvals)}
    return md, data


def generate(db: Session, kind: str = "daily", background: bool = True) -> Document:
    now = datetime.now(timezone.utc)
    since = now - (timedelta(days=1) if kind == "daily" else timedelta(days=7))
    facts, data = _facts(db, since)
    title = ("Ежедневный отчёт " if kind == "daily" else "Еженедельный отчёт ") + now.strftime("%d.%m.%Y")
    try:
        extra = ("Это еженедельный отчёт: дополнительно оцени качество найденных клиентов, перспективность направлений "
                 "и предложи 2–3 эксперимента на следующую неделю. " if kind == "weekly" else "")
        res = gateway.call(db, agent_key="core", tier="standard", purpose=f"report.{kind}", background=background,
                           system="Ты — NEXUS CORE, бизнес-партнёр владельца. Пиши конкретно, по-русски, без воды.",
                           messages=[{"role": "user", "content": f"{extra}Вот факты за период:\n\n{facts}\n\n"
                                      "Напиши раздел «9. Рекомендации главного ИИ»: 3–5 конкретных действий на сегодня "
                                      "с объяснением. Опирайся только на факты выше."}], max_tokens=3000)
        recs = res.text
    except (LLMError, BudgetBlocked) as e:
        recs = f"_Рекомендации ИИ недоступны: {e}_"
    if not recs.lstrip().startswith("## 9"):
        recs = "## 9. Рекомендации главного ИИ\n" + recs
    doc = Document(kind=f"{kind}_report", title=title, content=f"# {title}\n\n{facts}\n{recs}", data=data,
                   period=now.strftime("%Y-%m-%d") if kind == "daily" else now.strftime("%G-W%V"))
    db.add(doc)
    db.flush()
    notify(db, title, f"Клиентов: {data['leads']}, идей: {data['opportunities']}, ждут подтверждения: {data['approvals_pending']}.",
           "info", f"/reports?id={doc.id}")
    db.commit()
    return doc
