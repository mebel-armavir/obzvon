import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-tech', title: 'Nodeflow', kind: 'IT-платформа для разработчиков', tags: ['SaaS', 'Лендинг', 'Тарифы'], year: 2026 }

const mono = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' }
const LINES = ['$ npx nodeflow deploy', '› сборка проекта… 1.8s', '› 14 функций, 3 региона', '› проверка здоровья… ok', '✓ живое за 4.2s → api.app.dev']

function Terminal({ small = false }) {
  const [n, setN] = useState(0)
  const [ch, setCh] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => {
      if (n >= LINES.length) { setN(0); setCh(0); return }
      if (ch < LINES[n].length) setCh(ch + 1); else { setN(n + 1); setCh(0) }
    }, n >= LINES.length ? 2000 : ch < (LINES[n]?.length ?? 0) ? 35 : 380)
    return () => clearTimeout(t)
  }, [n, ch])
  return (
    <div className={`rounded-xl border border-white/10 bg-[#0a0c1a]/90 shadow-2xl shadow-violet-900/40 ${small ? 'p-3 text-[10px]' : 'p-5 text-sm'}`} style={mono}>
      <div className="mb-3 flex gap-1.5">{['#ff5f57', '#febc2e', '#28c840'].map(c => <i key={c} className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />)}</div>
      {LINES.slice(0, n).map((l, i) => <p key={i} className={l.startsWith('✓') ? 'text-emerald-400' : l.startsWith('$') ? 'text-white' : 'text-slate-400'}>{l}</p>)}
      {n < LINES.length && <p className="text-white">{LINES[n].slice(0, ch)}<span className="animate-pulse">▋</span></p>}
    </div>
  )
}

export function Cover() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#05060f]">
      <div className="absolute -top-20 left-1/4 h-64 w-64 rounded-full bg-violet-600/50 blur-3xl" />
      <div className="absolute bottom-0 right-0 h-48 w-48 rounded-full bg-cyan-500/30 blur-3xl" />
      <p className="absolute left-5 top-5 text-xl font-bold text-white" style={mono}>◆ nodeflow</p>
      <div className="absolute bottom-5 left-5 right-5"><Terminal small /></div>
    </div>
  )
}

const PLANS = [['Хобби', 0, ['1 проект', '100 тыс. запросов', 'Сообщество']], ['Команда', 2400, ['∞ проектов', '10 млн запросов', 'Превью на каждый PR', 'Поддержка 24/7']], ['Компания', 9900, ['SLA 99.99%', 'Свой регион', 'SSO и аудит']]]

export default function Tech() {
  const [yearly, setYearly] = useState(true)
  return (
    <div className="min-h-full bg-[#05060f] text-slate-100" style={{ fontFamily: 'Manrope, system-ui, sans-serif' }}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[700px] overflow-hidden">
        <motion.div className="absolute left-1/4 top-0 h-[500px] w-[500px] rounded-full bg-violet-600/40 blur-[120px]" animate={{ x: [0, 120, 0], y: [0, 60, 0] }} transition={{ duration: 12, repeat: Infinity }} />
        <motion.div className="absolute right-0 top-40 h-[400px] w-[400px] rounded-full bg-cyan-500/25 blur-[120px]" animate={{ x: [0, -100, 0] }} transition={{ duration: 10, repeat: Infinity }} />
        <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.12) 1px, transparent 1px)', backgroundSize: '28px 28px', maskImage: 'linear-gradient(#000,transparent)', WebkitMaskImage: 'linear-gradient(#000,transparent)' }} />
      </div>
      <nav className="relative flex items-center justify-between px-6 md:px-12 py-5">
        <span className="font-bold" style={mono}>◆ nodeflow</span>
        <div className="hidden md:flex gap-8 text-sm text-slate-400"><span>Документация</span><span>Цены</span><span>Блог</span></div>
        <button className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-black transition hover:bg-violet-200">Начать бесплатно</button>
      </nav>
      <header className="relative px-6 md:px-12 pt-16 pb-24 text-center">
        <motion.span initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-4 py-1.5 text-xs text-violet-200" style={mono}>● v4.0 — холодный старт 0 мс</motion.span>
        <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1, duration: .8 }} className="mx-auto mt-6 max-w-4xl text-5xl md:text-7xl font-extrabold tracking-tight">
          Деплой за&nbsp;<span className="bg-gradient-to-r from-violet-400 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">4 секунды</span>. Без DevOps.
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4 }} className="mx-auto mt-6 max-w-xl text-lg text-slate-400">Пушите код, остальное мы: сборка, edge-функции, базы данных и откат в один клик.</motion.p>
        <motion.div initial={{ opacity: 0, y: 40, rotateX: 25 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: .5, duration: 1 }} className="mx-auto mt-14 max-w-2xl text-left" style={{ perspective: 1000 }}><Terminal /></motion.div>
      </header>
      <section className="relative grid md:grid-cols-3 gap-4 px-6 md:px-12 pb-24">
        {[['⚡', 'Edge в 40 городах', 'Ответ ближе к пользователю, средняя задержка 28 мс.'], ['⟲', 'Откат за клик', 'Любой прошлый деплой можно вернуть мгновенно.'], ['◎', 'Наблюдаемость', 'Логи, трейсы и метрики без отдельной настройки.']].map(([i, t, d], k) => (
          <Reveal key={t} delay={k * .1}>
            <motion.div whileHover={{ y: -6, borderColor: 'rgba(167,139,250,.6)' }} className="h-full rounded-2xl border border-white/10 bg-white/[.03] p-6 backdrop-blur">
              <p className="text-3xl text-violet-300">{i}</p><p className="mt-4 text-lg font-bold">{t}</p><p className="mt-2 text-slate-400">{d}</p>
            </motion.div>
          </Reveal>
        ))}
      </section>
      <section className="relative px-6 md:px-12 pb-24">
        <div className="flex items-center justify-center gap-3 text-sm">
          <span className={yearly ? 'text-slate-500' : ''}>Помесячно</span>
          <button onClick={() => setYearly(!yearly)} aria-label="Переключить период" className={`relative h-7 w-14 rounded-full transition ${yearly ? 'bg-violet-500' : 'bg-slate-700'}`}>
            <motion.span layout className="absolute top-1 h-5 w-5 rounded-full bg-white" style={{ left: yearly ? 32 : 4 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
          </button>
          <span className={yearly ? '' : 'text-slate-500'}>За год <b className="text-emerald-400">−20%</b></span>
        </div>
        <div className="mt-10 grid md:grid-cols-3 gap-4">
          {PLANS.map(([n, p, feats], i) => (
            <motion.div key={n} whileHover={{ scale: 1.02 }} className={`rounded-2xl p-6 border ${i === 1 ? 'border-violet-400 bg-gradient-to-b from-violet-500/20 to-transparent' : 'border-white/10 bg-white/[.03]'}`}>
              <p className="font-bold">{n}</p>
              <motion.p key={yearly + n} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 text-4xl font-extrabold tabular-nums">{p ? Math.round(p * (yearly ? .8 : 1)).toLocaleString('ru-RU') + ' ₽' : 'Бесплатно'}<span className="text-sm font-normal text-slate-400">{p ? ' / мес' : ''}</span></motion.p>
              <ul className="mt-6 grid gap-2 text-sm text-slate-300">{feats.map(x => <li key={x}>✓ {x}</li>)}</ul>
              <button className={`mt-6 w-full rounded-lg py-3 font-bold ${i === 1 ? 'bg-white text-black' : 'border border-white/20'}`}>Выбрать</button>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  )
}
