import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Briefcase, CalendarClock, Check, Flame, FolderKanban, PartyPopper, PiggyBank, Sparkles, Target, TrendingUp } from 'lucide-react'
import { useData, snapshot } from '../store/dataStore'
import { Bar, Num, Ring } from '../components/ui'
import { capitalSeries, goalProgress, insights, isOverdue, monthStats, projectProgress, scheduled, streak, totals } from './metrics'
import { addDays, fmtDate, today } from '../utils/date'
import { money, short } from '../utils/format'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'

export const WIDGETS: Record<string, string> = {
  today: 'Сегодня', capital: 'Капитал', income: 'Доход месяца', fun: 'Лимит на гулянки', habits: 'Привычки сегодня',
  goals: 'Цели', business: 'Бизнес', projects: 'Проекты', events: 'Ближайшие события', insights: 'Рекомендации',
}

function W({ title, icon, to, children, className = '' }: { title: string; icon: ReactNode; to: string; children: ReactNode; className?: string }) {
  return (
    <div className={`glass glass-hover flex flex-col p-4 md:p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2"><span className="text-cyan">{icon}</span><span className="label">{title}</span></div>
        <Link to={to} className="rounded-lg p-1 text-mute transition hover:bg-white/5 hover:text-white" title="Открыть раздел"><ArrowRight size={15} /></Link>
      </div>
      {children}
    </div>
  )
}

function Today() {
  const { tasks, update } = useData()
  const t = today()
  const list = tasks.filter((x) => x.status !== 'done' && (x.due === t || isOverdue(x))).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')).slice(0, 5)
  const done = tasks.filter((x) => x.doneAt?.slice(0, 10) === t).length
  return (
    <W title="Сегодня" icon={<CalendarClock size={16} />} to="/planner">
      <div className="mb-2 text-xs text-mute">Сделано сегодня: <span className="text-white">{done}</span> · осталось {list.length}</div>
      <div className="space-y-1.5">
        {list.map((x) => (
          <button key={x.id} onClick={() => update('tasks', x.id, { status: 'done', doneAt: new Date().toISOString() })} className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left hover:bg-white/[0.03]">
            <span className="grid h-4.5 w-4.5 h-[18px] w-[18px] flex-none place-items-center rounded-md border border-white/20" />
            <span className={`flex-1 truncate text-sm ${isOverdue(x) ? 'text-rose-300' : 'text-silver'}`}>{x.title}</span>
            {x.time && <span className="text-xs text-mute">{x.time}</span>}
          </button>
        ))}
        {!list.length && <p className="py-2 text-sm text-mute">На сегодня задач нет. Добавь главную задачу дня.</p>}
      </div>
    </W>
  )
}

function Capital() {
  const { transactions, goals } = useData()
  const t = totals(transactions)
  const series = useMemo(() => capitalSeries(transactions, 6), [transactions])
  const goal = goals.filter((g) => g.mode === 'capital' && g.targetAmount).sort((a, b) => (a.targetAmount ?? 0) - (b.targetAmount ?? 0)).find((g) => (g.targetAmount ?? 0) > t.capital)
  return (
    <W title="Капитал" icon={<PiggyBank size={16} />} to="/finance">
      <div className="text-3xl font-semibold tabular-nums text-white"><Num value={t.capital} /> <span className="text-lg text-mute">₽</span></div>
      <div className="mt-1 flex gap-4 text-xs text-mute"><span>Свободно {money(t.cash)}</span><span className="text-cyan">Сейф {money(t.safe)}</span></div>
      <div className="-mx-1 mt-2 h-14">
        <ResponsiveContainer><AreaChart data={series}><defs><linearGradient id="capg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22d3ee" stopOpacity={0.5} /><stop offset="100%" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs>
          <Area type="monotone" dataKey="capital" stroke="#22d3ee" strokeWidth={2} fill="url(#capg)" isAnimationActive={false} /></AreaChart></ResponsiveContainer>
      </div>
      {goal && <><div className="mt-2 flex justify-between text-xs"><span className="text-mute">до цели {short(goal.targetAmount!)} ₽</span><span className="text-silver">{Math.round(t.capital / goal.targetAmount! * 100)}%</span></div><Bar value={t.capital / goal.targetAmount!} className="mt-1.5" /></>}
    </W>
  )
}

function Income() {
  const { transactions, finance } = useData()
  const m = monthStats(transactions)
  const p = finance.incomeGoal ? m.income / finance.incomeGoal : 0
  return (
    <W title="Доход месяца" icon={<TrendingUp size={16} />} to="/finance">
      <div className="flex items-center gap-4">
        <Ring value={p} size={78} stroke={6}><span className="text-sm font-semibold text-white">{Math.round(p * 100)}%</span></Ring>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-white"><Num value={m.income} /> ₽</div>
          <div className="text-xs text-mute">цель {money(finance.incomeGoal)}</div>
          <div className="mt-1 text-xs text-mute">расходы {money(m.expense)} · в сейф {money(Math.max(0, m.saved))}</div>
        </div>
      </div>
    </W>
  )
}

function Fun() {
  const { transactions, finance } = useData()
  const m = monthStats(transactions)
  const left = finance.funLimit - m.fun
  const p = finance.funLimit ? m.fun / finance.funLimit : 0
  const color = p >= 1 ? '#fb7185' : p >= 0.8 ? '#fbbf24' : 'linear-gradient(90deg,#8b5cff,#22d3ee)'
  return (
    <W title="Лимит на гулянки" icon={<PartyPopper size={16} />} to="/finance">
      <div className="flex items-baseline justify-between"><span className="text-2xl font-semibold tabular-nums" style={{ color: p >= 1 ? '#fb7185' : '#fff' }}>{money(Math.max(0, left))}</span><span className="text-xs text-mute">из {money(finance.funLimit)}</span></div>
      <Bar value={p} color={color} className="mt-3 !h-2" />
      <p className="mt-2 text-xs text-mute">{p >= 1 ? `Лимит превышен на ${money(-left)}. Остальное — в сейф.` : p >= 0.8 ? 'Почти всё потрачено. Держись до конца месяца.' : 'Тратишь на гулянки только из этой суммы.'}</p>
    </W>
  )
}

function Habits() {
  const { habits, update } = useData()
  const t = today()
  const list = habits.filter((h) => scheduled(h, t))
  const done = list.filter((h) => h.done.includes(t)).length
  return (
    <W title="Привычки сегодня" icon={<Flame size={16} />} to="/habits">
      <div className="mb-2 flex items-center gap-2 text-xs text-mute"><Bar value={list.length ? done / list.length : 0} className="flex-1" />{done}/{list.length}</div>
      <div className="space-y-1">
        {list.map((h) => {
          const on = h.done.includes(t)
          return (
            <button key={h.id} onClick={() => update('habits', h.id, { done: on ? h.done.filter((d) => d !== t) : [...h.done, t] })} className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left hover:bg-white/[0.03]">
              <span className="grid h-[18px] w-[18px] flex-none place-items-center rounded-md border transition" style={on ? { background: h.color, borderColor: h.color, boxShadow: `0 0 10px ${h.color}` } : { borderColor: 'rgba(255,255,255,.2)' }}>{on && <Check size={12} strokeWidth={3} className="text-void" />}</span>
              <span className={`flex-1 truncate text-sm ${on ? 'text-mute line-through' : 'text-silver'}`}>{h.title}</span>
              <span className="text-xs text-mute">🔥{streak(h)}</span>
            </button>
          )
        })}
        {!list.length && <p className="text-sm text-mute">Сегодня по расписанию нет привычек.</p>}
      </div>
    </W>
  )
}

function Goals() {
  const s = useData()
  const list = s.goals.map((g) => ({ g, p: goalProgress(g, s) })).filter((x) => x.p < 1).slice(0, 4)
  return (
    <W title="Цели" icon={<Target size={16} />} to="/goals">
      <div className="space-y-3">
        {list.map(({ g, p }) => (
          <div key={g.id}><div className="flex justify-between text-sm"><span className="truncate text-silver">{g.title}</span><span className="text-xs text-mute">{Math.round(p * 100)}%</span></div><Bar value={p} className="mt-1.5" /></div>
        ))}
        {!list.length && <p className="text-sm text-mute">Поставь первую цель.</p>}
      </div>
    </W>
  )
}

function Business() {
  const { clients, members } = useData()
  const active = clients.filter((c) => c.status === 'agreed' || c.status === 'work')
  const leads = clients.filter((c) => c.status === 'lead').length
  const paid = clients.filter((c) => c.status === 'paid')
  return (
    <W title="Бизнес" icon={<Briefcase size={16} />} to="/business">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[['Заявки', leads], ['В работе', active.length], ['Оплачено', paid.length]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white/[0.03] py-2"><div className="text-xl font-semibold text-white">{v}</div><div className="text-[11px] text-mute">{l}</div></div>
        ))}
      </div>
      <div className="mt-3 text-xs text-mute">В работе на сумму <span className="text-white">{money(active.reduce((a, c) => a + c.amount, 0))}</span> · команда: {members.length}</div>
    </W>
  )
}

function Projects() {
  const { projects, tasks } = useData()
  const list = projects.filter((p) => p.status === 'active' || p.status === 'idea').slice(0, 3)
  return (
    <W title="Проекты" icon={<FolderKanban size={16} />} to="/projects">
      <div className="space-y-3">
        {list.map((p) => { const v = projectProgress(p, tasks); return (
          <div key={p.id} className="flex items-center gap-3"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: p.color, boxShadow: `0 0 8px ${p.color}` }} />
            <div className="min-w-0 flex-1"><div className="flex justify-between text-sm"><span className="truncate text-silver">{p.title}</span><span className="text-xs text-mute">{Math.round(v * 100)}%</span></div><Bar value={v} className="mt-1" color={p.color} /></div></div>
        ) })}
        {!list.length && <p className="text-sm text-mute">Нет активных проектов.</p>}
      </div>
    </W>
  )
}

function Events() {
  const s = useData()
  const t = today(), end = addDays(t, 14)
  const ev = [
    ...s.tasks.filter((x) => x.status !== 'done' && x.due && x.due > t && x.due <= end).map((x) => ({ d: x.due!, title: x.title, k: 'Задача' })),
    ...s.goals.filter((g) => g.deadline && g.deadline >= t && g.deadline <= addDays(t, 60)).map((g) => ({ d: g.deadline!, title: g.title, k: 'Цель' })),
    ...s.projects.filter((p) => p.deadline && p.deadline >= t && p.deadline <= addDays(t, 60)).map((p) => ({ d: p.deadline!, title: p.title, k: 'Проект' })),
  ].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 5)
  return (
    <W title="Ближайшие события" icon={<CalendarClock size={16} />} to="/planner">
      <div className="space-y-2">
        {ev.map((e, i) => (
          <div key={i} className="flex items-center gap-3 text-sm"><span className="w-14 flex-none text-xs text-cyan">{fmtDate(e.d)}</span><span className="flex-1 truncate text-silver">{e.title}</span><span className="text-[10px] uppercase text-mute">{e.k}</span></div>
        ))}
        {!ev.length && <p className="text-sm text-mute">Ближайшие 2 недели свободны.</p>}
      </div>
    </W>
  )
}

function Insights() {
  const s = useData()
  const list = useMemo(() => insights(snapshot(s)).slice(0, 3), [s])
  return (
    <W title="Рекомендации" icon={<Sparkles size={16} />} to="/insights">
      <div className="space-y-2.5">
        {list.map((x) => (
          <Link key={x.id} to={x.link} className="block rounded-lg border-l-2 py-0.5 pl-3 hover:bg-white/[0.02]" style={{ borderColor: { high: '#fb7185', mid: '#fbbf24', info: '#22d3ee', good: '#34d399' }[x.level] }}>
            <div className="text-sm text-white">{x.title}</div><div className="line-clamp-2 text-xs text-mute">{x.text}</div>
          </Link>
        ))}
        {!list.length && <p className="text-sm text-mute">Всё идёт по плану.</p>}
      </div>
    </W>
  )
}

export const WIDGET_VIEW: Record<string, () => JSX.Element> = { today: Today, capital: Capital, income: Income, fun: Fun, habits: Habits, goals: Goals, business: Business, projects: Projects, events: Events, insights: Insights }
