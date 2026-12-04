"use client";
import { motion } from "framer-motion";
import { Bot, Globe, History, Settings2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Field, Input, Markdown, Modal, PageHeader, Select, Spinner, StatusBadge, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const TIERS: Record<string, string> = { economy: "Экономичная", standard: "Стандартная", power: "Мощная" };

export default function AgentsPage() {
  const { data, reload } = useApi<any[]>("/agents", 10000);
  const [edit, setEdit] = useState<any>(null);
  const [hist, setHist] = useState<{ agent: any; items: any[] } | null>(null);
  if (!data) return <Spinner />;
  const team = data.filter((a) => a.group === "team");
  const council = data.filter((a) => a.group === "council");
  const openHistory = async (a: any) => setHist({ agent: a, items: await api(`/agents/${a.key}/history`) });

  const grid = (items: any[]) => (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((a, i) => (
        <motion.div key={a.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
          className={cx("glass relative rounded-2xl p-4 transition hover:ring-1 hover:ring-violet/40", a.key === "core" && "glow-violet")}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className={cx("relative grid h-10 w-10 place-items-center rounded-xl ring-1", a.enabled ? "bg-violet/15 text-violet-300 ring-violet/30" : "bg-white/5 text-slate-500 ring-white/10")}>
                <Bot className="h-5 w-5" />
                {a.busy && <span className="absolute -right-1 -top-1 h-3 w-3 animate-pulse rounded-full bg-electric ring-2 ring-ink" />}
              </div>
              <div>
                <div className="font-medium text-white">{a.name}</div>
                <div className="text-xs text-slate-500">{a.busy ? "работает над задачей" : a.enabled ? "готов" : "отключён"}</div>
              </div>
            </div>
            <div className="flex gap-1">
              <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10" title="История" onClick={() => openHistory(a)}><History className="h-4 w-4" /></button>
              <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10" title="Настройки" onClick={() => setEdit({ ...a })}><Settings2 className="h-4 w-4" /></button>
            </div>
          </div>
          <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-slate-400">{a.role}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="violet">{TIERS[a.model_tier]}: {a.model}</Badge>
            {a.web && <Badge tone="blue"><Globe className="h-3 w-3" /> интернет</Badge>}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-xs">
            <div><div className="tabular-nums text-white">{fmtUsd(a.spent_today_usd)}</div><div className="text-slate-500">сегодня / {fmtUsd(a.daily_limit_usd)}</div></div>
            <div><div className="tabular-nums text-white">{a.tasks_done}</div><div className="text-slate-500">задач</div></div>
            <div><div className="tabular-nums text-white">{a.calls}</div><div className="text-slate-500">вызовов ИИ</div></div>
          </div>
        </motion.div>
      ))}
    </div>
  );

  const save = async () => {
    await api(`/agents/${edit.key}`, { method: "PATCH", body: { enabled: edit.enabled, model_tier: edit.model_tier, daily_limit_usd: Number(edit.daily_limit_usd), max_iterations: Number(edit.max_iterations) } });
    setEdit(null);
    reload();
  };

  return (
    <>
      <PageHeader title="Комната ИИ-агентов" subtitle="Каждый агент — отдельная роль со своими инструментами, моделью и дневным лимитом" icon={<Bot className="h-5 w-5" />} />
      {grid(team)}
      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wider text-slate-400">Бизнес-совет (независимые эксперты)</h2>
      {grid(council)}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Настройки: ${edit?.name}`}>
        {edit && (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} /> Агент включён</label>
            <Field label="Уровень модели" hint="Экономичная — простые задачи; мощная — сложный анализ. Конкретные модели задаются в настройках.">
              <Select value={edit.model_tier} onChange={(e) => setEdit({ ...edit, model_tier: e.target.value })}>
                {Object.entries(TIERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Дневной лимит, $"><Input type="number" step="0.1" min="0" value={edit.daily_limit_usd} onChange={(e) => setEdit({ ...edit, daily_limit_usd: e.target.value })} /></Field>
            <Field label="Максимум шагов за один запуск" hint="Защита от бесконечных циклов"><Input type="number" min="1" max="30" value={edit.max_iterations} onChange={(e) => setEdit({ ...edit, max_iterations: e.target.value })} /></Field>
            <div className="text-xs text-slate-500">Инструменты: {edit.tools.join(", ") || "нет"}</div>
            <Button variant="primary" onClick={save}>Сохранить</Button>
          </div>
        )}
      </Modal>

      <Modal open={!!hist} onClose={() => setHist(null)} title={`История: ${hist?.agent.name}`} wide>
        {hist && (hist.items.length === 0 ? <div className="text-sm text-slate-500">Агент ещё не выполнял задач</div> : (
          <div className="space-y-3">
            {hist.items.map((t) => (
              <div key={t.id} className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/5">
                <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                  <span>Миссия #{t.mission_id} · {fmtDate(t.started_at)}</span><StatusBadge status={t.status} />
                </div>
                <div className="mb-2 text-sm text-slate-300">{t.instruction}</div>
                {t.result && <Markdown>{t.result}</Markdown>}
                {t.error && <div className="text-sm text-red-300">{t.error}</div>}
              </div>
            ))}
          </div>
        ))}
      </Modal>
    </>
  );
}
