import { useMemo, useState } from 'react'
import { ArrowDownCircle, ArrowUpCircle, Lock, PiggyBank, Plus, Settings2, Unlock, Wallet } from 'lucide-react'
import { Bar as RBar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../store/dataStore'
import { Bar, Card, DeleteButton, Empty, Field, Input, Modal, Num, PageHeader, SearchBox, Select, Stat, Tabs } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { capitalSeries, FUN, monthStats, totals } from '../features/metrics'
import { CAT_COLORS, EXPENSE_CATS, INCOME_CATS } from '../features/finance/cats'
import { fmtDate, monthKey, monthLabel, prevMonth, today, MONTHS } from '../utils/date'
import { money, uid } from '../utils/format'
import { AX, GRID, PALETTE, TIP } from '../components/chart'
import type { Transaction, TxType } from '../types/data'

const TYPE_LABEL: Record<TxType, string> = { income: 'Доход', expense: 'Расход', toSafe: 'В сейф', fromSafe: 'Из сейфа' }
const TYPE_COLOR: Record<TxType, string> = { income: '#34d399', expense: '#fb7185', toSafe: '#22d3ee', fromSafe: '#fbbf24' }

function TxForm({ open, onClose, edit, preset }: { open: boolean; onClose: () => void; edit?: Transaction; preset?: Partial<Transaction> }) {
  const { add, update } = useData()
  const init = edit ?? { id: '', type: 'expense' as TxType, amount: 0, category: EXPENSE_CATS[0], date: today(), note: '', ...preset }
  const [v, setV] = useState<Transaction>(init as Transaction)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? '') + open + JSON.stringify(preset ?? {})
  if (k !== key) { setKey(k); setV(init as Transaction) }
  const cats = v.type === 'income' ? INCOME_CATS : v.type === 'expense' ? EXPENSE_CATS : ['Сейф']
  const save = () => {
    if (!(v.amount > 0)) return
    const item = { ...v, category: cats.includes(v.category) ? v.category : cats[0] }
    if (edit) update('transactions', edit.id, item)
    else add('transactions', { ...item, id: uid() })
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Изменить запись' : 'Новая запись'}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="grid grid-cols-4 gap-1.5">
          {(Object.keys(TYPE_LABEL) as TxType[]).map((t) => (
            <button type="button" key={t} onClick={() => setV({ ...v, type: t, category: t === 'income' ? INCOME_CATS[0] : t === 'expense' ? EXPENSE_CATS[0] : 'Сейф' })}
              className={`rounded-xl border py-2 text-xs transition ${v.type === t ? 'text-white' : 'border-white/[0.06] text-mute'}`} style={v.type === t ? { borderColor: TYPE_COLOR[t], background: TYPE_COLOR[t] + '22' } : undefined}>{TYPE_LABEL[t]}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Сумма, ₽"><Input type="number" min="0" inputMode="decimal" autoFocus value={v.amount || ''} onChange={(e) => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Дата"><Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        </div>
        {cats.length > 1 && <Field label="Категория"><Select value={v.category} onChange={(c) => setV({ ...v, category: c })} options={cats.map((c) => ({ value: c, label: c }))} /></Field>}
        <Field label="Комментарий"><Input value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="За что / от кого" /></Field>
        <button className="btn-primary w-full" disabled={!(v.amount > 0)}>{edit ? 'Сохранить' : 'Добавить'}</button>
      </form>
    </Modal>
  )
}

function FinanceSettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { finance, setFinance } = useData()
  const [budgetCat, setBudgetCat] = useState(EXPENSE_CATS[1])
  return (
    <Modal open={open} onClose={onClose} title="Правила денег">
      <div className="space-y-4">
        <Field label="Цель дохода в месяц, ₽"><Input type="number" min="0" value={finance.incomeGoal} onChange={(e) => setFinance({ incomeGoal: Number(e.target.value) })} /></Field>
        <Field label="Лимит на гулянки в месяц, ₽"><Input type="number" min="0" value={finance.funLimit} onChange={(e) => setFinance({ funLimit: Number(e.target.value), budgets: { ...finance.budgets, [FUN]: Number(e.target.value) } })} /></Field>
        <Field label={`Откладывать в сейф: ${finance.safePercent}% каждого дохода`}><input type="range" min={0} max={80} step={5} value={finance.safePercent} onChange={(e) => setFinance({ safePercent: Number(e.target.value) })} className="w-full" /></Field>
        <div>
          <div className="mb-2 text-xs text-mute">Лимиты по категориям</div>
          <div className="space-y-1.5">
            {Object.entries(finance.budgets).map(([c, n]) => (
              <div key={c} className="flex items-center gap-2"><span className="flex-1 text-sm text-silver">{c}</span>
                <Input type="number" min="0" value={n} onChange={(e) => setFinance({ budgets: { ...finance.budgets, [c]: Number(e.target.value) } })} className="!w-28 !py-1.5" />
                <DeleteButton what={`лимит «${c}»`} onConfirm={() => { const b = { ...finance.budgets }; delete b[c]; setFinance({ budgets: b }) }} /></div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Select value={budgetCat} onChange={setBudgetCat} options={EXPENSE_CATS.filter((c) => !(c in finance.budgets)).map((c) => ({ value: c, label: c }))} />
            <button className="btn-ghost" onClick={() => budgetCat && !(budgetCat in finance.budgets) && setFinance({ budgets: { ...finance.budgets, [budgetCat]: 1000 } })}><Plus size={16} /></button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

export default function Finance() {
  const { transactions, finance, remove } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Transaction; preset?: Partial<Transaction> }>({ open: false })
  const [settings, setSettings] = useState(false)
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | TxType>('all')
  const [month, setMonth] = useState(monthKey(today()))
  const [cat, setCat] = useState('all')
  const [sort, setSort] = useState<'date' | 'amount'>('date')

  const t = totals(transactions)
  const m = monthStats(transactions, month)
  const pm = monthStats(transactions, prevMonth(month))
  const series = useMemo(() => capitalSeries(transactions, 6).map((x) => ({ ...x, name: MONTHS[Number(x.month.slice(5)) - 1].slice(0, 3) })), [transactions])
  const months = useMemo(() => [...new Set([monthKey(today()), ...transactions.map((x) => monthKey(x.date))])].sort().reverse(), [transactions])
  const pie = Object.entries(m.byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const suggest = Math.max(0, Math.round(m.income * finance.safePercent / 100 - Math.max(0, m.saved)))

  const list = transactions
    .filter((x) => month === 'all' || monthKey(x.date) === month)
    .filter((x) => type === 'all' || x.type === type)
    .filter((x) => cat === 'all' || x.category === cat)
    .filter((x) => !q || (x.note + ' ' + x.category).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === 'date' ? b.date.localeCompare(a.date) : b.amount - a.amount))

  const diff = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}% к прошлому` : 'нет данных за прошлый')

  return (
    <div className="page">
      <PageHeader title="Финансы" subtitle="Капитал, сейф и лимит на гулянки. Каждый доход — сразу часть в сейф." emblem={<Emblem kind="shield" />}
        actions={<>
          <button className="btn-ghost" onClick={() => setSettings(true)}><Settings2 size={16} />Правила</button>
          <button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Запись</button>
        </>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat label="Капитал" value={<><Num value={t.capital} /> ₽</>} hint="всё: свободные + сейф" /></Card>
        <Card delay={0.05}><Stat label="Свободные деньги" value={<><Num value={t.cash} /> ₽</>} hint="можно тратить по плану" /></Card>
        <Card delay={0.1}><Stat label="Сейф" accent="#22d3ee" value={<><Num value={t.safe} /> ₽</>} hint={<span className="flex items-center gap-1"><Lock size={11} />не трогать без цели</span>} /></Card>
        <Card delay={0.15}><Stat label={`Доход · ${monthLabel(month)}`} accent="#34d399" value={<><Num value={m.income} /> ₽</>} hint={<><Bar value={finance.incomeGoal ? m.income / finance.incomeGoal : 0} className="mb-1 mt-2" />цель {money(finance.incomeGoal)}</>} /></Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="label mb-3 flex items-center gap-2"><PiggyBank size={14} className="text-cyan" />Сейф</div>
          <p className="text-sm text-silver">Правило: {finance.safePercent}% каждого дохода — в сейф.</p>
          {suggest > 0
            ? <p className="mt-2 text-sm text-mute">В этом месяце осталось отложить <span className="text-cyan">{money(suggest)}</span>.</p>
            : <p className="mt-2 text-sm text-emerald-300">Норма этого месяца отложена.</p>}
          <div className="mt-4 flex gap-2">
            <button className="btn-primary flex-1 !px-3" onClick={() => setForm({ open: true, preset: { type: 'toSafe', amount: suggest, category: 'Сейф', note: 'Отложено в сейф' } })}><Lock size={15} />Отложить</button>
            <button className="btn-ghost !px-3" onClick={() => setForm({ open: true, preset: { type: 'fromSafe', category: 'Сейф', note: '' } })}><Unlock size={15} />Взять</button>
          </div>
        </Card>
        <Card className="lg:col-span-2" delay={0.05}>
          <div className="label mb-3">Лимиты месяца</div>
          <div className="space-y-3">
            {Object.entries(finance.budgets).map(([c, lim]) => {
              const spent = m.byCat[c] ?? 0, p = lim ? spent / lim : 0
              return (
                <div key={c}>
                  <div className="flex justify-between text-sm"><span className="text-silver">{c === FUN ? '🎉 ' : ''}{c}</span><span className={p >= 1 ? 'text-rose-300' : 'text-mute'}>{money(spent)} / {money(lim)}</span></div>
                  <Bar value={p} className="mt-1.5 !h-2" color={p >= 1 ? '#fb7185' : p >= 0.8 ? '#fbbf24' : undefined} />
                </div>
              )
            })}
            {!Object.keys(finance.budgets).length && <p className="text-sm text-mute">Добавь лимиты в «Правила».</p>}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="label mb-3">Доходы и расходы · 6 месяцев</div>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={series} barGap={4}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="name" {...AX} /><YAxis {...AX} width={44} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}к` : v)} />
                <Tooltip {...TIP} formatter={(v: number) => money(v)} />
                <Legend wrapperStyle={{ fontSize: 12, color: '#9aa3b8' }} />
                <RBar dataKey="income" name="Доход" fill="#34d399" radius={[6, 6, 0, 0]} />
                <RBar dataKey="expense" name="Расход" fill="#8b5cff" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card delay={0.05}>
          <div className="label mb-3">Куда уходят деньги · {monthLabel(month)}</div>
          {pie.length ? (
            <div className="h-60">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pie} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3} stroke="none">
                    {pie.map((p, i) => <Cell key={p.name} fill={CAT_COLORS[p.name] ?? PALETTE[i % PALETTE.length]} />)}
                  </Pie>
                  <Tooltip {...TIP} formatter={(v: number) => money(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="py-16 text-center text-sm text-mute">Расходов за месяц нет</p>}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="label mb-3">Сравнение с прошлым месяцем</div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Stat label="Доход" value={money(m.income)} hint={diff(m.income, pm.income)} />
          <Stat label="Расход" value={money(m.expense)} hint={diff(m.expense, pm.expense)} />
          <Stat label="Отложено" value={money(Math.max(0, m.saved))} hint={diff(m.saved, pm.saved)} />
          <Stat label="Гулянки" value={money(m.fun)} hint={diff(m.fun, pm.fun)} />
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск по записям" />
        <Select value={month} onChange={setMonth} options={[{ value: 'all', label: 'Все месяцы' }, ...months.map((x) => ({ value: x, label: monthLabel(x) }))]} className="!w-auto" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...[...INCOME_CATS, ...EXPENSE_CATS, 'Сейф'].filter((v, i, a) => a.indexOf(v) === i).map((c) => ({ value: c, label: c }))]} className="!w-auto" />
        <Select value={sort} onChange={setSort} options={[{ value: 'date', label: 'Сначала новые' }, { value: 'amount', label: 'Сначала крупные' }]} className="!w-auto" />
      </div>
      <div className="mt-3"><Tabs value={type} onChange={setType} options={[{ value: 'all', label: 'Все' }, ...(Object.keys(TYPE_LABEL) as TxType[]).map((x) => ({ value: x, label: TYPE_LABEL[x] }))]} /></div>

      <div className="mt-3 space-y-1.5">
        {list.map((x) => (
          <div key={x.id} className="row-item cursor-pointer" onClick={() => setForm({ open: true, edit: x })}>
            <span style={{ color: TYPE_COLOR[x.type] }}>{x.type === 'income' || x.type === 'fromSafe' ? <ArrowDownCircle size={20} strokeWidth={1.5} /> : x.type === 'toSafe' ? <Lock size={20} strokeWidth={1.5} /> : <ArrowUpCircle size={20} strokeWidth={1.5} />}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm text-silver">{x.note || x.category}</div>
              <div className="text-xs text-mute">{TYPE_LABEL[x.type]} · {x.category} · {fmtDate(x.date, { day: 'numeric', month: 'long' })}</div>
            </div>
            <span className="text-sm font-medium tabular-nums" style={{ color: TYPE_COLOR[x.type] }}>{x.type === 'expense' || x.type === 'toSafe' ? '−' : '+'}{money(x.amount)}</span>
            <DeleteButton what="запись" onConfirm={() => remove('transactions', x.id)} />
          </div>
        ))}
        {!list.length && <Empty icon={<Wallet size={24} />} title="Записей нет" text="Записывай каждый доход и расход — так видно, куда уходят деньги." action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Добавить</button>} />}
      </div>

      <TxForm open={form.open} edit={form.edit} preset={form.preset} onClose={() => setForm({ open: false })} />
      <FinanceSettingsModal open={settings} onClose={() => setSettings(false)} />
    </div>
  )
}
