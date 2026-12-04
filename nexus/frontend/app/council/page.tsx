"use client";
import { Briefcase, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, Card, Empty, ErrorBox, Field, Input, Markdown, Modal, PageHeader, Progress, Spinner, StatusBadge, Textarea } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const EXPERTS = ["Предприниматель", "Финансовый аналитик", "Маркетолог", "Исследователь рынка", "Критик", "Стратег"];

export default function CouncilPage() {
  const missions = useApi<any[]>("/missions", 6000);
  const reports = useApi<any[]>("/documents?kind=council_report", 10000);
  const [f, setF] = useState({ title: "", idea: "", budget_usd: "1.5" });
  const a = useAction();
  const [view, setView] = useState<any>(null);
  const list = (missions.data || []).filter((m) => m.kind === "council");

  return (
    <>
      <PageHeader title="Бизнес-совет" subtitle="Шесть экспертов анализируют идею независимо друг от друга, затем NEXUS CORE сводит отчёт из 10 разделов" icon={<Briefcase className="h-5 w-5" />} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title="Отправить идею совету">
          <div className="space-y-3">
            <Field label="Название"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Сайты для шиномонтажей по подписке" /></Field>
            <Field label="Идея" hint="Чем подробнее — тем точнее анализ: что, для кого, цена, как планируете продавать"><Textarea className="min-h-[140px]" value={f.idea} onChange={(e) => setF({ ...f, idea: e.target.value })} /></Field>
            <Field label="Бюджет анализа, $"><Input type="number" step="0.1" min="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
            <ErrorBox error={a.error} />
            <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api("/council", { body: { ...f, budget_usd: Number(f.budget_usd) } }); setF({ title: "", idea: "", budget_usd: "1.5" }); missions.reload(); })}>
              <Users className="h-4 w-4" /> Созвать совет
            </Button>
          </div>
        </Card>
        <Card title="Состав совета">
          <ul className="space-y-2 text-sm">{EXPERTS.map((e, i) => <li key={e} className="flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-lg bg-violet/15 text-xs text-violet-300">{i + 1}</span>{e}</li>)}</ul>
          <p className="mt-3 text-xs text-slate-500">Каждый эксперт — отдельный вызов ИИ со своей ролью; эксперты не видят мнений друг друга. Исследователь, предприниматель и маркетолог ищут данные в интернете.</p>
        </Card>
      </div>

      <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wider text-slate-400">Заседания</h2>
      {list.length === 0 ? <Empty>Совет ещё не собирался</Empty> : (
        <div className="space-y-2">
          {list.map((m) => {
            const rep = reports.data?.find((r) => r.mission_id === m.id);
            return (
              <Card key={m.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><div className="font-medium text-white">{m.title}</div><div className="text-xs text-slate-500">{fmtDate(m.created_at)} · {fmtUsd(m.cost_usd)}</div></div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={m.status} label={m.status_label} />
                    {rep && <Button size="sm" variant="primary" onClick={async () => setView(await api(`/documents/${rep.id}`))}>Отчёт</Button>}
                    <Link href={`/missions/?id=${m.id}`} className="text-xs text-violet-300 hover:underline">мнения экспертов</Link>
                  </div>
                </div>
                {m.status === "running" && <div className="mt-2"><Progress value={m.progress} /></div>}
                {m.result_summary && <div className="mt-2 text-sm text-slate-300">{m.result_summary}</div>}
                {m.error && <div className="mt-2"><ErrorBox error={m.error} /></div>}
              </Card>
            );
          })}
        </div>
      )}
      <Modal open={!!view} onClose={() => setView(null)} title={view?.title || ""} wide>{view ? <Markdown>{view.content}</Markdown> : <Spinner />}</Modal>
    </>
  );
}
