"""Уведомления владельцу в Telegram (только сам владелец — это не внешняя рассылка)."""
import httpx
from sqlalchemy.orm import Session

from ..config import get_settings
from . import settings as st


def send_telegram_to_owner(db: Session, text: str, level: str = "info") -> bool:
    cfg = get_settings()
    if not (cfg.telegram_bot_token and cfg.telegram_owner_chat_id and st.get(db, "notify_telegram")):
        return False
    prefix = {"warning": "⚠️ ", "error": "⛔ "}.get(level, "")
    r = httpx.post(
        f"https://api.telegram.org/bot{cfg.telegram_bot_token}/sendMessage",
        json={"chat_id": cfg.telegram_owner_chat_id, "text": prefix + text[:3500]},
        timeout=10,
    )
    return r.status_code == 200
