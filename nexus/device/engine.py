"""Движок NEXUS внутри браузера (Pyodide, Web Worker). Тот же код бэкенда, что и на компьютере.

Отличия от обычного запуска:
- нет потоков → синхронные обработчики FastAPI выполняются напрямую (по одному запросу за раз);
- исходящие HTTP-запросы (Claude, Telegram) идут через синхронный XMLHttpRequest воркера;
- база SQLite лежит в /data, которую воркер сохраняет в IndexedDB устройства;
- фоновые задачи выполняются, пока приложение открыто (bg_step вызывается воркером).
"""
from __future__ import annotations

import contextlib
import json
import os
import secrets
import sys
import time
from pathlib import Path

DATA = Path("/data")


# ───────────── 1. Нет потоков: выполнять «в пуле потоков» прямо на месте ─────────────

def _patch_threads() -> None:
    import anyio.to_thread

    async def run_sync(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
        return func(*args)

    anyio.to_thread.run_sync = run_sync

    async def run_in_threadpool(func, *args, **kwargs):
        return func(*args, **kwargs)

    @contextlib.asynccontextmanager
    async def contextmanager_in_threadpool(cm):
        with cm as value:
            yield value

    import fastapi.concurrency
    import fastapi.dependencies.utils
    import fastapi.routing
    import starlette.concurrency
    import starlette.datastructures
    for mod in list(sys.modules.values()):
        name = getattr(mod, "__name__", "") or ""
        if not name.startswith(("fastapi", "starlette")):
            continue
        if hasattr(mod, "run_in_threadpool"):
            mod.run_in_threadpool = run_in_threadpool
        if hasattr(mod, "contextmanager_in_threadpool"):
            mod.contextmanager_in_threadpool = contextmanager_in_threadpool


# ───────────── 2. Исходящие запросы через XMLHttpRequest ─────────────

FORBIDDEN = {"host", "content-length", "user-agent", "accept-encoding", "connection", "cookie", "origin", "referer"}


def _patch_http() -> None:
    import httpx
    import httpx._client

    class XHRTransport(httpx.BaseTransport):
        def __init__(self, *args, **kwargs):
            pass

        def handle_request(self, request: httpx.Request) -> httpx.Response:
            from js import XMLHttpRequest
            from pyodide.ffi import JsException, to_js

            xhr = XMLHttpRequest.new()
            xhr.open(request.method, str(request.url), False)  # синхронно: разрешено в Web Worker
            xhr.responseType = "arraybuffer"
            for k, v in request.headers.items():
                if k.lower() not in FORBIDDEN:
                    xhr.setRequestHeader(k, v)
            body = request.read()
            try:
                xhr.send(to_js(body) if body else None)
            except JsException as e:
                raise httpx.ConnectError(f"Нет связи: {e}", request=request) from e
            if xhr.status == 0:
                raise httpx.ConnectError("Запрос заблокирован браузером или нет интернета", request=request)
            headers = []
            for line in str(xhr.getAllResponseHeaders()).strip().splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    if k.strip().lower() not in ("content-encoding", "content-length", "transfer-encoding"):
                        headers.append((k.strip(), v.strip()))
            content = bytes(xhr.response.to_py()) if xhr.response else b""
            return httpx.Response(xhr.status, headers=headers, content=content, request=request)

    httpx.HTTPTransport = XHRTransport
    httpx._client.HTTPTransport = XHRTransport


# ───────────── 3. Окружение и запуск приложения ─────────────

_client = None
_last_tick = 0.0


def _env(base_url: str) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    key_file = DATA / ".secret_key"
    if not key_file.exists():
        key_file.write_text(secrets.token_urlsafe(48))
    os.environ.update({
        "DATABASE_URL": "sqlite:////data/nexus.db",
        "SECRET_KEY": key_file.read_text().strip(),
        "DEVICE_MODE": "true",
        "DEVICE_SECRETS_FILE": "/data/device-secrets.json",
        "PUBLISH_DIR": "/data/published",
        "BACKUP_DIR": "/data/backups",
        "BACKUP_KEEP_DAYS": "7",
        "FRONTEND_DIR": "/nonexistent",
        "OBZVON_LEADS_PATH": "/obzvon/leads.json",
        "COOKIE_SECURE": "false",
        "NEXUS_BASE_URL": base_url,
    })


def _save_cookies() -> None:
    jar = {c.name: c.value for c in _client.cookies.jar}
    (DATA / ".cookies.json").write_text(json.dumps(jar))


async def init(base_url: str = "") -> dict:
    global _client
    _env(base_url)
    _patch_threads()
    _patch_http()
    import logging
    logging.getLogger("httpx").setLevel(logging.WARNING)  # не засорять консоль внутренними запросами
    sys.path.insert(0, "/nexus")
    os.chdir("/nexus")

    from app import local
    local.migrate()  # структура базы; перед обновлением существующей базы — копия

    from app import db as dbmod
    from app.bootstrap import bootstrap
    from app.models import Job
    with dbmod.SessionLocal() as db:
        bootstrap(db)
        # Приложение было закрыто посреди задачи: вернуть её в очередь (исполнитель здесь один).
        for j in db.query(Job).filter(Job.status == "running").all():
            j.status, j.error = "queued", "Продолжение после закрытия приложения"
        db.commit()

    import httpx
    from app.main import create_app
    app = create_app()
    _client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://nexus.device")
    cookie_file = DATA / ".cookies.json"
    if cookie_file.exists():
        for k, v in json.loads(cookie_file.read_text()).items():
            _client.cookies.set(k, v, domain="nexus.device")
    return {"ok": True}


async def handle(method: str, path: str, headers: dict, body) -> dict:
    """Один запрос интерфейса → ответ. body — bytes или None."""
    from app.routers import device

    if body is None or type(body).__name__ == "JsNull":
        content = None
    elif hasattr(body, "to_py"):  # Uint8Array из JS
        content = bytes(body.to_py())
    else:
        content = bytes(body)
    if hasattr(headers, "to_py"):
        headers = headers.to_py()
    r = await _client.request(method, path, headers=headers, content=content)
    _save_cookies()
    restored = device.apply_pending_restore()
    return {"status": r.status_code, "headers": dict(r.headers), "body": r.content, "restored": restored}


def bg_step() -> bool:
    """Шаг фоновой работы: планировщик раз в 30 с и одна задача из очереди. True — была задача."""
    global _last_tick
    from app import db as dbmod
    from app import worker
    from app.services import scheduler
    with dbmod.SessionLocal() as db:
        try:
            if time.monotonic() - _last_tick > 30:
                worker.requeue_stale(db)
                scheduler.tick(db)
                _last_tick = time.monotonic()
            return worker.run_once(db)
        except Exception:  # noqa: BLE001 — фоновая ошибка не должна ронять приложение
            import logging
            logging.getLogger("nexus.device").exception("bg_step")
            return False
