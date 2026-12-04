import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Moon, Pencil, Plus, Sun, Sunrise, X } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Bar, Card, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { addDays, fmtDate, today } from '../utils/date'
import { minutesLabel, uid } from '../utils/format'
import type { Routine, RoutineStep } from '../types/data'

const KIND: Record<Routine['kind'], { label: string; icon: typeof Sun }> = { morning: { label: 'Утро', icon: Sunrise }, evening: { label: 'Вечер', icon: Moon }, custom: { label: 'Свой', icon: Sun } }
const addMin = (hhmm: string, m: number) => { const [h, mm] = hhmm.split(':').map(Number); const t = h * 60 + mm + m; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

function RoutineForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Routine }) {
  const { add, update } = useData()
  const blank: Routine = { id: '', title: '', kind: 'custom', start: '18:00', steps: [], log: {} }
  const [v, setV] = useState<Routine>(edit ?? blank)
  const [key, setKey] = useState('')
  const [step, setStep] = useState({ title: '', minutes: 10 })
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const addStep = () => { if (!step.title.trim()) return; setV({ ...v, steps: [...v.steps, { id: uid(), title: step.title.trim(), minutes: step.minutes }] }); setStep({ title: '', minutes: 10 }) }
  const move = (i: number, d: number) => { const a = [...v.steps]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setV({ ...v, steps: a }) }
  const setS = (id: string, p: Partial<RoutineStep>) => setV({ ...v, steps: v.steps.map((s) => (s.id === id ? { ...s, ...p } : s)) })
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Распорядок' : 'Новый распорядок'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.title.trim()) return; edit ? update('routines', edit.id, v) : add('routines', { ...v, id: uid() }); onClose() }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Название"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <Field label="Тип"><Select value={v.kind} onChange={(kind) => setV({ ...v, kind })} options={(Object.keys(KIND) as Routine['kind'][]).map((x) => ({ value: x, label: KIND[x].label }))} /></Field>
          <Field label="Начало"><Input type="time" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} /></Field>
        </div>
        <div className="text-xs text-mute">Шаги</div>
        <div className="space-y-1.5">
          {v.steps.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <span className="w-12 text-xs text-mute">{addMin(v.start, v.steps.slice(0, i).reduce((a, x) => a + x.minutes, 0))}</span>
              <Input value={s.title} onChange={(e) => setS(s.id, { title: e.target.value })} className="!py-1.5" />
              <Input type="number" min="1" value={s.minutes} onChange={(e) => setS(s.id, { minutes: Number(e.target.value) })} className="!w-16 !py-1.5" />
              <button type="button" onClick={() => move(i, -1)} className="p-1 text-mute hover:text-white"><ArrowUp size={14} /></button>
              <button type="button" onClick={() => move(i, 1)} className="p-1 text-mute hover:text-white"><ArrowDown size={14} /></button>
              <button type="button" onClick={() => setV({ ...v, steps: v.steps.filter((x) => x.id !== s.id) })} className="p-1 text-mute hover:text-rose-300"><X size={14} /></button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={step.title} onChange={(e) => setStep({ ...step, title: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addStep())} placeholder="Новый шаг" className="!py-2" />
          <Input type="number" min="1" value={step.minutes} onChange={(e) => setStep({ ...step, minutes: Number(e.target.value) })} className="!w-20 !py-2" />
          <button type="button" onClick={addStep} className="btn-ghost !px-3"><Plus size={16} /></button>
        </div>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function RoutinePage() {
  const { routines, update, remove } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Routine }>({ open: false })
  const [q, setQ] = useState('')
  const t = today()
  const toggle = (r: Routine, id: string) => {
    const cur = r.log[t] ?? []
    update('routines', r.id, { log: { ...r.log, [t]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } })
  }
  const list = routines.filter((r) => !q || `${r.title} ${r.steps.map((s) => s.title).join(' ')}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.start.localeCompare(b.start))
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(t, -13 + i))

  return (
    <div className="page">
      <PageHeader title="Распорядок" subtitle="Подъём в 7:00, сон в 23:30. Утро и вечер по шагам — отмечай, что сделано." emblem={<Emblem kind="sun" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Распорядок</button>} />

      <Card className="mb-4">
        <div className="label mb-3">День целиком</div>
        <div className="relative h-10 overflow-hidden rounded-xl bg-white/[0.03]">
          {[{ from: 0, to: 7, c: 'rgba(91,123,255,.25)', l: 'сон' }, { from: 23.5, to: 24, c: 'rgba(91,123,255,.25)', l: '' }, { from: 8, to: 14.5, c: 'rgba(148,163,184,.12)', l: 'школа' }, { from: 15, to: 21, c: 'rgba(34,211,238,.18)', l: '≈6 ч свободно' }].map((b, i) => (
            <div key={i} className="absolute inset-y-0 grid place-items-center text-[10px] text-silver" style={{ left: `${b.from / 24 * 100}%`, width: `${(b.to - b.from) / 24 * 100}%`, background: b.c }}>{b.l}</div>
          ))}
          {routines.map((r) => { const [h, m] = r.start.split(':').map(Number); const dur = r.steps.reduce((a, s) => a + s.minutes, 0); return <div key={r.id} title={r.title} className="absolute inset-y-1 rounded-md bg-violet/70 shadow-[0_0_10px_#8b5cff]" style={{ left: `${(h + m / 60) / 24 * 100}%`, width: `${Math.max(0.6, dur / 60 / 24 * 100)}%` }} /> })}
          <div className="absolute inset-y-0 w-0.5 bg-cyan shadow-[0_0_8px_#22d3ee]" style={{ left: `${(new Date().getHours() + new Date().getMinutes() / 60) / 24 * 100}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-mute">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{h}:00</span>)}</div>
        <p className="mt-2 text-xs text-mute">Школьные часы показаны примерно — фиолетовые отметки это твои распорядки.</p>
      </Card>

      <div className="mb-3"><SearchBox value={q} onChange={setQ} placeholder="Поиск по шагам" /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        {list.map((r, idx) => {
          const done = r.log[t] ?? []
          const p = r.steps.length ? done.filter((id) => r.steps.some((s) => s.id === id)).length / r.steps.length : 0
          const Icon = KIND[r.kind].icon
          let acc = 0
          return (
            <Card key={r.id} delay={idx * 0.05}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-violet/15 text-cyan"><Icon size={20} strokeWidth={1.6} /></div>
                  <div><div className="text-white">{r.title}</div><div className="text-xs text-mute">с {r.start} · {minutesLabel(r.steps.reduce((a, s) => a + s.minutes, 0))}</div></div></div>
                <div className="flex"><button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: r })}><Pencil size={15} /></button><DeleteButton what={`распорядок «${r.title}»`} onConfirm={() => remove('routines', r.id)} /></div>
              </div>
              <Bar value={p} className="mt-4" />
              <div className="mt-3 space-y-1">
                {r.steps.map((s) => { const at = addMin(r.start, acc); acc += s.minutes; const on = done.includes(s.id); return (
                  <button key={s.id} onClick={() => toggle(r, s.id)} className="flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left hover:bg-white/[0.03]">
                    <span className={`grid h-5 w-5 flex-none place-items-center rounded-md border transition ${on ? 'border-cyan bg-cyan/80 text-void shadow-[0_0_10px_#22d3ee]' : 'border-white/20'}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                    <span className="w-11 text-xs tabular-nums text-mute">{at}</span>
                    <span className={`flex-1 text-sm ${on ? 'text-mute line-through' : 'text-silver'}`}>{s.title}</span>
                    <span className="text-xs text-mute">{s.minutes} мин</span>
                  </button>
                ) })}
              </div>
              <div className="mt-4"><div className="mb-1.5 text-[11px] text-mute">История · 14 дней</div>
                <div className="flex gap-1">{last14.map((d) => { const n = (r.log[d] ?? []).length, v = r.steps.length ? n / r.steps.length : 0; return <div key={d} title={`${fmtDate(d)}: ${n}/${r.steps.length}`} className="h-6 flex-1 rounded" style={{ background: v ? `rgba(139,92,255,${0.2 + v * 0.8})` : 'rgba(255,255,255,.05)' }} /> })}</div>
              </div>
            </Card>
          )
        })}
      </div>
      {!list.length && <Empty icon={<Sunrise size={24} />} title="Распорядков нет" action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Создать</button>} />}
      <RoutineForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
