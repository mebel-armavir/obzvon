"""NEXUS AI — точка входа API. Запуск: uvicorn app.main:app"""
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import db as dbmod
from .bootstrap import bootstrap
from .config import get_settings
from .routers import auth, business, core, system
from .security import limiter

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("nexus")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_settings()
    if cfg.secret_key == "change-me":
        log.warning("SECRET_KEY не задан — задайте его в .env")
    with dbmod.SessionLocal() as db:
        bootstrap(db)
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="NEXUS AI", version="0.1.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")

    @app.middleware("http")
    async def guard(request: Request, call_next):
        ip = request.client.host if request.client else "?"
        if request.url.path.startswith("/api/") and not limiter.allow(f"api:{ip}", 300, 60):
            return JSONResponse({"detail": "Слишком много запросов"}, status_code=429)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Ошибка при обработке %s", request.url.path)
        return JSONResponse({"detail": "Внутренняя ошибка сервера. Подробности — в журнале."}, status_code=500)

    @app.get("/api/health")
    def health():
        return {"ok": True}

    for r in (auth.router, core.router, business.router, system.router):
        app.include_router(r)
    if get_settings().device_mode:
        from .routers import device
        device.load_secrets()
        app.include_router(device.router)

    front = Path(get_settings().frontend_dir)
    if front.exists():
        app.mount("/_next", StaticFiles(directory=front / "_next"), name="next")

        @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
        def spa(path: str):
            if path.startswith("api/"):
                return JSONResponse({"detail": "Не найдено"}, status_code=404)
            for candidate in (front / path, front / f"{path}.html", front / path / "index.html"):
                if candidate.is_file() and front.resolve() in candidate.resolve().parents:
                    return FileResponse(candidate)
            return FileResponse(front / "index.html")
    return app


app = create_app()
