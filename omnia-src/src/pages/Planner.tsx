import { useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Plus, Repeat as RepeatIcon } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Checklist, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, Tabs, TextArea } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { isOverdue } from '../features/metrics'
import { addDays, daysBetween, fmtDate, monthKey, monthLabel, nowIso, parse, prevMonth, startOfWeek, today, WD, ymd } from '../utils/date'
import { uid } from '../utils/format'
import type { Priority, Repeat, Task, TaskStatus } from '../types/data'

const PRIO: Record<Priority, { label: string; color: string }> = { high: { label: 'Высокий', color: '#fb7185' }, mid: { label: 'Средний', color: '#fbbf24' }, low: { label: 'Низкий', color: '#94a3b8' } }
const REPEAT: Record<Repeat, string> = { none: 'Не повторять', daily: 'Каждый день', weekly: 'Каждую неделю', monthly: 'Каждый месяц' }
const STATUS: Record<TaskStatus, string> = { todo: 'Сделать', doing: 'В процессе', done: 'Готово' }
const CATS = ['Бизнес', 'Команда', 'Финансы', 'Учёба', 'Внешность', 'Спорт', 'Личное', 'Общее']

const nextDate = (d: string, r: Repeat) => {
  if (r === 'daily') return addDays(d, 1)
  if (r === 'weekly') return addDays(d, 7)
  const x = parse(d); x.setMonth(x.getMonth() + 1); return ymd(x)
}

/** Завершение задачи: для повторяющихся создаётся следующая */
export function useToggleTask() {
  const { update, add } = useData()
  return (t: Task) => {
    if (t.status === 'done') return update('tasks', t.id, { status: 'todo', doneAt: undefined })
    update('tasks', t.id, { status: 'done', doneAt: nowIso() })
    if (t.repeat !== 'none') add('tasks', { ...t, id: uid(), status: 'todo', doneAt: undefined, due: nextDate(t.due ?? today(), t.repeat), subtasks: t.subtasks.map((s) => ({ ...s, done: false })), createdAt: nowIso() })
  }
}

function TaskForm({ open, onClose, edit, date }: { open: boolean; onClose: () => void; edit?: Task; date?: string }) {
  const { add, update, projects } = useData()
  const blank: Task = { id: '', title: '', notes: '', priority: 'mid', status: 'todo', category: 'Общее', due: date ?? today(), repeat: 'none', subtasks: [], createdAt: '' }
  const [v, setV] = useState<Task>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open + date
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const save = () => {
    if (!v.title.trim()) return
    if (edit) update('tasks', edit.id, { ...v, doneAt: v.status === 'done' ? edit.doneAt ?? nowIso() : undefined })
    else add('tasks', { ...v, id: uid(), title: v.title.trim(), createdAt: nowIso(), doneAt: v.status === 'done' ? nowIso() : undefined })
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Задача' : 'Новая задача'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Что сделать"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Дата"><Input type="date" value={v.due ?? ''} onChange={(e) => setV({ ...v, due: e.target.value || undefined })} /></Field>
          <Field label="Время"><Input type="time" value={v.time ?? ''} onChange={(e) => setV({ ...v, time: e.target.value || undefined })} /></Field>
          <Field label="Приоритет"><Select value={v.priority} onChange={(p) => setV({ ...v, priority: p })} options={(Object.keys(PRIO) as Priority[]).map((p) => ({ value: p, label: PRIO[p].label }))} /></Field>
          <Field label="Статус"><Select value={v.status} onChange={(s) => setV({ ...v, status: s })} options={(Object.keys(STATUS) as TaskStatus[]).map((s) => ({ value: s, label: STATUS[s] }))} /></Field>
          <Field label="Категория"><Select value={v.category} onChange={(c) => setV({ ...v, category: c })} options={[...new Set([...CATS, v.category])].map((c) => ({ value: c, label: c }))} /></Field>
          <Field label="Повтор"><Select value={v.repeat} onChange={(r) => setV({ ...v, repeat: r })} options={(Object.keys(REPEAT) as Repeat[]).map((r) => ({ value: r, label: REPEAT[r] }))} /></Field>
        </div>
        <Field label="Проект"><Select value={v.projectId ?? ''} onChange={(p) => setV({ ...v, projectId: p || undefined })} options={[{ value: '', label: 'Без проекта' }, ...projects.map((p) => ({ value: p.id, label: p.title }))]} /></Field>
        <Field label="Подзадачи"><Checklist items={v.subtasks} onChange={(subtasks) => setV({ ...v, subtasks })} placeholder="Новая подзадача" /></Field>
        <Field label="Заметки"><TextArea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>{edit ? 'Сохранить' : 'Добавить задачу'}</button>
      </form>
    </Modal>
  )
}

function TaskRow({ t, onOpen, compact }: { t: Task; onOpen: () => void; compact?: boolean }) {
  const toggle = useToggleTask()
  const { remove } = useData()
  const over = isOverdue(t)
  const sub = t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}` : ''
  return (
    <motion.div layout className={`row-item cursor-pointer ${compact ? '!px-2 !py-1.5' : ''}`} onClick={onOpen}>
      <button onClick={(e) => { e.stopPropagation(); toggle(t) }} className={`grid h-5 w-5 flex-none place-items-center rounded-md border transition ${t.status === 'done' ? 'border-cyan bg-cyan/80 text-void' : 'border-white/25 hover:border-violet'}`}>{t.status === 'done' && <Check size={13} strokeWidth={3} />}</button>
      <span className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: PRIO[t.priority].color }} />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-sm ${t.status === 'done' ? 'text-mute line-through' : over ? 'text-rose-300' : 'text-silver'}`}>{t.title}</div>
        {!compact && <div className="flex flex-wrap gap-x-2 text-[11px] text-mute">
          <span>{t.category}</span>{t.due && <span className={over ? 'text-rose-300' : ''}>{fmtDate(t.due)}</span>}{t.time && <span className="flex items-center gap-0.5"><Clock size={10} />{t.time}</span>}
          {t.repeat !== 'none' && <span className="flex items-center gap-0.5"><RepeatIcon size={10} />{REPEAT[t.repeat].toLowerCase()}</span>}{sub && <span>{sub}</span>}{t.status === 'doing' && <span className="text-violet">в процессе</span>}
        </div>}
      </div>
      {!compact && <DeleteButton what={`задачу «${t.title}»`} onConfirm={() => remove('tasks', t.id)} />}
    </motion.div>
  )
}

type View = 'day' | 'week' | 'month' | 'list'

export default function Planner() {
  const { tasks } = useData()
  const [view, setView] = useState<View>('day')
  const [day, setDay] = useState(today())
  const [form, setForm] = useState<{ open: boolean; edit?: Task; date?: string }>({ open: false })
  const [q, setQ] = useState('')
  const [prio, setPrio] = useState<'all' | Priority>('all')
  const [cat, setCat] = useState('all')
  const [status, setStatus] = useState<'open' | 'all' | TaskStatus>('open')
  const [sort, setSort] = useState<'due' | 'priority' | 'new'>('due')

  const f = tasks.filter((t) => (!q || `${t.title} ${t.notes}`.toLowerCase().includes(q.toLowerCase())) && (prio === 'all' || t.priority === prio) && (cat === 'all' || t.category === cat))
  const pw = { high: 0, mid: 1, low: 2 }
  const sorter = (a: Task, b: Task) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || (sort === 'priority' ? pw[a.priority] - pw[b.priority] : sort === 'new' ? b.createdAt.localeCompare(a.createdAt) : (a.due ?? '9').localeCompare(b.due ?? '9') || (a.time ?? '99').localeCompare(b.time ?? '99'))
  const on = (d: string) => f.filter((t) => t.due === d).sort(sorter)
  const overdue = f.filter((t) => isOverdue(t)).sort(sorter)
  const open = (t: Task) => setForm({ open: true, edit: t })
  const shift = (n: number) => {
    if (view === 'day') setDay(addDays(day, n))
    else if (view === 'week') setDay(addDays(day, 7 * n))
    else { const x = parse(day); x.setMonth(x.getMonth() + n, 1); setDay(ymd(x)) }
  }
  const cats = [...new Set(tasks.map((t) => t.category))]
  const label = view === 'day' ? fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) : view === 'week' ? `${fmtDate(startOfWeek(day))} — ${fmtDate(addDays(startOfWeek(day), 6))}` : monthLabel(monthKey(day))

  // месячная сетка
  const mk = monthKey(day)
  const first = `${mk}-01`
  const gridStart = startOfWeek(first)
  const grid = daysBetween(gridStart, addDays(gridStart, 41))
  void prevMonth

  return (
    <div className="page">
      <PageHeader title="Планировщик" subtitle="День, неделя и месяц. Повторяющиеся задачи создаются заново, когда отмечаешь выполнение." emblem={<Emblem kind="gyro" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true, date: view === 'list' ? today() : day })}><Plus size={16} />Задача</button>} />

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onChange={setView} options={[{ value: 'day', label: 'День' }, { value: 'week', label: 'Неделя' }, { value: 'month', label: 'Месяц' }, { value: 'list', label: 'Все задачи' }]} />
        {view !== 'list' && (
          <div className="flex items-center gap-1">
            <button className="btn-ghost !p-2" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
            <button className="btn-ghost !px-3 !py-2 text-xs" onClick={() => setDay(today())}>Сегодня</button>
            <button className="btn-ghost !p-2" onClick={() => shift(1)}><ChevronRight size={16} /></button>
            <span className="ml-2 text-sm capitalize text-white">{label}</span>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск задач" />
        <Select value={prio} onChange={setPrio} options={[{ value: 'all', label: 'Любой приоритет' }, ...(Object.keys(PRIO) as Priority[]).map((p) => ({ value: p, label: PRIO[p].label }))]} className="!w-auto" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...cats.map((c) => ({ value: c, label: c }))]} className="!w-auto" />
        <Select value={sort} onChange={setSort} options={[{ value: 'due', label: 'По сроку' }, { value: 'priority', label: 'По приоритету' }, { value: 'new', label: 'Сначала новые' }]} className="!w-auto" />
      </div>

      {overdue.length > 0 && view !== 'list' && (
        <div className="mt-4 rounded-2xl border border-rose-400/20 bg-rose-500/[0.05] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm text-rose-300"><AlertTriangle size={15} />Просрочено: {overdue.length}</div>
          <div className="space-y-1.5">{overdue.map((t) => <TaskRow key={t.id} t={t} onOpen={() => open(t)} />)}</div>
        </div>
      )}

      {view === 'day' && (
        <div className="mt-4 space-y-1.5">
          {on(day).map((t) => <TaskRow key={t.id} t={t} onOpen={() => open(t)} />)}
          {!on(day).length && <Empty icon={<CalendarDays size={24} />} title="На этот день задач нет" text="Свободных часов у тебя около 6 — поставь 3–5 главных дел." action={<button className="btn-primary" onClick={() => setForm({ open: true, date: day })}><Plus size={16} />Добавить</button>} />}
        </div>
      )}

      {view === 'week' && (
        <div className="mt-4 grid gap-3 md:grid-cols-7">
          {daysBetween(startOfWeek(day), addDays(startOfWeek(day), 6)).map((d, i) => (
            <div key={d} className={`glass min-h-[120px] p-2.5 ${d === today() ? '!border-cyan/40' : ''}`}>
              <div className="mb-2 flex items-center justify-between"><span className={`text-xs ${d === today() ? 'text-cyan' : 'text-mute'}`}>{WD[i]} {Number(d.slice(8))}</span>
                <button onClick={() => setForm({ open: true, date: d })} className="rounded p-0.5 text-mute hover:text-white"><Plus size={14} /></button></div>
              <div className="space-y-1">{on(d).map((t) => <TaskRow key={t.id} t={t} compact onOpen={() => open(t)} />)}</div>
            </div>
          ))}
        </div>
      )}

      {view === 'month' && (
        <div className="mt-4">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-mute">{WD.map((w) => <div key={w} className="py-1">{w}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {grid.map((d) => {
              const list = on(d)
              const inMonth = monthKey(d) === mk
              return (
                <button key={d} onClick={() => { setDay(d); setView('day') }} className={`glass flex min-h-[64px] flex-col items-start p-1.5 text-left transition hover:!border-violet/40 md:min-h-[92px] ${inMonth ? '' : 'opacity-35'} ${d === today() ? '!border-cyan/50' : ''}`}>
                  <span className={`text-xs ${d === today() ? 'text-cyan' : 'text-silver'}`}>{Number(d.slice(8))}</span>
                  <div className="mt-1 w-full space-y-0.5">
                    {list.slice(0, 3).map((t) => <div key={t.id} className={`hidden truncate rounded px-1 text-[10px] md:block ${t.status === 'done' ? 'text-mute line-through' : 'text-silver'}`} style={{ background: PRIO[t.priority].color + '22' }}>{t.title}</div>)}
                    {list.length > 0 && <div className="flex gap-0.5 md:hidden">{list.slice(0, 4).map((t) => <span key={t.id} className="h-1.5 w-1.5 rounded-full" style={{ background: PRIO[t.priority].color }} />)}</div>}
                    {list.length > 3 && <div className="hidden text-[10px] text-mute md:block">+{list.length - 3}</div>}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {view === 'list' && (
        <div className="mt-4">
          <Tabs value={status} onChange={setStatus} options={[{ value: 'open', label: 'Открытые', count: f.filter((t) => t.status !== 'done').length }, { value: 'todo', label: STATUS.todo }, { value: 'doing', label: STATUS.doing }, { value: 'done', label: STATUS.done, count: f.filter((t) => t.status === 'done').length }, { value: 'all', label: 'Все' }]} />
          <div className="mt-3 space-y-1.5">
            {f.filter((t) => status === 'all' || (status === 'open' ? t.status !== 'done' : t.status === status)).sort(sorter).map((t) => <TaskRow key={t.id} t={t} onOpen={() => open(t)} />)}
          </div>
        </div>
      )}
      <TaskForm open={form.open} edit={form.edit} date={form.date} onClose={() => setForm({ open: false })} />
    </div>
  )
}
