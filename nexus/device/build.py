#!/usr/bin/env python3
"""Сборка версии NEXUS для iPad (всё работает в браузере, сервер не нужен).

  python nexus/device/build.py                       → папка nexus-app/ в корне репозитория
  python nexus/device/build.py --pyodide-src DIR     взять Pyodide из локальной папки (иначе — скачать с cdn.jsdelivr.net)
  python nexus/device/build.py --base /obzvon/nexus-app   путь, по которому приложение будет открываться

Нужны: Python 3.11+, Node.js (для сборки интерфейса), интернет (Pyodide и колёса Python, один раз — кэшируются).
Результат — статические файлы: их можно бесплатно разместить на GitHub Pages (или Cloudflare Pages).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
NEXUS = HERE.parent
REPO = NEXUS.parent
PYODIDE_VERSION = "314.0.8"
PACKAGES = ["micropip", "pydantic", "sqlalchemy", "fastapi", "httpx", "tzdata", "markupsafe"]  # как в nexus-worker.mjs
CORE = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]
# Чистые Python-пакеты, которых нет в Pyodide (версии как в backend/requirements.txt)
EXTRA_WHEELS = ["pydantic-settings==2.16.4", "python-dotenv==1.2.4", "alembic==1.20.1", "mako==1.4.3", "python-multipart==0.0.34"]
CACHE = HERE / ".cache"


def say(m: str) -> None:
    print("  " + m, flush=True)


def fetch(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url, timeout=120) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)


def pyodide_files(src: Path | None) -> tuple[Path, list[str]]:
    """Папка с ядром Pyodide и нужными колёсами + список файлов колёс (с зависимостями)."""
    cache = CACHE / f"pyodide-{PYODIDE_VERSION}"
    cdn = f"https://cdn.jsdelivr.net/pyodide/v{PYODIDE_VERSION}/full/"
    cache.mkdir(parents=True, exist_ok=True)
    for name in CORE:
        if not (cache / name).exists():
            if src and (src / name).exists():
                shutil.copy2(src / name, cache / name)
            else:
                say(f"скачиваю {name}")
                fetch(cdn + name, cache / name)
    lock = json.loads((cache / "pyodide-lock.json").read_text())["packages"]
    norm = lambda n: n.lower().replace("_", "-").replace(".", "-")
    by_lower = {norm(k): k for k in lock}
    seen: set[str] = set()

    def add(n: str) -> None:
        k = by_lower.get(norm(n))
        if not k or k in seen:
            return
        seen.add(k)
        for d in lock[k].get("depends", []):
            add(d)

    for p in PACKAGES:
        add(p)
    files = sorted(lock[k]["file_name"] for k in seen)
    for f in files:
        if not (cache / f).exists():
            if src and (src / f).exists():
                shutil.copy2(src / f, cache / f)
            else:
                say(f"скачиваю {f}")
                fetch(cdn + f, cache / f)
    return cache, files


def extra_wheels() -> list[Path]:
    d = CACHE / "wheels"
    d.mkdir(parents=True, exist_ok=True)
    have = list(d.glob("*.whl"))
    if len(have) < len(EXTRA_WHEELS):
        say("скачиваю пакеты Python для движка")
        subprocess.check_call([sys.executable, "-m", "pip", "download", "-q", "--disable-pip-version-check", "--no-deps",
                               "--only-binary=:all:", "-d", str(d), *EXTRA_WHEELS])
    return sorted(d.glob("*.whl"))


def backend_zip(dest_dir: Path) -> str:
    buf = dest_dir / "backend.tmp.zip"
    be = NEXUS / "backend"
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for base in ("app", "alembic"):
            for f in sorted((be / base).rglob("*")):
                if f.is_file() and "__pycache__" not in f.parts and f.suffix != ".pyc":
                    z.write(f, f.relative_to(be).as_posix())
        z.write(be / "alembic.ini", "alembic.ini")
        z.write(HERE / "engine.py", "device_engine.py")
    digest = hashlib.sha256(buf.read_bytes()).hexdigest()[:10]
    name = f"backend-{digest}.zip"
    buf.rename(dest_dir / name)
    return name


def build_ui(base: str, out: Path) -> None:
    front = NEXUS / "frontend"
    npx = shutil.which("npx")
    if not npx:
        sys.exit("Нужен Node.js (nodejs.org) для сборки интерфейса.")
    if not (front / "node_modules").exists():
        subprocess.check_call([shutil.which("npm") or "npm", "ci", "--no-audit", "--no-fund"], cwd=front)
    import os
    env = dict(os.environ, NEXUS_DEVICE="1", NEXUS_BASE_PATH=base, NEXT_TELEMETRY_DISABLED="1")
    say("собираю интерфейс")
    subprocess.check_call([npx, "next", "build"], cwd=front, env=env)
    shutil.copytree(front / "out", out, dirs_exist_ok=True)
    shutil.rmtree(front / "out")  # не путать со сборкой для компьютера


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="/obzvon/nexus-app")
    ap.add_argument("--out", default=str(REPO / "nexus-app"))
    ap.add_argument("--pyodide-src", default=None)
    a = ap.parse_args()
    out = Path(a.out).resolve()
    base = a.base.rstrip("/")
    say(f"сборка версии для iPad → {out} (адрес: {base}/)")
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    build_ui(base, out)

    pyo, files = pyodide_files(Path(a.pyodide_src) if a.pyodide_src else None)
    (out / "pyodide").mkdir()
    for f in CORE + files:
        shutil.copy2(pyo / f, out / "pyodide" / f)

    eng = out / "engine"
    (eng / "wheels").mkdir(parents=True)
    wheels = []
    for w in extra_wheels():
        shutil.copy2(w, eng / "wheels" / w.name)
        wheels.append(w.name)
    zip_name = backend_zip(eng)
    shutil.copy2(HERE / "nexus-worker.mjs", eng / "nexus-worker.mjs")
    version = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    (eng / "manifest.json").write_text(json.dumps({"version": version, "backend": zip_name, "wheels": wheels,
                                                   "pyodide": PYODIDE_VERSION}, indent=1))

    shutil.copytree(HERE / "icons", out / "icons")
    (out / "manifest.webmanifest").write_text(json.dumps({
        "name": "NEXUS AI", "short_name": "NEXUS", "lang": "ru",
        "description": "Личная система управления бизнесом. Работает на этом устройстве.",
        "start_url": f"{base}/", "scope": f"{base}/", "display": "standalone", "orientation": "any",
        "background_color": "#05060a", "theme_color": "#05060a",
        "icons": [{"src": f"{base}/icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": f"{base}/icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
                  {"src": f"{base}/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    pages = sorted(("" if f.name == "index.html" and f.parent == out else f.relative_to(out).as_posix().removesuffix("index.html"))
                   for f in out.rglob("index.html"))
    precache = pages + ["manifest.webmanifest", "engine/manifest.json", f"engine/{zip_name}", "engine/nexus-worker.mjs",
                        "icons/apple-touch-icon.png", "icons/icon-192.png"]
    precache += sorted(f.relative_to(out).as_posix() for f in (out / "_next" / "static").rglob("*") if f.is_file())
    (out / "sw.js").write_text((HERE / "sw.js").read_text().replace("__BUILD__", version)
                               .replace("__PRECACHE__", json.dumps(["./" + p for p in precache])))
    (out / ".nojekyll").write_text("")
    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    say(f"готово: {size / 1e6:.1f} МБ, версия {version}")


if __name__ == "__main__":
    main()
