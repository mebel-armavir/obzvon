import json

from app.agents import registry
from app.models import ChatMessage, Document, Mission
from app.services import missions
from tests.conftest import text, tool_call

SYNTH = {"potential": "Средний", "demand_evidence": "Есть запросы", "competitors": "3 студии", "startup_costs": "10 000 ₽",
         "revenue_sources": "Абонентка", "risks": "Конкуренция", "weaknesses": "Нет портфолио",
         "validation": "10 звонков", "plan": "Неделя 1…", "verdict": "Стоит проверить", "score": 62}


def test_council_independent_experts(db, provider):
    seen_prompts = []

    def expert(kw):
        seen_prompts.append(kw["messages"][-1]["content"])
        return text(f"Мнение {len(seen_prompts)}")

    p = provider([expert] * 6 + [text(json.dumps(SYNTH, ensure_ascii=False))])
    m = missions.create_mission(db, title="Сайты для шиномонтажей", description="Делать сайты шиномонтажам по подписке", kind="council")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "completed", m.error
    # каждый эксперт получил только идею — без мнений других экспертов
    assert all("Мнение" not in pr for pr in seen_prompts)
    assert {c["system"].split(".")[0] for c in p.calls[:6]} == {a.instructions.split(".")[0] for a in registry.COUNCIL}
    doc = db.query(Document).filter_by(kind="council_report").one()
    assert doc.data["score"] == 62 and "## 10. Общий вывод" in doc.content and "Мнение 6" in doc.content
    assert p.calls[-1]["json_schema"] is not None


def test_council_needs_three_opinions(db, provider):
    from app.ai.providers import LLMError

    def fail(kw):
        raise LLMError("сбой")

    provider([fail] * 4 + [text("a"), text("b")])
    m = missions.create_mission(db, title="Идея", description="Идея для проверки", kind="council")
    missions.run_mission(db, m.id)
    db.refresh(m)
    assert m.status == "failed" and "меньше 3" in m.error


def test_chat_with_core_creates_mission(auth, db, provider):
    p = provider([
        tool_call("create_mission", {"title": "Найди 20 компаний", "description": "которым нужны сайты", "kind": "client_hunt", "budget_usd": 100}),
        text("Создал миссию №1. Результаты появятся в разделе «Миссии»."),
    ])
    cid = auth.post("/api/conversations").json()["id"]
    r = auth.post(f"/api/conversations/{cid}/messages", json={"text": "Найди 20 компаний, которым нужен сайт"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert "миссию" in body["content"] and body["meta"]["created"]["missions"]
    m = db.query(Mission).one()
    assert m.origin == "chat" and float(m.budget_usd) <= 3.0  # бюджет из чата ограничен
    assert db.query(ChatMessage).count() == 2
    assert "Найди 20" in auth.get("/api/conversations").json()[0]["title"]


def test_chat_without_ai_returns_clear_error(auth):
    cid = auth.post("/api/conversations").json()["id"]
    r = auth.post(f"/api/conversations/{cid}/messages", json={"text": "Привет"})
    assert r.status_code == 503 and "ANTHROPIC_API_KEY" in r.json()["detail"]


def test_disallowed_tool_rejected(db, provider):
    from app.agents.runner import run_agent
    # аналитик рынка пытается отправить сообщение клиенту — инструмент ему не выдан
    provider([tool_call("draft_outreach", {"lead_id": 1, "text": "t", "reason": "r", "channel": "whatsapp_link"}), text("ok")])
    run = run_agent(db, "market", "задача")
    assert run.tool_calls[0]["error"] is True and "недоступен" in run.tool_calls[0]["result"]
