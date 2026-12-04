"use client";
import { Briefcase, FileText, Gavel, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentAvatar, AvatarStage } from "@/components/three/AgentAvatar";
import { lookFor, type AgentState } from "@/components/three/looks";
import { Button, Empty, ErrorBox, Field, Input, Markdown, Modal, PageHeader, Progress, SectionTitle, Spinner, StatusBadge, Textarea } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

export default function CouncilPage() {
  const missions = useApi<any[]>("/missions", 6000);
  const reports = useApi<any[]>("/documents?kind=council_report", 10000);
  const agents = useApi<any[]>("/agents", 15000);
  const [f, setF] = useState({ title: "", idea: "", budget_usd: "1.5" });
  const a = useAction();
  const [view, setView] = useState<any>(null);
  const list = (missions.data || []).filter((m) => m.kind === "council");
  const council = (agents.data || []).filter((x) => x.group === "council");
  const sitting = list.some((m) => m.status === "running");

  return (
    <AvatarStage>
      <PageHeader code="NX/08 · Business Council" title="Бизнес-совет" accent="violet" icon={<Briefcase className="h-5 w-5" />}
        subtitle="Шесть экспертов анализируют идею независимо друг от друга, затем NEXUS CORE сводит отчёт из 10 разделов." />

      <section className="panel hud-corners relative overflow-hidden rounded-[28px] p-4 sm:p-6">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_50%,rgba(137,87,255,0.16),transparent)]" />
        <div className="relative grid gap-4 lg:grid-cols-[1fr_minmax(320px,420px)_1fr] lg:items-center">
          <Experts list={council.slice(0, 3)} />
          {/* центр «круглого стола»: идея */}
          <div className="relative rounded-[24px] bg-[#070911]/85 p-5 ring-1 ring-violet/30 shadow-[0_0_60px_-20px_rgba(137,87,255,0.8)]">
            <div className="label-hud mb-3 flex items-center gap-2"><Gavel className="h-3.5 w-3.5 text-violet" /> Идея на рассмотрение</div>
            <div className="space-y-3">
              <Field label="Название"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Сайты для шиномонтажей по подписке" /></Field>
              <Field label="Идея" hint="Что, для кого, цена, как планируете продавать"><Textarea className="min-h-[120px]" value={f.idea} onChange={(e) => setF({ ...f, idea: e.target.value })} /></Field>
              <Field label="Бюджет анализа, $"><Input type="number" step="0.1" min="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
              <ErrorBox error={a.error} />
              <Button variant="primary" size="lg" className="w-full" busy={a.busy} onClick={() => a.run(async () => { await api("/council", { body: { ...f, budget_usd: Number(f.budget_usd) } }); setF({ title: "", idea: "", budget_usd: "1.5" }); missions.reload(); })}>
                <Users className="h-4 w-4" /> Созвать совет
              </Button>
            </div>
            {sitting && <div className="mt-3 flex items-center gap-2 text-xs text-cyan"><span className="pulse-dot h-1.5 w-1.5 rounded-full bg-cyan text-cyan" />Идёт заседание</div>}
          </div>
          <Experts list={council.slice(3, 6)} />
        </div>
        <p className="relative mt-4 text-center text-xs text-dim">Каждый эксперт — отдельный вызов ИИ со своей ролью; эксперты не видят мнений друг друга. Исследователь, предприниматель и маркетолог ищут данные в интернете.</p>
      </section>

      <SectionTitle>Заседания · {list.length}</SectionTitle>
      {list.length === 0 ? <Empty icon={<Gavel className="h-5 w-5" />}>Совет ещё не собирался</Empty> : (
        <div className="space-y-3">
          {list.map((m) => {
            const rep = reports.data?.find((r) => r.mission_id === m.id);
            return (
              <article key={m.id} className="panel rounded-[20px] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0"><div className="flex items-center gap-2"><StatusBadge status={m.status} label={m.status_label} /><span className="mono text-[11px] text-dim">#{m.id}</span></div>
                    <div className="mt-1 truncate font-medium text-white">{m.title}</div><div className="mono text-xs text-mute">{fmtDate(m.created_at)} · {fmtUsd(m.cost_usd)}</div></div>
                  <div className="flex shrink-0 items-center gap-2">
                    {rep && <Button size="sm" variant="primary" onClick={async () => setView(await api(`/documents/${rep.id}`))}><FileText className="h-3.5 w-3.5" /> Отчёт совета</Button>}
                    <Link href={`/missions/?id=${m.id}`} className="text-xs text-cyan hover:underline">мнения экспертов →</Link>
                  </div>
                </div>
                {m.status === "running" && <div className="mt-3"><Progress value={m.progress} active /></div>}
                {m.result_summary && <div className="mt-3 line-clamp-3 text-sm text-slate-300">{m.result_summary}</div>}
                {m.error && <div className="mt-2"><ErrorBox error={m.error} /></div>}
              </article>
            );
          })}
        </div>
      )}
      <Modal open={!!view} onClose={() => setView(null)} title={view?.title || ""} wide>{view ? <Markdown>{view.content}</Markdown> : <Spinner />}</Modal>
    </AvatarStage>
  );
}

function Experts({ list }: { list: any[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
      {list.map((x) => {
        const look = lookFor(x.key);
        return (
          <Link key={x.key} href={`/agents/?a=${x.key}`} className="group flex flex-col items-center gap-1 rounded-2xl p-2 text-center transition hover:bg-white/[0.03] lg:flex-row lg:gap-3 lg:text-left">
            <div className="relative h-20 w-20 shrink-0 lg:h-24 lg:w-24">
              <div className="absolute inset-2 rounded-full" style={{ background: `radial-gradient(circle, ${look.color}33, transparent 70%)` }} />
              <AgentAvatar agentKey={x.key} state={x.state as AgentState} className="absolute inset-0" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white sm:text-sm">{x.name}</div>
              <div className="mono hidden text-[10px] text-dim lg:block">{look.code} · {x.model}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
