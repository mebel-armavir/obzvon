import { useMemo, useState } from 'react'
import { ArrowRight, History, Pencil, Plus, Target } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Bar, Card, Checklist, DeleteButton, Empty, Field, Input, Modal, PageHeader, Ring, SearchBox, Select, Tabs } from '../components/ui'
import { GoalCrystals } from '../three/scenes'
import { goalProgress, totals, monthStats } from '../features/metrics'
import { diffDays, fmtDate, nowIso, today } from '../utils/date'
import { money, uid } from '../utils/format'
import type { Goal, GoalHorizon } from '../types/data'

export const HORIZON: Record<GoalHorizon, string> = { month: 'Ближайшие месяцы', '1y': '1 год', '3y': '3 года', '5y': '5 лет' }
const MODE: Record<Goal['mode'], string> = { stages: 'По этапам', capital: 'По капиталу', income: 'По доходу месяца', manual: 'Вручную, %' }
const CATS = ['Капитал', 'Доход', 'Бизнес', 'Внешность', 'Учёба', 'Здоровье', 'Личное']

function GoalForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Goal }) {
  const { add, update, goals } = useData()
  const blank: Goal = { id: '', title: '', result: '', category: 'Бизнес', horizon: 'month', mode: 'stages', manual: 0, stages: [], links: [], history: [], createdAt: '', updatedAt: '' }
  const [v, setV] = useState<Goal>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const save = () => {
    if (!v.title.trim()) return
    const now = nowIso()
    if (edit) update('goals', edit.id, { ...v, updatedAt: now, history: [{ at: now, text: 'Цель изменена' }, ...edit.history] })
    else add('goals', { ...v, id: uid(), createdAt: now, updatedAt: now, history: [{ at: now, text: 'Цель создана' }] })
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Изменить цель' : 'Новая цель'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Цель"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Например: первые 5 клиентов" /></Field>
        <Field label="Какой результат будет"><Input value={v.result} onChange={(e) => setV({ ...v, result: e.target.value })} placeholder="Как поймёшь, что цель достигнута" /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Категория"><Select value={v.category} onChange={(c) => setV({ ...v, category: c })} options={[...new Set([...CATS, v.category])].map((c) => ({ value: c, label: c }))} /></Field>
          <Field label="Горизонт"><Select value={v.horizon} onChange={(h) => setV({ ...v, horizon: h })} options={(Object.keys(HORIZON) as GoalHorizon[]).map((h) => ({ value: h, label: HORIZON[h] }))} /></Field>
          <Field label="Срок"><Input type="date" value={v.deadline ?? ''} onChange={(e) => setV({ ...v, deadline: e.target.value || undefined })} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Как считать прогресс"><Select value={v.mode} onChange={(m) => setV({ ...v, mode: m })} options={(Object.keys(MODE) as Goal['mode'][]).map((m) => ({ value: m, label: MODE[m] }))} /></Field>
          {(v.mode === 'capital' || v.mode === 'income') && <Field label="Сумма цели, ₽"><Input type="number" min="0" value={v.targetAmount ?? ''} onChange={(e) => setV({ ...v, targetAmount: Number(e.target.value) })} /></Field>}
          {v.mode === 'manual' && <Field label={`Прогресс: ${v.manual}%`}><input type="range" min={0} max={100} value={v.manual} onChange={(e) => setV({ ...v, manual: Number(e.target.value) })} className="mt-3 w-full" /></Field>}
        </div>
        <Field label="Этапы"><Checklist items={v.stages} onChange={(stages) => setV({ ...v, stages })} placeholder="Новый этап" /></Field>
        <div>
          <div className="mb-1.5 text-xs text-mute">Эта цель ведёт к…</div>
          <div className="flex flex-wrap gap-1.5">
            {goals.filter((g) => g.id !== edit?.id).map((g) => {
              const on = v.links.includes(g.id)
              return <button type="button" key={g.id} onClick={() => setV({ ...v, links: on ? v.links.filter((x) => x !== g.id) : [...v.links, g.id] })} className={`rounded-lg border px-2.5 py-1 text-xs transition ${on ? 'border-cyan/60 bg-cyan/10 text-white' : 'border-white/10 text-mute hover:text-silver'}`}>{g.title}</button>
            })}
          </div>
        </div>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>{edit ? 'Сохранить' : 'Создать цель'}</button>
      </form>
    </Modal>
  )
}

export default function Goals() {
  const data = useData()
  const { goals, update, remove } = data
  const [form, setForm] = useState<{ open: boolean; edit?: Goal }>({ open: false })
  const [active, setActive] = useState<string | undefined>(goals[0]?.id)
  const [hz, setHz] = useState<'all' | GoalHorizon>('all')
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'deadline' | 'progress' | 'new'>('deadline')

  const withP = useMemo(() => goals.map((g) => ({ g, p: goalProgress(g, data) })), [goals, data])
  const list = withP
    .filter(({ g }) => (hz === 'all' || g.horizon === hz) && (cat === 'all' || g.category === cat) && (!q || `${g.title} ${g.result}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (sort === 'progress' ? b.p - a.p : sort === 'new' ? b.g.createdAt.localeCompare(a.g.createdAt) : (a.g.deadline ?? '9').localeCompare(b.g.deadline ?? '9')))
  const sel = withP.find((x) => x.g.id === active)
  const cats = [...new Set(goals.map((g) => g.category))]
  const cap = totals(data.transactions).capital, inc = monthStats(data.transactions).income

  const setStages = (g: Goal, stages: Goal['stages']) => {
    const now = nowIso()
    const newly = stages.filter((s) => s.done && !g.stages.find((x) => x.id === s.id)?.done)
    update('goals', g.id, { stages, updatedAt: now, history: [...newly.map((s) => ({ at: now, text: `Этап выполнен: ${s.title}` })), ...g.history] })
  }

  return (
    <div className="page">
      <PageHeader title="Цели" subtitle="Каждый кристалл — цель. Чем ярче ядро, тем ближе результат. Нажми на кристалл, чтобы открыть." actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Цель</button>} />

      {goals.length > 0 && (
        <div className="glass relative mb-4 h-[260px] overflow-hidden md:h-[320px]">
          <GoalCrystals className="absolute inset-0" goals={list.map(({ g, p }) => ({ id: g.id, title: g.title, progress: p }))} active={active} onPick={setActive} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={hz} onChange={setHz} options={[{ value: 'all', label: 'Все', count: goals.length }, ...(Object.keys(HORIZON) as GoalHorizon[]).map((h) => ({ value: h, label: HORIZON[h], count: goals.filter((g) => g.horizon === h).length }))]} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск цели" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...cats.map((c) => ({ value: c, label: c }))]} className="!w-auto" />
        <Select value={sort} onChange={setSort} options={[{ value: 'deadline', label: 'По сроку' }, { value: 'progress', label: 'По прогрессу' }, { value: 'new', label: 'Сначала новые' }]} className="!w-auto" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-2">
          {list.map(({ g, p }) => (
            <button key={g.id} onClick={() => setActive(g.id)} className={`row-item w-full text-left ${active === g.id ? '!border-violet/50 !bg-violet/10' : ''}`}>
              <Ring value={p} size={46} stroke={4}><span className="text-[11px] text-white">{Math.round(p * 100)}</span></Ring>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-white">{g.title}</div>
                <div className="text-xs text-mute">{g.category} · {HORIZON[g.horizon]}{g.deadline && ` · до ${fmtDate(g.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}`}</div>
              </div>
            </button>
          ))}
          {!list.length && <Empty icon={<Target size={24} />} title="Целей нет" text="Поставь цель и разбей её на этапы." action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Создать</button>} />}
        </div>

        {sel && (
          <Card key={sel.g.id} className="h-fit lg:sticky lg:top-4">
            <div className="flex items-start justify-between gap-3">
              <div><div className="label">{sel.g.category} · {HORIZON[sel.g.horizon]}</div><h3 className="mt-1 text-xl text-white">{sel.g.title}</h3>{sel.g.result && <p className="mt-1 text-sm text-mute">{sel.g.result}</p>}</div>
              <div className="flex"><button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: sel.g })} title="Изменить"><Pencil size={16} /></button>
                <DeleteButton what={`цель «${sel.g.title}»`} onConfirm={() => { remove('goals', sel.g.id); setActive(undefined) }} /></div>
            </div>
            <div className="mt-4 flex items-center justify-between text-sm"><span className="text-mute">Прогресс · {MODE[sel.g.mode].toLowerCase()}</span><span className="text-white">{Math.round(sel.p * 100)}%</span></div>
            <Bar value={sel.p} className="mt-2 !h-2" />
            {sel.g.mode === 'capital' && <p className="mt-2 text-xs text-mute">Капитал {money(cap)} из {money(sel.g.targetAmount ?? 0)}</p>}
            {sel.g.mode === 'income' && <p className="mt-2 text-xs text-mute">Доход месяца {money(inc)} из {money(sel.g.targetAmount ?? 0)}</p>}
            {sel.g.deadline && <p className="mt-1 text-xs text-mute">{diffDays(sel.g.deadline, today()) >= 0 ? `Осталось ${diffDays(sel.g.deadline, today())} дн.` : 'Срок прошёл'}</p>}
            {sel.g.mode === 'manual' && <input type="range" min={0} max={100} value={sel.g.manual} onChange={(e) => update('goals', sel.g.id, { manual: Number(e.target.value), updatedAt: nowIso() })} className="mt-3 w-full" />}

            <div className="mt-5"><div className="label mb-2">Этапы</div><Checklist items={sel.g.stages} onChange={(s) => setStages(sel.g, s)} placeholder="Добавить этап" /></div>

            {(sel.g.links.length > 0 || goals.some((g) => g.links.includes(sel.g.id))) && (
              <div className="mt-5"><div className="label mb-2">Связи</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {goals.filter((g) => g.links.includes(sel.g.id)).map((g) => <button key={g.id} onClick={() => setActive(g.id)} className="rounded-lg border border-white/10 px-2 py-1 text-mute hover:text-white">{g.title}</button>)}
                  {goals.some((g) => g.links.includes(sel.g.id)) && <ArrowRight size={13} className="text-mute" />}
                  <span className="rounded-lg bg-violet/20 px-2 py-1 text-white">эта цель</span>
                  {sel.g.links.length > 0 && <ArrowRight size={13} className="text-cyan" />}
                  {sel.g.links.map((id) => goals.find((g) => g.id === id)).filter(Boolean).map((g) => <button key={g!.id} onClick={() => setActive(g!.id)} className="rounded-lg border border-cyan/30 px-2 py-1 text-cyan hover:text-white">{g!.title}</button>)}
                </div>
              </div>
            )}

            <div className="mt-5"><div className="label mb-2 flex items-center gap-1.5"><History size={12} />История</div>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {sel.g.history.slice(0, 20).map((h, i) => <div key={i} className="flex gap-3 text-xs"><span className="w-24 flex-none text-mute">{new Date(h.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}</span><span className="text-silver">{h.text}</span></div>)}
              </div>
            </div>
          </Card>
        )}
      </div>
      <GoalForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
