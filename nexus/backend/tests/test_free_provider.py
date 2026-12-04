"""Бесплатные нейросети (формат OpenAI): запрос, инструменты, ответ, ошибки, выбор в настройках.
Настоящие сервисы не вызываются — ответы подставляет httpx.MockTransport."""
import json

import httpx
import pytest

from app.ai.providers import FREE_PRESETS, LLMError, OpenAICompatProvider


def make(handler, preset="groq", **kw):
    return OpenAICompatProvider(preset, "key-test", client=httpx.Client(transport=httpx.MockTransport(handler)), retries=1, **kw)


TOOLS = [{"name": "save_lead", "description": "d", "strict": True,
          "input_schema": {"type": "object", "additionalProperties": False, "properties": {"name": {"type": "string"}}}}]


def test_request_translation_and_tool_call(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    seen = {}

    def h(req: httpx.Request):
        seen["auth"] = req.headers["authorization"]
        seen["url"] = str(req.url)
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json={"model": "m", "choices": [{"finish_reason": "tool_calls", "message": {
            "content": "Сохраняю", "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "save_lead", "arguments": "{\"name\": \"Колесо\"}"}}]}}],
            "usage": {"prompt_tokens": 50, "completion_tokens": 7}})

    p = make(h)
    history = [
        {"role": "user", "content": "привет"},
        {"role": "assistant", "content": [{"type": "text", "text": "ок"}, {"type": "tool_use", "id": "x1", "name": "save_lead", "input": {"name": "А"}}]},
        {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "x1", "content": "saved", "is_error": False}]},
    ]
    r = p.complete(model="claude-sonnet-5-5", system="sys", messages=history, tools=TOOLS, max_tokens=16000,
                   effort="low", allow_web=True)
    b = seen["body"]
    assert seen["auth"] == "Bearer key-test" and seen["url"] == FREE_PRESETS["groq"]["url"]
    assert b["model"] == FREE_PRESETS["groq"]["model"] and b["max_tokens"] == 8000
    assert "нет доступа к интернету" in b["messages"][0]["content"].lower() or "НЕТ доступа" in b["messages"][0]["content"]
    assert [m["role"] for m in b["messages"]] == ["system", "user", "assistant", "tool"]
    assert b["messages"][2]["tool_calls"][0]["function"]["name"] == "save_lead"
    assert b["messages"][3]["tool_call_id"] == "x1"
    assert "additionalProperties" not in json.dumps(b["tools"]) and "strict" not in json.dumps(b["tools"])
    assert r.stop_reason == "tool_use" and r.tool_uses[0].input == {"name": "Колесо"} and r.tool_uses[0].id == "c1"
    assert r.content[-1] == {"type": "tool_use", "id": "c1", "name": "save_lead", "input": {"name": "Колесо"}}
    assert (r.input_tokens, r.output_tokens) == (50, 7)


def test_plain_text_and_json_schema():
    seen = {}

    def h(req):
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": "{\"a\": 1}"}}], "usage": {}})

    r = make(h, "gemini").complete(model="x", system="s", messages=[{"role": "user", "content": "q"}], tools=None,
                                   max_tokens=100, effort="low", json_schema={"type": "object"})
    assert r.text == "{\"a\": 1}" and r.stop_reason == "end_turn"
    assert "JSON" in seen["body"]["messages"][0]["content"] and "tools" not in seen["body"]


def test_errors(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)

    def err(code, msg):
        return lambda req: httpx.Response(code, json={"error": {"message": msg}})

    kw = dict(model="x", system="s", messages=[{"role": "user", "content": "q"}], tools=None, max_tokens=10, effort="low")
    with pytest.raises(LLMError, match="недействителен"):
        make(err(401, "bad key")).complete(**kw)
    with pytest.raises(LLMError, match="регионе"):
        make(err(403, "User location is not supported"), "gemini").complete(**kw)
    with pytest.raises(LLMError, match="лимит") as e:
        make(err(429, "rate")).complete(**kw)
    assert e.value.retryable
    with pytest.raises(LLMError, match="не найдена"):
        make(err(404, "no model")).complete(**kw)


def test_gateway_selects_free_provider(db):
    from app.ai import gateway
    from app.config import get_settings
    from app.services import settings as st

    if True:
        st.set_(db, "provider", "groq")
        assert gateway.provider_ready(db) is False
        with pytest.raises(gateway.ProviderNotConfigured):
            gateway.get_provider(db)
        import os
        os.environ["GROQ_API_KEY"] = "k"
        get_settings.cache_clear()
        try:
            assert gateway.provider_ready(db) is True
            assert isinstance(gateway.get_provider(db), OpenAICompatProvider)
            assert gateway.model_for(db, "power") == FREE_PRESETS["groq"]["model"]
            st.set_(db, "free_model", "my-model")
            assert gateway.model_for(db, "economy") == "my-model"
        finally:
            os.environ.pop("GROQ_API_KEY", None)
            get_settings.cache_clear()
            st.set_(db, "provider", "anthropic")
            st.set_(db, "free_model", "")
            db.commit()


def test_settings_and_agent_loop_on_free_model(auth, db, monkeypatch):
    """Выбор бесплатного сервиса в настройках + цикл агента: инструмент вызывается, расход = $0."""
    import os

    from app.agents import runner
    from app.ai import gateway
    from app.config import get_settings
    from app.models import ApiUsage

    r = auth.patch("/api/settings", json={"provider": "groq", "free_model": ""})
    assert r.status_code == 200 and r.json()["settings"]["provider"] == "groq"
    assert auth.patch("/api/settings", json={"provider": "nonsense"}).status_code == 400
    assert auth.get("/api/dashboard").json()["ai"]["ready"] is False
    os.environ["GROQ_API_KEY"] = "k"
    get_settings.cache_clear()
    calls = []

    def handler(req):
        body = json.loads(req.content)
        calls.append(body)
        if len(calls) == 1:
            return httpx.Response(200, json={"choices": [{"finish_reason": "tool_calls", "message": {"content": None, "tool_calls": [
                {"id": "c1", "type": "function", "function": {"name": "add_memory", "arguments": json.dumps(
                    {"kind": "preference", "title": "Звонки", "content": "Денис любит звонки", "source": "тест"})}}]}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 5}})
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": "Запомнил."}}],
                                         "usage": {"prompt_tokens": 12, "completion_tokens": 3}})

    real = OpenAICompatProvider
    monkeypatch.setattr(gateway, "OpenAICompatProvider", lambda preset, key, model=None: real(
        preset, key, model, client=httpx.Client(transport=httpx.MockTransport(handler)), retries=0))
    try:
        run = runner.run_agent(db, "core", "Запомни: Денис любит звонки") if hasattr(runner, "run_agent") else None
    finally:
        os.environ.pop("GROQ_API_KEY", None)
        get_settings.cache_clear()
    assert run is not None and run.text == "Запомнил." and len(calls) == 2
    assert calls[1]["messages"][-1]["role"] == "tool"
    rows = db.query(ApiUsage).filter_by(provider="groq").all()
    assert rows and all(float(x.cost_usd) == 0 for x in rows)
    from app.models import Memory
    assert db.query(Memory).filter_by(title="Звонки").count() == 1  # агент на бесплатной модели реально записал в память
