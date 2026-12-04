"use client";
/** Версия для iPad: запуск движка NEXUS в браузере с экраном загрузки. На компьютере не используется. */
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BASE, DEVICE, onEngineProgress, startEngine } from "@/lib/device";
import { Button } from "./ui";

export function DeviceGate({ children, logo }: { children: ReactNode; logo: ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "error">(DEVICE ? "loading" : "ready");
  const [p, setP] = useState({ pct: 0, step: "Подготовка…" });
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!DEVICE) return;
    const off = onEngineProgress(setP);
    navigator.storage?.persist?.().catch(() => {}); // просим браузер не удалять данные NEXUS
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => {});
    startEngine().then(() => setState("ready")).catch((e) => { setErr(String(e.message || e)); setState("error"); });
    const restored = () => setTimeout(() => location.reload(), 300);
    window.addEventListener("nexus:restored", restored);
    return () => { off(); window.removeEventListener("nexus:restored", restored); };
  }, []);

  if (state === "ready") return <>{children}</>;
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="panel hud-corners relative w-full max-w-sm rounded-[24px] p-7 text-center">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="mb-4 flex justify-center">{logo}</div>
        <div className="font-display text-xl font-bold text-gradient">NEXUS AI</div>
        {state === "loading" ? (
          <>
            <div className="label-hud mt-1">Запуск на этом устройстве</div>
            <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#8957ff,#36dfff)] transition-all duration-500" style={{ width: `${Math.max(4, p.pct)}%` }} />
            </div>
            <div className="mt-3 text-sm text-mute">{p.step}</div>
            <p className="mt-4 text-xs leading-relaxed text-dim">Первый запуск скачивает около 25 МБ и может занять минуту. Дальше — быстрее. Данные хранятся только на этом устройстве.</p>
          </>
        ) : (
          <>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-bad/10 p-3 text-left text-sm text-[#ffb3c1] ring-1 ring-bad/25"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>Не удалось запустить NEXUS: {err}</span></div>
            <p className="mt-3 text-xs text-dim">Проверьте интернет (нужен для первого запуска) и попробуйте ещё раз. Ваши данные не пострадали.</p>
            <Button className="mt-4 w-full" variant="primary" onClick={() => location.reload()}><RotateCcw className="h-4 w-4" /> Попробовать снова</Button>
          </>
        )}
      </div>
    </div>
  );
}
