"use client";
import { Check, ExternalLink, ShieldAlert, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Spinner, StatusBadge, Tabs } from "./ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const STATUS: Record<string, string> = { pending: "Ожидает", approved: "Подтверждено", rejected: "Отклонено", executed: "Выполнено", failed: "Ошибка", expired: "Истекло" };

/** Окно подтверждения внешних действий. Ничего не выполняется без нажатия «Подтвердить». */
export function ApprovalsPanel() {
  const [status, setStatus] = useState<"pending" | "all">("pending");
  const { data, reload } = useApi<any[]>(`/approvals?status=${status}`, 10000);
  return (
    <>
      <div className="mb-4 flex gap-3 rounded-2xl bg-violet/10 p-4 text-sm text-violet-100 ring-1 ring-violet/30">
        <ShieldAlert className="h-5 w-5 shrink-0" />
        Агенты не могут отправлять сообщения, публиковать или платить. Они только готовят действие — выполнить его можете только вы. Молчание не считается согласием.
      </div>
      <Tabs value={status} onChange={setStatus} items={[{ key: "pending", label: "Ожидают решения" }, { key: "all", label: "История" }]} />
      {!data ? <Spinner /> : data.length === 0 ? <Empty>Запросов нет</Empty> : <div className="space-y-3">{data.map((a) => <ApprovalCard key={a.id} a={a} onDone={reload} />)}</div>}
    </>
  );
}

function ApprovalCard({ a, onDone }: { a: any; onDone: () => void }) {
  const act = useAction();
  const [result, setResult] = useState<any>(a.result);
  const decide = (kind: "approve" | "reject") => act.run(async () => {
    const r = await api(`/approvals/${a.id}/${kind}`, { body: kind === "reject" ? { note: "" } : {} });
    setResult(r.result);
    if (r.result?.link) window.open(r.result.link, "_blank", "noopener");
    onDone();
  });
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={a.status} label={STATUS[a.status]} />
          <Badge tone="violet">{a.action_label}</Badge>
          <span className="text-xs text-slate-500">#{a.id} · {fmtDate(a.created_at)} · запросил: {a.requested_by}</span>
        </div>
        {a.mission_id && <Link href={`/missions/?id=${a.mission_id}`} className="text-xs text-violet-300 hover:underline">Миссия #{a.mission_id}</Link>}
      </div>
      <div className="mb-3 text-base font-medium text-white">{a.title}</div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <Item k="Получатель" v={a.recipient || "—"} />
        <Item k="Канал связи" v={a.channel || "—"} />
        <Item k="Источник контакта" v={a.contact_source ? <a href={a.contact_source} className="text-blue-300 underline" target="_blank" rel="noopener noreferrer nofollow">{a.contact_source.slice(0, 60)}</a> : "—"} />
        <Item k="Стоимость отправки" v={a.cost_estimate || "—"} />
        <Item k="Причина обращения" v={a.reason || "—"} wide />
      </dl>
      <div className="mt-3 whitespace-pre-wrap rounded-xl bg-black/40 p-3 text-sm text-slate-200 ring-1 ring-white/5">{a.description}</div>
      <div className="mt-3 rounded-xl bg-warn/10 p-3 text-sm text-amber-200 ring-1 ring-warn/20"><b>Последствия: </b>{a.consequences}</div>
      {result && (
        <div className="mt-3 rounded-xl bg-white/[0.04] p-3 text-sm">
          {result.link && <a href={result.link} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-emerald-300 underline">Открыть WhatsApp и отправить <ExternalLink className="h-3.5 w-3.5" /></a>}
          {result.message && <div className="text-slate-300">{result.message}</div>}
          {result.error && <div className="text-red-300">{result.error}</div>}
          {result.path && <div className="text-slate-400">Папка: {result.path}</div>}
        </div>
      )}
      <ErrorBox error={act.error} />
      {a.status === "pending" && (
        <div className="mt-4 flex gap-2">
          <Button variant="ok" busy={act.busy} onClick={() => decide("approve")}><Check className="h-4 w-4" /> Подтвердить и выполнить</Button>
          <Button variant="danger" busy={act.busy} onClick={() => decide("reject")}><X className="h-4 w-4" /> Отклонить</Button>
        </div>
      )}
    </Card>
  );
}

function Item({ k, v, wide }: { k: string; v: React.ReactNode; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-2" : ""}><dt className="text-xs text-slate-500">{k}</dt><dd className="text-slate-200">{v}</dd></div>;
}
