"use client";
import { motion } from "framer-motion";
import { Bot, Cpu, Globe, History, Lock, Settings2, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AgentAvatar, AvatarStage } from "@/components/three/AgentAvatar";
import { lookFor, STATE_META, type AgentState } from "@/components/three/looks";
import { Badge, Button, ErrorBox, Field, Input, Markdown, Modal, PageHeader, Progress, Readout, SectionTitle, Select, Spinner, StatusBadge, Switch, Tabs, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const TIERS: Record<string, string> = { economy: "Экономичная", standard: "Стандартная", power: "Мощная" };
const TASK_STATUS: Record<string, string> = { running: "Выполняется", done: "Готово", failed: "Ошибка", pending: "В очереди", cancelled: "Отменено" };

function StateChip({ state }: { state: AgentState }) {
  const m = STATE_META[state] || STATE_META.ready;
  const live = state === "working" || state === "thinking";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs" title={m.hint}
      style={{ color: m.color, background: `${m.color}14`, boxShadow: `inset 0 0 0 1px ${m.color}45` }}>
      <span className={cx("h-1.5 w-1.5 rounded-full", live && "pulse-dot")} style={{ background: m.color, color: m.color }} />
      {m.label}
    </span>
  );
}

function AgentCard({ a, i, onOpen, featured }: { a: any; i: number; onOpen: () => void; featured?: boolean }) {
  const look = lookFor(a.key);
  const state = a.state as AgentState;
  const spentPct = (a.spent_today_usd / Math.max(0.0001, a.daily_limit_usd)) * 100;
  const off = state === "offline";
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.5), duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -4 }}
      className={cx("panel group relative flex w-full flex-col overflow-hidden rounded-[22px] text-left transition-shadow", featured && "lg:flex-row")}
      style={{ boxShadow: `0 30px 60px -40px ${look.color}` }}
    >
      {/* сцена аватара */}
      <div className={cx("relative shrink-0 overflow-hidden", featured ? "h-60 lg:h-auto lg:w-[44%]" : "h-48")}>
        <div className="absolute inset-0" style={{ background: `radial-gradient(70% 70% at 50% 55%, ${look.color}${off ? "10" : "2e"}, transparent 70%)` }} />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(transparent,rgba(9,11,20,0.9))]" />
        <div className="absolute inset-x-6 bottom-6 h-px" style={{ background: `linear-gradient(90deg, transparent, ${look.color}80, transparent)` }} />
        <AgentAvatar agentKey={a.key} state={state} big={featured} className="absolute inset-0" />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="mono rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] text-mute ring-1 ring-white/10">{look.code}</span>
        </div>
        <div className="absolute right-3 top-3"><StateChip state={state} /></div>
      </div>

      {/* досье */}
      <div className="relative flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: look.color, boxShadow: `0 0 10px ${look.color}` }} />
          <h3 className={cx("font-display font-semibold text-white", featured ? "text-2xl" : "text-[17px]")}>{a.name}</h3>
        </div>
        <p className={cx("mt-2 text-sm leading-relaxed text-mute", featured ? "" : "line-clamp-2 min-h-[2.6rem]")}>{a.role}</p>

        {a.last_task && (state === "working" || state === "error") && (
          <div className="mt-3 rounded-xl bg-black/30 p-2.5 text-xs ring-1 ring-white/[0.06]">
            <div className="label-hud !text-[9px]">{state === "working" ? "Текущая задача" : "Последняя ошибка"}</div>
            <div className="mt-1 line-clamp-2 text-slate-300">{state === "error" ? a.last_task.error || a.last_task.instruction : a.last_task.instruction}</div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone="violet"><Cpu className="h-3 w-3" />{TIERS[a.model_tier]}</Badge>
          <Badge><span className="mono text-[11px]">{a.model}</span></Badge>
          {a.web && <Badge tone="cyan"><Globe className="h-3 w-3" /> интернет</Badge>}
        </div>

        <div className="mt-auto pt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-mute">Расход сегодня</span>
            <span className="mono text-slate-200">{fmtUsd(a.spent_today_usd)} <span className="text-dim">/ {fmtUsd(a.daily_limit_usd)}</span></span>
          </div>
          <Progress value={spentPct} tone={spentPct > 80 ? "bad" : "cyan"} height={4} />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Mini v={a.tasks_done} l="задач" />
            <Mini v={a.calls} l="вызовов" />
            <Mini v={a.tasks_failed || 0} l="ошибок" warn={!!a.tasks_failed} />
          </div>
        </div>
      </div>
      <span className="pointer-events-none absolute inset-0 rounded-[22px] opacity-0 transition-opacity duration-500 group-hover:opacity-100" style={{ boxShadow: `inset 0 0 0 1px ${look.color}70, 0 0 40px -12px ${look.color}` }} />
    </motion.button>
  );
}

function Mini({ v, l, warn }: { v: number; l: string; warn?: boolean }) {
  return <div className="rounded-lg bg-white/[0.03] py-1.5 text-center ring-1 ring-white/[0.05]"><div className={cx("mono text-sm", warn ? "text-[#ffb3c1]" : "text-white")}>{v}</div><div className="text-[10px] text-dim">{l}</div></div>;
}

/* ─────────── Подробная панель агента ─────────── */

function AgentPanel({ a, onClose, onSaved }: { a: any; onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<"overview" | "history" | "tools" | "settings">("overview");
  const hist = useApi<any[]>(tab === "history" ? `/agents/${a.key}/history` : null);
  const [edit, setEdit] = useState({ enabled: a.enabled, model_tier: a.model_tier, daily_limit_usd: String(a.daily_limit_usd), max_iterations: String(a.max_iterations) });
  const act = useAction();
  const [saved, setSaved] = useState(false);
  const look = lookFor(a.key);
  const state = a.state as AgentState;
  const save = () => act.run(async () => {
    await api(`/agents/${a.key}`, { method: "PATCH", body: { enabled: edit.enabled, model_tier: edit.model_tier, daily_limit_usd: Number(edit.daily_limit_usd), max_iterations: Number(edit.max_iterations) } });
    setSaved(true);
    onSaved();
  });

  return (
    <Modal open onClose={onClose} title={a.name} side subtitle={<span className="mono">{look.code} · {a.group === "council" ? "Бизнес-совет" : "Команда"}</span>}>
      <div className="relative -mx-5 -mt-5 mb-5 h-56 overflow-hidden sm:-mx-7 sm:-mt-5">
        <div className="absolute inset-0" style={{ background: `radial-gradient(60% 70% at 50% 60%, ${look.color}38, transparent 70%)` }} />
        <AgentAvatar agentKey={a.key} state={state} big standalone className="absolute inset-0" />
        <div className="absolute bottom-3 left-5 sm:left-7"><StateChip state={state} /></div>
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ key: "overview", label: "Обзор" }, { key: "history", label: "История" }, { key: "tools", label: "Инструменты и права" }, { key: "settings", label: "Модель и лимиты" }]} />

      {tab === "overview" && (
        <div className="space-y-4 text-sm">
          <p className="leading-relaxed text-slate-200">{a.role}</p>
          <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <div className="label-hud mb-2">{state === "working" ? "Текущая задача" : "Последняя задача"}</div>
            {a.last_task ? (
              <>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.last_task.status} label={TASK_STATUS[a.last_task.status] || a.last_task.status} />
                  {a.last_task.mission_id && <Link href={`/missions/?id=${a.last_task.mission_id}`} className="text-xs text-cyan hover:underline">Миссия #{a.last_task.mission_id} →</Link>}
                  <span className="mono text-[11px] text-dim">{fmtDate(a.last_task.finished_at || a.last_task.started_at)}</span>
                </div>
                <div className="text-slate-300">{a.last_task.instruction}</div>
                {a.last_task.error && <div className="mt-2"><ErrorBox error={a.last_task.error} /></div>}
              </>
            ) : <div className="text-mute">Агент ещё не выполнял задач</div>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini v={a.tasks_done} l="задач готово" />
            <Mini v={a.tasks_failed || 0} l="ошибок" warn={!!a.tasks_failed} />
            <Mini v={a.calls} l="вызовов ИИ" />
            <div className="rounded-lg bg-white/[0.03] py-1.5 text-center ring-1 ring-white/[0.05]"><div className="mono text-sm text-white">{fmtUsd(a.spent_total_usd)}</div><div className="text-[10px] text-dim">всего потрачено</div></div>
          </div>
          {a.instructions && (
            <details className="group rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/[0.06]">
              <summary className="cursor-pointer list-none text-sm text-slate-200"><span className="text-cyan">›</span> Инструкция роли (системный промпт)</summary>
              <pre className="mono mt-3 max-h-72 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-mute">{a.instructions}</pre>
            </details>
          )}
        </div>
      )}

      {tab === "history" && (!hist.data ? <Spinner /> : hist.data.length === 0 ? <div className="text-sm text-mute">Агент ещё не выполнял задач</div> : (
        <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-white/10">
          {hist.data.map((t) => (
            <li key={t.id} className="relative pl-6">
              <span className="absolute left-0 top-2 h-[11px] w-[11px] rounded-full ring-4 ring-[#0c0f1b]" style={{ background: t.status === "failed" ? "#ff5c7a" : t.status === "done" ? "#2ee6a6" : "#36dfff" }} />
              <div className="rounded-2xl bg-white/[0.025] p-3 ring-1 ring-white/[0.06]">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-mute">
                  <span>{t.mission_id ? <Link className="text-cyan hover:underline" href={`/missions/?id=${t.mission_id}`}>Миссия #{t.mission_id}</Link> : "Чат"} · <span className="mono">{fmtDate(t.started_at)}</span></span>
                  <StatusBadge status={t.status} label={TASK_STATUS[t.status] || t.status} />
                </div>
                <div className="mb-2 text-sm text-slate-200">{t.instruction}</div>
                {t.result && <div className="max-h-64 overflow-auto rounded-xl bg-black/30 p-3"><Markdown>{t.result}</Markdown></div>}
                {t.tool_calls?.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{t.tool_calls.map((c: any, i: number) => <Badge key={i}><Wrench className="h-3 w-3" />{c.name}</Badge>)}</div>}
                {t.error && <div className="mt-2"><ErrorBox error={t.error} /></div>}
              </div>
            </li>
          ))}
        </ol>
      ))}

      {tab === "tools" && (
        <div className="space-y-4 text-sm">
          <div className="grid gap-2">
            {(a.tool_info || []).length === 0 && <div className="text-mute">Внутренних инструментов нет — агент только анализирует и отвечает.</div>}
            {(a.tool_info || []).map((t: any) => (
              <div key={t.name} className="flex gap-3 rounded-xl bg-white/[0.025] p-3 ring-1 ring-white/[0.06]">
                <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                <div><div className="mono text-xs text-slate-100">{t.name}</div><div className="text-xs leading-relaxed text-mute">{t.description}</div></div>
              </div>
            ))}
          </div>
          <div className="space-y-2 rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <div className="label-hud mb-1">Разрешения</div>
            <Perm ok={a.web} text={a.web ? "Поиск и чтение сайтов в интернете (найденное — недоверенные данные)" : "Без доступа к интернету"} />
            <Perm ok text="Запись только во внутреннюю базу NEXUS (CRM, память, документы)" />
            <Perm ok={false} lock text="Отправка сообщений, публикация, платежи — запрещены. Агент лишь готовит действие, выполнить его можете только вы в «Подтверждении действий»." />
            <Perm ok text={`Не больше ${a.max_iterations} шагов за запуск и ${fmtUsd(a.daily_limit_usd)} в день`} />
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="space-y-4">
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.025] p-4 ring-1 ring-white/[0.06]">
            <span><span className="block text-sm text-white">Агент включён</span><span className="text-xs text-mute">Выключенный агент не получает задач</span></span>
            <Switch on={edit.enabled} onChange={(v) => { setEdit({ ...edit, enabled: v }); setSaved(false); }} />
          </label>
          <Field label="Уровень модели" hint="Экономичная — простые задачи; мощная — сложный анализ. Конкретные модели задаются в настройках.">
            <Select value={edit.model_tier} onChange={(e) => { setEdit({ ...edit, model_tier: e.target.value }); setSaved(false); }}>
              {Object.entries(TIERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Дневной лимит, $"><Input type="number" step="0.1" min="0" value={edit.daily_limit_usd} onChange={(e) => { setEdit({ ...edit, daily_limit_usd: e.target.value }); setSaved(false); }} /></Field>
            <Field label="Максимум шагов" hint="Защита от бесконечных циклов"><Input type="number" min="1" max="30" value={edit.max_iterations} onChange={(e) => { setEdit({ ...edit, max_iterations: e.target.value }); setSaved(false); }} /></Field>
          </div>
          <div className="rounded-2xl bg-black/30 px-4 py-1 ring-1 ring-white/[0.06]">
            <Readout label="Текущая модель" value={a.model} mono />
            <Readout label="Потрачено сегодня" value={fmtUsd(a.spent_today_usd)} />
            <Readout label="Потрачено всего" value={fmtUsd(a.spent_total_usd)} />
          </div>
          <ErrorBox error={act.error} />
          <div className="flex items-center gap-3">
            <Button variant="primary" busy={act.busy} onClick={save}><Settings2 className="h-4 w-4" /> Сохранить</Button>
            {saved && <span className="text-sm text-ok">Сохранено</span>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Perm({ ok, text, lock }: { ok: boolean; text: string; lock?: boolean }) {
  return (
    <div className="flex gap-2 text-xs leading-relaxed">
      {lock ? <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" /> : <ShieldCheck className={cx("mt-0.5 h-3.5 w-3.5 shrink-0", ok ? "text-ok" : "text-dim")} />}
      <span className={ok || lock ? "text-slate-300" : "text-mute"}>{text}</span>
    </div>
  );
}

/* ─────────── Страница ─────────── */

function Inner() {
  const { data, reload } = useApi<any[]>("/agents", 8000);
  const router = useRouter();
  const params = useSearchParams();
  const openKey = params.get("a");
  const [filter, setFilter] = useState<"all" | "active" | "offline">("all");
  useEffect(() => { if (openKey) window.scrollTo({ top: 0 }); }, [openKey]);
  if (!data) return <Spinner label="Подключение к агентам…" />;
  const team = data.filter((a) => a.group === "team");
  const council = data.filter((a) => a.group === "council");
  const core = team.find((a) => a.key === "core");
  const rest = team.filter((a) => a.key !== "core").filter((a) => filter === "all" || (filter === "active" ? a.state !== "offline" : a.state === "offline"));
  const counts: Record<string, number> = data.reduce((m: Record<string, number>, a) => ({ ...m, [a.state]: (m[a.state] || 0) + 1 }), {} as Record<string, number>);
  const open = data.find((a) => a.key === openKey);
  const go = (k: string | null) => router.push(k ? `/agents/?a=${k}` : "/agents/", { scroll: false });

  return (
    <AvatarStage>
      <PageHeader code="NX/02 · Agent Room" title="Комната ИИ-агентов" accent="cyan" icon={<Bot className="h-5 w-5" />}
        subtitle="Каждый агент — цифровой сотрудник со своей ролью, моделью, инструментами и дневным лимитом. Состояния — по реальным задачам в базе." />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {(Object.keys(STATE_META) as AgentState[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.03] px-3 py-1 text-xs ring-1 ring-white/[0.07]">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATE_META[s].color, boxShadow: `0 0 6px ${STATE_META[s].color}` }} />
            <span className="text-mute">{STATE_META[s].label}</span><b className="mono font-medium text-white">{counts[s] || 0}</b>
          </span>
        ))}
      </div>

      {core && (
        <div className="mb-8">
          <AgentCard a={core} i={0} featured onOpen={() => go(core.key)} />
        </div>
      )}

      <SectionTitle aside={
        <div className="flex gap-1">
          {([["all", "Все"], ["active", "В сети"], ["offline", "Не в сети"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={cx("rounded-lg px-2.5 py-1 text-xs transition", filter === k ? "bg-white/10 text-white" : "text-mute hover:text-white")}>{l}</button>
          ))}
        </div>
      }>Операционная команда · {team.length - 1}</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rest.map((a, i) => <AgentCard key={a.key} a={a} i={i + 1} onOpen={() => go(a.key)} />)}
      </div>

      <SectionTitle className="mt-12"><Sparkles className="mr-1 inline h-3 w-3" />Бизнес-совет · независимые эксперты · {council.length}</SectionTitle>
      <p className="-mt-1 mb-4 text-sm text-mute">Эксперты работают раздельно и не видят ответы друг друга — так их мнения остаются независимыми. Созываются из раздела <Link href="/council/" className="text-cyan hover:underline">«Бизнес-совет»</Link>.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {council.map((a, i) => <AgentCard key={a.key} a={a} i={i} onOpen={() => go(a.key)} />)}
      </div>

      {open && <AgentPanel key={open.key} a={open} onClose={() => go(null)} onSaved={reload} />}
    </AvatarStage>
  );
}

export default function AgentsPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
