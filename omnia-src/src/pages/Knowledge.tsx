import { useState } from 'react'
import { Brain, ExternalLink, Link2, NotebookPen, Plus } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Chip, DeleteButton, Empty, FavButton, Field, Input, Modal, PageHeader, SearchBox, Select, Tabs, TagInput, TextArea } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { fmtDate, nowIso } from '../utils/date'
import { uid } from '../utils/format'
import type { Note } from '../types/data'

const CATS = ['Финансы', 'Продажи', 'Маркетинг', 'Сайты', 'Бизнес', 'Учёба', 'Общее']

function NoteForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Note }) {
  const { add, update } = useData()
  const blank: Note = { id: '', title: '', content: '', kind: 'note', url: '', category: 'Общее', tags: [], fav: false, createdAt: '', updatedAt: '' }
  const [v, setV] = useState<Note>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const urlOk = v.kind !== 'link' || /^https?:\/\/\S+$/.test(v.url)
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Запись' : 'Новая запись'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.title.trim() || !urlOk) return; const now = nowIso(); edit ? update('notes', edit.id, { ...v, updatedAt: now }) : add('notes', { ...v, id: uid(), createdAt: now, updatedAt: now }); onClose() }}>
        <Tabs value={v.kind} onChange={(kind) => setV({ ...v, kind })} options={[{ value: 'note', label: 'Заметка' }, { value: 'link', label: 'Ссылка' }]} />
        <Field label="Заголовок"><Input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        {v.kind === 'link' && <Field label="Адрес (https://…)"><Input value={v.url} onChange={(e) => setV({ ...v, url: e.target.value.trim() })} placeholder="https://" />{!urlOk && v.url && <span className="mt-1 block text-xs text-rose-300">Ссылка должна начинаться с http:// или https://</span>}</Field>}
        <Field label={v.kind === 'link' ? 'Зачем сохранил' : 'Текст'}><TextArea value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} rows={v.kind === 'note' ? 8 : 3} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Категория"><Select value={v.category} onChange={(category) => setV({ ...v, category })} options={[...new Set([...CATS, v.category])].map((c) => ({ value: c, label: c }))} /></Field>
          <Field label="Теги"><TagInput value={v.tags} onChange={(tags) => setV({ ...v, tags })} /></Field>
        </div>
        <button className="btn-primary w-full" disabled={!v.title.trim() || !urlOk}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function Knowledge() {
  const { notes, update, remove } = useData()
  const [form, setForm] = useState<{ open: boolean; edit?: Note }>({ open: false })
  const [kind, setKind] = useState<'all' | 'note' | 'link'>('all')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [tag, setTag] = useState('')
  const [fav, setFav] = useState(false)
  const [sort, setSort] = useState<'updated' | 'title'>('updated')
  const tags = [...new Set(notes.flatMap((n) => n.tags))]
  const list = notes.filter((n) => (kind === 'all' || n.kind === kind) && (cat === 'all' || n.category === cat) && (!tag || n.tags.includes(tag)) && (!fav || n.fav) && (!q || `${n.title} ${n.content} ${n.url} ${n.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (a.fav === b.fav ? 0 : a.fav ? -1 : 1) || (sort === 'title' ? a.title.localeCompare(b.title) : b.updatedAt.localeCompare(a.updatedAt)))

  return (
    <div className="page">
      <PageHeader title="База знаний" subtitle="Скрипты для клиентов, правила денег, полезные ссылки — всё в одном месте." emblem={<Emblem kind="knot" />}
        actions={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Запись</button>} />
      <Tabs value={kind} onChange={setKind} options={[{ value: 'all', label: 'Всё', count: notes.length }, { value: 'note', label: 'Заметки', count: notes.filter((n) => n.kind === 'note').length }, { value: 'link', label: 'Ссылки', count: notes.filter((n) => n.kind === 'link').length }]} />
      <div className="mt-3 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск по тексту и тегам" />
        <Select value={cat} onChange={setCat} options={[{ value: 'all', label: 'Все категории' }, ...[...new Set(notes.map((n) => n.category))].map((c) => ({ value: c, label: c }))]} className="!w-auto" />
        <Select value={sort} onChange={setSort} options={[{ value: 'updated', label: 'Недавние' }, { value: 'title', label: 'По алфавиту' }]} className="!w-auto" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5"><Chip active={fav} onClick={() => setFav(!fav)}>★ Избранное</Chip>{tags.map((t) => <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? '' : t)}>#{t}</Chip>)}</div>

      <div className="mt-4 columns-1 gap-3 sm:columns-2 xl:columns-3">
        {list.map((n) => (
          <div key={n.id} onClick={() => setForm({ open: true, edit: n })} className="glass glass-hover mb-3 cursor-pointer break-inside-avoid p-4">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-cyan">{n.kind === 'link' ? <Link2 size={16} /> : <NotebookPen size={16} />}</span>
              <div className="min-w-0 flex-1 text-white">{n.title}</div>
              <FavButton on={n.fav} onClick={() => update('notes', n.id, { fav: !n.fav })} />
              <DeleteButton what={`запись «${n.title}»`} onConfirm={() => remove('notes', n.id)} />
            </div>
            {n.kind === 'link' && n.url && <a href={n.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="mt-1 flex items-center gap-1 truncate text-xs text-cyan hover:underline"><ExternalLink size={11} />{n.url.replace(/^https?:\/\//, '')}</a>}
            {n.content && <p className="mt-2 line-clamp-6 whitespace-pre-line text-sm text-mute">{n.content}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-1 text-[11px] text-mute"><span>{n.category}</span>·<span>{fmtDate(n.updatedAt.slice(0, 10))}</span>{n.tags.map((t) => <span key={t} className="rounded bg-violet/15 px-1.5 text-silver">#{t}</span>)}</div>
          </div>
        ))}
      </div>
      {!list.length && <Empty icon={<Brain size={24} />} title="Ничего не найдено" action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Новая запись</button>} />}
      <NoteForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
    </div>
  )
}
