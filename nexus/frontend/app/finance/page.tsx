"use client";
import { ArrowDownRight, ArrowUpRight, Cpu, FileUp, Plus, Sigma, Trash2, Wallet, Zap } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { CostArea, Donut, HBars, MoneyBars } from "@/components/charts";
import { lookFor } from "@/components/three/looks";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, Notice, PageHeader, SectionTitle, Segmented, Select, Spinner, Tabs, cx } from "@/components/ui";
import { api, fmtDate, fmtRub, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const NATURES = { actual: "Факт", expected: "Ожидается", forecast: "Прогноз", hypothetical: "Гипотеза" } as const;
type Nature = keyof typeof NATURES;
const NATURE_COLOR: Record<Nature, string> = { actual: "#2ee6a6", expected: "#ffb547", forecast: "#8957ff", hypothetical: "#b48cff" };

function MoneyTile({ label, value, color, icon, hint, big }: { label: string; value: string; color: string; icon: React.ReactNode; hint?: string; big?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] p-4 sm:p-5" style={{ background: `linear-gradient(150deg, ${color}1f, rgba(12,15,27,0.9) 55%)`, boxShadow: `inset 0 0 0 1px ${color}40, 0 24px 50px -34px ${color}` }}>
      <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full blur-2xl" style={{ background: `${color}40` }} />
      <div className="relative flex items-center justify-between"><span className="label-hud">{label}</span><span style={{ color }}>{icon}</span></div>
      <div className={cx("mono relative mt-2 font-semibold leading-none text-white", big ? "text-3xl sm:text-4xl" : "text-2xl")} style={{ textShadow: `0 0 24px ${color}80` }}>{value}</div>
      {hint && <div className="relative mt-2 text-xs text-mute">{hint}</div>}
    </div>
  );
}

function NotMoneyTile({ label, income, expense, color, note }: { label: string; income: number; expense: number; color: string; note: string }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] border border-dashed p-4" style={{ borderColor: `${color}55`, background: `repeating-linear-gradient(-45deg, ${color}08 0 10px, transparent 10px 20px), rgba(10,12,22,0.7)` }}>
      <div className="flex items-center justify-between"><span className="label-hud" style={{ color }}>{label}</span><Badge tone="slate" className="!text-[9.5px]">не деньги</Badge></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div><div className="text-[10px] text-dim">доходы</div><div className="mono text-lg text-slate-200">{fmtRub(income)}</div></div>
        <div><div className="text-[10px] text-dim">расходы</div><div className="mono text-lg text-slate-400">{fmtRub(expense)}</div></div>
      </div>
      <div className="mt-2 text-[11px] text-dim">{note}</div>
    </div>
  );
}

export default function FinancePage() {
  const s = useApi<any>("/finance");
  const agents = useApi<any[]>("/agents");
  const [nature, setNature] = useState<Nature>("actual");
  const [kind, setKind] = useState<"" | "income" | "expense">("");
  const [range, setRange] = useState({ from: "", to: "" });
  const txq = new URLSearchParams({ nature, ...(kind && { kind }), ...(range.from && { date_from: range.from }), ...(range.to && { date_to: range.to }) }).toString();
  const tx = useApi<any[]>(`/finance/transactions?${txq}`);
  const usage = useApi<any>("/usage?limit=100");
  const [add, setAdd] = useState(false);
  const a = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<any>(null);
  const names = useMemo(() => Object.fromEntries((agents.data || []).map((x) => [x.key, x.name])), [agents.data]);
  const reloadAll = () => { s.reload(); tx.reload(); };
  if (!s.data) return <Spinner label="Загрузка финансов…" />;
  const d = s.data;

  const upload = (file: File) => a.run(async () => {
    const form = new FormData();
    form.append("file", file);
    setImp(await api(`/finance/import?nature=${nature}`, { form }));
    reloadAll();
  });
  const byAgent = Object.entries(d.ai_cost_by_agent || {}).map(([k, v]) => ({ name: names[k] || k, value: Number((v as number).toFixed(4)), color: lookFor(k).color })).sort((x, y) => y.value - x.value);
  const byModel = Object.entries(d.ai_cost_by_model || {}).map(([k, v]) => ({ name: k, value: Number(v) }));
  const txSum = (tx.data || []).reduce((acc, t) => acc + (t.kind === "income" ? t.amount : -t.amount), 0);
  const quick = (days: number) => setRange({ from: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10), to: "" });

  return (
    <>
      <PageHeader code="NX/10 · Finance" title="Финансовый центр" accent="ok" icon={<Wallet className="h-5 w-5" />} subtitle={d.note}
        actions={<>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button onClick={() => fileRef.current?.click()} busy={a.busy}><FileUp className="h-4 w-4" /> Импорт CSV</Button>
          <Button variant="primary" onClick={() => setAdd(true)}><Plus className="h-4 w-4" /> Операция</Button>
        </>} />
      {imp && <Notice tone="ok" className="mb-4">Импорт: добавлено {imp.created}, пропущено дубликатов {imp.skipped_duplicates}{imp.errors.length > 0 && `, ошибок ${imp.errors.length}: ${imp.errors.slice(0, 3).join("; ")}`}</Notice>}
      <ErrorBox error={a.error} />

      {/* Реальные деньги */}
      <SectionTitle className="!mt-0">Реальные деньги · факт</SectionTitle>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MoneyTile label="Доходы" value={fmtRub(d.actual.income)} color="#2ee6a6" icon={<ArrowUpRight className="h-5 w-5" />} big />
        <MoneyTile label="Расходы" value={fmtRub(d.actual.expense)} color="#ff5c7a" icon={<ArrowDownRight className="h-5 w-5" />} big />
        <MoneyTile label="Чистая прибыль" value={fmtRub(d.actual.profit)} color={d.actual.profit >= 0 ? "#36dfff" : "#ff5c7a"} icon={<Sigma className="h-5 w-5" />} big />
        <MoneyTile label="Расходы на ИИ (API)" value={fmtUsd(d.ai_cost_usd_total)} color="#8957ff" icon={<Zap className="h-5 w-5" />} hint="по фактическим токенам, в долларах" big />
      </div>

      {/* Не деньги */}
      <SectionTitle>Ожидания, прогнозы и гипотезы · не суммируются с фактом</SectionTitle>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <NotMoneyTile label="Ожидаемые платежи" income={d.expected.income || 0} expense={d.expected.expense || 0} color={NATURE_COLOR.expected} note="Договорённости, деньги ещё не получены" />
        <NotMoneyTile label="Прогноз" income={d.forecast.income || 0} expense={d.forecast.expense || 0} color={NATURE_COLOR.forecast} note="Расчётная оценка, не обязательство" />
        <NotMoneyTile label="Гипотетические сценарии" income={d.hypothetical.income || 0} expense={d.hypothetical.expense || 0} color={NATURE_COLOR.hypothetical} note="Только для расчётов «что если»" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Динамика по месяцам · факт" icon={<ArrowUpRight className="h-4 w-4" />}>{d.monthly_actual.length ? <MoneyBars data={d.monthly_actual} /> : <Empty>Нет фактических операций</Empty>}</Card>
        <Card title="Расходы на ИИ по месяцам" icon={<Zap className="h-4 w-4" />}>{d.ai_cost_by_month.length ? <CostArea data={d.ai_cost_by_month} xKey="month" yKey="usd" height={250} /> : <Empty icon={<Zap className="h-5 w-5" />}>Вызовов ИИ ещё не было</Empty>}</Card>
        <Card title="Расходы на ИИ по агентам" icon={<Cpu className="h-4 w-4" />}>
          {byAgent.length ? <HBars data={byAgent} fmt={(v) => `$${v.toFixed(4)}`} label="Расход" /> : <Empty>Нет данных</Empty>}
        </Card>
        <Card title="Расходы на ИИ по моделям" icon={<Cpu className="h-4 w-4" />}>
          {byModel.length ? (
            <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
              <Donut data={byModel} fmt={(v) => `$${v.toFixed(4)}`} center={<div><div className="mono text-lg text-white">{fmtUsd(d.ai_cost_usd_total)}</div><div className="text-[10px] text-mute">всего</div></div>} />
              <ul className="space-y-1.5 text-sm">{byModel.map((m, i) => <li key={m.name} className="flex items-center justify-between gap-2"><span className="mono truncate text-xs text-slate-300">{m.name}</span><span className="mono text-xs text-white">{fmtUsd(m.value)}</span></li>)}</ul>
            </div>
          ) : <Empty>Нет данных</Empty>}
        </Card>
        <Card title="Регулярные расходы и проекты" className="lg:col-span-2">
          {d.recurring_expenses.length === 0 ? <div className="text-sm text-mute">Регулярных расходов нет</div> : (
            <ul className="grid gap-2 sm:grid-cols-2">{d.recurring_expenses.map((e: any, i: number) => <li key={i} className="flex justify-between rounded-xl bg-white/[0.02] p-3 text-sm ring-1 ring-white/[0.05]"><span>{e.name} <span className="text-mute">({e.period})</span></span><span className="mono">{e.amount} {e.currency} · {e.next_due || "—"}</span></li>)}</ul>
          )}
          {Object.keys(d.by_project).length > 0 && <div className="mt-3 border-t border-white/[0.06] pt-3 text-sm">{Object.entries(d.by_project).map(([pid, v]: any) => <div key={pid} className="flex justify-between py-1"><span>Проект #{pid}</span><span className="mono">{fmtRub(v.income - v.expense)}</span></div>)}</div>}
        </Card>
      </div>

      <Card className="mt-5" title="История операций">
        <Tabs value={nature} onChange={setNature} items={Object.entries(NATURES).map(([k, v]) => ({ key: k as Nature, label: v }))} />
        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-end">
          <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="С даты"><Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
            <Field label="По дату"><Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
            <Field label="Тип"><Select value={kind} onChange={(e) => setKind(e.target.value as any)}><option value="">Все</option><option value="income">Доходы</option><option value="expense">Расходы</option></Select></Field>
            <div className="flex items-end gap-1">
              <Segmented value={"" as any} onChange={(v: string) => (v === "all" ? setRange({ from: "", to: "" }) : quick(Number(v)))}
                items={[{ key: "7", label: "7д" }, { key: "30", label: "30д" }, { key: "90", label: "90д" }, { key: "all", label: "всё" }]} />
            </div>
          </div>
          <div className="rounded-xl bg-black/30 px-4 py-2 text-right ring-1 ring-white/[0.06]"><div className="label-hud !text-[9.5px]">Итог выборки</div><div className={cx("mono text-lg", txSum >= 0 ? "text-ok" : "text-bad")}>{txSum >= 0 ? "+" : "−"}{fmtRub(Math.abs(txSum))}</div></div>
        </div>
        {!tx.data ? <Spinner /> : tx.data.length === 0 ? <Empty>Операций нет</Empty> : (
          <div className="-mx-5 max-h-[520px] overflow-auto px-5">
            <table className="data-table">
              <thead><tr><th>Дата</th><th>Описание</th><th className="hidden sm:table-cell">Категория</th><th className="text-right">Сумма</th><th className="hidden sm:table-cell">Источник</th><th /></tr></thead>
              <tbody>
                {tx.data.map((t) => (
                  <tr key={t.id}>
                    <td className="mono text-xs text-mute">{t.occurred_on}</td><td>{t.description || "—"}</td><td className="hidden text-mute sm:table-cell">{t.category}</td>
                    <td className={cx("mono text-right", t.kind === "income" ? "text-ok" : "text-bad")}>{t.kind === "income" ? "+" : "−"}{t.amount.toLocaleString("ru-RU")} {t.currency}</td>
                    <td className="hidden sm:table-cell"><Badge>{t.source}</Badge></td>
                    <td><button className="text-dim transition hover:text-bad" aria-label="Удалить" onClick={() => confirm("Удалить операцию?") && a.run(async () => { await api(`/finance/transactions/${t.id}`, { method: "DELETE" }); reloadAll(); })}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-dim">CSV: колонки <code className="mono">date;amount;description;category;kind</code> (или «дата; сумма; описание»). Отрицательная сумма — расход. Импорт идёт в выбранную вкладку; повторный импорт тех же строк пропускается.</p>
      </Card>

      <Card className="mt-5" title="Журнал вызовов ИИ" icon={<Zap className="h-4 w-4" />}>
        {!usage.data ? <Spinner /> : usage.data.items.length === 0 ? <Empty>Вызовов не было</Empty> : (
          <div className="-mx-5 max-h-96 overflow-auto px-5">
            <table className="data-table text-xs">
              <thead><tr><th>Время</th><th>Агент</th><th>Модель</th><th className="hidden md:table-cell">Назначение</th><th className="text-right">Токены</th><th className="text-right">Поиск</th><th className="text-right">$</th></tr></thead>
              <tbody>{usage.data.items.map((u: any) => (
                <tr key={u.id}><td className="mono text-mute">{fmtDate(u.created_at)}</td><td>{names[u.agent_key] || u.agent_key}</td><td className="mono text-mute">{u.model}</td>
                  <td className="hidden text-mute md:table-cell">{u.purpose}{!u.success && <span className="text-bad"> · {u.error}</span>}</td><td className="mono text-right">{u.input_tokens}/{u.output_tokens}</td><td className="mono text-right">{u.web_searches}</td><td className="mono text-right">{u.cost_usd.toFixed(4)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
      {add && <AddTx onClose={() => { setAdd(false); reloadAll(); }} />}
    </>
  );
}

function AddTx({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ kind: "income", nature: "actual", amount: "", category: "", description: "", occurred_on: new Date().toISOString().slice(0, 10) });
  const a = useAction();
  return (
    <Modal open onClose={onClose} title="Новая операция" subtitle="Факт — только реальные деньги. Ожидания и прогнозы в факт не попадают.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Тип"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="income">Доход</option><option value="expense">Расход</option></Select></Field>
        <Field label="Характер"><Select value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value })}>{Object.entries(NATURES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Сумма, ₽"><Input type="number" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Дата"><Input type="date" value={f.occurred_on} onChange={(e) => setF({ ...f, occurred_on: e.target.value })} /></Field>
        <Field label="Категория"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Сайты, хостинг, реклама…" /></Field>
        <Field label="Описание"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
      <ErrorBox error={a.error} />
      <Button className="mt-4 w-full" variant="primary" size="lg" busy={a.busy} onClick={() => a.run(async () => { await api("/finance/transactions", { body: { ...f, amount: Number(f.amount) } }); onClose(); })}>Сохранить</Button>
    </Modal>
  );
}
