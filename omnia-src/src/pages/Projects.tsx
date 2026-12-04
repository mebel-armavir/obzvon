import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderKanban, History, Pencil, Plus, Timer } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Bar, Card, Checklist, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, Tabs, TextArea } from '../components/ui'
import { ProjectSpace } from '../three/scenes'
import { projectProgress } from '../features/metrics'
import { fmtDate, nowIso, today } from '../utils/date'
import { minutesLabel, uid } from '../utils/format'
import type { Project, ProjectStatus } from '../types/data'

export const P_STATUS: Record<ProjectStatus, string> = { idea: 'Идея', active: 'В работе', paused: 'Пауза', done: 'Готов' }
const COLORS = ['#22d3ee', '#8b5cff', '#5b7bff', '#f472b6', '#34d399', '#fbbf24', '#38bdf8']

function ProjectForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Project }) {
  const { add, update } = useData()
  const blank: Project = { id: '', title: '', description: '', status: 'active', color: COLORS[0], stages: [], notes: '', minutes: 0, history: [], createdAt: '', updatedAt: '' }
  const [v, setV] = useState<Project>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const save = () => {
    if (!v.title.trim()) return
    const now = nowIso()
    if (edit) update('projects', edit.id, { ...v, updatedAt: now, history: edit.status !== v.status ? [{ at: now, text: `Статус: ${P_STATUS[v.status]}` }, ...edit.history] : edit.history })
    else add('projects', { ...v, id: uid(), createdAt: now, updatedAt: now, history: [{ at: now, text: 'Проект создан' }] })
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Проект' : 'Новый проект'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <Field label="Название"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="Описание"><TextArea value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Статус"><Select value={v.status} onChange={(status) => setV({ ...v, status })} options={(Object.keys(P_STATUS) as ProjectStatus[]).map((s) => ({ value: s, label: P_STATUS[s] }))} /></Field>
          <Field label="Срок"><Input type="date" value={v.deadline ?? ''} onChange={(e) => setV({ ...v, deadline: e.target.value || undefined })} /></Field>
        </div>
        <div className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} onClick={() => setV({ ...v, color: c })} className={`h-7 w-7 rounded-full ${v.color === c ? 'ring-2 ring-white/70' : ''}`} style={{ background: c, boxShadow: `0 0 10px ${c}` }} />)}</div>
        <Field label="Этапы"><Checklist items={v.stages} onChange={(stages) => setV({ ...v, stages })} placeholder="Новый этап" /></Field>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function Projects() {
  const { projects, tasks, update, remove, add } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Project }>({ open: false })
  const [active, setActive] = useState<string | undefined>(projects[0]?.id)
  const [status, setStatus] = useState<'all' | ProjectStatus>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'updated' | 'progress' | 'deadline'>('updated')
  const [task, setTask] = useState('')
  const [min, setMin] = useState(30)

  const list = projects.filter((p) => (status === 'all' || p.status === status) && (!q || `${p.title} ${p.description} ${p.notes}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (sort === 'progress' ? projectProgress(b, tasks) - projectProgress(a, tasks) : sort === 'deadline' ? (a.deadline ?? '9').localeCompare(b.deadline ?? '9') : b.updatedAt.localeCompare(a.updatedAt)))
  const sel = projects.find((p) => p.id === active)
  const touch = (p: Project, patch: Partial<Project>, log?: string) => { const now = nowIso(); update('projects', p.id, { ...patch, updatedAt: now, ...(log ? { history: [{ at: now, text: log }, ...p.history] } : {}) }) }
  const ptasks = sel ? tasks.filter((t) => t.projectId === sel.id) : []

  return (
    <div className="page">
      <PageHeader title="Проекты" subtitle="Каждая планета — проект. Чем выше прогресс, тем ярче. Нажми на планету." actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Проект</button>} />
      {projects.length > 0 && (
        <div className="glass relative mb-4 h-[280px] overflow-hidden md:h-[340px]">
          <ProjectSpace className="absolute inset-0" projects={list.map((p) => ({ id: p.id, title: p.title, color: p.color, status: p.status, progress: projectProgress(p, tasks) }))} active={active} onPick={setActive} />
        </div>
      )}
      <Tabs value={status} onChange={setStatus} options={[{ value: 'all', label: 'Все', count: projects.length }, ...(Object.keys(P_STATUS) as ProjectStatus[]).map((s) => ({ value: s, label: P_STATUS[s], count: projects.filter((p) => p.status === s).length }))]} />
      <div className="mt-3 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск проекта" />
        <Select value={sort} onChange={setSort} options={[{ value: 'updated', label: 'Недавние' }, { value: 'progress', label: 'По прогрессу' }, { value: 'deadline', label: 'По сроку' }]} className="!w-auto" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-2">
          {list.map((p) => { const v = projectProgress(p, tasks); return (
            <button key={p.id} onClick={() => setActive(p.id)} className={`row-item w-full text-left ${active === p.id ? '!border-violet/50 !bg-violet/10' : ''}`}>
              <span className="h-3 w-3 flex-none rounded-full" style={{ background: p.color, boxShadow: `0 0 10px ${p.color}` }} />
              <div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><span className="truncate text-sm text-white">{p.title}</span><span className="text-xs text-mute">{P_STATUS[p.status]}</span></div><Bar value={v} className="mt-1.5" color={p.color} /></div>
            </button>
          ) })}
          {!list.length && <Empty icon={<FolderKanban size={24} />} title="Проектов нет" text="Идею можно превратить в проект в разделе «Мои идеи»." action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Создать</button>} />}
        </div>

        {sel && (
          <Card key={sel.id} className="h-fit">
            <div className="flex items-start justify-between gap-2">
              <div><div className="label">{P_STATUS[sel.status]}{sel.deadline && ` · до ${fmtDate(sel.deadline)}`}</div><h3 className="mt-1 text-xl text-white">{sel.title}</h3>{sel.description && <p className="mt-1 text-sm text-mute">{sel.description}</p>}</div>
              <div className="flex"><button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: sel })}><Pencil size={15} /></button><DeleteButton what={`проект «${sel.title}»`} onConfirm={() => { remove('projects', sel.id); setActive(undefined) }} /></div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">{(Object.keys(P_STATUS) as ProjectStatus[]).map((s) => <button key={s} onClick={() => touch(sel, { status: s }, `Статус: ${P_STATUS[s]}`)} className={`rounded-lg border px-2.5 py-1 text-xs ${sel.status === s ? 'border-violet/60 bg-violet/20 text-white' : 'border-white/10 text-mute'}`}>{P_STATUS[s]}</button>)}</div>
            <div className="mt-4 flex items-center justify-between text-sm"><span className="text-mute">Прогресс</span><span className="text-white">{Math.round(projectProgress(sel, tasks) * 100)}%</span></div>
            <Bar value={projectProgress(sel, tasks)} className="mt-1.5 !h-2" color={sel.color} />

            <div className="mt-5"><div className="label mb-2">Этапы</div><Checklist items={sel.stages} onChange={(stages) => { const nd = stages.find((s) => s.done && !sel.stages.find((x) => x.id === s.id)?.done); touch(sel, { stages }, nd && `Этап выполнен: ${nd.title}`) }} /></div>

            <div className="mt-5"><div className="mb-2 flex items-center justify-between"><span className="label">Задачи проекта</span><Link to="/planner" className="text-xs text-cyan">в планировщик</Link></div>
              <div className="space-y-1">{ptasks.map((t) => (
                <div key={t.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={t.status === 'done'} onChange={() => update('tasks', t.id, t.status === 'done' ? { status: 'todo', doneAt: undefined } : { status: 'done', doneAt: nowIso() })} className="accent-cyan-400" /><span className={t.status === 'done' ? 'text-mute line-through' : 'text-silver'}>{t.title}</span>{t.due && <span className="ml-auto text-xs text-mute">{fmtDate(t.due)}</span>}</div>
              ))}</div>
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!task.trim()) return; add('tasks', { id: uid(), title: task.trim(), notes: '', priority: 'mid', status: 'todo', category: 'Бизнес', due: today(), repeat: 'none', subtasks: [], projectId: sel.id, createdAt: nowIso() }); setTask(''); touch(sel, {}) }}>
                <Input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Новая задача проекта" className="!py-1.5" /><button className="btn-ghost !px-3 !py-1.5"><Plus size={15} /></button>
              </form>
            </div>

            <div className="mt-5"><div className="label mb-2">Заметки</div><TextArea value={sel.notes} onChange={(e) => update('projects', sel.id, { notes: e.target.value })} rows={4} placeholder="Мысли, ссылки, договорённости" /></div>

            <div className="mt-5"><div className="label mb-2 flex items-center gap-1.5"><Timer size={12} />Время · {minutesLabel(sel.minutes)}</div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (min > 0) touch(sel, { minutes: sel.minutes + min }, `+${min} мин работы`) }}>
                <Input type="number" min="1" value={min} onChange={(e) => setMin(Number(e.target.value))} className="!w-24 !py-1.5" /><button className="btn-ghost !py-1.5 text-xs">Добавить минуты</button>
                <Link to="/focus" className="btn-ghost !py-1.5 text-xs">Фокус-таймер</Link>
              </form>
            </div>

            <div className="mt-5"><div className="label mb-2 flex items-center gap-1.5"><History size={12} />История</div>
              <div className="max-h-36 space-y-1 overflow-y-auto">{sel.history.slice(0, 30).map((h, i) => <div key={i} className="flex gap-3 text-xs"><span className="w-20 flex-none text-mute">{new Date(h.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}</span><span className="text-silver">{h.text}</span></div>)}</div>
            </div>
          </Card>
        )}
      </div>
      <ProjectForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
