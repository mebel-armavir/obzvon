import { DEVICE, engineFetch } from "./device";

let csrf = "";

export function setCsrf(token: string) {
  csrf = token;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Raw = { status: number; contentType: string; bytes: () => Promise<ArrayBuffer>; text: () => Promise<string>; disposition: string };

async function request(path: string, opts: { method?: string; body?: unknown; form?: FormData }): Promise<Raw> {
  const method = opts.method || (opts.body !== undefined || opts.form ? "POST" : "GET");
  const headers: Record<string, string> = {};
  if (method !== "GET") headers["x-csrf-token"] = csrf;
  if (DEVICE) {
    // Версия для iPad: запрос уходит не в сеть, а в движок NEXUS внутри браузера.
    let body: Uint8Array | undefined;
    if (opts.form) {
      const packed = new Response(opts.form);
      headers["content-type"] = packed.headers.get("content-type") || "multipart/form-data";
      body = new Uint8Array(await packed.arrayBuffer());
    } else if (opts.body !== undefined) {
      headers["content-type"] = "application/json";
      body = new TextEncoder().encode(JSON.stringify(opts.body));
    }
    const r = await engineFetch(method, `/api${path}`, headers, body);
    const h = r.headers || {};
    return {
      status: r.status, contentType: h["content-type"] || "", disposition: h["content-disposition"] || "",
      bytes: async () => r.body.slice().buffer, text: async () => new TextDecoder().decode(r.body),
    };
  }
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`/api${path}`, { method, headers, body, credentials: "same-origin" });
  return {
    status: res.status, contentType: res.headers.get("content-type") || "", disposition: res.headers.get("content-disposition") || "",
    bytes: () => res.arrayBuffer(), text: () => res.text(),
  };
}

async function fail(r: Raw, path: string): Promise<never> {
  if (r.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("nexus:logout"));
  const raw = await r.text();
  let data: any = raw;
  try { data = JSON.parse(raw); } catch {}
  const detail = typeof data === "object" && data?.detail;
  const msg = Array.isArray(detail) ? detail.map((d: any) => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join("; ") : detail || `Ошибка ${r.status}`;
  throw new ApiError(r.status, msg);
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const r = await request(path, opts);
  if (r.status < 200 || r.status >= 300) return fail(r, path);
  const text = await r.text();
  return (r.contentType.includes("json") ? JSON.parse(text) : text) as T;
}

/** Скачать файл (например, резервную копию). */
export async function apiDownload(path: string, opts: { method?: string; body?: unknown } = {}): Promise<string> {
  const r = await request(path, opts);
  if (r.status < 200 || r.status >= 300) return fail(r, path);
  const name = /filename="([^"]+)"/.exec(r.disposition)?.[1] || "nexus-backup.zip";
  const url = URL.createObjectURL(new Blob([await r.bytes()], { type: r.contentType || "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return name;
}

export const fmtUsd = (v: number | undefined | null) => `$${(v ?? 0).toFixed((v ?? 0) < 1 ? 3 : 2)}`;
export const fmtRub = (v: number | undefined | null) => `${Math.round(v ?? 0).toLocaleString("ru-RU")} ₽`;
export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
