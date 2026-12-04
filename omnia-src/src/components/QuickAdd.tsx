import { useEffect, useState } from 'react'
import { ArrowDownCircle, ArrowUpCircle, CheckSquare, Lightbulb, NotebookPen, PiggyBank, UserPlus } from 'lucide-react'
import { useData } from '../store/dataStore'
import { nowIso, today } from '../utils/date'
import { uid } from '../utils/format'
import { Field, Input, Modal, Select } from './ui'
import type { Priority } from '../types/data'
import { EXPENSE_CATS, INCOME_CATS } from '../features/finance/cats'

type Kind = 'task' | 'income' | 'expense' | 'safe' | 'idea' | 'note' | 'client'
const KINDS: { k: Kind; label: string; icon: typeof CheckSquare }[] = [
  { k: 'task', label: 'Задача', icon: CheckSquare },
  { k: 'income', label: 'Доход', icon: ArrowDownCircle },
  { k: 'expense', label: 'Расход', icon: ArrowUpCircle },
  { k: 'safe', label: 'В сейф', icon: PiggyBank },
  { k: 'idea', label: 'Идея', icon: Lightbulb },
  { k: 'note', label: 'Заметка', icon: NotebookPen },
  { k: 'client', label: 'Клиент', icon: UserPlus },
]

/** Быстрое добавление записи из любого места */
export default function QuickAdd({ open, onClose, initial = 'task' }: { open: boolean; onClose: () => void; initial?: Kind }) {
  const add = useData((s) => s.add)
  const [kind, setKind] = useState<Kind>(initial)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState('')
  const [due, setDue] = useState(today())
  const [prio, setPrio] = useState<Priority>('mid')
  const [done, setDone] = useState('')

  useEffect(() => { if (open) { setKind(initial); setTitle(''); setAmount(''); setCat(''); setDone('') } }, [open, initial])
  useEffect(() => { setCat(kind === 'income' ? INCOME_CATS[0] : kind === 'expense' ? EXPENSE_CATS[0] : '') }, [kind])

  const money = kind === 'income' || kind === 'expense' || kind === 'safe'
  const valid = money ? Number(amount) > 0 : title.trim().length > 0
  const save = () => {
    if (!valid) return
    const now = nowIso()
    const n = Number(amount)
    if (kind === 'task') add('tasks', { id: uid(), title: title.trim(), notes: '', priority: prio, status: 'todo', category: 'Общее', due: due || undefined, repeat: 'none', subtasks: [], createdAt: now })
    if (kind === 'income' || kind === 'expense') add('transactions', { id: uid(), type: kind, amount: n, category: cat || 'Другое', date: today(), note: title.trim() })
    if (kind === 'safe') add('transactions', { id: uid(), type: 'toSafe', amount: n, category: 'Сейф', date: today(), note: title.trim() || 'Отложено в сейф' })
    if (kind === 'idea') add('ideas', { id: uid(), title: title.trim(), description: '', category: 'Общее', tags: [], fav: false, createdAt: now })
    if (kind === 'note') add('notes', { id: uid(), title: title.trim(), content: '', kind: 'note', url: '', category: 'Общее', tags: [], fav: false, createdAt: now, updatedAt: now })
    if (kind === 'client') add('clients', { id: uid(), name: title.trim(), contact: '', service: 'Сайт', amount: n || 0, status: 'lead', date: today(), team: [], note: '' })
    setDone(`Сохранено: ${KINDS.find((x) => x.k === kind)!.label.toLowerCase()}`)
    setTitle(''); setAmount('')
  }

  return (
    <Modal open={open} onClose={onClose} title="Быстрое добавление">
      <div className="mb-4 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {KINDS.map(({ k, label, icon: Icon }) => (
          <button key={k} onClick={() => setKind(k)} className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-[11px] transition ${kind === k ? 'border-violet/60 bg-violet/15 text-white' : 'border-white/[0.06] text-mute hover:text-silver'}`}>
            <Icon size={18} strokeWidth={1.6} />{label}
          </button>
        ))}
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        {money && (
          <Field label="Сумма, ₽"><Input autoFocus inputMode="decimal" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
        )}
        {(kind === 'income' || kind === 'expense') && (
          <Field label="Категория"><Select value={cat} onChange={setCat} options={(kind === 'income' ? INCOME_CATS : EXPENSE_CATS).map((c) => ({ value: c, label: c }))} /></Field>
        )}
        <Field label={money ? 'Комментарий' : kind === 'client' ? 'Имя или название бизнеса' : 'Название'}>
          <Input autoFocus={!money} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'task' ? 'Что сделать?' : ''} />
        </Field>
        {kind === 'client' && <Field label="Сумма заказа, ₽"><Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}
        {kind === 'task' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Срок"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
            <Field label="Приоритет"><Select value={prio} onChange={setPrio} options={[{ value: 'high', label: 'Высокий' }, { value: 'mid', label: 'Средний' }, { value: 'low', label: 'Низкий' }]} /></Field>
          </div>
        )}
        <div className="flex items-center gap-3 pt-2">
          <button type="submit" disabled={!valid} className="btn-primary flex-1">Добавить</button>
          <button type="button" onClick={onClose} className="btn-ghost">Готово</button>
        </div>
        {done && <p className="text-center text-xs text-cyan">{done}</p>}
      </form>
    </Modal>
  )
}
