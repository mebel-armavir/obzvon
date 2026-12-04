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


# ───────────────────── Бесплатные нейросети (формат OpenAI) ─────────────────────

# Сервисы с бесплатным тарифом. Названия моделей у них меняются — их можно поменять в «Настройки → ИИ-модели».
FREE_PRESETS: dict[str, dict] = {
    "groq": {"name": "Groq", "url": "https://api.groq.com/openai/v1/chat/completions",
             "model": "llama-3.3-70b-versatile", "key_attr": "groq_api_key", "max_tokens": 8000},
    "openrouter": {"name": "OpenRouter", "url": "https://openrouter.ai/api/v1/chat/completions",
                   "model": "meta-llama/llama-3.3-70b-instruct:free", "key_attr": "openrouter_api_key", "max_tokens": 8000},
    "gemini": {"name": "Google Gemini", "url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
               "model": "gemini-2.5-flash", "key_attr": "gemini_api_key", "max_tokens": 8000},
}

NO_WEB_NOTE = ("\n\n[Ограничение этой модели: у тебя НЕТ доступа к интернету и поиску. Не выдумывай факты, цифры, адреса, "
               "телефоны, цены и ссылки. Если нужны актуальные данные — прямо скажи, что проверить не можешь, "
               "и предложи владельцу проверить вручную.]")


def _clean_schema(x: Any) -> Any:
    """Убрать ключевые слова JSON-схемы, которые бесплатные API понимают плохо."""
    if isinstance(x, dict):
        return {k: _clean_schema(v) for k, v in x.items() if k not in {"additionalProperties", "strict"}}
    if isinstance(x, list):
        return [_clean_schema(v) for v in x]
    return x


class OpenAICompatProvider:
    """Бесплатные нейросети (Groq, OpenRouter, Gemini) через формат chat/completions.

    Инструменты агентов поддерживаются (function calling). Веб-поиска нет — агенту об этом честно сообщается.
    Блоки ответа хранятся в «claude-формате» (text / tool_use), чтобы цикл агента работал одинаково.
    """

    def __init__(self, preset: str, api_key: str, model: str | None = None,
                 client: httpx.Client | None = None, retries: int = 3):
        self.preset = FREE_PRESETS[preset]
        self.name = preset
        self.api_key = api_key
        self.model = model or self.preset["model"]
        self.client = client or httpx.Client(timeout=300.0)
        self.retries = retries

    @staticmethod
    def _to_openai(system: str, messages: list[dict]) -> list[dict]:
        out: list[dict] = [{"role": "system", "content": system}]
        for m in messages:
            c = m["content"]
            if isinstance(c, str):
                out.append({"role": m["role"], "content": c})
                continue
            if m["role"] == "assistant":
                text = "".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
                calls = [{"id": b["id"], "type": "function",
                          "function": {"name": b["name"], "arguments": json.dumps(b.get("input") or {}, ensure_ascii=False)}}
                         for b in c if isinstance(b, dict) and b.get("type") == "tool_use"]
                msg: dict[str, Any] = {"role": "assistant", "content": text or None}
                if calls:
                    msg["tool_calls"] = calls
                if text or calls:
                    out.append(msg)
            else:
                texts = []
                for b in c:
                    if not isinstance(b, dict):
                        continue
                    if b.get("type") == "tool_result":
                        cont = b.get("content")
                        if not isinstance(cont, str):
                            cont = json.dumps(cont, ensure_ascii=False)
                        out.append({"role": "tool", "tool_call_id": b["tool_use_id"], "content": cont})
                    elif b.get("type") == "text":
                        texts.append(b.get("text", ""))
                if texts:
                    out.append({"role": "user", "content": "\n".join(texts)})
        return out

    def complete(self, *, model, system, messages, tools, max_tokens, effort, json_schema=None, allow_web=False):
        # model из шлюза — имя Claude-уровня; здесь используется модель выбранного бесплатного сервиса
        sys_text = system
        if allow_web:
            sys_text += NO_WEB_NOTE
        if json_schema:
            sys_text += ("\n\nОтветь ТОЛЬКО одним JSON-объектом без пояснений и без обрамления ```, строго по схеме:\n"
                         + json.dumps(json_schema, ensure_ascii=False))
        body: dict[str, Any] = {"model": self.model, "messages": self._to_openai(sys_text, messages),
                                "max_tokens": min(max_tokens, self.preset["max_tokens"])}
        if tools:
            body["tools"] = [{"type": "function", "function": {"name": t["name"], "description": t.get("description", ""),
                                                                 "parameters": _clean_schema(t["input_schema"])}} for t in tools]
        headers = {"authorization": f"Bearer {self.api_key}", "content-type": "application/json"}
        import time
        last: LLMError | None = None
        for attempt in range(self.retries + 1):
            try:
                r = self.client.post(self.preset["url"], headers=headers, content=json.dumps(body))
            except httpx.HTTPError as e:
                last = LLMError(f"Нет связи с {self.preset['name']}. Проверьте интернет (или сервис недоступен в вашем регионе).", retryable=True)
                last.__cause__ = e
            else:
                if r.status_code == 200:
                    return self._parse(r.json())
                last = self._error(r)
                if not last.retryable:
                    raise last
            if attempt < self.retries:
                time.sleep(min(2 ** (attempt + 1), 15))
        raise last  # type: ignore[misc]

    def _error(self, r: httpx.Response) -> LLMError:
        try:
            j = r.json()
            j = j[0] if isinstance(j, list) and j else j
            msg = (j.get("error") or {}).get("message", "") if isinstance(j, dict) else ""
        except ValueError:
            msg = ""
        name, code = self.preset["name"], r.status_code
        if code in (401, 403) and ("location" in msg.lower() or "region" in msg.lower() or "country" in msg.lower()):
            return LLMError(f"{name} недоступен в вашем регионе: {msg[:200]}. Попробуйте другой сервис в «Настройки → ИИ-модели».")
        if code in (401, 403):
            return LLMError(f"Ключ {name} недействителен или нет доступа. Проверьте ключ. {msg[:200]}")
        if code == 404:
            return LLMError(f"Модель {self.model} не найдена в {name}. Укажите другую в «Настройки → ИИ-модели». {msg[:200]}")
        if code in (400, 413, 422):
            return LLMError(f"Некорректный запрос к ИИ ({name}): {msg[:300]}")
        if code == 429:
            return LLMError(f"Бесплатный лимит {name} исчерпан (после повторов). Подождите или смените сервис. {msg[:150]}", retryable=True)
        return LLMError(f"Ошибка сервера {name} ({code}). {msg[:150]}", retryable=code >= 500)

    def _parse(self, d: dict) -> LLMResult:
        ch = (d.get("choices") or [{}])[0]
        m = ch.get("message") or {}
        text = m.get("content") or ""
        blocks: list[dict] = [{"type": "text", "text": text}] if text else []
        uses: list[ToolUse] = []
        for i, tc in enumerate(m.get("tool_calls") or []):
            fn = tc.get("function") or {}
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            tid = tc.get("id") or f"call_{i}_{fn.get('name', '')}"
            uses.append(ToolUse(id=tid, name=fn.get("name", ""), input=args if isinstance(args, dict) else {}))
            blocks.append({"type": "tool_use", "id": tid, "name": fn.get("name", ""), "input": uses[-1].input})
        fr = ch.get("finish_reason") or "stop"
        stop = "tool_use" if (uses or fr == "tool_calls") else {"length": "max_tokens", "content_filter": "refusal"}.get(fr, "end_turn")
        u = d.get("usage") or {}
        return LLMResult(text=text, stop_reason=stop if uses or stop != "tool_use" else "end_turn", model=d.get("model") or self.model,
                         content=blocks or [{"type": "text", "text": ""}], tool_uses=uses,
                         input_tokens=int(u.get("prompt_tokens") or 0), output_tokens=int(u.get("completion_tokens") or 0),
                         refusal=(fr == "content_filter"))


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
