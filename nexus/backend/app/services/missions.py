"""Автономные миссии: создание, управление (пауза/продолжение/отмена) и выполнение командой агентов.

Ход миссии: NEXUS CORE анализирует задачу и составляет план (JSON) → шаги выполняют агенты по очереди,
каждый получает итоги предыдущих шагов → CORE проверяет результаты и пишет отчёт → документ + уведомление.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from ..agents import registry
from ..agents.runner import MissionInterrupted, run_agent
from ..ai import gateway
from ..ai.providers import LLMError, parse_json
from ..models import Approval, Document, Job, Mission, MissionStep, Task, TaskResult
from . import budget
from . import settings as st
from .audit import audit, notify

log = logging.getLogger("nexus.missions")

KIND_LABELS = {"general": "Общая", "client_hunt": "Поиск клиентов", "opportunity_scan": "Поиск возможностей",
               "research": "Исследование", "council": "Бизнес-совет", "site": "Создание сайта"}
STATUS_LABELS = {"pending": "Ожидает запуска", "running": "Выполняется", "paused": "Приостановлена",
                 "awaiting_approval": "Ожидает подтверждения", "completed": "Завершена", "failed": "Ошибка",
                 "cancelled": "Отменена"}
KIND_HINTS = {
    "client_hunt": "Основной исполнитель — hunter (поиск и сохранение компаний, черновики сообщений). "
                   "Можно добавить sales для персональных предложений лучшим клиентам.",
    "opportunity_scan": "Основные исполнители — partner и trends; market — для проверки спроса.",
    "research": "Основные исполнители — market, competitors, trends.",
    "site": "Основной исполнитель — sitebuilder; sales — для текстов.",
}
MAX_STEPS = 6


def create_mission(db: Session, *, title: str, description: str, kind: str = "general", budget_usd: float | None = None,
                   origin: str = "owner", project_id: int | None = None, start: bool = True) -> Mission:
    if kind not in KIND_LABELS:
        raise ValueError("Неизвестный тип миссии")
    b = budget_usd if budget_usd is not None else float(st.get(db, "default_mission_budget_usd"))
    m = Mission(title=title[:300], description=description, kind=kind, budget_usd=Decimal(str(round(b, 4))),
                origin=origin, project_id=project_id, status="pending")
    db.add(m)
    db.flush()
    audit(db, origin, "mission.created", "mission", m.id, {"title": title, "kind": kind})
    if start:
        enqueue(db, "run_mission", {"mission_id": m.id})
    db.commit()
    return m


def enqueue(db: Session, kind: str, payload: dict, dedupe_key: str | None = None) -> Job | None:
    if dedupe_key and db.query(Job).filter_by(dedupe_key=dedupe_key).first():
        return None
    j = Job(kind=kind, payload=payload, dedupe_key=dedupe_key)
    db.add(j)
    db.flush()
    return j


def pause(db: Session, m: Mission) -> None:
    if m.status not in {"pending", "running"}:
        raise ValueError("Приостановить можно только ожидающую или выполняющуюся миссию")
    m.status = "paused"
    audit(db, "owner", "mission.paused", "mission", m.id)
    db.commit()


def resume(db: Session, m: Mission) -> None:
    if m.status not in {"paused", "failed"}:
        raise ValueError("Продолжить можно только приостановленную или завершившуюся ошибкой миссию")
    m.status, m.error = "pending", None
    enqueue(db, "run_mission", {"mission_id": m.id})
    audit(db, "owner", "mission.resumed", "mission", m.id)
    db.commit()


def cancel(db: Session, m: Mission) -> None:
    if m.status in {"completed", "cancelled"}:
        raise ValueError("Миссия уже завершена")
    m.status, m.finished_at = "cancelled", datetime.now(timezone.utc)
    for j in db.query(Job).filter(Job.kind == "run_mission", Job.status == "queued").all():
        if j.payload.get("mission_id") == m.id:
            j.status = "cancelled"
    audit(db, "owner", "mission.cancelled", "mission", m.id)
    db.commit()


# ───────────────────────────── Выполнение ─────────────────────────────

PLAN_SCHEMA = {
    "type": "object",
    "properties": {
        "analysis": {"type": "string"},
        "steps": {"type": "array", "items": {
            "type": "object",
            "properties": {"agent": {"type": "string", "enum": registry.TEAM_KEYS}, "instruction": {"type": "string"}},
            "required": ["agent", "instruction"], "additionalProperties": False}},
    },
    "required": ["analysis", "steps"], "additionalProperties": False,
}


def _plan(db: Session, m: Mission) -> None:
    agents_desc = "\n".join(f"- {a.key}: {a.name} — {a.role}" for a in registry.AGENTS if a.key != "core")
    prompt = f"""Миссия: {m.title}
Описание: {m.description}
Тип: {KIND_LABELS[m.kind]}. {KIND_HINTS.get(m.kind, '')}
Бюджет миссии: ${m.budget_usd}.

Доступные агенты:
{agents_desc}

Разбей миссию на 1–{MAX_STEPS} последовательных шагов. Для каждого шага выбери одного агента и напиши ему конкретное
поручение (что найти/сделать, сколько, в каких городах/нишах, что сохранить). Не добавляй лишних шагов — бюджет ограничен.
В analysis кратко: как понял задачу и какие есть риски/ограничения."""
    res = gateway.call(db, agent_key="core", tier="standard", system="Ты — NEXUS CORE, планировщик миссий команды ИИ-агентов. Отвечай JSON.",
                       messages=[{"role": "user", "content": prompt}], mission=m, purpose="mission.plan",
                       json_schema=PLAN_SCHEMA, max_tokens=4000, background=m.origin == "schedule")
    plan = parse_json(res.text)
    steps = plan["steps"][:MAX_STEPS]
    if not steps:
        raise LLMError("Планировщик не предложил ни одного шага")
    m.plan = {"analysis": plan["analysis"]}
    for i, s in enumerate(steps):
        m.steps.append(MissionStep(position=i, agent_key=s["agent"], instruction=s["instruction"]))
    m.agents = sorted({s["agent"] for s in steps})
    db.commit()


def run_mission(db: Session, mission_id: int) -> None:
    m = db.get(Mission, mission_id)
    if m is None or m.status in {"completed", "cancelled", "paused"}:
        return
    m.status, m.started_at = "running", m.started_at or datetime.now(timezone.utc)
    db.commit()
    background = m.origin == "schedule"
    try:
        if m.kind == "council":
            _run_council(db, m, background)
        else:
            if not m.steps:
                _plan(db, m)
            _run_steps(db, m, background)
            _finish(db, m, background)
    except MissionInterrupted as e:
        db.refresh(m)
        if m.status == "running":  # экстренная остановка
            m.status, m.error = "paused", f"Остановлено: {e}"
        db.commit()
    except budget.BudgetBlocked as e:
        m.status, m.error = "paused", f"Budget Guardian: {e}"
        notify(db, f"Миссия «{m.title}» приостановлена", str(e), "warning", f"/missions?id={m.id}")
        db.commit()
    except LLMError as e:
        m.status, m.error, m.finished_at = "failed", str(e), datetime.now(timezone.utc)
        notify(db, f"Миссия «{m.title}» завершилась ошибкой", str(e), "error", f"/missions?id={m.id}")
        db.commit()


def _run_steps(db: Session, m: Mission, background: bool) -> None:
    total = len(m.steps)
    for step in m.steps:
        if step.status in {"done", "skipped"}:
            continue
        previous = "\n\n".join(f"Шаг {s.position + 1} ({registry.get(s.agent_key).name}): {(s.output or '')[:1500]}"
                               for s in m.steps if s.status == "done")
        instruction = f"""Миссия: {m.title}
{m.description}

Твоё поручение (шаг {step.position + 1} из {total}): {step.instruction}
""" + (f"\nИтоги предыдущих шагов:\n{previous}" if previous else "")
        step.status = "running"
        task = Task(agent_key=step.agent_key, mission_id=m.id, step_id=step.id, instruction=step.instruction,
                    status="running", started_at=datetime.now(timezone.utc))
        db.add(task)
        db.commit()
        cost_before = Decimal(str(m.cost_usd or 0))
        try:
            run = run_agent(db, step.agent_key, instruction, mission=m, background=background, purpose=f"mission.step.{step.position}")
        except LLMError as e:
            step.status, step.error, task.status, task.error = "failed", str(e), "failed", str(e)
            step.cost_usd = Decimal(str(m.cost_usd or 0)) - cost_before
            task.finished_at = datetime.now(timezone.utc)
            db.commit()
            continue
        except (MissionInterrupted, budget.BudgetBlocked):
            step.status, task.status = "pending", "cancelled"
            step.cost_usd = Decimal(str(m.cost_usd or 0)) - cost_before
            db.commit()
            raise
        step.status, step.output = "done", run.text
        step.cost_usd = Decimal(str(m.cost_usd or 0)) - cost_before
        task.status, task.finished_at = "done", datetime.now(timezone.utc)
        db.add(TaskResult(task_id=task.id, content=run.text, data={"created": run.created, "sources": run.sources[:50],
                                                                   "stopped": run.stopped_reason},
                          tool_calls=run.tool_calls))
        m.progress = int(90 * sum(s.status in {"done", "failed"} for s in m.steps) / total)
        db.commit()
    if all(s.status == "failed" for s in m.steps):
        raise LLMError("Все шаги миссии завершились ошибкой: " + "; ".join(s.error or "" for s in m.steps)[:500])


def _finish(db: Session, m: Mission, background: bool) -> None:
    outputs = "\n\n".join(f"### Шаг {s.position + 1}. {registry.get(s.agent_key).name}\nПоручение: {s.instruction}\n"
                          f"Статус: {s.status}{' — ' + s.error if s.error else ''}\nРезультат: {(s.output or '')[:3000]}"
                          for s in m.steps)
    res = gateway.call(db, agent_key="core", tier="standard", mission=m, purpose="mission.report", background=background,
                       system="Ты — NEXUS CORE. Проверяешь работу агентов и пишешь честный итоговый отчёт для владельца.",
                       messages=[{"role": "user", "content": f"""Миссия: {m.title}
{m.description}

Результаты агентов:
{outputs}

Напиши отчёт (markdown): 1) Итог в 2–3 предложениях; 2) Что найдено/сделано (цифры); 3) Что не удалось и почему;
4) Сомнительные места, которые нужно проверить вручную; 5) Рекомендуемые следующие действия.
Не приукрашивай: если результат слабый — так и скажи."""}], max_tokens=6000)
    m.result_summary = res.text
    db.add(Document(kind="mission_report", title=f"Отчёт: {m.title}", content=res.text, mission_id=m.id))
    pending = db.query(Approval).filter_by(mission_id=m.id, status="pending").count()
    m.status = "awaiting_approval" if pending else "completed"
    m.progress, m.finished_at = 100, datetime.now(timezone.utc)
    notify(db, f"Миссия «{m.title}» {'ждёт подтверждений' if pending else 'завершена'}",
           f"Стоимость: ${float(m.cost_usd):.3f}." + (f" Запросов на подтверждение: {pending}." if pending else ""),
           "info", f"/missions?id={m.id}")
    audit(db, "worker", "mission.finished", "mission", m.id, {"status": m.status, "cost": float(m.cost_usd)})
    db.commit()


# ───────────────────────────── Бизнес-совет ─────────────────────────────

COUNCIL_SCHEMA = {
    "type": "object",
    "properties": {k: {"type": "string"} for k in (
        "potential", "demand_evidence", "competitors", "startup_costs", "revenue_sources", "risks", "weaknesses",
        "validation", "plan", "verdict")} | {"score": {"type": "integer", "description": "0-100"}},
    "required": ["potential", "demand_evidence", "competitors", "startup_costs", "revenue_sources", "risks",
                 "weaknesses", "validation", "plan", "verdict", "score"],
    "additionalProperties": False,
}
COUNCIL_SECTIONS = [("potential", "Потенциал идеи"), ("demand_evidence", "Подтверждения спроса"),
                    ("competitors", "Конкуренты"), ("startup_costs", "Стартовые затраты"),
                    ("revenue_sources", "Источники дохода"), ("risks", "Риски"), ("weaknesses", "Слабые стороны"),
                    ("validation", "Способы проверки"), ("plan", "План реализации"), ("verdict", "Общий вывод")]


def _run_council(db: Session, m: Mission, background: bool) -> None:
    """Каждый эксперт работает НЕЗАВИСИМО (не видит мнения других), затем CORE сводит отчёт."""
    if not m.steps:
        for i, a in enumerate(registry.COUNCIL):
            m.steps.append(MissionStep(position=i, agent_key=a.key, instruction=f"Проанализируй идею как {a.name}."))
        m.agents = [a.key for a in registry.COUNCIL]
        m.plan = {"analysis": "Независимый анализ шестью экспертами и сводный отчёт."}
        db.commit()
    for step in m.steps:
        if step.status in {"done", "skipped"}:
            continue
        step.status = "running"
        db.commit()
        cost_before = Decimal(str(m.cost_usd or 0))
        try:
            run = run_agent(db, step.agent_key, f"Идея для анализа:\n{m.description}\n\nДай свой независимый анализ "
                            "(до 400 слов), с цифрами и ссылками, где это возможно.", mission=m, background=background,
                            purpose="council")
            step.status, step.output = "done", run.text
        except LLMError as e:
            step.status, step.error = "failed", str(e)
        step.cost_usd = Decimal(str(m.cost_usd or 0)) - cost_before
        m.progress = int(85 * sum(s.status in {"done", "failed"} for s in m.steps) / len(m.steps))
        db.commit()
    done = [s for s in m.steps if s.status == "done"]
    if len(done) < 3:
        raise LLMError("Совет не собрал достаточно независимых мнений (меньше 3 экспертов).")
    opinions = "\n\n".join(f"## {registry.get(s.agent_key).name}\n{s.output}" for s in done)
    res = gateway.call(db, agent_key="core", tier="power", mission=m, purpose="council.synthesis", background=background,
                       system="Ты — NEXUS CORE. Сводишь независимые мнения экспертов в честный отчёт. Не сглаживай разногласия.",
                       messages=[{"role": "user", "content": f"Идея: {m.description}\n\nМнения экспертов:\n{opinions}\n\n"
                                  "Составь сводный отчёт по разделам. Где эксперты расходятся — укажи это. "
                                  "score — итоговая оценка идеи 0–100."}],
                       json_schema=COUNCIL_SCHEMA, max_tokens=8000)
    data = parse_json(res.text)
    md = f"# Бизнес-совет: {m.title}\n\nИтоговая оценка: **{data['score']}/100**\n\n" + "\n\n".join(
        f"## {i + 1}. {label}\n{data[k]}" for i, (k, label) in enumerate(COUNCIL_SECTIONS))
    md += "\n\n---\n# Независимые мнения экспертов\n\n" + opinions
    db.add(Document(kind="council_report", title=f"Бизнес-совет: {m.title}", content=md, data=data, mission_id=m.id))
    m.result_summary = f"Оценка {data['score']}/100. {data['verdict']}"
    m.status, m.progress, m.finished_at = "completed", 100, datetime.now(timezone.utc)
    notify(db, f"Бизнес-совет завершил анализ «{m.title}»", m.result_summary[:300], "info", f"/missions?id={m.id}")
    db.commit()


def mission_dict(m: Mission, full: bool = False) -> dict:
    d = {"id": m.id, "title": m.title, "description": m.description, "kind": m.kind, "kind_label": KIND_LABELS[m.kind],
         "status": m.status, "status_label": STATUS_LABELS[m.status], "progress": m.progress, "agents": m.agents or [],
         "agent_names": [registry.get(a).name for a in (m.agents or []) if a in registry.ALL],
         "cost_usd": float(m.cost_usd or 0), "budget_usd": float(m.budget_usd), "error": m.error, "origin": m.origin,
         "created_at": m.created_at.isoformat(), "started_at": m.started_at.isoformat() if m.started_at else None,
         "finished_at": m.finished_at.isoformat() if m.finished_at else None, "result_summary": m.result_summary}
    if full:
        d["plan"] = m.plan
        d["steps"] = [{"id": s.id, "position": s.position, "agent_key": s.agent_key,
                       "agent_name": registry.get(s.agent_key).name, "instruction": s.instruction, "status": s.status,
                       "output": s.output, "error": s.error, "cost_usd": float(s.cost_usd or 0)} for s in m.steps]
    return d
