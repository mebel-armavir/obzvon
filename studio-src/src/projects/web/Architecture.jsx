import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-arch', title: 'Линия', kind: 'Архитектурное бюро', tags: ['Портфолио', 'Минимализм', 'Чертёж'], year: 2025 }

const f = { fontFamily: '"Tenor Sans", system-ui, sans-serif' }

function Building({ draw = true, className = '' }) {
  const paths = ['M20 180 L20 60 L120 20 L220 60 L220 180', 'M20 180 L380 180', 'M220 100 L380 100 L380 180', 'M60 180 L60 110 L100 110 L100 180',
    'M140 80 L190 80 L190 120 L140 120 Z', 'M250 120 L290 120 L290 160 L250 160 Z', 'M310 120 L350 120 L350 160 L310 160 Z', 'M120 20 L120 180']
  return (
    <svg viewBox="0 0 400 200" className={className} fill="none" stroke="currentColor" strokeWidth="1">
      {paths.map((d, i) => <motion.path key={i} d={d} initial={draw ? { pathLength: 0 } : false} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, delay: i * .18, ease: 'easeInOut' }} />)}
    </svg>
  )
}

const WORKS = [
  { n: 'Дом в дюнах', c: 'Зеленоградск', y: 2025, a: '240 м²', tone: '#e9e5dd' },
  { n: 'Библиотека «Свет»', c: 'Казань', y: 2024, a: '1 800 м²', tone: '#dcdfe3' },
  { n: 'Винодельня на склоне', c: 'Абрау', y: 2023, a: '3 100 м²', tone: '#e6ded3' },
  { n: 'Павильон у реки', c: 'Пермь', y: 2022, a: '120 м²', tone: '#dfe4dc' },
]

export function Cover() {
  return (
    <div className="absolute inset-0 bg-[#fafaf8] text-[#111] overflow-hidden" style={f}>
      <Building draw={false} className="absolute bottom-4 left-1/2 w-[85%] -translate-x-1/2" />
      <p className="absolute left-5 top-5 text-sm tracking-[.5em]">ЛИНИЯ</p>
      <p className="absolute right-5 top-5 text-xs opacity-50">1:200</p>
    </div>
  )
}

export default function Architecture() {
  const [hover, setHover] = useState(null)
  const [open, setOpen] = useState(null)
  return (
    <div className="min-h-full bg-[#fafaf8] text-[#111]" style={f}>
      <nav className="flex justify-between px-6 md:px-16 py-8 text-xs tracking-[.4em]"><span>ЛИНИЯ</span><span className="hidden md:inline">ПРОЕКТЫ — БЮРО — КОНТАКТ</span><span>СПБ</span></nav>
      <header className="px-6 md:px-16 pt-[10vh] pb-24 grid md:grid-cols-[1fr_1.4fr] gap-12 items-end">
        <motion.h1 initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.5 }} className="text-4xl md:text-6xl leading-[1.15]">Мы рисуем<br />тишину,<br /><span className="opacity-40">в которой<br />живут люди</span></motion.h1>
        <Building className="w-full" />
      </header>
      <div className="mx-6 md:mx-16 h-px bg-black/20" />
      <section className="px-6 md:px-16 py-20">
        <p className="text-xs tracking-[.4em] opacity-50 mb-10">ИЗБРАННОЕ / 04</p>
        <ul onMouseLeave={() => setHover(null)}>
          {WORKS.map((w, i) => (
            <li key={w.n} onMouseEnter={() => setHover(i)} onClick={() => setOpen(i)} className="relative grid grid-cols-[auto_1fr_auto] md:grid-cols-[60px_1fr_160px_100px] gap-4 items-baseline border-b border-black/15 py-6 md:py-8 cursor-pointer">
              <span className="text-xs opacity-40">0{i + 1}</span>
              <motion.span animate={{ x: hover === i ? 20 : 0, opacity: hover === null || hover === i ? 1 : .3 }} className="text-2xl md:text-5xl">{w.n}</motion.span>
              <span className="hidden md:block text-sm opacity-60">{w.c}</span>
              <span className="text-sm opacity-60">{w.y}</span>
              <AnimatePresence>
                {hover === i && (
                  <motion.div className="pointer-events-none absolute right-[18%] top-1/2 z-10 hidden md:block h-48 w-64 -translate-y-1/2 overflow-hidden" initial={{ clipPath: 'inset(50% 50% 50% 50%)' }} animate={{ clipPath: 'inset(0% 0% 0% 0%)' }} exit={{ clipPath: 'inset(50% 50% 50% 50%)' }} transition={{ duration: .5, ease: [.7, 0, .2, 1] }} style={{ background: w.tone }}>
                    <Building draw={false} className="absolute inset-4 text-black/70" />
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ul>
      </section>
      <Reveal className="px-6 md:px-16 py-24 grid md:grid-cols-3 gap-10 text-sm">
        <p className="text-xs tracking-[.4em] opacity-50">БЮРО</p>
        <p className="md:col-span-2 text-2xl md:text-3xl leading-relaxed">Девять архитекторов, одна мастерская на Васильевском острове и правило: никаких лишних линий. Работаем по всей России, от частных домов до общественных пространств.</p>
      </Reveal>
      <AnimatePresence>
        {open !== null && (
          <motion.div className="fixed inset-0 z-[80] bg-[#fafaf8] overflow-auto" initial={{ clipPath: 'inset(100% 0 0 0)' }} animate={{ clipPath: 'inset(0% 0 0 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: .8, ease: [.7, 0, .2, 1] }}>
            <div className="px-6 md:px-16 py-8 flex justify-between text-xs tracking-[.4em]"><span>0{open + 1} / 04</span><button onClick={() => setOpen(null)}>ЗАКРЫТЬ ✕</button></div>
            <div className="px-6 md:px-16 grid md:grid-cols-2 gap-12 py-10">
              <div><h2 className="text-5xl md:text-7xl">{WORKS[open].n}</h2>
                <dl className="mt-10 grid grid-cols-2 gap-4 text-sm"><dt className="opacity-50">Город</dt><dd>{WORKS[open].c}</dd><dt className="opacity-50">Год</dt><dd>{WORKS[open].y}</dd><dt className="opacity-50">Площадь</dt><dd>{WORKS[open].a}</dd></dl></div>
              <div className="aspect-square p-8" style={{ background: WORKS[open].tone }}><Building className="w-full h-full" /></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
