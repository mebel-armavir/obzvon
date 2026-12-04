from datetime import datetime, timezone
from types import SimpleNamespace as NS

from app import worker
from app.ai.providers import AnthropicProvider
from app.models import Automation, Document, Job, Mission, Notification
from app.services import crm, scheduler
from app.services import settings as st
from tests.conftest import text

MORNING = datetime(2026, 12, 7, 7, 0, tzinfo=timezone.utc)  # 10:00 по Москве, понедельник


def _no_backup(actions: list[str]) -> list[str]:
    """Ежедневная резервная копия проверяется отдельно (test_local.py)."""
    return [a for a in actions if not a.startswith("backup:")]


def test_daily_and_weekly_reports_enqueued_once(db):
    assert set(_no_backup(scheduler.tick(db, MORNING))) == {"daily_report", "weekly_report"}
    assert scheduler.tick(db, MORNING) == []
    assert db.query(Job).count() == 2
    assert db.query(Automation).filter_by(key="daily_report").one().run_count == 1


def test_no_reports_before_time(db):
    early = datetime(2026, 12, 7, 3, 0, tzinfo=timezone.utc)  # 06:00 по Москве
    assert _no_backup(scheduler.tick(db, early)) == []


def test_autonomy_disabled_by_default_and_limited(db):
    assert "autonomous_cycle" not in scheduler.tick(db, MORNING)
    st.set_(db, "autonomy_enabled", True)
    assert "autonomous_cycle" in scheduler.tick(db, MORNING)
    assert "autonomous_cycle" not in scheduler.tick(db, MORNING)  # не чаще одного раза за период
    job = db.query(Job).filter_by(kind="autonomous_cycle").one()
    ids = scheduler.autonomous_cycle(db, job.payload["slot"])
    assert len(ids) == 2 and all(db.get(Mission, i).origin == "schedule" for i in ids)
    # пока автономные миссии не завершены — новые не создаются, даже в следующем периоде
    later = datetime(2026, 12, 9, 7, 0, tzinfo=timezone.utc)
    assert "autonomous_cycle" not in scheduler.tick(db, later)


def test_emergency_stop_blocks_scheduler_and_worker(db):
    st.set_(db, "emergency_stop", True)
    assert _no_backup(scheduler.tick(db, MORNING)) == []  # копия делается и при остановке: в ней нет ИИ
    db.add(Job(kind="daily_report"))
    db.commit()
    assert worker.run_once(db) is False


def test_worker_generates_report_without_ai(db):
    db.add(Job(kind="daily_report"))
    db.commit()
    assert worker.run_once(db) is True
    doc = db.query(Document).filter_by(kind="daily_report").one()
    assert "## 1. Новые бизнес-возможности" in doc.content and "Рекомендации ИИ недоступны" in doc.content
    assert db.query(Job).one().status == "done"


def test_worker_report_with_ai(db, provider):
    provider([text("## 9. Рекомендации главного ИИ\n1. Позвонить клиентам.")])
    db.add(Job(kind="daily_report"))
    db.commit()
    worker.run_once(db)
    assert "Позвонить клиентам" in db.query(Document).one().content


def test_worker_retries_then_fails(db):
    db.add(Job(kind="unknown_kind", max_attempts=2))
    db.commit()
    worker.run_once(db)
    j = db.query(Job).one()
    assert j.status == "queued" and j.attempts == 1
    j.run_after = datetime(2000, 1, 1, tzinfo=timezone.utc)
    db.commit()
    worker.run_once(db)
    assert db.query(Job).one().status == "failed"
    assert db.query(Notification).filter_by(level="error").count() == 1


def test_crm_reminders(db):
    lead, _ = crm.upsert_lead(db, name="Клиент", city="X")
    lead.next_action, lead.next_action_at = "Позвонить", datetime(2026, 12, 1, tzinfo=timezone.utc)
    db.commit()
    assert "reminder:%d" % lead.id in scheduler.tick(db, MORNING)
    assert "reminder:%d" % lead.id not in scheduler.tick(db, MORNING)


def test_anthropic_response_parsing():
    resp = NS(stop_reason="end_turn", model="claude-opus-5-5",
              usage=NS(input_tokens=100, output_tokens=50, cache_read_input_tokens=10, cache_creation_input_tokens=0,
                       server_tool_use=NS(web_search_requests=2)),
              content=[NS(type="server_tool_use", input={"query": "шиномонтаж армавир"}),
                       NS(type="web_search_tool_result", content=[NS(title="2ГИС", url="https://2gis.ru/a", page_age="2026-10-01")]),
                       NS(type="web_search_tool_result", content=NS(error_code="max_uses_exceeded")),
                       NS(type="text", text="Нашёл"),
                       NS(type="tool_use", id="t1", name="save_lead", input={"name": "X"})])
    r = AnthropicProvider._parse(resp)
    assert r.text == "Нашёл" and r.web_searches == 2 and r.cache_read_tokens == 10
    assert r.sources == [{"title": "2ГИС", "url": "https://2gis.ru/a", "page_age": "2026-10-01", "query": "шиномонтаж армавир"}]
    assert r.tool_uses[0].name == "save_lead"
