"""Прямой HTTP-провайдер Claude (версия для iPad): формат запроса, разбор ответа, ошибки, повторы.
Настоящий API здесь не вызывается — ответы подставляет httpx.MockTransport."""
import json

import httpx
import pytest

from app.ai.providers import LLMError, RawAnthropicProvider

RESP = {
    "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5", "stop_reason": "tool_use",
    "content": [
        {"type": "server_tool_use", "id": "s1", "name": "web_search", "input": {"query": "шиномонтаж Армавир"}},
        {"type": "web_search_tool_result", "tool_use_id": "s1",
         "content": [{"type": "web_search_result", "title": "Каталог", "url": "https://example.org/a", "page_age": "2026-11-01"}]},
        {"type": "text", "text": "Нашёл."},
        {"type": "tool_use", "id": "t1", "name": "save_lead", "input": {"name": "Колесо"}},
    ],
    "usage": {"input_tokens": 100, "output_tokens": 20, "cache_read_input_tokens": 5,
              "server_tool_use": {"web_search_requests": 1}},
}


def make(handler):
    return RawAnthropicProvider("sk-test", client=httpx.Client(transport=httpx.MockTransport(handler)), retries=2)


def call(p, **kw):
    return p.complete(model="claude-opus-5-5", system="sys", messages=[{"role": "user", "content": "hi"}],
                      tools=[{"name": "save_lead", "description": "d", "input_schema": {"type": "object"}}],
                      max_tokens=100, effort="low", allow_web=True, **kw)


def test_request_and_parse():
    seen = {}

    def h(req: httpx.Request):
        seen["headers"] = req.headers
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json=RESP)

    r = call(make(h))
    assert seen["headers"]["x-api-key"] == "sk-test"
    assert seen["headers"]["anthropic-dangerous-direct-browser-access"] == "true"
    assert seen["headers"]["anthropic-beta"] == "server-side-fallback-2026-07-01"
    b = seen["body"]
    assert b["fallbacks"] == "default" and b["output_config"] == {"effort": "low"}
    assert [t["name"] for t in b["tools"]][:2] == ["web_search", "web_fetch"]
    assert r.text == "Нашёл." and r.tool_uses[0].input == {"name": "Колесо"}
    assert r.sources == [{"title": "Каталог", "url": "https://example.org/a", "page_age": "2026-11-01", "query": "шиномонтаж Армавир"}]
    assert r.input_tokens == 100 and r.cache_read_tokens == 5 and r.web_searches == 1
    assert r.content == RESP["content"]  # блоки остаются JSON для продолжения диалога
    json.dumps(r.content)


def test_retries_then_success(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    n = {"i": 0}

    def h(req):
        n["i"] += 1
        return httpx.Response(529, json={"error": {"message": "overloaded"}}) if n["i"] < 3 else httpx.Response(200, json=RESP)

    assert call(make(h)).text == "Нашёл." and n["i"] == 3


def test_auth_error_not_retried(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    n = {"i": 0}

    def h(req):
        n["i"] += 1
        return httpx.Response(401, json={"error": {"message": "invalid x-api-key"}})

    with pytest.raises(LLMError, match="недействителен"):
        call(make(h))
    assert n["i"] == 1
