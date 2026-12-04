import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useInView } from 'framer-motion'
import { Check, GripVertical, Plus, Search, Star, Trash2, X } from 'lucide-react'
import type { Check as CheckItem } from '../types/data'
import { uid } from '../utils/format'

/** Плавно меняющееся число */
export function Num({ value, format = (v: number) => Math.round(v).toLocaleString('ru-RU') }: { value: number; format?: (v: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(0)
  useEffect(() => {
    const c = animate(prev.current, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v) } })
    prev.current = value
    return () => c.stop()
  }, [value, format])
  return <span ref={ref}>{format(0)}</span>
}

/** Карточка из чёрного стекла с появлением при прокрутке */
export function Card({ children, className = '', delay = 0, onClick }: { children: ReactNode; className?: string; delay?: number; onClick?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  return (
    <motion.div ref={ref} onClick={onClick} initial={{ opacity: 0, y: 18 }} animate={inView ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`glass glass-hover p-5 ${onClick ? 'cursor-pointer' : ''} ${className}`}>
      {children}
    </motion.div>
  )
}

export function PageHeader({ title, subtitle, actions, emblem }: { title: string; subtitle?: string; actions?: ReactNode; emblem?: ReactNode }) {
  return (
    <div className="relative mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        {emblem && <div className="h-20 w-20 flex-none md:h-24 md:w-24">{emblem}</div>}
        <div>
          <h2 className="text-2xl font-light tracking-tight text-white md:text-3xl">{title}</h2>
          {subtitle && <p className="mt-1 max-w-xl text-sm text-mute">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Bar({ value, className = '', color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/[0.06] ${className}`}>
      <motion.div className="h-full rounded-full" style={{ background: color ?? 'linear-gradient(90deg,#8b5cff,#22d3ee)', boxShadow: '0 0 10px rgba(34,211,238,.5)' }}
        initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  )
}

export function Ring({ value, size = 64, stroke = 5, children, color }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  const id = useRef('rg' + uid()).current
  return (
    <div className="relative grid flex-none place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs><linearGradient id={id}><stop offset="0" stopColor={color ?? '#8b5cff'} /><stop offset="1" stopColor={color ?? '#22d3ee'} /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.07)" strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={`url(#${id})`} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} style={{ filter: 'drop-shadow(0 0 4px rgba(34,211,238,.6))' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-xs text-white">{children ?? `${Math.round(value * 100)}%`}</div>
    </div>
  )
}

export function Chip({ children, active, onClick, color }: { children: ReactNode; active?: boolean; onClick?: () => void; color?: string }) {
  return (
    <button type="button" onClick={onClick}
      className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs transition-all ${active ? 'border-violet/60 bg-violet/20 text-white' : 'border-white/10 bg-white/[0.03] text-mute hover:text-silver'}`}
      style={color && active ? { borderColor: color, background: color + '26' } : undefined}>
      {children}
    </button>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div onMouseDown={(e) => e.stopPropagation()} initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className={`glass max-h-[90vh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`} style={{ background: 'rgba(14,16,26,.96)' }}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-medium text-white">{title}</h3>
              <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-white/5 hover:text-white" title="Закрыть"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const fieldCls = 'w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-mute focus:border-violet/60 focus:shadow-[0_0_0_3px_rgba(139,92,255,.15)]'
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-mute">{label}</span>
      {children}
    </label>
  )
}
export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) { return <input {...p} className={`${fieldCls} ${p.className ?? ''}`} /> }
export function TextArea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea rows={3} {...p} className={`${fieldCls} resize-y ${p.className ?? ''}`} /> }
export function Select<T extends string>({ value, onChange, options, className = '' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} className={`${fieldCls} ${className}`}>
      {options.map((o) => <option key={o.value} value={o.value} className="bg-graphite">{o.label}</option>)}
    </select>
  )
}

/** Редактор списка пунктов (этапы, подзадачи, план) */
export function Checklist({ items, onChange, placeholder = 'Новый пункт', editable = true }: { items: CheckItem[]; onChange: (v: CheckItem[]) => void; placeholder?: string; editable?: boolean }) {
  const [text, setText] = useState('')
  const add = () => { if (!text.trim()) return; onChange([...items, { id: uid(), title: text.trim(), done: false }]); setText('') }
  const move = (i: number, d: number) => { const a = [...items]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; onChange(a) }
  return (
    <div className="space-y-1.5">
      {items.map((it, i) => (
        <div key={it.id} className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-white/[0.03]">
          {editable && <button type="button" onClick={() => move(i, -1)} onDoubleClick={() => move(i, 1)} title="Выше (двойной клик — ниже)" className="text-white/20 hover:text-mute"><GripVertical size={14} /></button>}
          <button type="button" onClick={() => onChange(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            className={`grid h-5 w-5 flex-none place-items-center rounded-md border transition ${it.done ? 'border-cyan bg-cyan/80 text-void shadow-[0_0_10px_#22d3ee]' : 'border-white/20 hover:border-violet'}`}>
            {it.done && <Check size={13} strokeWidth={3} />}
          </button>
          <span className={`flex-1 text-sm ${it.done ? 'text-mute line-through' : 'text-silver'}`}>{it.title}</span>
          {editable && <button type="button" onClick={() => onChange(items.filter((x) => x.id !== it.id))} className="text-white/0 transition group-hover:text-mute hover:!text-rose-300" title="Удалить"><X size={14} /></button>}
        </div>
      ))}
      {editable && (
        <div className="flex gap-2 pt-1">
          <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} placeholder={placeholder} className="!py-2" />
          <button type="button" onClick={add} className="btn-ghost !px-3"><Plus size={16} /></button>
        </div>
      )}
    </div>
  )
}

export function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState('')
  const add = () => { const x = t.trim().replace(/^#/, ''); if (x && !value.includes(x)) onChange([...value, x]); setT('') }
  return (
    <div className={`${fieldCls} flex flex-wrap items-center gap-1.5 !py-2`}>
      {value.map((x) => (
        <span key={x} className="flex items-center gap-1 rounded-md bg-violet/20 px-2 py-0.5 text-xs text-white">#{x}
          <button type="button" onClick={() => onChange(value.filter((y) => y !== x))}><X size={11} /></button></span>
      ))}
      <input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} onBlur={add}
        placeholder={value.length ? '' : 'тег и Enter'} className="min-w-[80px] flex-1 bg-transparent text-sm outline-none placeholder:text-mute" />
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder = 'Поиск' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative min-w-[180px] flex-1">
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${fieldCls} !pl-9`} />
    </div>
  )
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-violet/10 text-cyan">{icon}</div>
      <div className="text-white">{title}</div>
      {text && <p className="max-w-sm text-sm text-mute">{text}</p>}
      {action}
    </div>
  )
}

export function FavButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick() }} title={on ? 'Убрать из избранного' : 'В избранное'}
      className={`rounded-lg p-1.5 transition ${on ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(252,211,77,.6)]' : 'text-mute hover:text-silver'}`}>
      <Star size={16} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

export function DeleteButton({ onConfirm, what }: { onConfirm: () => void; what: string }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); if (confirm(`Удалить ${what}? Это действие нельзя отменить.`)) onConfirm() }}
      className="rounded-lg p-1.5 text-mute transition hover:bg-rose-500/10 hover:text-rose-300" title="Удалить"><Trash2 size={16} /></button>
  )
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums text-white" style={accent ? { color: accent } : undefined}>{value}</div>
      {hint && <div className="mt-1 text-xs text-mute">{hint}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`relative whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition ${value === o.value ? 'text-white' : 'text-mute hover:text-silver'}`}>
          {value === o.value && <motion.span layoutId={'tab-' + options.map((x) => x.value).join()} className="absolute inset-0 rounded-lg bg-violet/25 shadow-[0_0_0_1px_rgba(139,92,255,.5)_inset]" />}
          <span className="relative">{o.label}{o.count !== undefined && <span className="ml-1.5 text-xs text-mute">{o.count}</span>}</span>
        </button>
      ))}
    </div>
  )
}

/** Общий хук для полей формы */
export function useForm<T extends object>(initial: T) {
  const [v, setV] = useState<T>(initial)
  const set = <K extends keyof T>(k: K, val: T[K]) => setV((p) => ({ ...p, [k]: val }))
  return { v, set, setV }
}
