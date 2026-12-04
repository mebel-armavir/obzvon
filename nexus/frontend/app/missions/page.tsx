"use client";
import { ArrowLeft, ExternalLink, Plus, Rocket } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Markdown, Modal, PageHeader, Progress, Select, Spinner, StatusBadge, Tabs, Textarea } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { FILTERS, KINDS, MissionControls } from "@/components/missions";
import { useAction, useApi } from "@/lib/hooks";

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
    <Modal open={open} onClose={onClose} title="Новая миссия">
      <div className="space-y-3">
        <Field label="Задача"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Найди 20 компаний, которым нужны сайты" /></Field>
        <Field label="Подробности" hint="Ниша, города, критерии, что сохранить"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Армавир и Краснодар, малый бизнес без сайта, только с мобильными номерами…" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Тип"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Бюджет миссии, $" hint="Миссия остановится при достижении"><Input type="number" min="0.05" step="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
        </div>
        <ErrorBox error={a.error} />
        <Button variant="primary" busy={a.busy} onClick={submit}><Rocket className="h-4 w-4" /> Запустить</Button>
      </div>
    </Modal>
  );
}

function MissionDetail({ id }: { id: string }) {
  const { data: m, reload, error } = useApi<any>(`/missions/${id}`, 5000);
  const [tab, setTab] = useState<"steps" | "results" | "sources" | "report">("steps");
  if (error) return <ErrorBox error={error} />;
  if (!m) return <Spinner />;
  const r = m.results;
  return (
    <>
      <Link href="/missions/" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Все миссии</Link>
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2"><StatusBadge status={m.status} label={m.status_label} /><Badge tone="violet">{m.kind_label}</Badge>{m.origin !== "owner" && <Badge>{m.origin === "schedule" ? "автономно" : "из чата"}</Badge>}</div>
            <h1 className="text-xl font-semibold text-white">{m.title}</h1>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-400">{m.description}</p>
          </div>
          <MissionControls m={m} onDone={reload} />
        </div>
        <div className="mt-4"><Progress value={m.progress} /></div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Info label="Агенты" value={m.agent_names.join(", ") || "—"} />
          <Info label="Запуск" value={fmtDate(m.started_at)} />
          <Info label="Расход ИИ" value={`${fmtUsd(m.cost_usd)} из ${fmtUsd(m.budget_usd)}`} />
          <Info label="Завершение" value={fmtDate(m.finished_at)} />
        </div>
        {m.error && <div className="mt-3"><ErrorBox error={m.error} /></div>}
        {m.plan?.analysis && <div className="mt-3 rounded-xl bg-white/[0.03] p-3 text-sm text-slate-300"><b className="text-violet-300">Анализ CORE: </b>{m.plan.analysis}</div>}
      </Card>

      <div className="mt-4">
        <Tabs value={tab} onChange={setTab} items={[
          { key: "steps", label: "Шаги", count: m.steps.length },
          { key: "results", label: "Результаты", count: r.leads.length + r.opportunities.length + r.findings.length + r.competitors.length + r.documents.length },
          { key: "sources", label: "Источники", count: r.sources.length },
          { key: "report", label: "Отчёт" },
        ]} />
        {tab === "steps" && (m.steps.length === 0 ? <Empty>{m.status === "failed" ? "План не составлен — причина указана выше" : m.status === "cancelled" ? "Миссия отменена до начала работы" : "План ещё не составлен — миссия ждёт запуска воркером"}</Empty> : (
          <div className="space-y-3">
            {m.steps.map((s: any) => (
              <Card key={s.id}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-white">Шаг {s.position + 1}. {s.agent_name}</div>
                  <div className="flex items-center gap-2"><span className="text-xs text-slate-500">{fmtUsd(s.cost_usd)}</span><StatusBadge status={s.status} /></div>
                </div>
                <div className="mb-2 text-sm text-slate-400">{s.instruction}</div>
                {s.output && <div className="rounded-xl bg-black/30 p-3"><Markdown>{s.output}</Markdown></div>}
                {s.error && <ErrorBox error={s.error} />}
              </Card>
            ))}
          </div>
        ))}
        {tab === "results" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <ResultList title="Клиенты" items={r.leads} render={(l: any) => <Link href={`/crm/?id=${l.id}`} className="hover:text-violet-200">{l.name} · {l.city} · {l.score}/100</Link>} />
            <ResultList title="Бизнес-идеи" items={r.opportunities} render={(o: any) => <Link href="/opportunities/" className="hover:text-violet-200">{o.title} · {o.score.toFixed(0)}</Link>} />
            <ResultList title="Подтверждения" items={r.approvals} render={(a: any) => <Link href="/clients/?tab=approvals" className="hover:text-violet-200">{a.title} · {a.status}</Link>} />
            <ResultList title="Документы" items={r.documents} render={(d: any) => <Link href={`/reports/?id=${d.id}`} className="hover:text-violet-200">{d.title}</Link>} />
            <ResultList title="Конкуренты" items={r.competitors} render={(c: any) => <span>{c.name} {c.website && <a className="text-blue-300" href={c.website} target="_blank" rel="noreferrer">↗</a>}</span>} />
            <ResultList title="Выводы с источниками" items={r.findings} render={(f: any) => (
              <span>{f.claim} — <a href={f.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-300">{f.source_title || "источник"}</a>
                {!f.verified && <Badge tone="warn">не подтверждён поиском</Badge>}</span>)} />
          </div>
        )}
        {tab === "sources" && (r.sources.length === 0 ? <Empty>Источников нет</Empty> : (
          <Card>
            <ul className="space-y-1.5 text-sm">
              {r.sources.map((s: any) => (
                <li key={s.url} className="flex items-start justify-between gap-3">
                  <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="truncate text-blue-300 hover:underline">{s.title || s.url} <ExternalLink className="inline h-3 w-3" /></a>
                  <span className="shrink-0 text-xs text-slate-500">{s.published ? `опубл. ${s.published} · ` : ""}проверено {fmtDate(s.checked_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        {tab === "report" && (m.result_summary ? <Card><Markdown>{m.result_summary}</Markdown></Card> : <Empty>Отчёт появится после завершения миссии</Empty>)}
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div><div className="text-xs text-slate-500">{label}</div><div className="text-slate-200">{value}</div></div>;
}

function ResultList({ title, items, render }: { title: string; items: any[]; render: (x: any) => React.ReactNode }) {
  return (
    <Card title={`${title} (${items.length})`}>
      {items.length === 0 ? <div className="text-sm text-slate-500">—</div> : <ul className="space-y-1.5 text-sm">{items.map((x) => <li key={x.id}>{render(x)}</li>)}</ul>}
    </Card>
  );
}

function MissionList() {
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const { data, reload } = useApi<any[]>(`/missions${filter !== "all" ? `?status=${filter}` : ""}`, 6000);
  return (
    <>
      <PageHeader title="Автономные миссии" subtitle="Главный ИИ разбивает задачу, назначает агентов, проверяет результаты и пишет отчёт" icon={<Rocket className="h-5 w-5" />}
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Новая миссия</Button>} />
      <Tabs value={filter} onChange={setFilter} items={FILTERS.map((f) => ({ key: f.key, label: f.label }))} />
      {!data ? <Spinner /> : data.length === 0 ? <Empty>Миссий нет. Например: «Найди 20 компаний, которым потенциально нужны профессиональные сайты».</Empty> : (
        <div className="space-y-2">
          {data.map((m) => (
            <Card key={m.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href={`/missions/?id=${m.id}`} className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <StatusBadge status={m.status} label={m.status_label} />
                    <Badge tone="violet">{m.kind_label}</Badge>
                    <span className="text-xs text-slate-500">#{m.id} · {fmtDate(m.created_at)}</span>
                  </div>
                  <div className="truncate font-medium text-white">{m.title}</div>
                  <div className="mt-1 text-xs text-slate-500">{m.agent_names.join(", ") || "агенты будут назначены"} · {fmtUsd(m.cost_usd)} / {fmtUsd(m.budget_usd)}</div>
                  {m.error && <div className="mt-1 truncate text-xs text-red-300">{m.error}</div>}
                  <div className="mt-2"><Progress value={m.progress} /></div>
                </Link>
                <MissionControls m={m} onDone={reload} />
              </div>
            </Card>
          ))}
        </div>
      )}
      <NewMission open={open} onClose={() => { setOpen(false); reload(); }} />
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
