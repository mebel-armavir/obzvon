"""Режим устройства: NEXUS целиком в браузере (iPad). Подключается только при DEVICE_MODE=true.

- первичное создание владельца из интерфейса (только пока в базе нет ни одного пользователя);
- ключи (Claude, Telegram) вводятся в интерфейсе и хранятся в файле на устройстве, наружу не отдаются;
- резервную копию можно скачать файлом и восстановить из файла.
"""
from __future__ import annotations

import json
import os
import tempfile
import zipfile
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import db as dbmod
from ..config import get_settings
from ..db import get_db
from ..deps import client_ip, owner
from ..models import User
from ..security import SESSION_COOKIE, create_session, hash_password, validate_password_strength
from ..services import backup
from ..services.audit import audit

router = APIRouter(prefix="/api/device", tags=["device"])

# Ключ в интерфейсе → переменная настроек
SECRETS = {"anthropic_api_key": "ANTHROPIC_API_KEY", "gemini_api_key": "GEMINI_API_KEY", "groq_api_key": "GROQ_API_KEY",
           "openrouter_api_key": "OPENROUTER_API_KEY", "telegram_bot_token": "TELEGRAM_BOT_TOKEN",
           "telegram_owner_chat_id": "TELEGRAM_OWNER_CHAT_ID"}
_pending_restore: Path | None = None


def _secrets_path() -> Path:
    return Path(get_settings().device_secrets_file).expanduser()


def load_secrets() -> None:
    """Прочитать ключи с устройства в окружение (вызывается при старте)."""
    p = _secrets_path()
    data = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    for key, env in SECRETS.items():
        if data.get(key):
            os.environ[env] = data[key]
        else:
            os.environ.pop(env, None)
    get_settings.cache_clear()


@router.get("/status")
def status(db: Session = Depends(get_db)):
    return {"device": True, "setup_needed": db.query(User).count() == 0}


class SetupIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=10, max_length=200)


@router.post("/setup")
def setup(body: SetupIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if db.query(User).count():
        raise HTTPException(409, "Владелец уже создан — войдите со своим паролем")
    email = body.email.strip().lower()
    if "@" not in email:
        raise HTTPException(422, "Введите e-mail")
    if err := validate_password_strength(body.password):
        raise HTTPException(422, err)
    user = User(email=email, password_hash=hash_password(body.password), role="owner")
    db.add(user)
    db.flush()
    token, s = create_session(db, user, client_ip(request), request.headers.get("user-agent"))
    audit(db, "owner", "device.setup", "user", user.id)
    db.commit()
    cfg = get_settings()
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict", secure=cfg.cookie_secure,
                        max_age=cfg.session_hours * 3600, path="/")
    return {"email": user.email, "csrf_token": s.csrf_token}


@router.get("/secrets", dependencies=[Depends(owner)])
def secrets_status():
    cfg = get_settings()
    return {k: bool(getattr(cfg, k)) for k in SECRETS}


class SecretsIn(BaseModel):
    anthropic_api_key: str | None = Field(default=None, max_length=500)
    gemini_api_key: str | None = Field(default=None, max_length=500)
    groq_api_key: str | None = Field(default=None, max_length=500)
    openrouter_api_key: str | None = Field(default=None, max_length=500)
    telegram_bot_token: str | None = Field(default=None, max_length=200)
    telegram_owner_chat_id: str | None = Field(default=None, max_length=50)


@router.put("/secrets", dependencies=[Depends(owner)])
def save_secrets(body: SecretsIn, db: Session = Depends(get_db)):
    """Пустая строка удаляет ключ, None — оставляет как есть. Значения никогда не возвращаются."""
    p = _secrets_path()
    data = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    changed = []
    for key in SECRETS:
        v = getattr(body, key)
        if v is None:
            continue
        v = v.strip()
        if v:
            data[key] = v
        else:
            data.pop(key, None)
        changed.append(key)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data), encoding="utf-8")
    load_secrets()
    audit(db, "owner", "device.secrets", details={"changed": changed})  # без значений
    db.commit()
    return secrets_status()


@router.post("/export", dependencies=[Depends(owner)])
def export_backup(db: Session = Depends(get_db)):
    """Свежая копия файлом — для сохранения в «Файлы» / iCloud."""
    db.commit()
    path = backup.make_backup("export")
    audit(db, "owner", "backup.exported", details={"file": path.name})
    db.commit()
    return Response(path.read_bytes(), media_type="application/zip",
                    headers={"content-disposition": f'attachment; filename="{path.name}"'})


@router.post("/restore", dependencies=[Depends(owner)])
async def restore_upload(file: UploadFile = File(...)):
    """Принять копию. Сама замена базы выполняется сразу после ответа (apply_pending_restore)."""
    global _pending_restore
    data = await file.read()
    tmp = Path(tempfile.mkdtemp()) / "restore.zip"
    tmp.write_bytes(data)
    try:
        with zipfile.ZipFile(tmp) as z:
            if "nexus.db" not in z.namelist():
                raise HTTPException(400, "Это не копия NEXUS (в архиве нет nexus.db)")
    except zipfile.BadZipFile as e:
        raise HTTPException(400, "Файл повреждён или это не zip-архив") from e
    _pending_restore = tmp
    return {"ok": True, "message": "Копия принята. NEXUS перезапустится, затем войдите заново."}


def apply_pending_restore() -> str | None:
    """Вызывается движком после завершения запроса, когда соединения с базой закрыты."""
    global _pending_restore
    if _pending_restore is None:
        return None
    src, _pending_restore = _pending_restore, None
    dbmod.engine.dispose()
    safety = backup.restore(src)
    dbmod.engine.dispose()
    src.unlink(missing_ok=True)
    return safety.name
