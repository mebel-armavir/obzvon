import { useRef, useState } from 'react'
import { Database, Download, Eraser, Gauge, ShieldCheck, Trash2, Upload, User } from 'lucide-react'
import { useAvatar } from '../store/avatarStore'
import { useData, snapshot, validateImport } from '../store/dataStore'
import { Panel, Segmented, Toggle } from '../components/Controls'
import { Modal, PageHeader } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { today } from '../utils/date'
import type { AppSettings } from '../types/avatar'
import type { OmniaData } from '../types/data'

function Confirm({ open, onClose, title, text, word, onOk, danger }: { open: boolean; onClose: () => void; title: string; text: string; word: string; onOk: () => void; danger?: boolean }) {
  const [v, setV] = useState('')
  return (
    <Modal open={open} onClose={() => { setV(''); onClose() }} title={title}>
      <p className="text-sm text-mute">{text}</p>
      <p className="mt-3 text-sm text-silver">Чтобы подтвердить, напиши <b className="text-white">{word}</b></p>
      <input value={v} onChange={(e) => setV(e.target.value)} autoFocus className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-white outline-none focus:border-violet/60" />
      <button disabled={v.trim().toLowerCase() !== word.toLowerCase()} onClick={() => { onOk(); setV(''); onClose() }} className={`${danger ? 'btn-danger' : 'btn-primary'} mt-4 w-full`}>Подтвердить</button>
    </Modal>
  )
}

export default function Settings() {
  const av = useAvatar()
  const data = useData()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<OmniaData | null>(null)
  const [ask, setAsk] = useState<'starter' | 'reset' | null>(null)
  const counts: [string, number][] = [['Задачи', data.tasks.length], ['Цели', data.goals.length], ['Привычки', data.habits.length], ['Финансы', data.transactions.length], ['Клиенты', data.clients.length], ['Проекты', data.projects.length], ['Идеи', data.ideas.length], ['Знания', data.notes.length], ['Навыки', data.skills.length], ['Фокус', data.focus.length]]
  const starters = (['habits', 'goals', 'transactions', 'tasks', 'projects', 'clients', 'members', 'notes', 'ideas', 'skills', 'routines'] as const).reduce((s, k) => s + (data[k] as { starter?: boolean }[]).filter((x) => x.starter).length, 0)

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ app: 'OMNIA', exportedAt: new Date().toISOString(), settings: { avatar: av.avatar, app: av.app }, data: snapshot(data) }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `omnia-backup-${today()}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setMsg({ ok: true, text: 'Резервная копия скачана.' })
  }
  const onFile = async (f?: File) => {
    if (!f) return
    if (f.size > 20 * 1024 * 1024) return setMsg({ ok: false, text: 'Файл слишком большой.' })
    try {
      const raw = JSON.parse(await f.text())
      const r = validateImport(raw)
      if (!r.ok) return setMsg({ ok: false, text: r.error })
      setPending(r.data)
      if (raw?.settings?.app) av.setApp({ ...raw.settings.app })
    } catch { setMsg({ ok: false, text: 'Это не JSON-файл или он повреждён.' }) }
  }

  return (
    <div className="page max-w-4xl">
      <PageHeader title="Настройки и данные" subtitle="Всё хранится только в этом браузере на этом устройстве. Сервера нет." emblem={<Emblem kind="cubes" />} />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Профиль" icon={<User size={18} />}>
          <label className="block"><span className="mb-2 block text-sm text-silver">Имя в приветствии</span>
            <input value={av.app.userName} onChange={(e) => av.setApp({ userName: e.target.value.slice(0, 24) })} placeholder="Как к тебе обращаться" className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-white outline-none focus:border-violet/60" /></label>
        </Panel>
        <Panel title="Графика" icon={<Gauge size={18} />}>
          <Segmented<AppSettings['quality']> value={av.app.quality} onChange={(v) => av.setApp({ quality: v })} options={[{ value: 'auto', label: 'Авто' }, { value: 'low', label: 'Низкое' }, { value: 'medium', label: 'Среднее' }, { value: 'high', label: 'Высокое' }]} />
          <Toggle label="Меньше анимации" hint="Для слабых устройств и если движение мешает" checked={av.app.reduceMotion} onChange={(v) => av.setApp({ reduceMotion: v })} />
        </Panel>
      </div>

      <div className="mt-5"><Panel title="Данные" icon={<Database size={18} />}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{counts.map(([l, n]) => <div key={l} className="rounded-xl bg-white/[0.03] px-3 py-2"><div className="text-lg text-white">{n}</div><div className="text-[11px] text-mute">{l}</div></div>)}</div>
        <div className="flex items-start gap-2 rounded-xl border border-cyan/20 bg-cyan/[0.04] p-3 text-xs text-mute"><ShieldCheck size={16} className="flex-none text-cyan" />Данные не синхронизируются между телефоном и iPad сами. Чтобы перенести: «Скачать копию» на одном устройстве → «Загрузить копию» на другом.</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="btn-primary" onClick={exportJson}><Download size={16} />Скачать копию (JSON)</button>
          <button className="btn-ghost" onClick={() => file.current?.click()}><Upload size={16} />Загрузить копию</button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
        <div className="grid gap-2 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
          <button className="btn-ghost" disabled={!starters} onClick={() => setAsk('starter')}><Eraser size={16} />Удалить стартовые данные ({starters})</button>
          <button className="btn-danger" onClick={() => setAsk('reset')}><Trash2 size={16} />Удалить все данные</button>
        </div>
      </Panel></div>

      <Modal open={!!pending} onClose={() => setPending(null)} title="Загрузить резервную копию?">
        {pending && <>
          <p className="text-sm text-mute">Текущие данные будут заменены данными из файла. Сначала можно скачать копию текущих.</p>
          <ul className="mt-3 grid grid-cols-2 gap-1 text-sm text-silver">
            <li>Задач: {pending.tasks.length}</li><li>Целей: {pending.goals.length}</li><li>Привычек: {pending.habits.length}</li><li>Записей денег: {pending.transactions.length}</li><li>Клиентов: {pending.clients.length}</li><li>Проектов: {pending.projects.length}</li>
          </ul>
          <div className="mt-4 flex gap-2"><button className="btn-ghost flex-1" onClick={exportJson}>Скачать текущие</button>
            <button className="btn-primary flex-1" onClick={() => { data.replaceAll(pending); setPending(null); setMsg({ ok: true, text: 'Данные загружены.' }) }}>Заменить</button></div>
        </>}
      </Modal>
      <Confirm open={ask === 'starter'} onClose={() => setAsk(null)} title="Удалить стартовые данные" text="Удалятся примеры, которые OMNIA создала по интервью (цели, привычки, задачи, проекты, заметки). Твои собственные записи останутся." word="удалить" onOk={() => { data.removeStarter(); setMsg({ ok: true, text: 'Стартовые данные удалены.' }) }} />
      <Confirm open={ask === 'reset'} onClose={() => setAsk(null)} danger title="Удалить ВСЕ данные" text="Удалятся все задачи, цели, финансы, клиенты, заметки и история. Отменить нельзя. Лучше сначала скачать копию." word="удалить всё" onOk={() => { data.resetAll(); setMsg({ ok: true, text: 'Все данные удалены.' }) }} />
    </div>
  )
}
