// Движок NEXUS для iPad / браузера. Web Worker: Python (Pyodide) + бэкенд NEXUS + база SQLite.
// Данные лежат в /data и сохраняются в IndexedDB этого устройства (никуда не отправляются).
import { loadPyodide } from "../pyodide/pyodide.mjs";

const ROOT = new URL("../", import.meta.url).href; // …/nexus-app/
const PACKAGES = ["micropip", "pydantic", "sqlalchemy", "fastapi", "httpx", "tzdata", "markupsafe"];
let py = null;
let eng = null;
let queue = Promise.resolve();
let syncChain = Promise.resolve();
let syncTimer = null;
let bgTimer = null;
let pending = 0;

const post = (m, transfer) => self.postMessage(m, transfer || []);
const progress = (pct, step) => post({ type: "progress", pct, step });

function syncfs(populate) {
  syncChain = syncChain.then(() => new Promise((resolve) => {
    py.FS.syncfs(populate, (err) => {
      if (err) post({ type: "warn", message: "Не удалось сохранить данные на устройстве: " + err });
      resolve();
    });
  }));
  return syncChain;
}

function scheduleSave() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncfs(false), 400);
}

function enqueue(fn) {
  const p = queue.then(fn, fn);
  queue = p.catch(() => {});
  return p;
}

async function boot() {
  progress(3, "Загрузка Python…");
  py = await loadPyodide({ indexURL: ROOT + "pyodide/" });
  py.FS.mkdirTree("/data");
  py.FS.mount(py.FS.filesystems.IDBFS, {}, "/data");
  await syncfs(true); // прочитать сохранённые данные устройства

  progress(25, "Загрузка компонентов…");
  await py.loadPackage(PACKAGES, { messageCallback: () => {}, errorCallback: (m) => post({ type: "warn", message: m }) });

  progress(55, "Загрузка NEXUS…");
  const manifest = await (await fetch(ROOT + "engine/manifest.json", { cache: "no-cache" })).json();
  const zip = await (await fetch(ROOT + "engine/" + manifest.backend)).arrayBuffer();
  py.unpackArchive(zip, "zip", { extractDir: "/nexus" });
  const wheels = manifest.wheels.map((w) => ROOT + "engine/wheels/" + w);
  py.globals.set("_wheels", py.toPy(wheels));
  await py.runPythonAsync("import micropip\nawait micropip.install(list(_wheels), deps=False)");

  progress(75, "Клиенты obzvon…");
  try {
    const r = await fetch(ROOT + "../data/leads.json", { cache: "no-cache" });
    if (r.ok) {
      py.FS.mkdirTree("/obzvon");
      py.FS.writeFile("/obzvon/leads.json", new Uint8Array(await r.arrayBuffer()));
    }
  } catch { /* без сети импорт клиентов просто недоступен */ }

  progress(85, "Запуск NEXUS…");
  py.runPython("import sys\nif '/nexus' not in sys.path: sys.path.insert(0, '/nexus')");
  eng = py.pyimport("device_engine");
  await eng.init(ROOT);
  await syncfs(false);
  progress(100, "Готово");
  post({ type: "ready", version: manifest.version });
  bgTimer = setInterval(bgTick, 4000);
}

async function handle(msg) {
  pending++;
  let res;
  try {
    const r = await eng.handle(msg.method, msg.path, py.toPy(msg.headers || {}), msg.body || undefined);
    const o = r.toJs({ dict_converter: Object.fromEntries });
    r.destroy();
    const body = o.body instanceof Uint8Array ? o.body : new Uint8Array(o.body || []);
    res = { type: "res", id: msg.id, status: o.status, headers: o.headers, body };
    if (msg.method !== "GET") scheduleSave();
    if (o.restored) {
      await syncfs(false);
      post({ type: "restored", safety: o.restored });
    }
  } catch (e) {
    res = { type: "res", id: msg.id, status: 500, headers: { "content-type": "application/json" },
      body: new TextEncoder().encode(JSON.stringify({ detail: "Ошибка движка NEXUS: " + String(e && e.message || e).slice(-400) })) };
  } finally {
    pending--;
  }
  post(res, [res.body.buffer]);
}

// Фоновая работа (отчёты, исследования, копии) — только пока приложение открыто.
function bgTick() {
  if (!eng || pending > 0) return;
  enqueue(async () => {
    const started = Date.now();
    post({ type: "busy", on: true });
    let worked = false;
    try {
      worked = eng.bg_step();
    } finally {
      post({ type: "busy", on: false, ms: Date.now() - started });
    }
    if (worked) {
      scheduleSave();
      setTimeout(bgTick, 50); // в очереди может быть ещё задача
    }
  });
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === "req") enqueue(() => handle(msg));
  else if (msg.type === "flush" && py) enqueue(() => syncfs(false));
};

boot().catch((e) => post({ type: "error", message: String(e && e.message || e).slice(-1500) }));
