"""Единый слой управления моделями.

Каждый вызов ИИ проходит через gateway.call():
  1) Budget Guardian (экстренная остановка, лимиты дня/месяца/агента/миссии);
  2) выбор провайдера и модели по уровню сложности задачи (economy / standard / power);
  3) вызов с повторами (SDK) и понятными ошибками;
  4) запись фактического расхода в api_usage и в стоимость миссии.
"""
from __future__ import annotations

import logging
from collections.abc import Callable
from decimal import Decimal

from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import ApiUsage, Mission
from ..services import budget
from ..services import settings as st
from .pricing import cost_usd
from .providers import FREE_PRESETS, AnthropicProvider, OpenAICompatProvider, LLMError, RawAnthropicProvider, LLMResult, OllamaProvider, Provider, ProviderNotConfigured

log = logging.getLogger("nexus.ai")

TIER_EFFORT = {"economy": "low", "standard": "medium", "power": "high"}

# Фабрику провайдера можно подменить (в тестах). В рабочем режиме без ключа ИИ честно недоступен.
_provider_factory: Callable[[Session], Provider] | None = None


def set_provider_factory(factory: Callable[[Session], Provider] | None) -> None:
    global _provider_factory
    _provider_factory = factory


def get_provider(db: Session) -> Provider:
    if _provider_factory is not None:
        return _provider_factory(db)
    cfg = get_settings()
    choice = st.get(db, "provider")
    if choice == "ollama":
        if not cfg.ollama_url:
            raise ProviderNotConfigured("Выбран провайдер Ollama, но OLLAMA_URL не задан.")
        return OllamaProvider(cfg.ollama_url, st.get(db, "ollama_model"))
    if choice in FREE_PRESETS:
        key = getattr(cfg, FREE_PRESETS[choice]["key_attr"])
        if not key:
            raise ProviderNotConfigured(f"Выбран {FREE_PRESETS[choice]['name']}, но ключ не задан: «Настройки → Ключи».")
        return OpenAICompatProvider(choice, key, st.get(db, "free_model") or None)
    if not cfg.anthropic_api_key:
        raise ProviderNotConfigured(
            "ИИ не подключён: на iPad добавьте бесплатный ключ (Groq или Gemini) в «Настройки → Ключи»; на компьютере — GROQ_API_KEY, GEMINI_API_KEY или ANTHROPIC_API_KEY в .env.")
    if cfg.device_mode:  # браузер / iPad: без SDK, прямой запрос к API
        return RawAnthropicProvider(cfg.anthropic_api_key)
    return AnthropicProvider(cfg.anthropic_api_key)


def provider_ready(db: Session) -> bool:
    cfg = get_settings()
    choice = st.get(db, "provider")
    if choice == "ollama":
        return bool(cfg.ollama_url)
    if choice in FREE_PRESETS:
        return bool(getattr(cfg, FREE_PRESETS[choice]["key_attr"]))
    return bool(cfg.anthropic_api_key)


def provider_status(db: Session) -> dict:
    cfg = get_settings()
    return {
        "provider": st.get(db, "provider"),
        "ready": provider_ready(db),
        "free": st.get(db, "provider") in FREE_PRESETS or st.get(db, "provider") == "ollama",
        "anthropic_configured": bool(cfg.anthropic_api_key),
        "ollama_configured": bool(cfg.ollama_url),
        "model_tiers": st.get(db, "model_tiers"),
    }


def model_for(db: Session, tier: str) -> str:
    choice = st.get(db, "provider")
    if choice in FREE_PRESETS:
        return st.get(db, "free_model") or FREE_PRESETS[choice]["model"]
    tiers = st.get(db, "model_tiers") or {}
    return tiers.get(tier) or tiers.get("standard") or "claude-sonnet-5-5"


def call(db: Session, *, agent_key: str, tier: str, system: str, messages: list[dict],
         tools: list[dict] | None = None, mission: Mission | None = None, purpose: str = "",
         json_schema: dict | None = None, allow_web: bool = False, max_tokens: int = 16000,
         background: bool = False) -> LLMResult:
    budget.check(db, agent_key, mission, background=background)
    provider = get_provider(db)
    model = model_for(db, tier)
    effort = TIER_EFFORT.get(tier, "medium")
    usage = ApiUsage(provider=provider.name, model=model, agent_key=agent_key,
                     mission_id=mission.id if mission else None, purpose=purpose[:100])
    try:
        res = provider.complete(model=model, system=system, messages=messages, tools=tools,
                                max_tokens=max_tokens, effort=effort, json_schema=json_schema, allow_web=allow_web)
    except LLMError as e:
        usage.success, usage.error = False, str(e)
        db.add(usage)
        db.commit()
        raise
    usage.model = res.model or model
    usage.input_tokens, usage.output_tokens = res.input_tokens, res.output_tokens
    usage.cache_read_tokens, usage.cache_write_tokens = res.cache_read_tokens, res.cache_write_tokens
    usage.web_searches = res.web_searches
    usage.cost_usd = cost_usd(provider.name, usage.model, res.input_tokens, res.output_tokens,
                              res.cache_read_tokens, res.cache_write_tokens, res.web_searches)
    if res.refusal:
        usage.success, usage.error = False, "Модель отказалась выполнять запрос (refusal)."
    db.add(usage)
    if mission is not None:
        mission.cost_usd = Decimal(str(mission.cost_usd or 0)) + usage.cost_usd
    db.flush()
    budget.after_spend(db)
    db.commit()
    log.info("ai call agent=%s model=%s in=%s out=%s web=%s cost=$%s", agent_key, usage.model,
             res.input_tokens, res.output_tokens, res.web_searches, usage.cost_usd)
    if res.refusal:
        raise LLMError("Модель отказалась выполнять этот запрос. Переформулируйте задачу.")
    return res
