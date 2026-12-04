import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../store/dataStore'
import { Card, PageHeader, Stat, Tabs } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { capitalSeries, goalProgress, habitRate, scheduled } from '../features/metrics'
import { addDays, diffDays, MONTHS, startOfWeek, today } from '../utils/date'
import { money, pct } from '../utils/format'
import { AX, GRID, TIP } from '../components/chart'

export default function Analytics() {
  const data = useData()
  const { transactions, tasks, habits, focus, skills, goals, clients } = data
  const [range, setRange] = useState<'6' | '12'>('6')
  const t = today()

  const money6 = useMemo(() => capitalSeries(transactions, Number(range)).map((x) => ({ ...x, name: MONTHS[Number(x.month.slice(5)) - 1].slice(0, 3), net: x.income - x.expense })), [transactions, range])

  // недели: задачи, привычки, фокус за 8 недель
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const ws = addDays(startOfWeek(t), -7 * (7 - i)), we = addDays(ws, 6)
    const inW = (d?: string) => !!d && d >= ws && d <= we
    let need = 0, got = 0
    for (let d = ws; d <= we && d <= t; d = addDays(d, 1)) for (const h of habits) if (scheduled(h, d) && h.createdAt.slice(0, 10) <= d) { need++; if (h.done.includes(d)) got++ }
    return {
      name: `${Number(ws.slice(8))}.${ws.slice(5, 7)}`,
      tasks: tasks.filter((x) => inW(x.doneAt?.slice(0, 10))).length,
      habits: need ? Math.round(got / need * 100) : 0,
      focus: focus.filter((f) => inW(f.start.slice(0, 10))).reduce((s, f) => s + f.minutes, 0),
    }
  }), [tasks, habits, focus, t])

  const thisW = weeks[7], prevW = weeks[6]
  const cmp = (a: number, b: number) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / b * 100))}% к прошлой неделе` : 'прошлая неделя — 0')
  const doneTotal = tasks.filter((x) => x.status === 'done').length
  const onTime = tasks.filter((x) => x.status === 'done' && x.due && x.doneAt && x.doneAt.slice(0, 10) <= x.due).length
  const radar = [
    { k: 'Финансы', v: Math.min(100, Math.round((goals.filter((g) => g.mode === 'capital').map((g) => goalProgress(g, data))[0] ?? 0) * 100 * 3)) },
    { k: 'Привычки', v: habits.length ? Math.round(habits.reduce((s, h) => s + habitRate(h, 14), 0) / habits.length * 100) : 0 },
    { k: 'Задачи', v: tasks.length ? Math.round(doneTotal / tasks.length * 100) : 0 },
    { k: 'Фокус', v: Math.min(100, Math.round(thisW.focus / 300 * 100)) },
    { k: 'Навыки', v: skills.length ? Math.round(skills.reduce((s, x) => s + x.level, 0) / skills.length * 10) : 0 },
    { k: 'Клиенты', v: Math.min(100, clients.filter((c) => c.status === 'paid').length * 20) },
  ]
  const skillData = skills.map((s) => ({ name: s.title.length > 14 ? s.title.slice(0, 13) + '…' : s.title, level: s.level, hours: Math.round(s.sessions.reduce((a, x) => a + x.minutes, 0) / 6) / 10 }))
  const recentIncome = transactions.filter((x) => x.type === 'income' && diffDays(t, x.date) < 30).reduce((s, x) => s + x.amount, 0)

  return (
    <div className="page">
      <PageHeader title="Аналитика" subtitle="Только твои реальные данные: деньги, задачи, привычки, фокус и навыки." emblem={<Emblem kind="bars" />}
        actions={<Tabs value={range} onChange={setRange} options={[{ value: '6', label: '6 мес.' }, { value: '12', label: '12 мес.' }]} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat label="Задач за неделю" value={thisW.tasks} hint={cmp(thisW.tasks, prevW.tasks)} /></Card>
        <Card delay={0.05}><Stat label="Привычки за неделю" value={`${thisW.habits}%`} hint={cmp(thisW.habits, prevW.habits)} /></Card>
        <Card delay={0.1}><Stat label="Фокус за неделю" value={`${thisW.focus} мин`} hint={cmp(thisW.focus, prevW.focus)} /></Card>
        <Card delay={0.15}><Stat label="Доход за 30 дней" value={money(recentIncome)} hint={`вовремя сделано задач: ${doneTotal ? pct(onTime / doneTotal) : '—'}`} /></Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="label mb-3">Капитал и сейф</div>
          <div className="h-64"><ResponsiveContainer><AreaChart data={money6}>
            <defs><linearGradient id="a1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b5cff" stopOpacity={0.5} /><stop offset="100%" stopColor="#8b5cff" stopOpacity={0} /></linearGradient>
              <linearGradient id="a2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22d3ee" stopOpacity={0.45} /><stop offset="100%" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid {...GRID} /><XAxis dataKey="name" {...AX} /><YAxis {...AX} width={48} tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}к` : v)} />
            <Tooltip {...TIP} formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Area type="monotone" dataKey="capital" name="Капитал" stroke="#8b5cff" strokeWidth={2} fill="url(#a1)" />
            <Area type="monotone" dataKey="safe" name="Сейф" stroke="#22d3ee" strokeWidth={2} fill="url(#a2)" />
          </AreaChart></ResponsiveContainer></div>
        </Card>
        <Card delay={0.05}>
          <div className="label mb-3">Баланс жизни</div>
          <div className="h-64"><ResponsiveContainer><RadarChart data={radar} outerRadius="72%">
            <PolarGrid stroke="rgba(255,255,255,.08)" /><PolarAngleAxis dataKey="k" tick={{ fill: '#9aa3b8', fontSize: 11 }} />
            <Radar dataKey="v" stroke="#22d3ee" fill="#8b5cff" fillOpacity={0.35} /><Tooltip {...TIP} formatter={(v: number) => `${v}%`} />
          </RadarChart></ResponsiveContainer></div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="label mb-3">Доход, расход и чистый результат по месяцам</div>
          <div className="h-60"><ResponsiveContainer><BarChart data={money6}>
            <CartesianGrid {...GRID} /><XAxis dataKey="name" {...AX} /><YAxis {...AX} width={44} tickFormatter={(v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}к` : v)} />
            <Tooltip {...TIP} formatter={(v: number) => money(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <RBar dataKey="income" name="Доход" fill="#34d399" radius={[5, 5, 0, 0]} /><RBar dataKey="expense" name="Расход" fill="#fb7185" radius={[5, 5, 0, 0]} /><RBar dataKey="net" name="Итог" fill="#8b5cff" radius={[5, 5, 0, 0]} />
          </BarChart></ResponsiveContainer></div>
        </Card>
        <Card delay={0.05}>
          <div className="label mb-3">Недели: задачи, привычки, фокус</div>
          <div className="h-60"><ResponsiveContainer><LineChart data={weeks}>
            <CartesianGrid {...GRID} /><XAxis dataKey="name" {...AX} /><YAxis yAxisId="l" {...AX} width={30} /><YAxis yAxisId="r" orientation="right" {...AX} width={36} />
            <Tooltip {...TIP} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Line yAxisId="l" type="monotone" dataKey="tasks" name="Задачи" stroke="#22d3ee" strokeWidth={2} dot={false} />
            <Line yAxisId="l" type="monotone" dataKey="habits" name="Привычки, %" stroke="#a78bfa" strokeWidth={2} dot={false} />
            <Line yAxisId="r" type="monotone" dataKey="focus" name="Фокус, мин" stroke="#fbbf24" strokeWidth={2} dot={false} />
          </LineChart></ResponsiveContainer></div>
        </Card>
      </div>

      {skillData.length > 0 && (
        <Card className="mt-4">
          <div className="label mb-3">Навыки: уровень и часы практики</div>
          <div className="h-56"><ResponsiveContainer><BarChart data={skillData} layout="vertical" margin={{ left: 10 }}>
            <CartesianGrid {...GRID} horizontal={false} vertical /><XAxis type="number" {...AX} /><YAxis type="category" dataKey="name" {...AX} width={110} />
            <Tooltip {...TIP} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <RBar dataKey="level" name="Уровень" fill="#8b5cff" radius={[0, 5, 5, 0]} /><RBar dataKey="hours" name="Часы" fill="#22d3ee" radius={[0, 5, 5, 0]} />
          </BarChart></ResponsiveContainer></div>
        </Card>
      )}
    </div>
  )
}
