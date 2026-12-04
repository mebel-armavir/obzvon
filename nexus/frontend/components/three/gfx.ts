"use client";
import { useEffect, useState } from "react";

export type Gfx = { ready: boolean; webgl: boolean; reduced: boolean; low: boolean; mobile: boolean };

let cached: Gfx | null = null;

function detect(): Gfx {
  if (cached) return cached;
  let webgl = false;
  try {
    const c = document.createElement("canvas");
    webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    webgl = false;
  }
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const mobile = window.matchMedia?.("(max-width: 768px)").matches ?? false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 8;
  const mem = nav.deviceMemory || 8;
  const forced = localStorage.getItem("nexus:gfx");
  const low = forced === "low" ? true : forced === "high" ? false : cores <= 4 || mem <= 4 || (mobile && cores <= 6);
  cached = { ready: true, webgl, reduced, low, mobile };
  return cached;
}

/** Возможности устройства для 3D: WebGL, «уменьшить движение», слабое железо, телефон. */
export function useGfx(): Gfx {
  const [g, setG] = useState<Gfx>({ ready: false, webgl: false, reduced: false, low: false, mobile: false });
  useEffect(() => {
    const d = detect();
    setG(d);
    document.documentElement.classList.toggle("lowfx", d.low || d.reduced);
  }, []);
  return g;
}

/** Ручной выбор качества графики (Настройки → Интерфейс). */
export function setGfxMode(mode: "auto" | "low" | "high") {
  if (mode === "auto") localStorage.removeItem("nexus:gfx");
  else localStorage.setItem("nexus:gfx", mode);
  cached = null;
}

export function getGfxMode(): "auto" | "low" | "high" {
  const v = typeof window !== "undefined" ? localStorage.getItem("nexus:gfx") : null;
  return v === "low" || v === "high" ? v : "auto";
}

/** Рендерить только когда элемент виден и вкладка активна — экономит батарею. */
export function useInView<T extends Element>(ref: React.RefObject<T | null>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let inView = true;
    const upd = () => setVisible(inView && document.visibilityState === "visible");
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; upd(); }, { threshold: 0.01 });
    io.observe(el);
    document.addEventListener("visibilitychange", upd);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", upd); };
  }, [ref]);
  return visible;
}
