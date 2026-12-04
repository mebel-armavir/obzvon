"""Настройки NEXUS AI. Все секреты берутся только из переменных окружения (.env), в коде их нет."""
import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=os.environ.get("NEXUS_ENV_FILE", ".env"), env_prefix="", extra="ignore")

    database_url: str = "sqlite:///./nexus.db"
    # Секрет для подписи CSRF-токенов. Обязательно сменить в продакшене.
    secret_key: str = "change-me"
    cookie_secure: bool = False
    session_hours: int = 72

    # Первый запуск: владелец создаётся из этих переменных, если в базе нет пользователей.
    owner_email: str | None = None
    owner_password: str | None = None

    # ИИ-провайдеры
    anthropic_api_key: str | None = None
    ollama_url: str | None = None  # например http://localhost:11434
    # Бесплатные нейросети (API, совместимое с OpenAI): ключ бесплатный, у сервисов есть дневные лимиты
    groq_api_key: str | None = None
    openrouter_api_key: str | None = None
    gemini_api_key: str | None = None

    # Внешние каналы (используются только после подтверждения владельца)
    whatsapp_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None
    telegram_bot_token: str | None = None
    telegram_owner_chat_id: str | None = None

    # Папка со статическим фронтендом (next export). Если её нет — отдаётся только API.
    frontend_dir: str = "../frontend/out"
    # Куда «публиковать» сайты после подтверждения (локальная папка).
    publish_dir: str = "./published"
    # Путь к data/leads.json проекта obzvon для импорта в CRM.
    obzvon_leads_path: str = "../../data/leads.json"

    # Локальный режим (запуск на своём компьютере): резервные копии SQLite и встроенный фоновый исполнитель.
    backup_dir: str = "./backups"
    backup_keep_days: int = 14
    embedded_worker: bool = False

    # Режим устройства (iPad / браузер): NEXUS работает целиком внутри браузера (Pyodide).
    # Владелец создаётся и ключи вводятся в интерфейсе; ключи хранятся в этом файле на устройстве.
    device_mode: bool = False
    device_secrets_file: str = "./device-secrets.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()
