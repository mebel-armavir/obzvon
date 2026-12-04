import { useState } from 'react'
import { Briefcase, Phone, Plus, UserPlus, Users } from 'lucide-react'
import { useData } from '../store/dataStore'
import { Card, DeleteButton, Empty, Field, Input, Modal, PageHeader, SearchBox, Select, Stat, Tabs, TextArea } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { fmtDate, today } from '../utils/date'
import { money, uid } from '../utils/format'
import type { Client, ClientStatus, Member } from '../types/data'

const STATUS: { v: ClientStatus; label: string; color: string }[] = [
  { v: 'lead', label: 'Заявка', color: '#94a3b8' },
  { v: 'agreed', label: 'Договорились', color: '#22d3ee' },
  { v: 'work', label: 'В работе', color: '#8b5cff' },
  { v: 'paid', label: 'Оплачено', color: '#34d399' },
  { v: 'lost', label: 'Отказ', color: '#fb7185' },
]
const SERVICES = ['Сайт', 'Мойка машин', 'Уличная услуга', 'Другое']

const payout = (c: Client) => c.team.reduce((s, m) => s + Math.round(c.amount * m.percent / 100), 0)

/** Перевод в «Оплачено» создаёт доход и выплату команде, обратный перевод — убирает их */
function useSetStatus() {
  const { update, add, remove, members } = useData()
  return (c: Client, status: ClientStatus) => {
    if (status === c.status) return
    let paidTxId = c.paidTxId
    if (status === 'paid' && !paidTxId && c.amount > 0) {
      const inc = uid()
      add('transactions', { id: inc, type: 'income', amount: c.amount, category: c.service === 'Сайт' ? 'Сайты' : c.service === 'Мойка машин' ? 'Мойка машин' : 'Уличные услуги', date: today(), note: `Оплата: ${c.name}` })
      const ids = [inc]
      const p = payout(c)
      if (p > 0) {
        const out = uid()
        const names = c.team.map((t) => members.find((m) => m.id === t.memberId)?.name ?? 'участник').join(', ')
        add('transactions', { id: out, type: 'expense', amount: p, category: 'Выплаты команде', date: today(), note: `Команде за «${c.name}»: ${names}` })
        ids.push(out)
      }
      paidTxId = ids.join(',')
    }
    if (status !== 'paid' && paidTxId) { paidTxId.split(',').forEach((id) => remove('transactions', id)); paidTxId = undefined }
    update('clients', c.id, { status, paidTxId })
  }
}

function ClientForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Client }) {
  const { add, update, members } = useData()
  const setStatus = useSetStatus()
  const blank: Client = { id: '', name: '', contact: '', service: 'Сайт', amount: 0, status: 'lead', date: today(), team: [], note: '' }
  const [v, setV] = useState<Client>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  const toggleMember = (m: Member) => setV({ ...v, team: v.team.some((t) => t.memberId === m.id) ? v.team.filter((t) => t.memberId !== m.id) : [...v.team, { memberId: m.id, percent: m.percent }] })
  const save = () => {
    if (!v.name.trim()) return
    if (edit) {
      const { status, ...rest } = v
      update('clients', edit.id, rest)
      if (status !== edit.status) setStatus({ ...edit, ...rest }, status)
    } else {
      const item = { ...v, id: uid(), name: v.name.trim(), status: 'lead' as ClientStatus }
      add('clients', item)
      if (v.status !== 'lead') setStatus(item, v.status)
    }
    onClose()
  }
  const p = payout(v)
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Клиент' : 'Новый клиент'} wide>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Имя или бизнес"><Input autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Контакт (телефон, ник)"><Input value={v.contact} onChange={(e) => setV({ ...v, contact: e.target.value })} /></Field>
          <Field label="Услуга"><Select value={v.service} onChange={(s) => setV({ ...v, service: s })} options={SERVICES.map((s) => ({ value: s, label: s }))} /></Field>
          <Field label="Сумма заказа, ₽"><Input type="number" min="0" value={v.amount || ''} onChange={(e) => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Статус"><Select value={v.status} onChange={(s) => setV({ ...v, status: s })} options={STATUS.map((s) => ({ value: s.v, label: s.label }))} /></Field>
          <Field label="Дата"><Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        </div>
        <div>
          <div className="mb-1.5 text-xs text-mute">Кто из команды работает</div>
          {!members.length && <p className="text-sm text-mute">Добавь участников команды ниже на странице.</p>}
          <div className="space-y-1.5">
            {members.map((m) => {
              const t = v.team.find((x) => x.memberId === m.id)
              return (
                <div key={m.id} className="row-item">
                  <input type="checkbox" checked={!!t} onChange={() => toggleMember(m)} className="accent-violet-500" />
                  <span className="flex-1 text-sm text-silver">{m.name} <span className="text-xs text-mute">· {m.role}</span></span>
                  {t && <><Input type="number" min="0" max="100" value={t.percent} onChange={(e) => setV({ ...v, team: v.team.map((x) => (x.memberId === m.id ? { ...x, percent: Number(e.target.value) } : x)) })} className="!w-16 !py-1" /><span className="text-xs text-mute">% = {money(v.amount * t.percent / 100)}</span></>}
                </div>
              )
            })}
          </div>
          {v.amount > 0 && <p className="mt-2 text-sm text-mute">Команде: <span className="text-white">{money(p)}</span> · тебе остаётся: <span className="text-cyan">{money(v.amount - p)}</span></p>}
        </div>
        <Field label="Заметка"><TextArea value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Что хочет клиент, договорённости" /></Field>
        <p className="text-xs text-mute">Когда ставишь «Оплачено», доход и выплата команде сами попадают в «Финансы».</p>
        <button className="btn-primary w-full" disabled={!v.name.trim()}>{edit ? 'Сохранить' : 'Добавить клиента'}</button>
      </form>
    </Modal>
  )
}

function MemberForm({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Member }) {
  const { add, update } = useData()
  const blank: Member = { id: '', name: '', role: '', percent: 15 }
  const [v, setV] = useState<Member>(edit ?? blank)
  const [key, setKey] = useState('')
  const k = (edit?.id ?? 'new') + open
  if (k !== key) { setKey(k); setV(edit ?? blank) }
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Участник команды' : 'Новый участник'}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.name.trim()) return; edit ? update('members', edit.id, v) : add('members', { ...v, id: uid() }); onClose() }}>
        <Field label="Имя"><Input autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Что делает"><Input value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} placeholder="Ищет клиентов, моет машины…" /></Field>
        <Field label="Процент от заказа"><Input type="number" min="0" max="100" value={v.percent} onChange={(e) => setV({ ...v, percent: Number(e.target.value) })} /></Field>
        <button className="btn-primary w-full" disabled={!v.name.trim()}>Сохранить</button>
      </form>
    </Modal>
  )
}

export default function Business() {
  const { clients, members, remove } = useData()
  const setStatus = useSetStatus()
  const [form, setForm] = useState<{ open: boolean; edit?: Client }>({ open: false })
  const [mform, setMform] = useState<{ open: boolean; edit?: Member }>({ open: false })
  const [q, setQ] = useState('')
  const [service, setService] = useState('all')
  const [tab, setTab] = useState<ClientStatus>('lead')

  const filtered = clients.filter((c) => (service === 'all' || c.service === service) && (!q || `${c.name} ${c.contact} ${c.note}`.toLowerCase().includes(q.toLowerCase())))
  const paid = clients.filter((c) => c.status === 'paid')
  const earned = paid.reduce((s, c) => s + c.amount, 0)
  const team = paid.reduce((s, c) => s + payout(c), 0)
  const pipe = clients.filter((c) => c.status === 'agreed' || c.status === 'work').reduce((s, c) => s + c.amount, 0)
  const closed = clients.filter((c) => c.status === 'paid' || c.status === 'lost').length
  const memberEarned = (id: string) => paid.reduce((s, c) => s + Math.round(c.amount * (c.team.find((t) => t.memberId === id)?.percent ?? 0) / 100), 0)

  const column = (st: typeof STATUS[number]) => {
    const list = filtered.filter((c) => c.status === st.v).sort((a, b) => b.date.localeCompare(a.date))
    return (
      <div key={st.v} className="min-w-0">
        <div className="mb-2 flex items-center gap-2 px-1"><span className="h-2 w-2 rounded-full" style={{ background: st.color, boxShadow: `0 0 8px ${st.color}` }} /><span className="text-sm text-silver">{st.label}</span><span className="text-xs text-mute">{list.length}</span></div>
        <div className="space-y-2">
          {list.map((c) => (
            <div key={c.id} onClick={() => setForm({ open: true, edit: c })} className="glass glass-hover cursor-pointer p-3">
              <div className="flex items-start justify-between gap-2"><div className="text-sm text-white">{c.name}</div><DeleteButton what={`клиента «${c.name}»`} onConfirm={() => { c.paidTxId?.split(',').forEach((id) => remove('transactions', id)); remove('clients', c.id) }} /></div>
              <div className="text-xs text-mute">{c.service} · {fmtDate(c.date)}</div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm font-medium text-cyan">{money(c.amount)}</span>
                {c.contact && <a href={/^[+\d][\d\s()-]{5,}$/.test(c.contact) ? `tel:${c.contact.replace(/[^\d+]/g, '')}` : undefined} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 text-xs text-mute hover:text-white"><Phone size={12} />{c.contact}</a>}
              </div>
              <select value={c.status} onClick={(e) => e.stopPropagation()} onChange={(e) => setStatus(c, e.target.value as ClientStatus)} className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-silver outline-none">
                {STATUS.map((s) => <option key={s.v} value={s.v} className="bg-graphite">{s.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <PageHeader title="Бизнес" subtitle="Клиенты, заказы и команда. Друзья работают за процент — система сама считает выплаты." emblem={<Emblem kind="network" />}
        actions={<><button className="btn-ghost" onClick={() => setMform({ open: true })}><UserPlus size={16} />В команду</button><button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Клиент</button></>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat label="Заработано всего" value={money(earned)} hint={`${paid.length} оплаченных заказов`} /></Card>
        <Card delay={0.05}><Stat label="Тебе после команды" accent="#22d3ee" value={money(earned - team)} hint={`команде ${money(team)}`} /></Card>
        <Card delay={0.1}><Stat label="В работе на сумму" value={money(pipe)} hint="договорились + в работе" /></Card>
        <Card delay={0.15}><Stat label="Конверсия" value={closed ? `${Math.round(paid.length / closed * 100)}%` : '—'} hint="оплачено из закрытых" /></Card>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск клиента" />
        <Select value={service} onChange={setService} options={[{ value: 'all', label: 'Все услуги' }, ...SERVICES.map((s) => ({ value: s, label: s }))]} className="!w-auto" />
      </div>

      {clients.length ? (<>
        <div className="mt-4 md:hidden">
          <Tabs value={tab} onChange={setTab} options={STATUS.map((s) => ({ value: s.v, label: s.label, count: filtered.filter((c) => c.status === s.v).length }))} />
          <div className="mt-3">{column(STATUS.find((s) => s.v === tab)!)}</div>
        </div>
        <div className="mt-4 hidden gap-3 md:grid md:grid-cols-3 xl:grid-cols-5">{STATUS.map(column)}</div>
      </>) : (
        <div className="mt-4"><Empty icon={<Briefcase size={24} />} title="Пока нет клиентов" text="Добавь первого: бизнес без сайта, сосед с машиной. Каждый клиент — шаг к цели «3–5 клиентов»." action={<button className="btn-primary" onClick={() => setForm({ open: true })}><Plus size={16} />Добавить клиента</button>} /></div>
      )}

      <Card className="mt-6">
        <div className="mb-3 flex items-center justify-between"><div className="label flex items-center gap-2"><Users size={14} className="text-cyan" />Команда</div>
          <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setMform({ open: true })}><Plus size={14} />Добавить</button></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => (
            <div key={m.id} className="row-item cursor-pointer" onClick={() => setMform({ open: true, edit: m })}>
              <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-violet/15 text-sm font-semibold text-white">{m.name.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm text-white">{m.name} <span className="text-xs text-cyan">{m.percent}%</span></div><div className="truncate text-xs text-mute">{m.role || 'роль не указана'} · заработал {money(memberEarned(m.id))}</div></div>
              <DeleteButton what={`участника «${m.name}»`} onConfirm={() => remove('members', m.id)} />
            </div>
          ))}
          {!members.length && <p className="text-sm text-mute">Добавь друзей, которые будут работать за процент.</p>}
        </div>
      </Card>

      <ClientForm open={form.open} edit={form.edit} onClose={() => setForm({ open: false })} />
      <MemberForm open={mform.open} edit={mform.edit} onClose={() => setMform({ open: false })} />
    </div>
  )
}
