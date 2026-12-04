"use client";
import { RotateCcw, Workflow } from "lucide-react";
import { Badge, Button, Card, Empty, PageHeader, Spinner, StatusBadge } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const JOB_KINDS: Record<string, string> = { run_mission: "Миссия", daily_report: "Ежедневный отчёт", weekly_report: "Еженедельный отчёт", autonomous_cycle: "Автономный цикл" };

export default function AutomationPage() {
  const { data, reload } = useApi<any>("/automation", 8000);
  const audit = useApi<any[]>("/audit?limit=80", 15000);
  if (!data) return <Spinner />;
  return (
    <>
      <PageHeader title="Автоматизация" subtitle="Фоновые сценарии, очередь задач, интеграции и журнал действий" icon={<Workflow className="h-5 w-5" />} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.automations.map((a: any) => (
          <Card key={a.key} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div><div className="font-medium text-white">{a.name}</div><div className="text-xs text-slate-500">{a.schedule}</div></div>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input type="checkbox" checked={a.enabled} onChange={async (e) => { await api(`/automation/${a.key}`, { method: "PATCH", body: { enabled: e.target.checked } }); reload(); }} />
                {a.enabled ? "вкл" : "выкл"}
              </label>
            </div>
            <p className="mt-2 text-sm text-slate-400">{a.description}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Badge>Запусков: {a.run_count}</Badge>
              {a.error_count > 0 && <Badge tone="bad">Ошибок: {a.error_count}</Badge>}
              <Badge tone={a.last_status === "error" ? "bad" : "slate"}>Последний: {fmtDate(a.last_run_at)}</Badge>
            </div>
            {a.last_error && <div className="mt-2 text-xs text-red-300">{a.last_error}</div>}
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Интеграции">
          <ul className="space-y-3 text-sm">
            {data.integrations.map((i: any) => (
              <li key={i.key} className="flex items-start justify-between gap-3">
                <div><div className="text-slate-100">{i.name}</div>{!i.configured && <div className="text-xs text-slate-500">Нужно: {i.need}</div>}</div>
                <Badge tone={i.configured ? "ok" : "warn"}>{i.configured ? "подключено" : "не подключено"}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Очередь фоновых задач">
          {data.jobs.length === 0 ? <Empty>Очередь пуста</Empty> : (
            <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
              {data.jobs.map((j: any) => (
                <li key={j.id} className="rounded-xl bg-white/[0.03] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>{JOB_KINDS[j.kind] || j.kind} {j.payload?.mission_id && `#${j.payload.mission_id}`}</span>
                    <span className="flex items-center gap-2"><span className="text-xs text-slate-500">{fmtDate(j.created_at)} · попыток {j.attempts}</span><StatusBadge status={j.status} /></span>
                  </div>
                  {j.error && <div className="mt-1 text-xs text-red-300">{j.error.slice(0, 300)}</div>}
                  {["failed", "cancelled"].includes(j.status) && <Button size="sm" className="mt-1" onClick={async () => { await api(`/jobs/${j.id}/retry`, { body: {} }); reload(); }}><RotateCcw className="h-3 w-3" /> Повторить</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4" title="Журнал действий">
        {!audit.data ? <Spinner /> : (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-xs">
              <tbody>{audit.data.map((x) => (
                <tr key={x.id} className="border-t border-line/50 align-top">
                  <td className="whitespace-nowrap p-2 text-slate-500">{fmtDate(x.created_at)}</td>
                  <td className="p-2"><Badge tone={x.actor.startsWith("agent") ? "violet" : x.actor === "owner" ? "blue" : "slate"}>{x.actor}</Badge></td>
                  <td className="p-2 text-slate-200">{x.action}{x.entity && <span className="text-slate-500"> {x.entity}#{x.entity_id}</span>}</td>
                  <td className="max-w-md truncate p-2 text-slate-500">{x.details ? JSON.stringify(x.details) : ""}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
