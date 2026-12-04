import { useState } from 'react'
import { Activity, Check, Pencil, Plus } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Card, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, Stat, Tabs } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { habitRate, scheduled, streak } from '../features/metrics'
import { addDays, daysBetween, nowIso, startOfWeek, today, WD } from '../utils/date'
import { pct, uid } from '../utils/format'
import type { Habit } from '../types/data'

const COLORS = ['#22d3ee', '#8b5cff', '#5b7bff', '#a78bfa', '#38bdf8', '#34d399', '#f472b6', '#fbbf24']
const CATS = ['Финансы', 'Бизнес', 'Внешность', 'Спорт', 'Учёба', 'Здоровье', 'Личное']

function HabitForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Habit }) {
  const { add, update } = useData()
  const blank: Habit = { id: '', title: '', category: 'Личное', days: [1, 2, 3, 4, 5, 6, 7], color: COLORS[0], done: [], createdAt: '' }
  const [v, setV] = useState<Habit>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Привычка' : 'Новая привычка'}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.title.trim() || !v.days.length) return; edit ? update('habits', edit.id, v) : add('habits', { ...v, id: uid(), createdAt: nowIso() }); onClose() }}>
        <Field label="Привычка"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Например: 20 отжиманий" /></Field>
        <Field label="Категория"><Select value={v.category} onChange={(c) => setV({ ...v, category: c })} options={[...new Set([...CATS, v.category])].map((c) => ({ value: c, label: c }))} /></Field>
        <div>
          <div className="mb-1.5 text-xs text-mute">Дни недели</div>
          <div className="flex gap-1.5">
            {WD.map((w, i) => { const d = i + 1, on = v.days.includes(d); return <button type="button" key={w} onClick={() => setV({ ...v, days: on ? v.days.filter((x) => x !== d) : [...v.days, d].sort() })} className={`h-9 flex-1 rounded-lg border text-xs transition ${on ? 'border-violet/60 bg-violet/20 text-white' : 'border-white/10 text-mute'}`}>{w}</button> })}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-xs text-mute">Цвет</div>
          <div className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} onClick={() => setV({ ...v, color: c })} className={`h-7 w-7 rounded-full transition ${v.color === c ? 'scale-110 ring-2 ring-white/70' : ''}`} style={{ background: c, boxShadow: `0 0 10px ${c}` }} />)}</div>
        </div>
        <button className="btn-primary w-full" disabled={!v.title.trim() || !v.days.length}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function Habits() {
  const { habits, update, remove } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Habit }>({ open: false })
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [range, setRange] = useState<'week' | 'month'>('week')
  const t = today()
  const toggle = (h: Habit, d: string) => update('habits', h.id, { done: h.done.includes(d) ? h.done.filter((x) => x !== d) : [...h.done, d] })
  const list = habits.filter((h) => (cat === 'all' || h.category === cat) && (!q || h.title.toLowerCase().includes(q.toLowerCase())))
  const week = daysBetween(startOfWeek(t), addDays(startOfWeek(t), 6))
  const todayList = habits.filter((h) => scheduled(h, t))
  const doneToday = todayList.filter((h) => h.done.includes(t)).length
  const days = range === 'week' ? 7 : 30
  const avg = habits.length ? habits.reduce((s, h) => s + habitRate(h, days), 0) / habits.length : 0
  const best = habits.reduce((m, h) => Math.max(m, streak(h)), 0)
  // календарь активности за 16 недель
  const calStart = addDays(startOfWeek(t), -15 * 7)
  const cal = daysBetween(calStart, addDays(startOfWeek(t), 6))
  const dayScore = (d: string) => { const s = habits.filter((h) => scheduled(h, d) && h.createdAt.slice(0, 10) <= d); return s.length ? s.filter((h) => h.done.includes(d)).length / s.length : -1 }

  return (
    <div className="page">
      <PageHeader title="Привычки" subtitle="Отмечай каждый день. Серия растёт — привычка закрепляется." emblem={<Emblem kind="helix" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Привычка</button>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><Stat label="Сегодня" value={`${doneToday} / ${todayList.length}`} hint="выполнено по расписанию" /></Card>
        <Card delay={0.05}><Stat label="Лучшая серия" accent="#fbbf24" value={`🔥 ${best}`} hint="дней подряд" /></Card>
        <Card delay={0.1}><div className="flex items-start justify-between"><Stat label={range === 'week' ? 'За неделю' : 'За месяц'} accent="#22d3ee" value={pct(avg)} hint="средний процент выполнения" />
          <Tabs value={range} onChange={setRange} options={[{ value: 'week', label: '7 д' }, { value: 'month', label: '30 д' }]} /></div></Card>
      </div>

      <Card className="mt-4">
        <div className="label mb-3">Активность · 16 недель</div>
        <div className="overflow-x-auto">
          <div className="grid w-max grid-flow-col grid-rows-7 gap-1">
            {cal.map((d) => { const s = dayScore(d); return <div key={d} title={`${d}: ${s < 0 ? 'нет привычек' : pct(s)}`} className="h-3.5 w-3.5 rounded-[4px]" style={{ background: d > t || s < 0 ? 'rgba(255,255,255,.04)' : s === 0 ? 'rgba(255,255,255,.08)' : `rgba(34,211,238,${0.2 + s * 0.8})`, boxShadow: s >= 1 ? '0 0 8px rgba(34,211,238,.6)' : undefined }} /> })}
          </div>
        </div>
      </Card>

      <div className="mt-6 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск привычки" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...[...new Set(habits.map((h) => h.category))].map((c) => ({ value: c, label: c }))]} className="!w-auto" />
      </div>

      <div className="mt-3 space-y-2">
        <div className="hidden grid-cols-[1fr_repeat(7,40px)_120px] items-center gap-1 px-3 text-center text-[11px] text-mute md:grid">
          <span />{week.map((d, i) => <span key={d} className={d === t ? 'text-cyan' : ''}>{WD[i]}<br />{Number(d.slice(8))}</span>)}<span />
        </div>
        {list.map((h) => (
          <div key={h.id} className="glass glass-hover grid grid-cols-7 items-center gap-1 p-3 md:grid-cols-[1fr_repeat(7,40px)_120px]">
            <div className="col-span-7 mb-2 flex min-w-0 items-center gap-2.5 md:col-span-1 md:mb-0">
              <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: h.color, boxShadow: `0 0 8px ${h.color}` }} />
              <div className="min-w-0 flex-1"><div className="truncate text-sm text-white">{h.title}</div><div className="text-[11px] text-mute">{h.category} · {h.days.length === 7 ? 'каждый день' : h.days.map((d) => WD[d - 1]).join(' ')}</div></div>
              <div className="flex items-center md:hidden"><span className="mr-1 text-xs text-mute">🔥{streak(h)}</span><button className="p-1.5 text-mute" onClick={() => setForm({ open: true, edit: h })}><Pencil size={15} /></button><DeleteButton what={`привычку «${h.title}»`} onConfirm={() => remove('habits', h.id)} /></div>
            </div>
            {week.map((d) => {
              const can = scheduled(h, d), on = h.done.includes(d), future = d > t
              return (
                <button key={d} disabled={future || !can} onClick={() => toggle(h, d)} className={`mx-auto grid h-9 w-9 place-items-center rounded-xl border transition ${!can ? 'border-transparent opacity-20' : on ? 'border-transparent' : 'border-white/10 hover:border-white/30'} ${future ? 'opacity-30' : ''}`}
                  style={on ? { background: h.color, boxShadow: `0 0 14px ${h.color}` } : undefined}>
                  {on ? <Check size={16} strokeWidth={3} className="text-void" /> : !can ? <span className="text-[10px] text-mute">—</span> : null}
                </button>
              )
            })}
            <div className="hidden items-center justify-end gap-1 md:flex">
              <span className="mr-1 text-xs text-mute" title="Серия">🔥{streak(h)}</span><span className="mr-1 text-xs text-cyan">{pct(habitRate(h, days))}</span>
              <button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: h })}><Pencil size={15} /></button>
              <DeleteButton what={`привычку «${h.title}»`} onConfirm={() => remove('habits', h.id)} />
            </div>
          </div>
        ))}
        {!list.length && <Empty icon={<Activity size={24} />} title="Привычек нет" text="Начни с одной: 5 минут в день." action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Добавить</button>} />}
      </div>
      <HabitForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
