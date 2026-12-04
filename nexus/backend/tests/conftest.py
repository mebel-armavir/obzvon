"""Тестовое окружение. ИИ в тестах подменяется сценарным провайдером (ScriptedProvider) — только в тестах,
чтобы проверять оркестрацию, бюджет и безопасность без реальных расходов. В рабочем режиме подмены нет."""
import os
import tempfile
from collections.abc import Callable

import pytest

_tmp = tempfile.mkdtemp()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp}/test.db")
os.environ["FRONTEND_DIR"] = "/nonexistent"
os.environ["PUBLISH_DIR"] = f"{_tmp}/published"
os.environ["BACKUP_DIR"] = f"{_tmp}/backups"
os.environ.pop("ANTHROPIC_API_KEY", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import db as dbmod  # noqa: E402
from app.ai import gateway  # noqa: E402
from app.ai.providers import LLMResult, ToolUse  # noqa: E402
from app.bootstrap import bootstrap  # noqa: E402
from app.models import User  # noqa: E402
from app.security import hash_password, limiter  # noqa: E402

TEST_URL = os.environ["DATABASE_URL"]
PASSWORD = "secret-pass-123"


class ScriptedProvider:
    """Возвращает заранее заданные ответы по очереди и записывает все запросы."""
    name = "anthropic"

    def __init__(self, script: list[LLMResult | Callable[[dict], LLMResult]]):
        self.script = list(script)
        self.calls: list[dict] = []

    def complete(self, **kw):
        self.calls.append(kw)
        if not self.script:
            raise AssertionError("ScriptedProvider: сценарий закончился")
        item = self.script.pop(0)
        return item(kw) if callable(item) else item


def text(t: str, inp: int = 1000, out: int = 500, **kw) -> LLMResult:
    return LLMResult(text=t, stop_reason="end_turn", model="claude-sonnet-5-5", content=[{"type": "text", "text": t}],
                     input_tokens=inp, output_tokens=out, **kw)


def tool_call(name: str, args: dict, id_: str = "tu_1", sources: list[dict] | None = None, web: int = 0) -> LLMResult:
    return LLMResult(text="", stop_reason="tool_use", model="claude-sonnet-5-5",
                     content=[{"type": "tool_use", "id": id_, "name": name, "input": args}],
                     tool_uses=[ToolUse(id=id_, name=name, input=args)], sources=sources or [],
                     input_tokens=1000, output_tokens=200, web_searches=web)


@pytest.fixture()
def db():
    dbmod.configure(TEST_URL)
    from sqlalchemy import text as sqltext
    if TEST_URL.startswith("postgresql"):
        with dbmod.engine.begin() as c:
            c.execute(sqltext("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    else:
        dbmod.Base.metadata.drop_all(dbmod.engine)
    dbmod.Base.metadata.create_all(dbmod.engine)
    limiter.reset()
    session = dbmod.SessionLocal()
    bootstrap(session)
    session.add(User(email="owner@example.com", password_hash=hash_password(PASSWORD)))
    session.commit()
    yield session
    session.close()
    gateway.set_provider_factory(None)
    dbmod.engine.dispose()


@pytest.fixture()
def provider():
    def install(script):
        p = ScriptedProvider(script)
        gateway.set_provider_factory(lambda _db: p)
        return p
    return install


@pytest.fixture()
def client(db):
    from app.main import create_app
    with TestClient(create_app()) as c:
        yield c


@pytest.fixture()
def auth(client):
    r = client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD})
    assert r.status_code == 200, r.text
    client.headers["x-csrf-token"] = r.json()["csrf_token"]
    return client
