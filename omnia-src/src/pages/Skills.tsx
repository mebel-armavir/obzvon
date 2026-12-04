import { useState } from 'react'
import { GraduationCap, Minus, Pencil, Plus } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Card, Checklist, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, TextArea } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { diffDays, fmtDate, nowIso, today } from '../utils/date'
import { minutesLabel, uid } from '../utils/format'
import type { Skill } from '../types/data'

function SkillForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Skill }) {
  const { add, update } = useData()
  const blank: Skill = { id: '', title: '', level: 1, goal: '', plan: [], practice: [], sessions: [], createdAt: '' }
  const [v, setV] = useState<Skill>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Навык' : 'Новый навык'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.title.trim()) return; edit ? update('skills', edit.id, v) : add('skills', { ...v, id: uid(), createdAt: nowIso() }); onClose() }}>
        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field label="Навык"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Маркетинг, продажи, дизайн…" /></Field>
          <Field label={`Уровень: ${v.level}/10`}><input type="range" min={1} max={10} value={v.level} onChange={(e) => setV({ ...v, level: Number(e.target.value) })} className="mt-3 w-full" /></Field>
        </div>
        <Field label="Чего хочу достичь"><TextArea value={v.goal} onChange={(e) => setV({ ...v, goal: e.target.value })} /></Field>
        <Field label="План обучения"><Checklist items={v.plan} onChange={(plan) => setV({ ...v, plan })} placeholder="Что изучить" /></Field>
        <Field label="Практика"><Checklist items={v.practice} onChange={(practice) => setV({ ...v, practice })} placeholder="Что сделать руками" /></Field>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>Сохранить</button>
      </form>
    </Modal>
  )
}

function Session({ s }: { s: Skill }) {
  const { update } = useData()
  const [m, setM] = useState(30)
  const [note, setNote] = useState('')
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (m <= 0) return; update('skills', s.id, { sessions: [{ id: uid(), date: today(), minutes: m, note }, ...s.sessions] }); setNote('') }}>
      <Input type="number" min="1" value={m} onChange={(e) => setM(Number(e.target.value))} className="!w-20 !py-1.5" />
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что делал" className="!py-1.5" />
      <button className="btn-ghost !px-3 !py-1.5 text-xs">+ время</button>
    </form>
  )
}

export default function Skills() {
  const { skills, update, remove } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Skill }>({ open: false })
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'level' | 'time' | 'title'>('level')
  const t = today()
  const time = (s: Skill) => s.sessions.reduce((a, x) => a + x.minutes, 0)
  const list = skills.filter((s) => !q || `${s.title} ${s.goal}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === 'level' ? b.level - a.level : sort === 'time' ? time(b) - time(a) : a.title.localeCompare(b.title)))

  return (
    <div className="page">
      <PageHeader title="Навыки" subtitle="Маркетинг, поиск клиентов, сайты. Уровень, план, практика и время на каждый навык." emblem={<Emblem kind="bars" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Навык</button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск навыка" />
        <Select value={sort} onChange={setSort} options={[{ value: 'level', label: 'По уровню' }, { value: 'time', label: 'По времени' }, { value: 'title', label: 'По названию' }]} className="!w-auto" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((s, i) => {
          const week = s.sessions.filter((x) => diffDays(t, x.date) < 7).reduce((a, x) => a + x.minutes, 0)
          const planDone = s.plan.filter((x) => x.done).length
          return (
            <Card key={s.id} delay={i * 0.05}>
              <div className="flex items-start justify-between gap-2">
                <div><div className="text-lg text-white">{s.title}</div>{s.goal && <p className="mt-0.5 text-sm text-mute">{s.goal}</p>}</div>
                <div className="flex"><button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: s })}><Pencil size={15} /></button><DeleteButton what={`навык «${s.title}»`} onConfirm={() => remove('skills', s.id)} /></div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button onClick={() => update('skills', s.id, { level: Math.max(1, s.level - 1) })} className="rounded-lg border border-white/10 p-1 text-mute hover:text-white"><Minus size={14} /></button>
                <div className="flex flex-1 gap-1">{Array.from({ length: 10 }, (_, j) => <div key={j} className="h-2.5 flex-1 rounded-sm transition" style={{ background: j < s.level ? `hsl(${190 + j * 9} 90% 60%)` : 'rgba(255,255,255,.06)', boxShadow: j < s.level ? '0 0 8px rgba(139,92,255,.5)' : undefined }} />)}</div>
                <button onClick={() => update('skills', s.id, { level: Math.min(10, s.level + 1) })} className="rounded-lg border border-white/10 p-1 text-mute hover:text-white"><Plus size={14} /></button>
                <span className="w-10 text-right text-sm text-white">{s.level}/10</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white/[0.03] py-2"><div className="text-sm text-white">{minutesLabel(time(s))}</div><div className="text-[10px] text-mute">всего</div></div>
                <div className="rounded-xl bg-white/[0.03] py-2"><div className="text-sm text-white">{minutesLabel(week)}</div><div className="text-[10px] text-mute">за неделю</div></div>
                <div className="rounded-xl bg-white/[0.03] py-2"><div className="text-sm text-white">{planDone}/{s.plan.length}</div><div className="text-[10px] text-mute">план</div></div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div><div className="label mb-1.5">План</div><Checklist items={s.plan} onChange={(plan) => update('skills', s.id, { plan })} editable={false} /></div>
                <div><div className="label mb-1.5">Практика</div><Checklist items={s.practice} onChange={(practice) => update('skills', s.id, { practice })} editable={false} /></div>
              </div>
              <div className="mt-4"><div className="label mb-1.5">Учёт времени</div><Session s={s} />
                <div className="mt-2 max-h-28 space-y-0.5 overflow-y-auto">{s.sessions.slice(0, 10).map((x) => <div key={x.id} className="flex gap-3 text-xs"><span className="w-14 text-mute">{fmtDate(x.date)}</span><span className="text-cyan">{x.minutes} мин</span><span className="flex-1 truncate text-silver">{x.note}</span><button onClick={() => update('skills', s.id, { sessions: s.sessions.filter((y) => y.id !== x.id) })} className="text-mute hover:text-rose-300">×</button></div>)}</div>
              </div>
            </Card>
          )
        })}
      </div>
      {!list.length && <Empty icon={<GraduationCap size={24} />} title="Навыков нет" action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Добавить</button>} />}
      <SkillForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
