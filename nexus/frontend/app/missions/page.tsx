"use client";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, CircleDashed, Clock, DollarSign, ExternalLink, Loader2, Plus, Rocket, Target, Users, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { FILTERS, KINDS, MissionControls } from "@/components/missions";
import { lookFor } from "@/components/three/looks";
import { Badge, Button, Card, Empty, ErrorBox, Field, Gauge, Input, Markdown, Modal, PageHeader, Progress, Select, Spinner, StatusBadge, Tabs, Textarea, TONE_HEX, STATUS_TONE, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const STEP_LABEL: Record<string, string> = { pending: "Ожидает", running: "Выполняется", done: "Готово", failed: "Ошибка", skipped: "Пропущен", cancelled: "Отменён" };

function NewMission({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ title: "", description: "", kind: "general", budget_usd: "1" });
  const a = useAction();
  const submit = () => a.run(async () => {
    const m = await api("/missions", { body: { ...f, budget_usd: Number(f.budget_usd) } });
    onClose();
    router.push(`/missions/?id=${m.id}`);
  });
  return (
    <Modal open={open} onClose={onClose} title="Новая миссия" subtitle="NEXUS CORE составит план, назначит агентов и проверит результат">
      <div className="space-y-4">
        <Field label="Задача"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Найди 20 компаний, которым нужны сайты" /></Field>
        <Field label="Цель и подробности" hint="Ниша, города, критерии, что сохранить"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Армавир и Краснодар, малый бизнес без сайта, только с мобильными номерами…" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Тип"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Бюджет, $" hint="Миссия остановится при исчерпании"><Input type="number" step="0.1" min="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
        </div>
        <ErrorBox error={a.error} />
        <Button variant="primary" size="lg" className="w-full" busy={a.busy} onClick={submit}><Rocket className="h-4 w-4" /> Запустить миссию</Button>
      </div>
    </Modal>
  );
}

function StepIcon({ status }: { status: string }) {
  if (status === "done") return <CheckCircle2 className="h-4 w-4 text-ok" />;
  if (status === "failed") return <XCircle className="h-4 w-4 text-bad" />;
  if (status === "running") return <Loader2 className="h-4 w-4 animate-spin text-cyan" />;
  return <CircleDashed className="h-4 w-4 text-dim" />;
}

function MissionDetail({ id }: { id: string }) {
  const { data: m, reload, error } = useApi<any>(`/missions/${id}`, 5000);
  const [tab, setTab] = useState<"steps" | "results" | "sources" | "report">("steps");
  if (error) return <ErrorBox error={error} />;
  if (!m) return <Spinner label="Загрузка миссии…" />;
  const r = m.results;
  const tone = STATUS_TONE[m.status] || "slate";
  const c = TONE_HEX[tone];
  const doneSteps = m.steps.filter((s: any) => s.status === "done").length;
  return (
    <>
      <Link href="/missions/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute transition hover:text-white"><ArrowLeft className="h-4 w-4" /> Все миссии</Link>
      <section className="panel hud-corners relative mb-5 overflow-hidden rounded-[26px] p-5 sm:p-7">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl" style={{ background: c }} />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center">
          <Gauge value={m.progress} size={120} stroke={8} color={c}
            label={<div><div className="mono text-2xl font-semibold text-white">{Math.round(m.progress)}%</div><div className="text-[10px] text-mute">{doneSteps}/{m.steps.length || "—"} шагов</div></div>} />
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="mono text-xs text-dim">MISSION #{m.id}</span>
              <StatusBadge status={m.status} label={m.status_label} /><Badge tone="violet">{m.kind_label}</Badge>
              {m.origin !== "owner" && <Badge>{m.origin === "schedule" ? "автономно" : "из чата"}</Badge>}
            </div>
            <h1 className="font-display text-2xl font-semibold text-white sm:text-3xl">{m.title}</h1>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-mute"><Target className="mr-1 inline h-3.5 w-3.5 text-cyan" />{m.description}</p>
          </div>
          <MissionControls m={m} onDone={reload} />
        </div>
        <div className="relative mt-5"><Progress value={m.progress} active={m.status === "running"} tone={tone === "slate" ? "cyan" : tone} height={7} /></div>
        <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Info icon={<Users className="h-3.5 w-3.5" />} label="Агенты" value={m.agent_names.join(", ") || "назначит NEXUS CORE"} />
          <Info icon={<Clock className="h-3.5 w-3.5" />} label="Запуск" value={fmtDate(m.started_at)} />
          <Info icon={<DollarSign className="h-3.5 w-3.5" />} label="Расход ИИ" value={`${fmtUsd(m.cost_usd)} из ${fmtUsd(m.budget_usd)}`} />
          <Info icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Завершение" value={fmtDate(m.finished_at)} />
        </div>
        {m.error && <div className="relative mt-4"><ErrorBox error={m.error} /></div>}
        {m.plan?.analysis && <div className="relative mt-4 rounded-2xl bg-black/30 p-4 text-sm leading-relaxed text-slate-300 ring-1 ring-white/[0.06]"><span className="label-hud mb-1 block">Анализ NEXUS CORE</span>{m.plan.analysis}</div>}
      </section>

      <Tabs value={tab} onChange={setTab} items={[
        { key: "steps", label: "Последовательность действий", count: m.steps.length },
        { key: "results", label: "Результаты", count: r.leads.length + r.opportunities.length + r.findings.length + r.competitors.length + r.documents.length },
        { key: "sources", label: "Источники", count: r.sources.length },
        { key: "report", label: "Отчёт" },
      ]} />

      {tab === "steps" && (m.steps.length === 0 ? <Empty icon={<Rocket className="h-5 w-5" />}>{m.status === "failed" ? "План не составлен — причина указана выше" : m.status === "cancelled" ? "Миссия отменена до начала работы" : "План ещё не составлен — миссия ждёт запуска воркером"}</Empty> : (
        <ol className="relative space-y-4 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-gradient-to-b before:from-cyan/50 before:via-violet/30 before:to-transparent">
          {m.steps.map((s: any, i: number) => {
            const look = lookFor(s.agent_key);
            return (
              <motion.li key={s.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="relative pl-14">
                <span className={cx("absolute left-0 top-3 grid h-10 w-10 place-items-center rounded-2xl ring-1", s.status === "running" && "glow-cyan")} style={{ background: `radial-gradient(circle at 30% 25%, ${look.color}55, #0b0d16 75%)`, boxShadow: `inset 0 0 0 1px ${look.color}66` }}>
                  <span className="mono text-xs font-semibold text-white">{s.position + 1}</span>
                </span>
                <div className="panel rounded-2xl p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-white"><StepIcon status={s.status} />{s.agent_name}<span className="mono text-[10px] text-dim">{look.code}</span></div>
                    <div className="flex items-center gap-2"><span className="mono text-xs text-mute">{fmtUsd(s.cost_usd)}</span><StatusBadge status={s.status} label={STEP_LABEL[s.status] || s.status} /></div>
                  </div>
                  <div className="mb-2 text-sm text-slate-300">{s.instruction}</div>
                  {s.output && <details className="group rounded-xl bg-black/30 ring-1 ring-white/[0.05]" open={i === m.steps.length - 1}>
                    <summary className="cursor-pointer list-none px-3 py-2 text-xs text-cyan">Результат шага ›</summary>
                    <div className="px-3 pb-3"><Markdown>{s.output}</Markdown></div>
                  </details>}
                  {s.error && <ErrorBox error={s.error} />}
                </div>
              </motion.li>
            );
          })}
        </ol>
      ))}
      {tab === "results" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ResultList title="Клиенты" items={r.leads} render={(l: any) => <Link href={`/crm/?id=${l.id}`} className="hover:text-cyan">{l.name} · {l.city} · {l.score}/100</Link>} />
          <ResultList title="Бизнес-идеи" items={r.opportunities} render={(o: any) => <Link href="/opportunities/" className="hover:text-cyan">{o.title} · {o.score.toFixed(0)}</Link>} />
          <ResultList title="Подтверждения" items={r.approvals} render={(a: any) => <Link href="/clients/?tab=approvals" className="hover:text-cyan">{a.title} · {a.status}</Link>} />
          <ResultList title="Документы" items={r.documents} render={(d: any) => <Link href={`/reports/?id=${d.id}`} className="hover:text-cyan">{d.title}</Link>} />
          <ResultList title="Конкуренты" items={r.competitors} render={(c: any) => <span>{c.name} {c.website && <a className="text-cyan" href={c.website} target="_blank" rel="noreferrer">↗</a>}</span>} />
          <ResultList title="Выводы с источниками" items={r.findings} render={(f: any) => (
            <span>{f.claim} — <a href={f.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-[#8fd8ff]">{f.source_title || "источник"}</a>{" "}
              {!f.verified && <Badge tone="warn">не подтверждён поиском</Badge>}</span>)} />
        </div>
      )}
      {tab === "sources" && (r.sources.length === 0 ? <Empty>Источников нет</Empty> : (
        <Card>
          <ul className="divide-y divide-white/[0.05] text-sm">
            {r.sources.map((s: any) => (
              <li key={s.url} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="truncate text-[#8fd8ff] hover:underline">{s.title || s.url} <ExternalLink className="inline h-3 w-3" /></a>
                <span className="mono shrink-0 text-[11px] text-dim">{s.published ? `опубл. ${s.published} · ` : ""}проверено {fmtDate(s.checked_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {tab === "report" && (m.result_summary ? <Card><Markdown>{m.result_summary}</Markdown></Card> : <Empty>Отчёт появится после завершения миссии</Empty>)}
    </>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="rounded-2xl bg-black/25 p-3 ring-1 ring-white/[0.06]"><div className="label-hud mb-1 flex items-center gap-1.5 !text-[9.5px]"><span className="text-cyan">{icon}</span>{label}</div><div className="truncate text-sm text-slate-100" title={value}>{value}</div></div>;
}

function ResultList({ title, items, render }: { title: string; items: any[]; render: (x: any) => React.ReactNode }) {
  return (
    <Card title={<>{title} <span className="mono ml-1 text-mute">{items.length}</span></>}>
      {items.length === 0 ? <div className="text-sm text-dim">—</div> : <ul className="space-y-2 text-sm">{items.map((x) => <li key={x.id} className="rounded-lg bg-white/[0.02] px-2.5 py-1.5 ring-1 ring-white/[0.04]">{render(x)}</li>)}</ul>}
    </Card>
  );
}

function MissionCard({ m, i, onDone }: { m: any; i: number; onDone: () => void }) {
  const tone = STATUS_TONE[m.status] || "slate";
  const c = TONE_HEX[tone];
  const lead = m.agents?.[0];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.4) }}
      className="panel panel-hover group relative overflow-hidden rounded-[22px] p-4 sm:p-5">
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: c, boxShadow: `0 0 14px ${c}` }} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Link href={`/missions/?id=${m.id}`} className="flex min-w-0 flex-1 items-center gap-4">
          <Gauge value={m.progress} size={56} stroke={4} color={c} />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="mono text-[11px] text-dim">#{m.id}</span>
              <StatusBadge status={m.status} label={m.status_label} />
              <Badge tone="violet">{m.kind_label}</Badge>
              {m.origin === "schedule" && <Badge>автономно</Badge>}
            </div>
            <div className="truncate text-[15px] font-medium text-white transition group-hover:text-cyan">{m.title}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mute">
              <span className="flex items-center gap-1.5">
                {lead && <span className="h-2 w-2 rounded-full" style={{ background: lookFor(lead).color }} />}
                {m.agent_names.join(", ") || "агенты будут назначены"}
              </span>
              <span className="mono">{fmtUsd(m.cost_usd)} / {fmtUsd(m.budget_usd)}</span>
              <span className="mono">{fmtDate(m.started_at || m.created_at)}</span>
            </div>
            {m.error && <div className="mt-1 truncate text-xs text-[#ffb3c1]">{m.error}</div>}
            <div className="mt-2.5"><Progress value={m.progress} active={m.status === "running"} tone={tone === "slate" ? "cyan" : tone} height={4} /></div>
          </div>
        </Link>
        <MissionControls m={m} onDone={onDone} />
      </div>
    </motion.div>
  );
}

function MissionList() {
  const params = useSearchParams();
  const router = useRouter();
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const { data, reload } = useApi<any[]>(`/missions${filter !== "all" ? `?status=${filter}` : ""}`, 6000);
  const all = useApi<any[]>("/missions", 15000);
  useEffect(() => { if (params.get("new") === "1") setOpen(true); }, [params]);
  const count = (s: string) => (all.data || []).filter((m) => m.status === s).length;
  return (
    <>
      <PageHeader code="NX/03 · Missions" title="Автономные миссии" accent="violet" icon={<Rocket className="h-5 w-5" />}
        subtitle="NEXUS CORE разбивает задачу на шаги, назначает агентов, проверяет результаты и пишет отчёт. Прогресс — по реально выполненным шагам."
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Новая миссия</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["running", "Выполняются", "#36dfff"], ["awaiting_approval", "Ждут подтверждения", "#8957ff"], ["completed", "Завершены", "#2ee6a6"], ["failed", "Ошибки", "#ff5c7a"]] as const).map(([k, l, col]) => (
          <button key={k} onClick={() => setFilter(k)} className={cx("panel rounded-2xl p-3 text-left transition hover:-translate-y-0.5", filter === k && "glow-violet")}>
            <div className="label-hud !text-[9.5px]">{l}</div>
            <div className="mono mt-1 text-2xl text-white" style={{ textShadow: `0 0 16px ${col}` }}>{count(k)}</div>
          </button>
        ))}
      </div>
      <Tabs value={filter} onChange={setFilter} items={FILTERS.map((f) => ({ key: f.key, label: f.label }))} />
      {!data ? <Spinner /> : data.length === 0 ? <Empty icon={<Rocket className="h-5 w-5" />}>Миссий нет. Например: «Найди 20 компаний, которым потенциально нужны профессиональные сайты».</Empty> : (
        <div className="space-y-3">{data.map((m, i) => <MissionCard key={m.id} m={m} i={i} onDone={reload} />)}</div>
      )}
      <NewMission open={open} onClose={() => { setOpen(false); reload(); all.reload(); if (params.get("new")) router.replace("/missions/"); }} />
    </>
  );
}

function Router() {
  const id = useSearchParams().get("id");
  return id ? <MissionDetail id={id} /> : <MissionList />;
}

export default function MissionsPage() {
  return <Suspense fallback={<Spinner />}><Router /></Suspense>;
}
