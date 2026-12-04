"use client";
import { motion } from "framer-motion";
import { Cable, Clock, RotateCcw, ScrollText, Server, Workflow } from "lucide-react";
import { Badge, Button, Empty, PageHeader, SectionTitle, Spinner, StatusBadge, Switch, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const JOB_STATUS: Record<string, string> = { queued: "в очереди", running: "выполняется", done: "готово", failed: "ошибка", cancelled: "отменено" };
const JOB_KINDS: Record<string, string> = { run_mission: "Миссия", daily_report: "Ежедневный отчёт", weekly_report: "Еженедельный отчёт", autonomous_cycle: "Автономный цикл" };

export default function AutomationPage() {
  const { data, reload } = useApi<any>("/automation", 8000);
  const audit = useApi<any[]>("/audit?limit=80", 15000);
  if (!data) return <Spinner label="Опрос планировщика…" />;
  const failed = data.jobs.filter((j: any) => j.status === "failed").length;
  const queued = data.jobs.filter((j: any) => ["queued", "running"].includes(j.status)).length;
  return (
    <>
      <PageHeader code="NX/11 · Automation" title="Автоматизация" accent="cyan" icon={<Workflow className="h-5 w-5" />}
        subtitle="Фоновые сценарии, очередь задач, подключения и журнал всех действий системы." />

      <div className="mb-5 grid grid-cols-3 gap-3">
        <Tile l="Сценариев включено" v={`${data.automations.filter((a: any) => a.enabled).length}/${data.automations.length}`} c="#36dfff" />
        <Tile l="В очереди / в работе" v={String(queued)} c="#8957ff" />
        <Tile l="Сбоев в очереди" v={String(failed)} c={failed ? "#ff5c7a" : "#2ee6a6"} />
      </div>

      {/* Сценарии как цепь узлов */}
      <div className="relative grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.automations.map((a: any, i: number) => {
          const err = a.last_status === "error";
          const c = !a.enabled ? "#5d6584" : err ? "#ff5c7a" : "#36dfff";
          return (
            <motion.article key={a.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className={cx("panel relative overflow-hidden rounded-[22px] p-5", !a.enabled && "opacity-75")}>
              <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${c}, transparent)` }} />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="relative grid h-10 w-10 place-items-center rounded-xl" style={{ background: `${c}18`, boxShadow: `inset 0 0 0 1px ${c}55` }}>
                    <Clock className="h-4.5 w-4.5" style={{ color: c }} />
                    {a.enabled && <span className="pulse-dot absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full" style={{ background: c, color: c }} />}
                  </span>
                  <div><div className="font-medium text-white">{a.name}</div><div className="mono text-[11px] text-mute">{a.schedule}</div></div>
                </div>
                <Switch on={a.enabled} onChange={async (v) => { await api(`/automation/${a.key}`, { method: "PATCH", body: { enabled: v } }); reload(); }} />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-mute">{a.description}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white/[0.03] py-1.5 ring-1 ring-white/[0.05]"><div className="mono text-sm text-white">{a.run_count}</div><div className="text-[10px] text-dim">запусков</div></div>
                <div className="rounded-lg bg-white/[0.03] py-1.5 ring-1 ring-white/[0.05]"><div className={cx("mono text-sm", a.error_count ? "text-bad" : "text-white")}>{a.error_count}</div><div className="text-[10px] text-dim">ошибок</div></div>
                <div className="rounded-lg bg-white/[0.03] py-1.5 ring-1 ring-white/[0.05]"><div className="mono truncate px-1 text-[11px] text-white">{fmtDate(a.last_run_at)}</div><div className="text-[10px] text-dim">последний</div></div>
              </div>
              {a.last_error && <div className="mt-2 rounded-lg bg-bad/10 p-2 text-xs text-[#ffb3c1] ring-1 ring-bad/25">{a.last_error}</div>}
            </motion.article>
          );
        })}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <section className="panel rounded-[22px] p-5">
          <div className="mb-4 flex items-center gap-2"><Cable className="h-4 w-4 text-cyan" /><span className="label-hud !text-slate-200">Подключения</span></div>
          <ul className="space-y-2">
            {data.integrations.map((i: any) => (
              <li key={i.key} className="flex items-center gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
                <span className="relative flex h-8 w-14 shrink-0 items-center">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan shadow-[0_0_8px_#36dfff]" />
                  <span className={cx("h-px flex-1", i.configured ? "bg-gradient-to-r from-cyan to-ok" : "border-t border-dashed border-white/20")} />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.configured ? "#2ee6a6" : "#3a4058", boxShadow: i.configured ? "0 0 8px #2ee6a6" : "none" }} />
                </span>
                <div className="min-w-0 flex-1"><div className="text-sm text-slate-100">{i.name}</div>{!i.configured && <div className="truncate text-[11px] text-dim" title={i.need}>Нужно: {i.need}</div>}</div>
                <Badge tone={i.configured ? "ok" : "warn"}>{i.configured ? "подключено" : "нет"}</Badge>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel rounded-[22px] p-5">
          <div className="mb-4 flex items-center gap-2"><Server className="h-4 w-4 text-violet" /><span className="label-hud !text-slate-200">Очередь фоновых задач</span></div>
          {data.jobs.length === 0 ? <Empty>Очередь пуста</Empty> : (
            <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {data.jobs.map((j: any) => (
                <li key={j.id} className="rounded-xl bg-black/30 p-3 ring-1 ring-white/[0.05]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-slate-100">{JOB_KINDS[j.kind] || j.kind} {j.payload?.mission_id && <span className="mono text-mute">#{j.payload.mission_id}</span>}</span>
                    <span className="flex items-center gap-2"><span className="mono text-[11px] text-dim">{fmtDate(j.created_at)} · попыток {j.attempts}</span><StatusBadge status={j.status} label={JOB_STATUS[j.status]} /></span>
                  </div>
                  {j.error && <div className="mono mt-1.5 text-[11px] leading-relaxed text-[#ffb3c1]">{j.error.slice(0, 300)}</div>}
                  {["failed", "cancelled"].includes(j.status) && <Button size="sm" className="mt-2" onClick={async () => { await api(`/jobs/${j.id}/retry`, { body: {} }); reload(); }}><RotateCcw className="h-3 w-3" /> Повторить</Button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <SectionTitle><ScrollText className="mr-1 inline h-3 w-3" />Журнал действий · терминал</SectionTitle>
      <div className="overflow-hidden rounded-[20px] bg-[#04050a] ring-1 ring-white/[0.08]">
        <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-2">
          {["#ff5c7a", "#ffb547", "#2ee6a6"].map((c) => <span key={c} className="h-2 w-2 rounded-full" style={{ background: c }} />)}
          <span className="mono ml-2 text-[10px] text-dim">nexus://audit.log</span>
        </div>
        {!audit.data ? <Spinner /> : (
          <div className="mono max-h-[480px] overflow-auto p-4 text-[11.5px] leading-relaxed">
            {audit.data.map((x) => (
              <div key={x.id} className="flex flex-wrap gap-x-3 border-b border-white/[0.03] py-1">
                <span className="text-dim">{fmtDate(x.created_at)}</span>
                <span className={x.actor.startsWith("agent") ? "text-[#cdbbff]" : x.actor === "owner" ? "text-[#a9c4ff]" : "text-mute"}>{x.actor}</span>
                <span className="text-[#9ff5d4]">{x.action}</span>
                {x.entity && <span className="text-mute">{x.entity}#{x.entity_id}</span>}
                {x.details && <span className="min-w-0 flex-1 truncate text-dim">{JSON.stringify(x.details)}</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Tile({ l, v, c }: { l: string; v: string; c: string }) {
  return <div className="panel rounded-2xl p-3.5"><div className="label-hud !text-[9.5px]">{l}</div><div className="mono mt-1 text-2xl text-white" style={{ textShadow: `0 0 16px ${c}` }}>{v}</div></div>;
}
