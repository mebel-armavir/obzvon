import { useState } from 'react'
import { motion } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'br-coffee', title: 'Зерно и Дым', kind: 'Обжарочная кофе', tags: ['Логотип', 'Упаковка', 'Фирменный стиль'], year: 2026 }

const serif = { fontFamily: 'Prata, Georgia, serif' }
const C = { kraft: '#c9a27a', roast: '#3b2417', cream: '#f3e7d6', smoke: '#8b7d74', red: '#b8452c' }

function Logo({ size = 160, color = C.roast, animate = false }) {
  const M = animate ? motion.path : 'path'
  const props = animate ? { initial: { pathLength: 0 }, whileInView: { pathLength: 1 }, viewport: { once: true }, transition: { duration: 2 } } : {}
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round">
      <circle cx="60" cy="60" r="54" />
      <M d="M60 30 C44 40 44 80 60 90 C76 80 76 40 60 30 Z" {...props} />
      <M d="M60 32 C54 50 66 70 60 88" {...props} />
      <M d="M44 22 C40 14 48 10 44 2 M60 20 C56 12 64 8 60 0 M76 22 C72 14 80 10 76 2" strokeWidth="1.6" {...props} />
    </svg>
  )
}

export function Cover() {
  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden" style={{ background: C.kraft }}>
      <div className="absolute inset-0 opacity-20" style={{ backgroundImage: `repeating-linear-gradient(45deg, ${C.roast} 0 1px, transparent 1px 12px)` }} />
      <Logo size={120} />
      <p className="absolute bottom-5 text-xl tracking-[.3em]" style={{ ...serif, color: C.roast }}>ЗЕРНО И ДЫМ</p>
    </div>
  )
}

function Bag({ label, origin, hue }) {
  return (
    <motion.div whileHover={{ y: -14, rotate: -2 }} transition={{ type: 'spring', stiffness: 200 }} className="relative h-72 w-48 rounded-b-xl rounded-t-sm shadow-2xl" style={{ background: C.kraft }}>
      <div className="absolute inset-x-0 top-0 h-8" style={{ background: `repeating-linear-gradient(90deg, ${C.roast}22 0 4px, transparent 4px 8px)` }} />
      <div className="absolute inset-x-4 top-14 bottom-6 grid place-items-center rounded-lg p-3 text-center" style={{ background: C.cream }}>
        <Logo size={56} />
        <p className="text-lg leading-tight" style={{ ...serif, color: C.roast }}>{label}</p>
        <p className="text-[10px] tracking-widest" style={{ color: C.smoke }}>{origin}</p>
        <div className="h-2 w-full rounded-full" style={{ background: `linear-gradient(90deg, hsl(${hue} 60% 45%), ${C.roast})` }} />
      </div>
    </motion.div>
  )
}

export default function Coffee() {
  const [flip, setFlip] = useState(false)
  return (
    <div className="min-h-full" style={{ background: C.cream, color: C.roast }}>
      <header className="relative grid min-h-[70vh] place-items-center overflow-hidden text-center" style={{ background: C.kraft }}>
        <div className="absolute inset-0 opacity-15" style={{ backgroundImage: `repeating-linear-gradient(45deg, ${C.roast} 0 1px, transparent 1px 14px)` }} />
        <div className="relative grid place-items-center gap-6 py-16">
          <Logo size={200} animate />
          <motion.h1 initial={{ opacity: 0, letterSpacing: '1em' }} animate={{ opacity: 1, letterSpacing: '.3em' }} transition={{ duration: 1.6 }} className="text-3xl md:text-5xl" style={serif}>ЗЕРНО И ДЫМ</motion.h1>
          <p className="text-sm tracking-[.4em]" style={{ color: C.roast }}>ОБЖАРОЧНАЯ · ЕКАТЕРИНБУРГ</p>
        </div>
      </header>

      <section className="px-6 md:px-16 py-20 grid md:grid-cols-2 gap-12">
        <Reveal><p className="text-xs tracking-[.4em]" style={{ color: C.smoke }}>ЗАДАЧА</p><p className="mt-4 text-2xl md:text-3xl leading-snug" style={serif}>Маленькая обжарочная выходила на полки сетевых магазинов. Нужен был стиль, который выглядит ремесленно, но читается с трёх метров.</p></Reveal>
        <Reveal delay={.15}><p className="text-xs tracking-[.4em]" style={{ color: C.smoke }}>РЕШЕНИЕ</p><p className="mt-4 text-lg leading-relaxed">Знак объединяет кофейное зерно и три струйки дыма от ростера. Крафт и одна акцентная полоса на пачке кодируют степень обжарки, от светлой к тёмной: покупатель выбирает по цвету, не читая этикетку.</p></Reveal>
      </section>

      <section className="px-6 md:px-16 pb-20">
        <p className="text-xs tracking-[.4em] mb-6" style={{ color: C.smoke }}>ПАЛИТРА</p>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries({ Крафт: C.kraft, Обжарка: C.roast, Сливки: C.cream, Дым: C.smoke, Перец: C.red }).map(([n, c], i) => (
            <Reveal key={n} delay={i * .08}><motion.div whileHover={{ scale: 1.04 }} className="aspect-[3/4] rounded-xl p-4 flex flex-col justify-end border" style={{ background: c, borderColor: '#0001', color: ['Обжарка', 'Перец', 'Дым'].includes(n) ? C.cream : C.roast }}><p className="font-bold">{n}</p><p className="text-xs opacity-70 font-mono">{c}</p></motion.div></Reveal>
          ))}
        </div>
      </section>

      <section className="px-6 md:px-16 pb-20 grid md:grid-cols-[1fr_2fr] gap-10 items-center">
        <div><p className="text-xs tracking-[.4em]" style={{ color: C.smoke }}>ШРИФТ</p><p className="mt-2 text-8xl" style={serif}>Аа</p><p className="text-sm" style={{ color: C.smoke }}>Prata для заголовков, рабочий гротеск для состава и описаний.</p></div>
        <p className="text-4xl md:text-6xl leading-tight" style={serif}>Эфиопия Иргачефф. Цветы, бергамот, чай.</p>
      </section>

      <section className="px-6 md:px-16 py-20" style={{ background: C.roast }}>
        <p className="text-xs tracking-[.4em] mb-10" style={{ color: C.kraft }}>УПАКОВКА: ЦВЕТ ПОЛОСЫ = СТЕПЕНЬ ОБЖАРКИ</p>
        <div className="flex flex-wrap justify-center gap-8">
          <Bag label="Эфиопия" origin="ИРГАЧЕФФ · СВЕТЛАЯ" hue={45} />
          <Bag label="Колумбия" origin="УИЛА · СРЕДНЯЯ" hue={20} />
          <Bag label="Бразилия" origin="МОДЖИАНА · ТЁМНАЯ" hue={5} />
        </div>
      </section>

      <section className="px-6 md:px-16 py-20 grid place-items-center gap-6">
        <p className="text-xs tracking-[.4em]" style={{ color: C.smoke }}>ВИЗИТКА · НАЖМИТЕ, ЧТОБЫ ПЕРЕВЕРНУТЬ</p>
        <div className="h-52 w-[340px] max-w-full cursor-pointer" style={{ perspective: 1000 }} onClick={() => setFlip(!flip)}>
          <motion.div animate={{ rotateY: flip ? 180 : 0 }} transition={{ duration: .8, type: 'spring' }} className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
            <div className="absolute inset-0 grid place-items-center rounded-xl shadow-xl" style={{ background: C.roast, backfaceVisibility: 'hidden' }}><Logo size={90} color={C.kraft} /></div>
            <div className="absolute inset-0 rounded-xl p-6 shadow-xl flex flex-col justify-between" style={{ background: C.cream, backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', border: `1px solid ${C.kraft}` }}>
              <div><p className="text-xl" style={serif}>Анна Белова</p><p className="text-xs tracking-widest" style={{ color: C.smoke }}>ГЛАВНЫЙ ОБЖАРЩИК</p></div>
              <p className="text-xs">zernoidym.ru · Екатеринбург</p>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
