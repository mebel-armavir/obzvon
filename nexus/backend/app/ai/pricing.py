"""Цены моделей (USD за 1 млн токенов). Проверено по прайсу Anthropic на 2026-11-03.
Если цены изменятся — поправьте таблицу; неизвестная модель считается по самой дорогой ставке,
чтобы бюджет никогда не занижался."""
from decimal import Decimal

PRICES: dict[str, tuple[Decimal, Decimal]] = {
    "claude-fable-5-2": (Decimal("8"), Decimal("40")),
    "claude-opus-5-5": (Decimal("4"), Decimal("20")),
    "claude-opus-5": (Decimal("5"), Decimal("25")),
    "claude-opus-4-8": (Decimal("5"), Decimal("25")),
    "claude-sonnet-5-5": (Decimal("2"), Decimal("10")),
    "claude-sonnet-5": (Decimal("2"), Decimal("10")),
    "claude-haiku-5-5": (Decimal("0.10"), Decimal("0.50")),
}
FALLBACK_PRICE = (Decimal("10"), Decimal("50"))
CACHE_READ_FACTOR = Decimal("0.1")
CACHE_WRITE_FACTOR = Decimal("1.25")
WEB_SEARCH_USD = Decimal("0.01")  # $10 за 1000 поисковых запросов
MTOK = Decimal(1_000_000)


def cost_usd(provider: str, model: str, input_tokens: int, output_tokens: int,
             cache_read: int = 0, cache_write: int = 0, web_searches: int = 0) -> Decimal:
    if provider in {"ollama", "groq", "openrouter", "gemini"}:  # локальная и бесплатные тарифы — денег не стоят
        return Decimal("0")
    pin, pout = PRICES.get(model, FALLBACK_PRICE)
    total = (
        Decimal(input_tokens) * pin
        + Decimal(output_tokens) * pout
        + Decimal(cache_read) * pin * CACHE_READ_FACTOR
        + Decimal(cache_write) * pin * CACHE_WRITE_FACTOR
    ) / MTOK
    total += Decimal(web_searches) * WEB_SEARCH_USD
    return total.quantize(Decimal("0.000001"))
