"use client";
import { Download, Target } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ApprovalsPanel } from "@/components/approvals";
import { Button, Card, ErrorBox, Field, Input, PageHeader, Spinner, StatusBadge, Tabs } from "@/components/ui";
import { api, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

function Hunt() {
  const [f, setF] = useState({ niche: "", city: "", count: "10", budget_usd: "1" });
  const a = useAction();
  const [done, setDone] = useState<any>(null);
  const imp = useAction();
  const [impRes, setImpRes] = useState<any>(null);
  const missions = useApi<any[]>("/missions", 8000);
  const hunts = (missions.data || []).filter((m) => m.kind === "client_hunt").slice(0, 8);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Новый поиск клиентов">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ниша"><Input value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })} placeholder="шиномонтаж" /></Field>
            <Field label="Город"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Армавир" /></Field>
            <Field label="Сколько компаний"><Input type="number" min="1" max="30" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
            <Field label="Бюджет, $"><Input type="number" min="0.05" step="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
          </div>
          <p className="text-xs text-slate-500">Агент «Искатель клиентов» ищет в открытых источниках, сохраняет компании в CRM только с публичными контактами и ссылкой на источник, оценивает их и готовит сообщения. Сообщения уходят только после вашего подтверждения.</p>
          <ErrorBox error={a.error} />
          <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => setDone(await api("/crm/hunt", { body: { ...f, count: Number(f.count), budget_usd: Number(f.budget_usd) } })))}>
            <Target className="h-4 w-4" /> Найти клиентов
          </Button>
          {done && <div className="text-sm text-emerald-300">Миссия создана: <Link className="underline" href={`/missions/?id=${done.id}`}>#{done.id}</Link></div>}
        </div>
      </Card>
      <Card title="Последние поиски">
        {hunts.length === 0 ? <div className="text-sm text-slate-500">Пока не было</div> : (
          <ul className="space-y-2 text-sm">
            {hunts.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <Link href={`/missions/?id=${m.id}`} className="truncate hover:text-violet-200">{m.title}</Link>
                <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">{fmtUsd(m.cost_usd)} <StatusBadge status={m.status} label={m.status_label} /></span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-2 text-sm text-slate-300">Импорт клиентов из проекта obzvon (data/leads.json с готовыми демо-сайтами)</div>
          <Button busy={imp.busy} onClick={() => imp.run(async () => setImpRes(await api("/crm/import-obzvon", { body: {} })))}><Download className="h-4 w-4" /> Импортировать</Button>
          {impRes && <div className="mt-2 text-sm text-emerald-300">Добавлено: {impRes.created}, обновлено: {impRes.updated} из {impRes.total}</div>}
          <ErrorBox error={imp.error} />
        </div>
      </Card>
    </div>
  );
}

function Inner() {
  const initial = useSearchParams().get("tab") === "approvals" ? "approvals" : "hunt";
  const [tab, setTab] = useState<"hunt" | "approvals">(initial);
  return (
    <>
      <PageHeader title="Поиск клиентов" subtitle="Поиск заказчиков, персональные предложения и подтверждение каждого сообщения" icon={<Target className="h-5 w-5" />} />
      <Tabs value={tab} onChange={setTab} items={[{ key: "hunt", label: "Поиск" }, { key: "approvals", label: "Подтверждение действий" }]} />
      {tab === "hunt" ? <Hunt /> : <ApprovalsPanel />}
    </>
  );
}

export default function ClientsPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
