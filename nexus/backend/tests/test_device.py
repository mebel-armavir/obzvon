"""Режим устройства (версия для iPad): создание владельца, ключи, копия файлом и восстановление."""
import io
import os
import zipfile

import pytest
from fastapi.testclient import TestClient

from app import db as dbmod
from app.config import get_settings
from app.models import AuthSession, Memory, User
from app.routers import device
from tests.conftest import PASSWORD


@pytest.fixture()
def dev(db, tmp_path, monkeypatch):
    monkeypatch.setenv("DEVICE_MODE", "true")
    monkeypatch.setenv("DEVICE_SECRETS_FILE", str(tmp_path / "secrets.json"))
    for env in device.SECRETS.values():
        monkeypatch.delenv(env, raising=False)
    get_settings.cache_clear()
    from app.main import create_app
    with TestClient(create_app()) as c:
        yield c
    get_settings.cache_clear()


def _login(c):
    r = c.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD})
    c.headers["x-csrf-token"] = r.json()["csrf_token"]


def test_device_routes_absent_on_normal_server(client):
    assert client.get("/api/device/status").status_code == 404


def test_first_setup_only_when_no_users(dev, db):
    assert dev.post("/api/device/setup", json={"email": "x@y.ru", "password": "Parol-12345"}).status_code == 409
    db.query(AuthSession).delete()
    db.query(User).delete()
    db.commit()
    assert dev.get("/api/device/status").json()["setup_needed"] is True
    assert dev.post("/api/device/setup", json={"email": "x@y.ru", "password": "short1"}).status_code == 422
    r = dev.post("/api/device/setup", json={"email": "Denis@Mail.ru", "password": "Parol-12345"})
    assert r.status_code == 200 and r.json()["email"] == "denis@mail.ru"
    assert dev.get("/api/auth/me").status_code == 200  # сразу вошёл
    assert dev.get("/api/device/status").json()["setup_needed"] is False


def test_secrets_saved_never_returned(dev):
    assert dev.get("/api/device/secrets").status_code == 401
    _login(dev)
    r = dev.put("/api/device/secrets", json={"anthropic_api_key": "sk-ant-test-123"})
    assert r.json() == {"anthropic_api_key": True, "gemini_api_key": False, "groq_api_key": False, "openrouter_api_key": False,
                        "telegram_bot_token": False, "telegram_owner_chat_id": False}
    assert "sk-ant-test-123" not in r.text
    assert get_settings().anthropic_api_key == "sk-ant-test-123"
    st = dev.get("/api/settings").json()
    assert "sk-ant" not in str(st) and st["ai"]["anthropic_configured"] is True
    audit = dev.get("/api/audit").text
    assert "sk-ant" not in audit
    # пустая строка удаляет ключ
    assert dev.put("/api/device/secrets", json={"anthropic_api_key": ""}).json()["anthropic_api_key"] is False
    os.environ.pop("ANTHROPIC_API_KEY", None)


def test_export_and_restore(dev, db):
    _login(dev)
    db.add(Memory(kind="goal", title="Было", content="a", source="owner", content_hash="d1"))
    db.commit()
    r = dev.post("/api/device/export")
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    assert "nexus.db" in zipfile.ZipFile(io.BytesIO(r.content)).namelist()
    db.add(Memory(kind="goal", title="Стало", content="b", source="owner", content_hash="d2"))
    db.commit()
    bad = dev.post("/api/device/restore", files={"file": ("x.zip", b"not a zip", "application/zip")})
    assert bad.status_code == 400
    ok = dev.post("/api/device/restore", files={"file": ("copy.zip", r.content, "application/zip")})
    assert ok.status_code == 200
    db.close()
    assert device.apply_pending_restore() is not None
    with dbmod.SessionLocal() as s:
        titles = {m.title for m in s.query(Memory)}
    assert "Было" in titles and "Стало" not in titles
