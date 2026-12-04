import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Plus, Rocket } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Bar, Card, Empty, PageHeader, Ring, SearchBox, Select } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { capitalSeries, goalProgress, totals } from '../features/metrics'
import { fmtDate, today } from '../utils/date'
import { money, short } from '../utils/format'
import type { GoalHorizon } from '../types/data'

const LANES: { h: GoalHorizon; label: string; sub: string }[] = [
  { h: 'month', label: 'Сейчас', sub: 'ближайшие месяцы' },
  { h: '1y', label: 'Через 1 год', sub: '' },
  { h: '3y', label: 'Через 3 года', sub: '' },
  { h: '5y', label: 'Через 5 лет', sub: '' },
]

export default function Future() {
  const data = useData()
  const { goals } = data
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [hover, setHover] = useState<string>()
  const cap = totals(data.transactions).capital
  const year = new Date().getFullYear()

  // темп: средний прирост капитала в месяц за полгода → прогноз
  const series = useMemo(() => capitalSeries(data.transactions, 6), [data.transactions])
  const firstNonZero = series.findIndex((s) => s.capital !== 0)
  const months = firstNonZero >= 0 ? series.length - firstNonZero : 0
  const perMonth = months > 1 ? (series[series.length - 1].capital - series[firstNonZero].capital) / (months - 1) : 0
  const forecast = (m: number) => cap + perMonth * m
  const need = (target: number, m: number) => Math.max(0, (target - cap) / m)

  const list = goals.filter((g) => (cat === 'all' || g.category === cat) && (!q || g.title.toLowerCase().includes(q.toLowerCase())))
  const linked = hover ? new Set([hover, ...(goals.find((g) => g.id === hover)?.links ?? []), ...goals.filter((g) => g.links.includes(hover)).map((g) => g.id)]) : null

  return (
    <div className="page">
      <PageHeader title="Будущее" subtitle="Где ты будешь через 1, 3 и 5 лет — и что нужно делать каждый месяц, чтобы туда прийти." emblem={<Emblem kind="hourglass" />}
        actions={<Link to="/goals" className="btn-primary"><Plus size={16} />Цель</Link>} />

      <div className="grid gap-4 md:grid-cols-3">
        {[{ m: 12, l: '1 год', t: 100000 }, { m: 36, l: '3 года', t: 500000 }, { m: 60, l: '5 лет', t: 3000000 }].map((x, i) => {
          const g = goals.filter((g) => g.mode === 'capital' && g.targetAmount).sort((a, b) => (a.targetAmount ?? 0) - (b.targetAmount ?? 0))[i]
          const target = g?.targetAmount ?? x.t
          return (
            <Card key={x.l} delay={i * 0.06}>
              <div className="label">{year + x.m / 12} · через {x.l}</div>
              <div className="mt-2 flex items-center gap-4">
                <Ring value={cap / target} size={70} stroke={5}><span className="text-xs text-white">{Math.round(Math.min(1, cap / target) * 100)}%</span></Ring>
                <div><div className="text-xl text-white">{short(target)} ₽</div><div className="text-xs text-mute">{g?.title ?? 'цель по капиталу'}</div></div>
              </div>
              <div className="mt-3 space-y-1 text-xs text-mute">
                <div>Нужно копить: <span className="text-cyan">{money(need(target, x.m))}</span> в месяц</div>
                <div>По текущему темпу будет: <span className="text-silver">{money(Math.max(0, forecast(x.m)))}</span></div>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск цели" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...[...new Set(goals.map((g) => g.category))].map((c) => ({ value: c, label: c }))]} className="!w-auto" />
      </div>

      {goals.length ? (
        <div className="relative mt-6">
          <div className="absolute left-[11px] top-2 h-[calc(100%-16px)] w-px bg-gradient-to-b from-cyan via-violet to-transparent md:left-0 md:right-0 md:top-[11px] md:h-px md:w-full md:bg-gradient-to-r" />
          <div className="grid gap-6 md:grid-cols-4 md:gap-4">
            {LANES.map((lane, li) => (
              <div key={lane.h} className="relative pl-8 md:pl-0 md:pt-8">
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: li * 0.1 }} className="absolute left-1 top-1 h-[22px] w-[22px] rounded-full border-2 border-cyan bg-void shadow-[0_0_14px_#22d3ee] md:left-0 md:top-0" />
                <div className="text-white">{lane.label}</div>
                <div className="mb-3 text-xs text-mute">{lane.h === 'month' ? lane.sub : year + (lane.h === '1y' ? 1 : lane.h === '3y' ? 3 : 5)}</div>
                <div className="space-y-2">
                  {list.filter((g) => g.horizon === lane.h).map((g) => {
                    const p = goalProgress(g, data)
                    const dim = linked && !linked.has(g.id)
                    return (
                      <Link to="/goals" key={g.id} onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover(undefined)}
                        className={`glass glass-hover block p-3 transition ${dim ? 'opacity-30' : ''} ${hover === g.id ? '!border-cyan/50' : ''}`}>
                        <div className="text-sm text-white">{g.title}</div>
                        {g.deadline && <div className="text-[11px] text-mute">до {fmtDate(g.deadline, { month: 'short', year: 'numeric' })}{g.deadline < today() && p < 1 && <span className="text-rose-300"> · срок прошёл</span>}</div>}
                        <Bar value={p} className="mt-2" />
                        {g.links.length > 0 && <div className="mt-1.5 flex items-center gap-1 text-[11px] text-cyan"><ArrowRight size={11} />{g.links.map((id) => goals.find((x) => x.id === id)?.title).filter(Boolean).join(', ')}</div>}
                      </Link>
                    )
                  })}
                  {!list.some((g) => g.horizon === lane.h) && <p className="text-xs text-mute">Пока пусто</p>}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-mute">Наведи на цель — подсветятся связанные. Связи задаются в «Цели» → «Эта цель ведёт к…».</p>
        </div>
      ) : <div className="mt-6"><Empty icon={<Rocket size={24} />} title="Будущее пока не запланировано" action={<Link to="/goals" className="btn-primary">Поставить цель</Link>} /></div>}
    </div>
  )
}
