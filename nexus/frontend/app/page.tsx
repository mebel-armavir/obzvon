"use client";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Bell, Brain, CheckSquare, Clock, Cpu, Lightbulb, MessageSquare, Plus, Rocket, Users, Wallet, Zap } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CostArea, HBars } from "@/components/charts";
import { lookFor, STATE_META, type AgentState } from "@/components/three/looks";
import { Badge, Button, Card, Empty, ErrorBox, Gauge, Notice, Progress, Readout, Spinner, Stat, StatusBadge, cx } from "@/components/ui";
import { DEVICE } from "@/lib/device";
import { fmtDate, fmtRub, fmtUsd } from "@/lib/api";
import { CORE_LABEL, coreStateFrom } from "@/lib/core";
import { useApi } from "@/lib/hooks";

const CoreScene = dynamic(() => import("@/components/three/CoreScene"), { ssr: false, loading: () => <div className="h-full w-full" /> });

const STAGES: Record<string, string> = {
  found: "Найден", researched: "Исследован", verified: "Проверен", proposal_ready: "Предложение готово",
  awaiting_approval: "Ждёт подтверждения", contacted: "Связались", replied: "Ответили", negotiation: "Переговоры", won: "Выиграна", lost: "Проиграна",
};
const TASK_STATUS: Record<string, string> = { running: "выполняется", done: "готово", failed: "ошибка", pending: "в очереди", cancelled: "отменено" };

export default function Dashboard() {
  const router = useRouter();
  const { data: d, error } = useApi<any>("/dashboard", 12000);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Spinner label="Сбор телеметрии…" />;

  const state = coreStateFrom(d);
  const label = CORE_LABEL[state];
  const running = (d.missions.running || 0) + (d.missions.pending || 0);
  const team: any[] = d.agents?.team || [];
  const live = d.recent_activity?.find((t: any) => t.status === "running");
  const budgetPct = (d.budget.today_usd / Math.max(0.0001, d.budget.daily_limit_usd)) * 100;
  const costSpark = (d.ai_cost_daily || []).map((x: any) => x.usd);

  return (
    <>
      {/* ═════════ Командный центр: 3D-ядро ═════════ */}
      <section className="panel hud-corners relative mb-5 overflow-hidden rounded-[28px]">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="scanline pointer-events-none absolute inset-0 opacity-30" />
        <div className="relative grid xl:grid-cols-[minmax(260px,1fr)_minmax(420px,1.5fr)_minmax(260px,1fr)]">
          {/* Левая колонка: статус ядра */}
          <div className="relative z-10 order-2 flex flex-col gap-5 p-5 sm:p-7 xl:order-1">
            <div>
              <div className="label-hud mb-2 flex items-center gap-2"><span className="h-px w-6 bg-cyan" />NX-00 · главный ИИ</div>
              <h1 className="font-display text-3xl font-bold leading-none text-white sm:text-4xl"><span className="text-gradient">NEXUS</span> CORE</h1>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <span className="pulse-dot h-2 w-2 rounded-full" style={{ background: label.color, color: label.color }} />
                <span style={{ color: label.color }} className="font-medium">{label.title}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-mute">{label.text}</p>
            </div>
            <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
              <div className="label-hud mb-2">Текущая активность</div>
              {live ? (
                <Link href={live.mission_id ? `/missions/?id=${live.mission_id}` : "/agents/"} className="group block">
                  <div className="flex items-center gap-2 text-sm text-white"><span className="h-2 w-2 rounded-full" style={{ background: lookFor(live.agent_key).color }} />{live.agent}</div>
                  <div className="mt-1 line-clamp-2 text-xs text-mute group-hover:text-slate-300">{live.instruction}</div>
                </Link>
              ) : (
                <div className="text-sm text-mute">{running ? `Миссий в очереди: ${running}` : "Сейчас задач нет"}</div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <MiniReadout label="Агенты в работе" value={`${d.agents?.working ?? 0}/${d.agents?.enabled ?? 0}`} color="#36dfff" />
              <MiniReadout label="Миссии" value={String(running)} color="#8957ff" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => router.push("/core/")}><MessageSquare className="h-4 w-4" /> Главный чат</Button>
              <Button onClick={() => router.push("/missions/?new=1")}><Plus className="h-4 w-4" /> Миссия</Button>
            </div>
          </div>

          {/* Центр: интерактивное ядро */}
          <div className="relative order-1 h-[340px] sm:h-[440px] xl:order-2 xl:h-[560px]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(closest-side,rgba(52,120,255,0.14),transparent)]" />
            <CoreScene
              state={state}
              agents={team.map((a) => ({ key: a.key, name: a.name, state: a.state }))}
              onCoreClick={() => router.push("/core/")}
              onAgentClick={(k) => router.push(`/agents/?a=${k}`)}
              className="absolute inset-0"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
              <span className="label-hud !text-[9.5px] !text-dim">нажмите на ядро — чат · на узел — агент{state === "offline" ? " · ИИ не подключён" : ""}</span>
            </div>
          </div>

          {/* Правая колонка: телеметрия */}
          <div className="relative z-10 order-3 flex flex-col gap-4 p-5 sm:p-7">
            <div className="flex items-center gap-4">
              <Gauge value={budgetPct} size={84} stroke={6} color={budgetPct > 80 ? "#ff5c7a" : budgetPct > 50 ? "#ffb547" : "#36dfff"}
                label={<div><div className="mono text-[15px] font-semibold text-white">{Math.round(budgetPct)}%</div><div className="text-[9px] text-mute">лимита</div></div>} />
              <div>
                <div className="label-hud">Расход ИИ сегодня</div>
                <div className="mono mt-1 text-xl text-white">{fmtUsd(d.budget.today_usd)}</div>
                <div className="text-xs text-mute">из {fmtUsd(d.budget.daily_limit_usd)} · месяц {fmtUsd(d.budget.month_usd)}</div>
              </div>
            </div>
            <div className="rounded-2xl bg-black/30 px-4 py-1 ring-1 ring-white/[0.06]">
              <Readout label="Провайдер" value={d.ai.ready ? ({ anthropic: "Claude API", ollama: "Ollama", gemini: "Gemini (бесплатно)", groq: "Groq (бесплатно)", openrouter: "OpenRouter (бесплатно)" } as Record<string, string>)[d.ai.provider] || d.ai.provider : "не подключён"} tone={d.ai.ready ? "ok" : "warn"} />
              <Readout label="Модель CORE" value={d.ai.core_model} mono />
              <Readout label="Фоновая работа" value={d.budget.emergency_stop ? "остановлена" : d.budget.budget_paused ? "пауза (бюджет)" : "в норме"} tone={d.budget.emergency_stop ? "bad" : d.budget.budget_paused ? "warn" : "ok"} />
              <Readout label="Сбои задач за неделю" value={d.failed_jobs_week} tone={d.failed_jobs_week ? "bad" : undefined} />
            </div>
            <Link href="/clients/?tab=approvals" className={cx("group flex items-center justify-between rounded-2xl p-4 ring-1 transition", d.approvals_pending ? "bg-violet/12 ring-violet/40 hover:bg-violet/20" : "bg-black/30 ring-white/[0.06] hover:ring-white/15")}>
              <div>
                <div className="label-hud">Ждут подтверждения</div>
                <div className="mt-1 text-2xl font-semibold text-white">{d.approvals_pending}</div>
                <div className="text-xs text-mute">внешние действия — только с вашего разрешения</div>
              </div>
              <CheckSquare className={cx("h-7 w-7 transition group-hover:scale-110", d.approvals_pending ? "text-violet" : "text-dim")} />
            </Link>
          </div>
        </div>

        {/* Полоса команды */}
        <div className="relative z-10 border-t border-white/[0.06] px-4 py-3 sm:px-7">
          <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
            <span className="label-hud mr-1 shrink-0">Команда</span>
            {team.map((a) => {
              const m = STATE_META[a.state as AgentState] || STATE_META.ready;
              const look = lookFor(a.key);
              return (
                <Link key={a.key} href={`/agents/?a=${a.key}`} className="group flex shrink-0 items-center gap-2 rounded-full bg-white/[0.03] py-1 pl-1.5 pr-3 text-xs ring-1 ring-white/[0.07] transition hover:bg-white/[0.07] hover:ring-white/20">
                  <span className="grid h-5 w-5 place-items-center rounded-full" style={{ background: `${look.color}25`, boxShadow: `inset 0 0 0 1px ${look.color}70` }}>
                    <span className={cx("h-1.5 w-1.5 rounded-full", (a.state === "working" || a.state === "thinking") && "pulse-dot")} style={{ background: m.color, color: m.color }} />
                  </span>
                  <span className="text-slate-200">{a.name}</span>
                  <span style={{ color: m.color }} className="hidden sm:inline">· {m.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {!d.ai.ready && (
        <Notice tone="warn" icon={<AlertTriangle className="h-5 w-5" />} className="mb-5">
          <b>ИИ не подключён.</b> Агенты не будут работать, пока не подключён ИИ{DEVICE ? <> — вставьте бесплатный ключ (Gemini или Groq) в <Link className="underline" href="/settings/#keys">«Настройки → Ключи»</Link>. </> : <>: <code className="mono">ANTHROPIC_API_KEY</code> в файле <code className="mono">.env</code>. </>}
          CRM, финансы, память, подтверждения и отчёты работают и без ИИ. <Link className="text-cyan underline" href="/settings/">Подробнее в настройках</Link>.
        </Notice>
      )}

      {/* ═════════ Ключевые показатели ═════════ */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/missions/"><Stat label="Миссии в работе" value={running} hint={`завершено: ${d.missions.completed || 0} · ошибок: ${d.missions.failed || 0}`} icon={<Rocket className="h-4 w-4" />} tone="violet" /></Link>
        <Link href="/crm/"><Stat label="Клиенты в CRM" value={d.leads_total} hint={`+${d.leads_new_week} за неделю`} tone="cyan" icon={<Users className="h-4 w-4" />} /></Link>
        <Link href="/opportunities/"><Stat label="Бизнес-идеи" value={d.opportunities_total} hint={`выводов с источниками за неделю: ${d.findings_week}`} tone="ok" icon={<Lightbulb className="h-4 w-4" />} /></Link>
        <Link href="/finance/"><Stat label="Расходы на ИИ, 15 дн." value={fmtUsd(costSpark.reduce((s: number, x: number) => s + x, 0))} spark={costSpark} tone="blue" icon={<Zap className="h-4 w-4" />} /></Link>
      </div>

      {/* ═════════ Рабочие панели ═════════ */}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Активные миссии" icon={<Rocket className="h-4 w-4" />} className="lg:col-span-2" actions={<Link href="/missions/" className="text-xs text-cyan hover:underline">Все миссии →</Link>}>
          {d.active_missions.length === 0 ? <Empty icon={<Rocket className="h-5 w-5" />}>Сейчас ничего не выполняется. Поставьте задачу в чате или создайте миссию.</Empty> : (
            <div className="space-y-2">
              {d.active_missions.map((m: any, i: number) => (
                <motion.div key={m.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                  <Link href={`/missions/?id=${m.id}`} className="group block rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05] transition hover:bg-white/[0.05] hover:ring-cyan/30">
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2"><span className="mono text-[11px] text-dim">#{m.id}</span><span className="truncate text-slate-100">{m.title}</span></span>
                      <span className="flex shrink-0 items-center gap-2"><span className="mono text-xs text-mute">{Math.round(m.progress)}%</span><StatusBadge status={m.status} label={m.status === "running" ? "Выполняется" : "Ожидает"} /></span>
                    </div>
                    <Progress value={m.progress} active={m.status === "running"} />
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Действия агентов" icon={<Cpu className="h-4 w-4" />} actions={<Link href="/agents/" className="text-xs text-cyan hover:underline">Агенты →</Link>}>
          {!d.recent_activity?.length ? <Empty icon={<Cpu className="h-5 w-5" />}>Агенты ещё не выполняли задач</Empty> : (
            <ol className="relative space-y-3 before:absolute before:bottom-1 before:left-[7px] before:top-1 before:w-px before:bg-gradient-to-b before:from-cyan/40 before:to-transparent">
              {d.recent_activity.map((t: any) => {
                const c = t.status === "failed" ? "#ff5c7a" : t.status === "done" ? "#2ee6a6" : t.status === "running" ? "#36dfff" : "#5d6584";
                return (
                  <li key={t.id} className="relative pl-6">
                    <span className={cx("absolute left-0 top-1 h-[15px] w-[15px] rounded-full ring-4 ring-[#0d1020]", t.status === "running" && "pulse-dot")} style={{ background: lookFor(t.agent_key).color, color: c }} />
                    <div className="flex items-center justify-between gap-2 text-xs"><span className="font-medium text-slate-100">{t.agent}</span><span style={{ color: c }}>{TASK_STATUS[t.status] || t.status}</span></div>
                    <Link href={t.mission_id ? `/missions/?id=${t.mission_id}` : "/agents/"} className="line-clamp-2 text-xs text-mute hover:text-slate-300">{t.instruction}</Link>
                    <div className="mono mt-0.5 text-[10px] text-dim">{fmtDate(t.finished_at || t.started_at)}</div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card title="Лучшие возможности" icon={<Lightbulb className="h-4 w-4" />} actions={<Link href="/opportunities/" className="text-xs text-cyan hover:underline">Все →</Link>}>
          {d.top_opportunities.length === 0 ? <Empty icon={<Lightbulb className="h-5 w-5" />}>Идей пока нет — запустите сканер возможностей</Empty> : (
            <ul className="space-y-2">
              {d.top_opportunities.map((o: any) => (
                <li key={o.id}>
                  <Link href="/opportunities/" className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/[0.04]">
                    <Gauge value={o.score} size={40} stroke={3.5} />
                    <span className="line-clamp-2 text-sm text-slate-200">{o.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Новые клиенты" icon={<Users className="h-4 w-4" />} actions={<Link href="/crm/" className="text-xs text-cyan hover:underline">CRM →</Link>}>
          {!d.recent_leads?.length ? <Empty icon={<Users className="h-5 w-5" />}>CRM пока пуста</Empty> : (
            <ul className="space-y-1">
              {d.recent_leads.map((l: any) => (
                <li key={l.id}>
                  <Link href={`/crm/?id=${l.id}`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/[0.04]">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,rgba(54,223,255,0.2),rgba(137,87,255,0.2))] text-sm font-semibold text-white ring-1 ring-white/10">{l.name.slice(0, 1)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-100">{l.name}</span><span className="block truncate text-xs text-mute">{[l.category, l.city].filter(Boolean).join(" · ")}</span></span>
                    <Badge tone={l.stage === "won" ? "ok" : l.stage === "lost" ? "bad" : "slate"}>{STAGES[l.stage] || l.stage}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Финансы · факт" icon={<Wallet className="h-4 w-4" />} actions={<Link href="/finance/" className="text-xs text-cyan hover:underline">Центр →</Link>}>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-ok/[0.07] p-3 ring-1 ring-ok/20"><div className="label-hud !text-[9.5px]">Доходы</div><div className="mt-1 text-lg font-semibold text-[#9ff5d4]">{fmtRub(d.finance.actual.income)}</div></div>
            <div className="rounded-xl bg-bad/[0.07] p-3 ring-1 ring-bad/20"><div className="label-hud !text-[9.5px]">Расходы</div><div className="mt-1 text-lg font-semibold text-[#ffb3c1]">{fmtRub(d.finance.actual.expense)}</div></div>
          </div>
          <Readout label="Чистая прибыль" value={fmtRub(d.finance.actual.profit)} tone={d.finance.actual.profit >= 0 ? "cyan" : "bad"} />
          <Readout label="Всего потрачено на ИИ" value={fmtUsd(d.finance.ai_cost_usd_total)} tone="violet" />
          <p className="mt-2 text-[11px] text-dim">Только реальные операции. Прогнозы и гипотезы — отдельно в финансовом центре.</p>
        </Card>

        <Card title="Расходы на ИИ · 15 дней" icon={<Zap className="h-4 w-4" />} className="lg:col-span-2"
          actions={<span className="mono text-xs text-mute">месяц {fmtUsd(d.budget.month_usd)} / {fmtUsd(d.budget.monthly_limit_usd)}</span>}>
          <CostArea data={d.ai_cost_daily} xKey="day" yKey="usd" />
        </Card>

        <Card title="Уведомления" icon={<Bell className="h-4 w-4" />}>
          {!d.recent_notifications?.length ? <Empty icon={<Bell className="h-5 w-5" />}>Уведомлений нет</Empty> : (
            <ul className="space-y-1">
              {d.recent_notifications.map((n: any) => (
                <li key={n.id}>
                  <Link href={n.link || "#"} className="flex gap-3 rounded-xl p-2 transition hover:bg-white/[0.04]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: n.level === "error" ? "#ff5c7a" : n.level === "warning" ? "#ffb547" : "#36dfff", boxShadow: "0 0 6px currentColor" }} />
                    <span className="min-w-0"><span className={cx("line-clamp-2 text-sm", n.read ? "text-mute" : "text-slate-100")}>{n.title}</span><span className="mono text-[10px] text-dim">{fmtDate(n.created_at)}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Воронка клиентов" icon={<ArrowUpRight className="h-4 w-4" />} className="lg:col-span-2">
          {d.leads_total === 0 ? <Empty>CRM пока пуста</Empty> : (
            <HBars label="Клиентов" data={Object.keys(STAGES).filter((k) => d.leads_by_stage[k]).map((k) => ({ name: STAGES[k], value: d.leads_by_stage[k] }))} />
          )}
        </Card>

        <Card title="Напоминания" icon={<Clock className="h-4 w-4" />}>
          {d.reminders.length === 0 ? <Empty icon={<Clock className="h-5 w-5" />}>На ближайшие сутки задач нет</Empty> : (
            <ul className="space-y-2 text-sm">
              {d.reminders.map((r: any) => (
                <li key={r.lead_id} className="rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05]">
                  <Link href={`/crm/?id=${r.lead_id}`} className="block hover:text-cyan"><b className="font-medium">{r.name}</b>: {r.next_action}</Link>
                  <span className="mono text-[10px] text-mute">{fmtDate(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-dim"><Brain className="h-3.5 w-3.5" /> Все показатели — из базы NEXUS, обновление каждые 12 секунд</div>
    </>
  );
}

function MiniReadout({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-2xl bg-black/30 p-3 ring-1 ring-white/[0.06]">
      <div className="label-hud !text-[9.5px]">{label}</div>
      <div className="mono mt-1 text-xl text-white" style={{ textShadow: `0 0 16px ${color}` }}>{value}</div>
    </div>
  );
}
