import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightCircle, Lightbulb, Pencil, Plus, Send } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Card, DeleteButton, Empty, FavButton, Field, Input, Modal, PageHeader, SearchBox, Select, TagInput, TextArea, Chip } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { fmtDate, nowIso } from '../utils/date'
import { uid } from '../utils/format'
import type { Idea } from '../types/data'

const CATS = ['Онлайн', 'Уличные услуги', 'Команда', 'Инвестиции', 'Продукт', 'Общее']

function IdeaForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Idea }) {
  const { add, update } = useData()
  const blank: Idea = { id: '', title: '', description: '', category: 'Общее', tags: [], fav: false, createdAt: '' }
  const [v, setV] = useState<Idea>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Идея' : 'Новая идея'}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.title.trim()) return; edit ? update('ideas', edit.id, v) : add('ideas', { ...v, id: uid(), createdAt: nowIso() }); onClose() }}>
        <Field label="Идея"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="Подробнее"><TextArea value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} rows={4} /></Field>
        <Field label="Категория"><Select value={v.category} onChange={(category) => setV({ ...v, category })} options={[...new Set([...CATS, v.category])].map((c) => ({ value: c, label: c }))} /></Field>
        <Field label="Теги"><TagInput value={v.tags} onChange={(tags) => setV({ ...v, tags })} /></Field>
        <button className="btn-primary w-full" disabled={!v.title.trim()}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function Ideas() {
  const { ideas, projects, add, update, remove } = useData()
  const nav = useNavigate()
  const [form, setForm] = useState<{ open: boolean; edit?: Idea }>({ open: false })
  const [quick, setQuick] = useState('')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [tag, setTag] = useState('')
  const [fav, setFav] = useState(false)
  const [sort, setSort] = useState<'new' | 'old' | 'title'>('new')

  const tags = [...new Set(ideas.flatMap((i) => i.tags))]
  const list = ideas.filter((i) => (cat === 'all' || i.category === cat) && (!tag || i.tags.includes(tag)) && (!fav || i.fav) && (!q || `${i.title} ${i.description} ${i.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title) : sort === 'old' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)))

  const toProject = (i: Idea) => {
    const id = uid(), now = nowIso()
    add('projects', { id, title: i.title, description: i.description, status: 'active', color: '#8b5cff', stages: [], notes: '', minutes: 0, history: [{ at: now, text: 'Создан из идеи' }], createdAt: now, updatedAt: now })
    update('ideas', i.id, { projectId: id })
    nav('/projects')
  }

  return (
    <div className="page">
      <PageHeader title="Мои идеи" subtitle="Записывай сразу, пока не забыл. Лучшие — превращай в проекты одной кнопкой." emblem={<Emblem kind="idea" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Идея</button>} />

      <form className="glass mb-4 flex items-center gap-2 p-2" onSubmit={(e) => { e.preventDefault(); if (!quick.trim()) return; add('ideas', { id: uid(), title: quick.trim(), description: '', category: 'Общее', tags: [], fav: false, createdAt: nowIso() }); setQuick('') }}>
        <Lightbulb size={18} className="ml-2 text-cyan" />
        <input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Быстрая идея — напиши и нажми Enter" className="flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-mute" />
        <button className="btn-primary !px-3 !py-2" disabled={!quick.trim()}><Send size={15} /></button>
      </form>

      <div className="flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск идей" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...[...new Set(ideas.map((i) => i.category))].map((c) => ({ value: c, label: c }))]} className="!w-auto" />
        <Select value={sort} onChange={setSort} options={[{ value: 'new', label: 'Сначала новые' }, { value: 'old', label: 'Сначала старые' }, { value: 'title', label: 'По алфавиту' }]} className="!w-auto" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Chip active={fav} onClick={() => setFav(!fav)}>★ Избранное</Chip>
        {tags.map((t) => <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? '' : t)}>#{t}</Chip>)}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((i, n) => {
          const proj = projects.find((p) => p.id === i.projectId)
          return (
            <Card key={i.id} delay={n * 0.03} className="flex flex-col">
              <div className="flex items-start justify-between gap-2"><div className="text-white">{i.title}</div>
                <div className="flex flex-none"><FavButton on={i.fav} onClick={() => update('ideas', i.id, { fav: !i.fav })} /><button className="rounded-lg p-1.5 text-mute hover:text-white" onClick={() => setForm({ open: true, edit: i })}><Pencil size={15} /></button><DeleteButton what={`идею «${i.title}»`} onConfirm={() => remove('ideas', i.id)} /></div></div>
              {i.description && <p className="mt-1 text-sm text-mute">{i.description}</p>}
              <div className="mt-2 flex flex-wrap gap-1">{i.tags.map((t) => <span key={t} className="rounded-md bg-violet/15 px-1.5 py-0.5 text-[11px] text-silver">#{t}</span>)}</div>
              <div className="mt-auto flex items-center justify-between pt-3 text-xs text-mute">
                <span>{i.category} · {fmtDate(i.createdAt.slice(0, 10))}</span>
                {proj ? <button onClick={() => nav('/projects')} className="text-cyan">→ {proj.title}</button>
                  : <button onClick={() => toProject(i)} className="flex items-center gap-1 rounded-lg border border-violet/40 px-2 py-1 text-white hover:bg-violet/20"><ArrowRightCircle size={13} />В проект</button>}
              </div>
            </Card>
          )
        })}
      </div>
      {!list.length && <Empty icon={<Lightbulb size={24} />} title="Идей не найдено" />}
      <IdeaForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
