import json

from app.agents import runner
from app.ai.providers import LLMResult
from app.models import Approval, Document, Finding, Lead, Mission, ResearchSource, Task
from app.services import missions
from app.services import settings as st
from tests.conftest import text, tool_call

SRC = [{"title": "Яндекс Карты: Шиномонтаж Колесо", "url": "https://yandex.ru/maps/org/koleso/1", "page_age": "2026-11-01", "query": "шиномонтаж армавир"}]
PLAN = json.dumps({"analysis": "Нужно найти шиномонтажи без сайта", "steps": [
    {"agent": "hunter", "instruction": "Найди 1 шиномонтаж в Армавире без сайта"}]})
LEAD = {"name": "Колесо", "city": "Армавир", "category": "шиномонтаж", "address": "ул. Мира, 1", "website": "",
        "source_url": "https://yandex.ru/maps/org/koleso/1",
        "contacts": [{"kind": "phone", "value": "8 (918) 123-45-67", "source_url": "https://yandex.ru/maps/org/koleso/1"}],
        "needs": "Нет сайта", "offered_service": "Сайт", "estimated_value_rub": 9900, "score": 80, "score_reason": "Нет сайта"}


def _hunter_script():
    return [
        text(PLAN),
        tool_call("save_lead", LEAD, "tu_1", sources=SRC, web=2),
        lambda kw: tool_call("draft_outreach", {"lead_id": _lead_id(kw), "text": "Здравствуйте! Сделали демо сайта.",
                                                "reason": "Нет сайта", "channel": "whatsapp_link"}, "tu_2"),
        text("Найден 1 шиномонтаж, сообщение подготовлено."),
        text("## Итог\nНайден 1 клиент."),
    ]


def _lead_id(kw) -> int:
    last = kw["messages"][-1]["content"][0]["content"]
    return json.loads(last)["lead_id"]


def test_full_client_hunt_mission(db, provider):
    p = provider(_hunter_script())
    m = missions.create_mission(db, title="Найди шиномонтажи", description="Армавир", kind="client_hunt")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "awaiting_approval", m.error
    assert m.progress == 100 and m.agents == ["hunter"]
    lead = db.query(Lead).one()
    assert lead.company.contacts[0].value == "+79181234567"
    assert "mobile" in lead.tags and "source_unverified" not in lead.tags
    assert lead.stage == "awaiting_approval"
    appr = db.query(Approval).one()
    assert appr.status == "pending" and appr.mission_id == m.id  # ничего не отправлено
    assert db.query(ResearchSource).filter_by(mission_id=m.id).count() == 1
    assert db.query(Document).filter_by(kind="mission_report").count() == 1
    assert float(m.cost_usd) > 0
    assert db.query(Task).filter_by(status="done").count() == 1
    # Агенту передан только разрешённый набор инструментов и включён веб-поиск
    hunter_call = p.calls[1]
    assert hunter_call["allow_web"] is True
    assert {t["name"] for t in hunter_call["tools"]} == {"save_lead", "search_crm", "draft_outreach", "search_memory"}
    # Предупреждение о недоверенном содержимом есть в системном промпте
    assert "НЕДОВЕРЕННЫЕ ДАННЫЕ" in hunter_call["system"]


def test_mission_without_ai_fails_honestly(db):
    m = missions.create_mission(db, title="Тест", description="Без ключа")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "failed" and "ANTHROPIC_API_KEY" in m.error


def test_pause_interrupts_and_resume_continues(db, provider):
    plan = json.dumps({"analysis": "a", "steps": [{"agent": "market", "instruction": "1"}, {"agent": "trends", "instruction": "2"}]})

    def pause_now(kw):
        mm = db.query(Mission).one()
        mm.status = "paused"  # владелец нажал «Пауза» во время работы агента
        db.commit()
        return text("шаг 1 готов")

    provider([text(plan), pause_now])
    m = missions.create_mission(db, title="T", description="D")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "paused"
    assert [s.status for s in m.steps] == ["done", "pending"]
    # Продолжение: выполняется только оставшийся шаг, план не пересоздаётся
    missions.resume(db, m)
    provider([text("шаг 2 готов"), text("отчёт")])
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "completed" and [s.status for s in m.steps] == ["done", "done"]


def test_cancel(db):
    m = missions.create_mission(db, title="T", description="D")
    missions.cancel(db, m)
    assert m.status == "cancelled"
    missions.run_mission(db, m.id)  # отменённая миссия не запускается
    assert m.status == "cancelled"


def test_agent_iteration_limit(db, provider):
    from app.models import Agent
    a = db.query(Agent).filter_by(key="market").one()
    a.settings.max_iterations = 2
    db.commit()
    finding = {"topic": "t", "claim": "c", "source_title": "s", "source_url": "https://x.ru", "published": "неизвестно",
               "confidence": "low", "kind": "market"}
    provider([tool_call("save_finding", finding, "a"), tool_call("save_finding", finding | {"claim": "d"}, "b")])
    run = runner.run_agent(db, "market", "исследуй")
    assert run.iterations == 2 and run.stopped_reason == "max_iterations"
    f = db.query(Finding).first()
    assert f.verified_by_search is False and f.published is None


def test_budget_exhaustion_pauses_mission(db, provider):
    st.set_(db, "daily_budget_usd", 0.0001)
    provider([text(PLAN, inp=100000), text("x")])
    m = missions.create_mission(db, title="T", description="D")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "paused" and "Budget Guardian" in m.error


def test_pause_turn_continuation(db, provider):
    paused = LLMResult(text="", stop_reason="pause_turn", model="m", content=[{"type": "text", "text": ""}], input_tokens=10, output_tokens=10)
    provider([paused, text("готово")])
    run = runner.run_agent(db, "market", "исследуй")
    assert run.text == "готово" and run.iterations == 2


def test_mission_api(auth, provider):
    r = auth.post("/api/missions", json={"title": "Найди 20 компаний", "description": "которым нужен сайт", "kind": "client_hunt"})
    assert r.status_code == 200
    mid = r.json()["id"]
    assert r.json()["status_label"] == "Ожидает запуска"
    assert auth.post(f"/api/missions/{mid}/pause").json()["status"] == "paused"
    assert auth.post(f"/api/missions/{mid}/resume").json()["status"] == "pending"
    assert auth.post(f"/api/missions/{mid}/cancel").json()["status"] == "cancelled"
    assert auth.post(f"/api/missions/{mid}/cancel").status_code == 400
    d = auth.get(f"/api/missions/{mid}").json()
    assert "results" in d and d["steps"] == []
