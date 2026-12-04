import type { CoreState } from "@/components/three/CoreScene";

/** Состояние ядра NEXUS строго по реальным данным сервера (без имитации активности). */
export function coreStateFrom(d: any, generating = false): CoreState {
  if (!d) return "offline";
  if (d.budget?.emergency_stop) return "stopped";
  if (!d.ai?.ready) return "offline";
  if (generating) return "generating";
  if (d.core_state === "thinking") return "thinking";
  const team: any[] = d.agents?.team || [];
  if (d.core_state === "working" || team.some((a) => a.state === "working")) return "working";
  return "ready";
}

export const CORE_LABEL: Record<CoreState, { title: string; text: string; color: string }> = {
  offline: { title: "Не подключён", text: "Ключ ИИ не задан — агенты не работают. CRM, финансы и подтверждения доступны.", color: "#8a93b2" },
  stopped: { title: "Экстренная остановка", text: "Фоновая работа остановлена, внешние действия заблокированы.", color: "#ff5c7a" },
  ready: { title: "В режиме ожидания", text: "Готов принять задачу.", color: "#36dfff" },
  thinking: { title: "Анализирует", text: "Составляет план миссии.", color: "#b48cff" },
  working: { title: "Выполняет задачи", text: "Агенты работают над миссиями.", color: "#3478ff" },
  generating: { title: "Генерирует ответ", text: "Формирует ответ.", color: "#7cf0ff" },
};
