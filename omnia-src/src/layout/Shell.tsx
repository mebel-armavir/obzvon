import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronsLeft, LayoutDashboard, ScanFace } from 'lucide-react'
import { Logo } from '../components/Logo'

const NAV = [
  { to: '/', label: 'Обзор', icon: LayoutDashboard },
  { to: '/avatar', label: 'Мой аватар', icon: ScanFace },
]

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])
  return now
}

export default function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('omnia.nav') === '1')
  const now = useNow()
  const loc = useLocation()
  useEffect(() => localStorage.setItem('omnia.nav', collapsed ? '1' : '0'), [collapsed])
  const title = NAV.find((n) => n.to === loc.pathname)?.label ?? 'Обзор'

  return (
    <div className="relative z-10 flex h-full">
      {/* боковое меню */}
      <motion.aside
        animate={{ width: collapsed ? 76 : 236 }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
        className="hidden h-full flex-none flex-col border-r border-white/[0.06] bg-[#0b0c14]/70 backdrop-blur-xl md:flex"
      >
        <div className="flex h-16 items-center gap-3 px-5">
          <Logo className="h-8 w-8 flex-none" />
          {!collapsed && <span className="text-[15px] font-semibold tracking-[0.38em] text-white">OMNIA</span>}
        </div>
        <nav className="mt-4 flex-1 space-y-1 px-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end title={label}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                  isActive ? 'bg-violet/15 text-white' : 'text-mute hover:bg-white/[0.04] hover:text-silver'
                }`}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-active" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-cyan to-violet shadow-[0_0_12px_#8b5cff]" />}
                  <Icon size={19} strokeWidth={1.6} className={isActive ? 'text-cyan drop-shadow-[0_0_6px_#22d3ee]' : ''} />
                  {!collapsed && <span>{label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <button onClick={() => setCollapsed((c) => !c)} className="m-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mute hover:bg-white/[0.04] hover:text-silver" title="Свернуть меню">
          <ChevronsLeft size={18} className={`transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          {!collapsed && 'Свернуть'}
        </button>
      </motion.aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* верхняя панель */}
        <header className="flex h-16 flex-none items-center justify-between gap-4 border-b border-white/[0.05] px-5 md:px-8">
          <div className="flex items-center gap-3">
            <Logo className="h-7 w-7 md:hidden" />
            <h1 className="text-[15px] font-medium text-white">{title}</h1>
          </div>
          <div className="text-right text-xs leading-tight text-mute">
            <div className="text-sm tabular-nums text-silver">{now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</div>
            <div className="capitalize">{now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>
      </div>

      {/* нижняя навигация на телефоне */}
      <nav className="fixed inset-x-3 bottom-3 z-30 flex rounded-2xl border border-white/10 bg-[#0b0c14]/85 p-1.5 backdrop-blur-xl md:hidden" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end
            className={({ isActive }) => `flex flex-1 flex-col items-center gap-1 rounded-xl py-2 text-[11px] ${isActive ? 'bg-violet/15 text-white' : 'text-mute'}`}>
            <Icon size={20} strokeWidth={1.6} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
