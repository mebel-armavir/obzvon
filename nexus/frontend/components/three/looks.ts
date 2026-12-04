/** Визуальные образы агентов: цвет, форма 3D-аватара, позывной. Только оформление — данные агентов приходят с сервера. */
export type Shape =
  | "core" | "twin" | "radar" | "layers" | "star" | "knot" | "cube" | "beacon" | "coins" | "gear"
  | "capsule" | "column" | "prism" | "orbit" | "shard" | "compass";

export type Look = { color: string; accent: string; shape: Shape; code: string };

export const LOOKS: Record<string, Look> = {
  core: { color: "#8957ff", accent: "#36dfff", shape: "core", code: "NX-00" },
  partner: { color: "#b48cff", accent: "#ffd27a", shape: "twin", code: "BP-01" },
  hunter: { color: "#36dfff", accent: "#3478ff", shape: "radar", code: "CH-02" },
  market: { color: "#3478ff", accent: "#36dfff", shape: "layers", code: "MA-03" },
  competitors: { color: "#ff6fb1", accent: "#8957ff", shape: "star", code: "CA-04" },
  trends: { color: "#4cf2c4", accent: "#36dfff", shape: "knot", code: "TH-05" },
  sitebuilder: { color: "#5fa8ff", accent: "#b48cff", shape: "cube", code: "SB-06" },
  sales: { color: "#ffb547", accent: "#ff6fb1", shape: "beacon", code: "SS-07" },
  finance: { color: "#e9c46a", accent: "#4cf2c4", shape: "coins", code: "FA-08" },
  automation: { color: "#7a8cff", accent: "#36dfff", shape: "gear", code: "AE-09" },
  council_entrepreneur: { color: "#ff9f5a", accent: "#ffd27a", shape: "capsule", code: "BC-E" },
  council_finance: { color: "#e9c46a", accent: "#4cf2c4", shape: "column", code: "BC-F" },
  council_marketer: { color: "#ff6fb1", accent: "#ffb547", shape: "prism", code: "BC-M" },
  council_researcher: { color: "#36dfff", accent: "#8957ff", shape: "orbit", code: "BC-R" },
  council_critic: { color: "#ff5c7a", accent: "#ffb547", shape: "shard", code: "BC-C" },
  council_strategist: { color: "#9d7bff", accent: "#36dfff", shape: "compass", code: "BC-S" },
};

export const lookFor = (key: string): Look => LOOKS[key] || { color: "#8957ff", accent: "#36dfff", shape: "orbit", code: key.slice(0, 5).toUpperCase() };

export type AgentState = "offline" | "ready" | "thinking" | "working" | "completed" | "error";

export const STATE_META: Record<AgentState, { label: string; color: string; hint: string }> = {
  offline: { label: "Не в сети", color: "#5d6584", hint: "Агент отключён или ИИ не подключён" },
  ready: { label: "Готов", color: "#36dfff", hint: "Ожидает задачу" },
  thinking: { label: "Планирует", color: "#b48cff", hint: "Составляет план миссии" },
  working: { label: "Работает", color: "#3478ff", hint: "Выполняет задачу" },
  completed: { label: "Задача выполнена", color: "#2ee6a6", hint: "Последняя задача завершена только что" },
  error: { label: "Ошибка", color: "#ff5c7a", hint: "Последняя задача завершилась ошибкой" },
};
