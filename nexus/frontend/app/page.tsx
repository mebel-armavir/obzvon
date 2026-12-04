"use client";
import { AlertTriangle, CheckSquare, Lightbulb, LayoutDashboard, Rocket, Users } from "lucide-react";
import Link from "next/link";
import { CostArea, HBars } from "@/components/charts";
import { Card, Empty, ErrorBox, PageHeader, Progress, Spinner, Stat, StatusBadge } from "@/components/ui";
import { fmtDate, fmtRub, fmtUsd } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const STAGES: Record<string, string> = {
  found: "Найден", researched: "Исследован", verified: "Проверен", proposal_ready: "Предложение готово",
  awaiting_approval: "Ждёт подтверждения", contacted: "Связались", replied: "Ответили", negotiation: "Переговоры", won: "Выиграна", lost: "Проиграна",
};

export default function Dashboard() {
  const { data: d, error } = useApi<any>("/dashboard", 15000);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Spinner />;
  const running = (d.missions.running || 0) + (d.missions.pending || 0);
  return (
    <>
      <PageHeader title="Главная панель" subtitle="Всё, чем сейчас занята ваша ИИ-команда" icon={<LayoutDashboard className="h-5 w-5" />} />
      {!d.ai.anthropic_configured && (
        <div className="mb-5 flex gap-3 rounded-2xl bg-warn/10 p-4 text-sm text-amber-200 ring-1 ring-warn/30">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <b>ИИ не подключён.</b> Агенты не будут работать, пока не задан ключ <code>ANTHROPIC_API_KEY</code> в файле <code>.env</code>.
            CRM, финансы, память, подтверждения и отчёты работают и без ИИ. <Link className="underline" href="/settings/">Подробнее в настройках</Link>.
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Миссии в работе" value={running} hint={`завершено: ${d.missions.completed || 0}, ошибок: ${d.missions.failed || 0}`} icon={<Rocket className="h-4 w-4" />} />
        <Stat label="Клиенты в CRM" value={d.leads_total} hint={`+${d.leads_new_week} за неделю`} tone="blue" icon={<Users className="h-4 w-4" />} />
        <Stat label="Бизнес-идеи" value={d.opportunities_total} hint={`новых выводов за неделю: ${d.findings_week}`} tone="ok" icon={<Lightbulb className="h-4 w-4" />} />
        <Link href="/clients/?tab=approvals">
          <Stat label="Ждут подтверждения" value={d.approvals_pending} hint="внешние действия — только с вашего разрешения" tone={d.approvals_pending ? "warn" : "violet"} icon={<CheckSquare className="h-4 w-4" />} />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Расходы на ИИ, 15 дней" className="lg:col-span-2" delay={0.05}
          actions={<span className="text-xs text-slate-400">месяц: {fmtUsd(d.budget.month_usd)} / {fmtUsd(d.budget.monthly_limit_usd)}</span>}>
          <CostArea data={d.ai_cost_daily} xKey="day" yKey="usd" />
        </Card>
        <Card title="Финансы (факт)" delay={0.1}>
          <div className="space-y-3 text-sm">
            <Row label="Доходы" value={fmtRub(d.finance.actual.income)} cls="text-emerald-300" />
            <Row label="Расходы" value={fmtRub(d.finance.actual.expense)} cls="text-red-300" />
            <Row label="Чистая прибыль" value={fmtRub(d.finance.actual.profit)} cls="text-white font-semibold" />
            <Row label="Всего на ИИ" value={fmtUsd(d.finance.ai_cost_usd_total)} cls="text-violet-300" />
            <Link href="/finance/" className="block pt-2 text-xs text-violet-300 hover:underline">Финансовый центр →</Link>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Активные миссии" delay={0.1} actions={<Link href="/missions/" className="text-xs text-violet-300 hover:underline">Все →</Link>}>
          {d.active_missions.length === 0 ? <Empty>Сейчас ничего не выполняется</Empty> : (
            <div className="space-y-3">
              {d.active_missions.map((m: any) => (
                <Link key={m.id} href={`/missions/?id=${m.id}`} className="block rounded-xl p-2 hover:bg-white/5">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{m.title}</span>
                    <StatusBadge status={m.status} label={m.status === "running" ? "Выполняется" : "Ожидает"} />
                  </div>
                  <Progress value={m.progress} />
                </Link>
              ))}
            </div>
          )}
        </Card>
        <Card title="Воронка клиентов" delay={0.15}>
          {d.leads_total === 0 ? <Empty>CRM пока пуста</Empty> : (
            <HBars data={Object.entries(d.leads_by_stage).map(([k, v]) => ({ name: STAGES[k] || k, value: v as number }))} />
          )}
        </Card>
        <Card title="Лучшие идеи" delay={0.2}>
          {d.top_opportunities.length === 0 ? <Empty>Идей пока нет — запустите сканер возможностей</Empty> : (
            <ul className="space-y-2">
              {d.top_opportunities.map((o: any) => (
                <li key={o.id} className="flex items-center justify-between gap-2 text-sm">
                  <Link href="/opportunities/" className="truncate hover:text-violet-200">{o.title}</Link>
                  <span className="tabular-nums text-violet-300">{o.score.toFixed(0)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Напоминания" delay={0.2}>
          {d.reminders.length === 0 ? <Empty>На ближайшие сутки задач нет</Empty> : (
            <ul className="space-y-2 text-sm">
              {d.reminders.map((r: any) => (
                <li key={r.lead_id} className="flex justify-between gap-2">
                  <Link href={`/crm/?id=${r.lead_id}`} className="hover:text-violet-200">{r.name}: {r.next_action}</Link>
                  <span className="text-xs text-slate-500">{fmtDate(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Состояние системы" delay={0.25}>
          <div className="space-y-2 text-sm">
            <Row label="ИИ-провайдер" value={d.ai.anthropic_configured ? `Claude (${d.ai.provider})` : "не подключён"} cls={d.ai.anthropic_configured ? "text-emerald-300" : "text-amber-300"} />
            <Row label="Бюджет сегодня" value={`${fmtUsd(d.budget.today_usd)} из ${fmtUsd(d.budget.daily_limit_usd)}`} />
            <Row label="Фоновая работа" value={d.budget.emergency_stop ? "экстренная остановка" : d.budget.budget_paused ? "пауза (бюджет)" : "в норме"}
              cls={d.budget.emergency_stop ? "text-red-300" : d.budget.budget_paused ? "text-amber-300" : "text-emerald-300"} />
            <Row label="Сбоев фоновых задач за неделю" value={String(d.failed_jobs_week)} cls={d.failed_jobs_week ? "text-red-300" : ""} />
          </div>
        </Card>
      </div>
    </>
  );
}

function Row({ label, value, cls = "" }: { label: string; value: string; cls?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/50 pb-2 last:border-0">
      <span className="text-slate-400">{label}</span>
      <span className={`tabular-nums ${cls}`}>{value}</span>
    </div>
  );
}
