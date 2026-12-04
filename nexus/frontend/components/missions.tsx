"use client";
import { Pause, Play, XCircle } from "lucide-react";
import { Button, ErrorBox } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction } from "@/lib/hooks";

export const KINDS: Record<string, string> = { general: "Общая", client_hunt: "Поиск клиентов", opportunity_scan: "Поиск возможностей", research: "Исследование", council: "Бизнес-совет", site: "Создание сайта" };
export const FILTERS = [
  { key: "all", label: "Все" }, { key: "running", label: "Выполняются" }, { key: "pending", label: "Ожидают" }, { key: "awaiting_approval", label: "Ждут подтверждения" },
  { key: "completed", label: "Завершены" }, { key: "paused", label: "На паузе" }, { key: "failed", label: "Ошибки" }, { key: "cancelled", label: "Отменены" },
] as const;

export function MissionControls({ m, onDone }: { m: any; onDone: () => void }) {
  const a = useAction();
  const act = (action: string) => a.run(async () => { await api(`/missions/${m.id}/${action}`, { body: {} }); onDone(); });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {["pending", "running"].includes(m.status) && <Button size="sm" onClick={() => act("pause")} busy={a.busy}><Pause className="h-3.5 w-3.5" /> Пауза</Button>}
      {["paused", "failed"].includes(m.status) && <Button size="sm" variant="ok" onClick={() => act("resume")} busy={a.busy}><Play className="h-3.5 w-3.5" /> Продолжить</Button>}
      {!["completed", "cancelled"].includes(m.status) && <Button size="sm" variant="danger" onClick={() => act("cancel")} busy={a.busy}><XCircle className="h-3.5 w-3.5" /> Отменить</Button>}
      <ErrorBox error={a.error} />
    </div>
  );
}

