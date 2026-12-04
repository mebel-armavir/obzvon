"use client";
import { FileUp, Plus, Trash2, Wallet } from "lucide-react";
import { useRef, useState } from "react";
import { CostArea, HBars, MoneyBars } from "@/components/charts";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Stat, Tabs } from "@/components/ui";
import { api, fmtDate, fmtRub, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const NATURES = { actual: "Факт", expected: "Ожидается", forecast: "Прогноз", hypothetical: "Гипотеза" } as const;

export default function FinancePage() {
  const s = useApi<any>("/finance");
  const [nature, setNature] = useState<keyof typeof NATURES>("actual");
  const tx = useApi<any[]>(`/finance/transactions?nature=${nature}`);
  const usage = useApi<any>("/usage?limit=100");
  const [add, setAdd] = useState(false);
  const a = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<any>(null);
  const reloadAll = () => { s.reload(); tx.reload(); };
  if (!s.data) return <Spinner />;
  const d = s.data;

  const upload = (file: File) => a.run(async () => {
    const form = new FormData();
    form.append("file", file);
    setImp(await api(`/finance/import?nature=${nature}`, { form }));
    reloadAll();
  });

  return (
    <>
      <PageHeader title="Финансовый центр" subtitle={d.note} icon={<Wallet className="h-5 w-5" />}
        actions={<>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button onClick={() => fileRef.current?.click()} busy={a.busy}><FileUp className="h-4 w-4" /> Импорт CSV</Button>
          <Button variant="primary" onClick={() => setAdd(true)}><Plus className="h-4 w-4" /> Операция</Button>
        </>} />
      {imp && <div className="mb-3 rounded-xl bg-ok/10 p-3 text-sm text-emerald-200 ring-1 ring-ok/30">Импорт: добавлено {imp.created}, пропущено дубликатов {imp.skipped_duplicates}{imp.errors.length > 0 && `, ошибок ${imp.errors.length}: ${imp.errors.slice(0, 3).join("; ")}`}</div>}
      <ErrorBox error={a.error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Доходы (факт)" value={fmtRub(d.actual.income)} tone="ok" />
        <Stat label="Расходы (факт)" value={fmtRub(d.actual.expense)} tone="bad" />
        <Stat label="Чистая прибыль" value={fmtRub(d.actual.profit)} tone={d.actual.profit >= 0 ? "blue" : "bad"} />
        <Stat label="Расходы на ИИ (API)" value={fmtUsd(d.ai_cost_usd_total)} hint="по фактическим токенам" />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Ожидаемые платежи" value={fmtRub((d.expected.income || 0))} hint={`ожидаемые расходы: ${fmtRub(d.expected.expense || 0)}`} tone="warn" />
        <Stat label="Прогноз (не деньги)" value={fmtRub(d.forecast.income || 0)} hint={`прогноз расходов: ${fmtRub(d.forecast.expense || 0)}`} tone="violet" />
        <Stat label="Гипотетические сценарии" value={fmtRub(d.hypothetical.income || 0)} hint="только для расчётов «что если»" tone="violet" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="По месяцам (факт)">{d.monthly_actual.length ? <MoneyBars data={d.monthly_actual} /> : <Empty>Нет фактических операций</Empty>}</Card>
        <Card title="Расходы на ИИ по месяцам">{d.ai_cost_by_month.length ? <CostArea data={d.ai_cost_by_month} xKey="month" yKey="usd" /> : <Empty>Вызовов ИИ ещё не было</Empty>}</Card>
        <Card title="Расходы на ИИ по агентам">
          {Object.keys(d.ai_cost_by_agent).length ? <HBars data={Object.entries(d.ai_cost_by_agent).map(([k, v]) => ({ name: k, value: Number((v as number).toFixed(4)) }))} /> : <Empty>Нет данных</Empty>}
        </Card>
        <Card title="Регулярные расходы и проекты">
          {d.recurring_expenses.length === 0 ? <div className="text-sm text-slate-500">Регулярных расходов нет</div> : (
            <ul className="space-y-1 text-sm">{d.recurring_expenses.map((e: any, i: number) => <li key={i} className="flex justify-between"><span>{e.name} ({e.period})</span><span>{e.amount} {e.currency} · {e.next_due || "—"}</span></li>)}</ul>
          )}
          {Object.keys(d.by_project).length > 0 && <div className="mt-3 border-t border-line pt-3 text-sm">{Object.entries(d.by_project).map(([pid, v]: any) => <div key={pid} className="flex justify-between"><span>Проект #{pid}</span><span>{fmtRub(v.income - v.expense)}</span></div>)}</div>}
        </Card>
      </div>

      <Card className="mt-4" title="Операции">
        <Tabs value={nature} onChange={setNature} items={Object.entries(NATURES).map(([k, v]) => ({ key: k as keyof typeof NATURES, label: v }))} />
        {!tx.data ? <Spinner /> : tx.data.length === 0 ? <Empty>Операций нет</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="p-2">Дата</th><th className="p-2">Описание</th><th className="p-2">Категория</th><th className="p-2 text-right">Сумма</th><th className="p-2">Источник</th><th /></tr></thead>
              <tbody>
                {tx.data.map((t) => (
                  <tr key={t.id} className="border-t border-line/60">
                    <td className="p-2 text-slate-400">{t.occurred_on}</td><td className="p-2">{t.description}</td><td className="p-2 text-slate-400">{t.category}</td>
                    <td className={`p-2 text-right tabular-nums ${t.kind === "income" ? "text-emerald-300" : "text-red-300"}`}>{t.kind === "income" ? "+" : "−"}{t.amount.toLocaleString("ru-RU")} {t.currency}</td>
                    <td className="p-2"><Badge>{t.source}</Badge></td>
                    <td className="p-2"><button className="text-slate-500 hover:text-red-300" aria-label="Удалить" onClick={() => confirm("Удалить операцию?") && a.run(async () => { await api(`/finance/transactions/${t.id}`, { method: "DELETE" }); reloadAll(); })}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">CSV: колонки <code>date;amount;description;category;kind</code> (или «дата; сумма; описание»). Отрицательная сумма — расход. Импорт идёт в выбранную вкладку; повторный импорт тех же строк пропускается.</p>
      </Card>

      <Card className="mt-4" title="Журнал вызовов ИИ">
        {!usage.data ? <Spinner /> : usage.data.items.length === 0 ? <Empty>Вызовов не было</Empty> : (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-xs">
              <thead className="text-left uppercase text-slate-500"><tr><th className="p-2">Время</th><th className="p-2">Агент</th><th className="p-2">Модель</th><th className="p-2">Назначение</th><th className="p-2 text-right">Токены</th><th className="p-2 text-right">Поиск</th><th className="p-2 text-right">$</th></tr></thead>
              <tbody>{usage.data.items.map((u: any) => (
                <tr key={u.id} className="border-t border-line/50"><td className="p-2 text-slate-400">{fmtDate(u.created_at)}</td><td className="p-2">{u.agent_key}</td><td className="p-2 text-slate-400">{u.model}</td>
                  <td className="p-2 text-slate-400">{u.purpose}{!u.success && <span className="text-red-300"> · {u.error}</span>}</td><td className="p-2 text-right tabular-nums">{u.input_tokens}/{u.output_tokens}</td><td className="p-2 text-right">{u.web_searches}</td><td className="p-2 text-right tabular-nums">{u.cost_usd.toFixed(4)}</td></tr>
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
    <Modal open onClose={onClose} title="Новая операция">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Тип"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="income">Доход</option><option value="expense">Расход</option></Select></Field>
        <Field label="Характер" hint="Факт — реальные деньги. Остальное в факт не попадает."><Select value={f.nature} onChange={(e) => setF({ ...f, nature: e.target.value })}>{Object.entries(NATURES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Сумма, ₽"><Input type="number" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Дата"><Input type="date" value={f.occurred_on} onChange={(e) => setF({ ...f, occurred_on: e.target.value })} /></Field>
        <Field label="Категория"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Сайты, хостинг, реклама…" /></Field>
        <Field label="Описание"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
      <ErrorBox error={a.error} />
      <Button className="mt-3" variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api("/finance/transactions", { body: { ...f, amount: Number(f.amount) } }); onClose(); })}>Сохранить</Button>
    </Modal>
  );
}
