"""Провайдеры ИИ. Единый интерфейс: complete(...) -> LLMResult.

Anthropic (Claude) — основной: поддерживает инструменты, веб-поиск с источниками и структурированный JSON.
Ollama — локальная бесплатная модель: только текст/JSON, без инструментов и веб-поиска.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx


class LLMError(Exception):
    """Ошибка ИИ-провайдера с понятным текстом для владельца."""

    def __init__(self, message: str, retryable: bool = False):
        super().__init__(message)
        self.retryable = retryable


class ProviderNotConfigured(LLMError):
    pass


@dataclass
class ToolUse:
    id: str
    name: str
    input: dict


@dataclass
class LLMResult:
    text: str
    stop_reason: str
    model: str
    content: list[Any]                     # блоки ответа в формате провайдера (для продолжения диалога)
    tool_uses: list[ToolUse] = field(default_factory=list)
    sources: list[dict] = field(default_factory=list)   # [{title, url, page_age, query}]
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0
    cache_write_tokens: int = 0
    web_searches: int = 0
    refusal: bool = False


class Provider(Protocol):
    name: str

    def complete(self, *, model: str, system: str, messages: list[dict], tools: list[dict] | None,
                 max_tokens: int, effort: str, json_schema: dict | None = None,
                 allow_web: bool = False) -> LLMResult: ...


# ───────────────────────────── Anthropic ─────────────────────────────

FALLBACK_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2"}
NEW_WEB_TOOL_MODELS = ("claude-opus", "claude-sonnet", "claude-fable", "claude-mythos")


def web_tools_for(model: str, max_uses: int = 5) -> list[dict]:
    """Серверные инструменты Anthropic: поиск в интернете и чтение страниц (ссылки только из найденного)."""
    if model.startswith(NEW_WEB_TOOL_MODELS):
        return [
            {"type": "web_search_20260209", "name": "web_search", "max_uses": max_uses},
            {"type": "web_fetch_20260209", "name": "web_fetch", "max_uses": max_uses, "max_content_tokens": 20000},
        ]
    return [{"type": "web_search_20250305", "name": "web_search", "max_uses": max_uses}]


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, api_key: str):
        import anthropic

        self._anthropic = anthropic
        self.client = anthropic.Anthropic(api_key=api_key, max_retries=3, timeout=300.0)

    def complete(self, *, model, system, messages, tools, max_tokens, effort, json_schema=None, allow_web=False):
        a = self._anthropic
        all_tools = list(tools or [])
        if allow_web:
            all_tools = web_tools_for(model) + all_tools
        kwargs: dict[str, Any] = {
            "model": model,
            "max_tokens": max_tokens,
            "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            "messages": messages,
        }
        output_config: dict[str, Any] = {"effort": effort}
        if json_schema:
            output_config["format"] = {"type": "json_schema", "schema": json_schema}
        kwargs["output_config"] = output_config
        if all_tools:
            kwargs["tools"] = all_tools
        try:
            if model in FALLBACK_MODELS:
                # Серверный резерв: при отказе классификатора запрос автоматически повторяется на подходящей модели.
                resp = self.client.beta.messages.create(
                    betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
            else:
                resp = self.client.messages.create(**kwargs)
        except a.AuthenticationError as e:
            raise LLMError("Ключ Anthropic API недействителен. Проверьте ANTHROPIC_API_KEY.") from e
        except a.PermissionDeniedError as e:
            raise LLMError(f"Нет доступа к модели {model}: {e.message}") from e
        except a.NotFoundError as e:
            raise LLMError(f"Модель {model} не найдена. Проверьте настройки моделей.") from e
        except a.BadRequestError as e:
            raise LLMError(f"Некорректный запрос к ИИ: {e.message}") from e
        except a.RateLimitError as e:
            raise LLMError("Превышен лимит запросов Anthropic (после повторов). Попробуйте позже.", retryable=True) from e
        except a.APIStatusError as e:
            raise LLMError(f"Ошибка сервера Anthropic ({e.status_code}).", retryable=e.status_code >= 500) from e
        except a.APIConnectionError as e:
            raise LLMError("Нет связи с Anthropic API. Проверьте интернет.", retryable=True) from e
        return self._parse(resp)

    @staticmethod
    def _parse(resp) -> LLMResult:
        texts, tool_uses, sources = [], [], []
        last_query = None
        for b in resp.content:
            t = getattr(b, "type", "")
            if t == "text":
                texts.append(b.text)
            elif t == "tool_use":
                tool_uses.append(ToolUse(id=b.id, name=b.name, input=dict(b.input or {})))
            elif t == "server_tool_use":
                inp = getattr(b, "input", None) or {}
                last_query = inp.get("query") or inp.get("url")
            elif t == "web_search_tool_result":
                content = getattr(b, "content", None)
                if isinstance(content, list):  # список = успех, объект = ошибка
                    for r in content:
                        sources.append({"title": getattr(r, "title", "") or "", "url": r.url,
                                        "page_age": getattr(r, "page_age", None), "query": last_query})
            elif t == "web_fetch_tool_result":
                c = getattr(b, "content", None)
                url = getattr(c, "url", None)
                if url:
                    doc = getattr(c, "content", None)
                    sources.append({"title": getattr(doc, "title", "") or url, "url": url,
                                    "page_age": None, "query": last_query})  # дата публикации неизвестна
        u = resp.usage
        stu = getattr(u, "server_tool_use", None)
        return LLMResult(
            text="\n".join(texts).strip(),
            stop_reason=resp.stop_reason or "",
            model=resp.model,
            content=list(resp.content),
            tool_uses=tool_uses,
            sources=sources,
            input_tokens=u.input_tokens or 0,
            output_tokens=u.output_tokens or 0,
            cache_read_tokens=getattr(u, "cache_read_input_tokens", 0) or 0,
            cache_write_tokens=getattr(u, "cache_creation_input_tokens", 0) or 0,
            web_searches=(getattr(stu, "web_search_requests", 0) or 0) if stu else 0,
            refusal=resp.stop_reason == "refusal",
        )


# ─────────────── Anthropic напрямую по HTTP (версия для iPad / браузера) ───────────────

API_URL = "https://api.anthropic.com/v1/messages"
API_VERSION = "2023-06-01"


class RawAnthropicProvider:
    """Тот же Claude, но без SDK: обычный JSON-запрос к Messages API.

    Нужен в браузере (Pyodide), где SDK недоступен. Ответные блоки сохраняются как JSON-словари
    и в таком виде отправляются обратно при продолжении диалога (так их принимает API).
    """
    name = "anthropic"

    def __init__(self, api_key: str, client: httpx.Client | None = None, browser: bool = True, retries: int = 3):
        self.api_key = api_key
        self.client = client or httpx.Client(timeout=300.0)
        self.browser = browser
        self.retries = retries

    def complete(self, *, model, system, messages, tools, max_tokens, effort, json_schema=None, allow_web=False):
        all_tools = list(tools or [])
        if allow_web:
            all_tools = web_tools_for(model) + all_tools
        body: dict[str, Any] = {
            "model": model,
            "max_tokens": max_tokens,
            "system": [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            "messages": messages,
            "output_config": {"effort": effort},
        }
        if json_schema:
            body["output_config"]["format"] = {"type": "json_schema", "schema": json_schema}
        if all_tools:
            body["tools"] = all_tools
        headers = {"x-api-key": self.api_key, "anthropic-version": API_VERSION, "content-type": "application/json"}
        if self.browser:
            headers["anthropic-dangerous-direct-browser-access"] = "true"  # запрос идёт прямо из браузера владельца
        if model in FALLBACK_MODELS:
            headers["anthropic-beta"] = "server-side-fallback-2026-07-01"
            body["fallbacks"] = "default"

        import time
        last: LLMError | None = None
        for attempt in range(self.retries + 1):
            try:
                r = self.client.post(API_URL, headers=headers, content=json.dumps(body))
            except httpx.HTTPError as e:
                last = LLMError("Нет связи с Anthropic API. Проверьте интернет.", retryable=True)
                last.__cause__ = e
            else:
                if r.status_code == 200:
                    return self._parse_json(r.json())
                last = self._error(r, model)
                if not last.retryable:
                    raise last
            if attempt < self.retries:
                time.sleep(min(2 ** attempt, 8))
        raise last  # type: ignore[misc]

    @staticmethod
    def _error(r: httpx.Response, model: str) -> LLMError:
        try:
            msg = (r.json().get("error") or {}).get("message", "")
        except ValueError:
            msg = ""
        code = r.status_code
        if code == 401:
            return LLMError("Ключ Anthropic API недействителен. Проверьте ключ в настройках.")
        if code == 403:
            return LLMError(f"Нет доступа к модели {model}: {msg}")
        if code == 404:
            return LLMError(f"Модель {model} не найдена. Проверьте настройки моделей.")
        if code in (400, 413, 422):
            return LLMError(f"Некорректный запрос к ИИ: {msg}")
        if code == 429:
            return LLMError("Превышен лимит запросов Anthropic (после повторов). Попробуйте позже.", retryable=True)
        return LLMError(f"Ошибка сервера Anthropic ({code}).", retryable=code >= 500)

    @staticmethod
    def _parse_json(d: dict) -> LLMResult:
        texts, tool_uses, sources = [], [], []
        last_query = None
        blocks = d.get("content") or []
        for b in blocks:
            t = b.get("type", "")
            if t == "text":
                texts.append(b.get("text", ""))
            elif t == "tool_use":
                tool_uses.append(ToolUse(id=b["id"], name=b["name"], input=dict(b.get("input") or {})))
            elif t == "server_tool_use":
                inp = b.get("input") or {}
                last_query = inp.get("query") or inp.get("url")
            elif t == "web_search_tool_result":
                content = b.get("content")
                if isinstance(content, list):
                    for r in content:
                        sources.append({"title": r.get("title") or "", "url": r.get("url"),
                                        "page_age": r.get("page_age"), "query": last_query})
            elif t == "web_fetch_tool_result":
                c = b.get("content") or {}
                url = c.get("url") if isinstance(c, dict) else None
                if url:
                    doc = c.get("content") or {}
                    sources.append({"title": (doc.get("title") if isinstance(doc, dict) else None) or url, "url": url,
                                    "page_age": None, "query": last_query})
        u = d.get("usage") or {}
        stu = u.get("server_tool_use") or {}
        return LLMResult(
            text="\n".join(texts).strip(),
            stop_reason=d.get("stop_reason") or "",
            model=d.get("model", ""),
            content=blocks,
            tool_uses=tool_uses,
            sources=sources,
            input_tokens=u.get("input_tokens") or 0,
            output_tokens=u.get("output_tokens") or 0,
            cache_read_tokens=u.get("cache_read_input_tokens") or 0,
            cache_write_tokens=u.get("cache_creation_input_tokens") or 0,
            web_searches=stu.get("web_search_requests") or 0,
            refusal=d.get("stop_reason") == "refusal",
        )


# ───────────────────────────── Ollama (локально) ─────────────────────────────

class OllamaProvider:
    name = "ollama"

    def __init__(self, url: str, model: str):
        self.url = url.rstrip("/")
        self.model = model

    def complete(self, *, model, system, messages, tools, max_tokens, effort, json_schema=None, allow_web=False):
        if tools or allow_web:
            raise LLMError("Локальная модель Ollama не умеет искать в интернете и вызывать инструменты. "
                           "Для этой задачи подключите Claude (ANTHROPIC_API_KEY).")
        msgs = [{"role": "system", "content": system}]
        for m in messages:
            c = m["content"]
            if not isinstance(c, str):
                c = "\n".join(x.get("text", "") for x in c if isinstance(x, dict))
            msgs.append({"role": m["role"], "content": c})
        body: dict[str, Any] = {"model": self.model, "messages": msgs, "stream": False,
                                "options": {"num_predict": max_tokens}}
        if json_schema:
            body["format"] = json_schema
        try:
            r = httpx.post(f"{self.url}/api/chat", json=body, timeout=600)
            r.raise_for_status()
        except httpx.HTTPError as e:
            raise LLMError(f"Ollama недоступна ({self.url}): {e}", retryable=True) from e
        data = r.json()
        text = data.get("message", {}).get("content", "")
        return LLMResult(text=text, stop_reason="end_turn", model=self.model,
                         content=[{"type": "text", "text": text}],
                         input_tokens=data.get("prompt_eval_count", 0), output_tokens=data.get("eval_count", 0))


def parse_json(text: str) -> dict:
    """Структурированный ответ модели → dict (с защитой от обрамления ```json)."""
    s = text.strip()
    if s.startswith("```"):
        s = s.strip("`")
        s = s[s.find("{"):]
    try:
        return json.loads(s)
    except json.JSONDecodeError as e:
        raise LLMError(f"ИИ вернул некорректный JSON: {e}") from e
