/** Версия для iPad: NEXUS работает целиком в браузере. Здесь — связь интерфейса с движком (Web Worker). */
export const DEVICE = process.env.NEXT_PUBLIC_DEVICE === "1";
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

export type EngineRes = { status: number; headers: Record<string, string>; body: Uint8Array };
type Progress = { pct: number; step: string };

let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let seq = 0;
const waiting = new Map<number, (r: EngineRes) => void>();
const progressListeners = new Set<(p: Progress) => void>();
let lastProgress: Progress = { pct: 0, step: "Подготовка…" };

export function onEngineProgress(fn: (p: Progress) => void) {
  progressListeners.add(fn);
  fn(lastProgress);
  return () => { progressListeners.delete(fn); };
}

/** Запустить движок (один раз). Промис завершается, когда NEXUS готов отвечать. */
export function startEngine(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise((resolve, reject) => {
    worker = new Worker(`${BASE}/engine/nexus-worker.mjs`, { type: "module" });
    worker.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "res") {
        waiting.get(m.id)?.(m);
        waiting.delete(m.id);
      } else if (m.type === "progress") {
        lastProgress = { pct: m.pct, step: m.step };
        progressListeners.forEach((f) => f(lastProgress));
      } else if (m.type === "ready") resolve();
      else if (m.type === "error") reject(new Error(m.message));
      else if (m.type === "busy") window.dispatchEvent(new CustomEvent("nexus:busy", { detail: m }));
      else if (m.type === "restored") window.dispatchEvent(new CustomEvent("nexus:restored", { detail: m }));
      else if (m.type === "warn") console.warn(m.message);
    };
    worker.onerror = (e) => reject(new Error(e.message || "Не удалось запустить движок NEXUS"));
  });
  // Сохранить данные на устройство, когда приложение сворачивают.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") worker?.postMessage({ type: "flush" }); });
  return readyPromise;
}

export async function engineFetch(method: string, path: string, headers: Record<string, string>, body?: Uint8Array): Promise<EngineRes> {
  await startEngine();
  const id = ++seq;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ type: "req", id, method, path, headers, body }, body ? [body.buffer] : []);
  });
}
