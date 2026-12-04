import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, ChevronsLeft, MoreHorizontal, Plus, Search, Settings, X } from 'lucide-react'
import { Logo } from '../components/Logo'
import QuickAdd from '../components/QuickAdd'
import { NAV, MOBILE_MAIN } from './nav'
import { useData, snapshot } from '../store/dataStore'
import { insights } from '../features/metrics'
import { money } from '../utils/format'
import { fmtDate } from '../utils/date'

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(id) }, [])
  return now
}

const GROUPS = [...new Set(NAV.map((n) => n.group))]

/** Глобальный поиск по всем разделам */
function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useData()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  useEffect(() => { if (open) setQ('') }, [open])
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    const has = (...xs: (string | undefined)[]) => xs.some((x) => x?.toLowerCase().includes(t))
    const r: { section: string; title: string; sub?: string; to: string }[] = []
    NAV.forEach((n) => has(n.label) && r.push({ section: 'Раздел', title: n.label, to: n.to }))
    s.tasks.forEach((x) => has(x.title, x.notes, x.category) && r.push({ section: 'Задача', title: x.title, sub: x.due && fmtDate(x.due), to: '/planner' }))
    s.goals.forEach((x) => has(x.title, x.result, x.category) && r.push({ section: 'Цель', title: x.title, to: '/goals' }))
    s.habits.forEach((x) => has(x.title, x.category) && r.push({ section: 'Привычка', title: x.title, to: '/habits' }))
    s.transactions.forEach((x) => has(x.note, x.category) && r.push({ section: 'Финансы', title: x.note || x.category, sub: money(x.amount), to: '/finance' }))
    s.projects.forEach((x) => has(x.title, x.description, x.notes) && r.push({ section: 'Проект', title: x.title, to: '/projects' }))
    s.clients.forEach((x) => has(x.name, x.service, x.note, x.contact) && r.push({ section: 'Клиент', title: x.name, sub: money(x.amount), to: '/business' }))
    s.notes.forEach((x) => has(x.title, x.content, x.url, ...x.tags) && r.push({ section: 'Знания', title: x.title, to: '/knowledge' }))
    s.ideas.forEach((x) => has(x.title, x.description, ...x.tags) && r.push({ section: 'Идея', title: x.title, to: '/ideas' }))
    s.skills.forEach((x) => has(x.title, x.goal) && r.push({ section: 'Навык', title: x.title, to: '/skills' }))
    s.routines.forEach((x) => has(x.title, ...x.steps.map((y) => y.title)) && r.push({ section: 'Распорядок', title: x.title, to: '/routine' }))
    return r.slice(0, 40)
  }, [q, s])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[10vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="glass w-full max-w-xl overflow-hidden" initial={{ y: -16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -10, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/[0.06] px-4">
              <Search size={18} className="text-mute" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onClose()} placeholder="Искать задачи, цели, клиентов, заметки…" className="flex-1 bg-transparent py-4 text-[15px] outline-none placeholder:text-mute" />
              <button onClick={onClose} className="text-mute hover:text-white"><X size={18} /></button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {!q && <p className="px-3 py-6 text-center text-sm text-mute">Поиск идёт по всем разделам сразу. Ctrl/⌘ + K — открыть отовсюду.</p>}
              {q && !results.length && <p className="px-3 py-6 text-center text-sm text-mute">Ничего не найдено</p>}
              {results.map((r, i) => (
                <button key={i} onClick={() => { nav(r.to); onClose() }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-violet/10">
                  <span className="w-20 flex-none text-[11px] uppercase tracking-wider text-cyan/80">{r.section}</span>
                  <span className="flex-1 truncate text-sm text-silver">{r.title}</span>
                  {r.sub && <span className="text-xs text-mute">{r.sub}</span>}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Notifications({ onClose }: { onClose: () => void }) {
  const s = useData()
  const list = useMemo(() => insights(snapshot(s)), [s])
  const nav = useNavigate()
  const color = { high: 'bg-rose-400', mid: 'bg-amber-300', info: 'bg-cyan', good: 'bg-emerald-400' }
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
      className="glass absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-24px))] p-2">
      <div className="flex items-center justify-between px-3 py-2"><span className="label">Уведомления</span>
        <button onClick={() => { nav('/insights'); onClose() }} className="text-xs text-cyan hover:underline">Все рекомендации</button></div>
      {!list.length && <p className="px-3 py-6 text-center text-sm text-mute">Всё под контролем</p>}
      <div className="max-h-[60vh] overflow-y-auto">
        {list.slice(0, 8).map((x) => (
          <div key={x.id} className="group flex gap-3 rounded-lg px-3 py-2.5 hover:bg-white/[0.03]">
            <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${color[x.level]}`} />
            <button onClick={() => { nav(x.link); onClose() }} className="flex-1 text-left">
              <div className="text-sm text-white">{x.title}</div>
              <div className="mt-0.5 text-xs text-mute">{x.text}</div>
            </button>
            <button onClick={() => s.dismiss(x.id)} title="Скрыть" className="self-start text-mute opacity-60 hover:text-white group-hover:opacity-100"><X size={14} /></button>
          </div>
        ))}
      </div>
    </motion.div>
  )
}

export default function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('omnia.nav') === '1')
  const [search, setSearch] = useState(false)
  const [quick, setQuick] = useState(false)
  const [bell, setBell] = useState(false)
  const [more, setMore] = useState(false)
  const now = useNow()
  const loc = useLocation()
  const data = useData()
  const count = useMemo(() => insights(snapshot(data)).filter((x) => x.level === 'high' || x.level === 'mid').length, [data])
  useEffect(() => localStorage.setItem('omnia.nav', collapsed ? '1' : '0'), [collapsed])
  useEffect(() => { setMore(false); setBell(false) }, [loc.pathname])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true) }
      if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); setQuick(true) }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  const title = NAV.find((n) => n.to === loc.pathname)?.label ?? 'Обзор'
  const navCls = (isActive: boolean) => `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all ${isActive ? 'bg-violet/15 text-white' : 'text-mute hover:bg-white/[0.04] hover:text-silver'}`

  return (
    <div className="relative z-10 flex h-full">
      <motion.aside animate={{ width: collapsed ? 76 : 244 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}
        className="hidden h-full flex-none flex-col border-r border-white/[0.06] bg-[#0b0c14]/70 backdrop-blur-xl md:flex">
        <div className="flex h-16 flex-none items-center gap-3 px-5">
          <Logo className="h-8 w-8 flex-none" />
          {!collapsed && <span className="text-[15px] font-semibold tracking-[0.38em] text-white">OMNIA</span>}
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {GROUPS.map((g) => (
            <div key={g} className="mt-3">
              {!collapsed ? <div className="px-3 pb-1.5 text-[10px] uppercase tracking-[0.2em] text-white/25">{g}</div> : <div className="mx-3 mb-2 h-px bg-white/[0.06]" />}
              <div className="space-y-0.5">
                {NAV.filter((n) => n.group === g).map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end title={label} className={({ isActive }) => navCls(isActive)}>
                    {({ isActive }) => (<>
                      {isActive && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gradient-to-b from-cyan to-violet shadow-[0_0_12px_#8b5cff]" />}
                      <Icon size={18} strokeWidth={1.6} className={`flex-none ${isActive ? 'text-cyan drop-shadow-[0_0_6px_#22d3ee]' : ''}`} />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </>)}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <button onClick={() => setCollapsed((c) => !c)} className="m-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mute hover:bg-white/[0.04] hover:text-silver" title="Свернуть меню">
          <ChevronsLeft size={18} className={`transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          {!collapsed && 'Свернуть'}
        </button>
      </motion.aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-16 flex-none items-center justify-between gap-3 border-b border-white/[0.05] px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Logo className="h-7 w-7 flex-none md:hidden" />
            <h1 className="truncate text-[15px] font-medium text-white">{title}</h1>
          </div>
          <div className="flex items-center gap-1.5 md:gap-2">
            <button onClick={() => setSearch(true)} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-mute transition hover:border-violet/50 hover:text-silver">
              <Search size={16} /><span className="hidden lg:inline">Поиск</span><kbd className="hidden rounded bg-white/10 px-1.5 text-[10px] lg:inline">Ctrl K</kbd>
            </button>
            <button onClick={() => setQuick(true)} className="btn-primary !px-3 !py-2" title="Быстро добавить (Alt+N)"><Plus size={17} /><span className="hidden sm:inline">Добавить</span></button>
            <div className="relative">
              <button onClick={() => setBell((b) => !b)} className="relative rounded-xl p-2.5 text-mute transition hover:bg-white/[0.05] hover:text-white" title="Уведомления">
                <Bell size={18} />
                {count > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white shadow-[0_0_10px_#f43f5e]">{count}</span>}
              </button>
              <AnimatePresence>{bell && <Notifications onClose={() => setBell(false)} />}</AnimatePresence>
            </div>
            <NavLink to="/settings" className="hidden rounded-xl p-2.5 text-mute transition hover:bg-white/[0.05] hover:text-white sm:block" title="Настройки"><Settings size={18} /></NavLink>
            <div className="hidden pl-2 text-right text-xs leading-tight text-mute xl:block">
              <div className="text-sm tabular-nums text-silver">{now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</div>
              <div className="capitalize">{now.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' })}</div>
            </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto pb-24 md:pb-0">{children}</main>
      </div>

      {/* нижняя навигация на телефоне и iPad в портрете */}
      <nav className="fixed inset-x-3 bottom-3 z-30 flex rounded-2xl border border-white/10 bg-[#0b0c14]/90 p-1.5 backdrop-blur-xl md:hidden" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        {NAV.filter((n) => MOBILE_MAIN.includes(n.to)).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[10.5px] ${isActive ? 'bg-violet/15 text-white' : 'text-mute'}`}>
            <Icon size={20} strokeWidth={1.6} />{label}
          </NavLink>
        ))}
        <button onClick={() => setMore(true)} className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[10.5px] ${!MOBILE_MAIN.includes(loc.pathname) ? 'bg-violet/15 text-white' : 'text-mute'}`}>
          <MoreHorizontal size={20} strokeWidth={1.6} />Ещё
        </button>
      </nav>
      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div className="glass absolute inset-x-2 bottom-2 max-h-[80vh] overflow-y-auto !rounded-3xl p-4" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
              initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} onClick={(e) => e.stopPropagation()}>
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
              {GROUPS.map((g) => (
                <div key={g} className="mb-3">
                  <div className="label mb-2 px-1">{g}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {NAV.filter((n) => n.group === g).map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to} end className={({ isActive }) => `flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-center text-[11px] leading-tight ${isActive ? 'border-violet/50 bg-violet/15 text-white' : 'border-white/[0.06] bg-white/[0.02] text-silver'}`}>
                        <Icon size={20} strokeWidth={1.6} className="text-cyan" />{label}
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <SearchPalette open={search} onClose={() => setSearch(false)} />
      <QuickAdd open={quick} onClose={() => setQuick(false)} />
    </div>
  )
}
