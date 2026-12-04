"""Системные настройки, хранящиеся в БД (меняются из интерфейса)."""
from typing import Any

from sqlalchemy.orm import Session

from ..models import SystemSetting

DEFAULTS: dict[str, Any] = {
    # Автономная работа
    "autonomy_enabled": False,           # фоновые исследования по расписанию (выключено, пока не подключён ИИ)
    "research_interval_hours": 24,       # частота автономных исследований
    "niches": ["кухни на заказ", "шиномонтаж", "салоны красоты", "ремонт квартир"],
    "cities": ["Армавир", "Краснодар"],
    "countries": ["Россия"],
    "services": "Создание сайтов и лендингов для малого бизнеса: Старт 4 990 ₽, Бизнес 9 900 ₽, Премиум 14 990 ₽, поддержка 790 ₽/мес.",
    "owner_name": "Денис",
    # Бюджет (Budget Guardian)
    "daily_budget_usd": 3.0,
    "monthly_budget_usd": 40.0,
    "default_mission_budget_usd": 1.0,
    "budget_alert_ratio": 0.8,
    # Модели по уровням сложности
    "model_tiers": {
        "economy": "claude-haiku-5-5",
        "standard": "claude-sonnet-5-5",
        "power": "claude-opus-5-5",
    },
    "provider": "anthropic",           # anthropic / ollama / groq / openrouter / gemini
    "free_model": "",                  # своя модель для бесплатного сервиса (пусто = по умолчанию)
    "ollama_model": "qwen2.5:7b",
    # Отчёты и уведомления
    "timezone": "Europe/Moscow",
    "daily_report_time": "08:30",
    "weekly_report_day": 0,             # 0 = понедельник
    "notify_telegram": False,
    # Безопасность
    "emergency_stop": False,
    "budget_paused": False,
}


def get(db: Session, key: str) -> Any:
    row = db.get(SystemSetting, key)
    if row is None:
        return DEFAULTS.get(key)
    return row.value


def set_(db: Session, key: str, value: Any) -> None:
    row = db.get(SystemSetting, key)
    if row is None:
        db.add(SystemSetting(key=key, value=value))
    else:
        row.value = value
    db.flush()


def all_settings(db: Session) -> dict[str, Any]:
    data = dict(DEFAULTS)
    for row in db.query(SystemSetting).all():
        data[row.key] = row.value
    return data
