import { useState } from 'react'
import { motion, AnimatePresence, useScroll, useTransform } from 'framer-motion'
import Reveal from '../../components/Reveal'
import { useScrollContainer } from '../../components/scroll'

export const meta = { id: 'web-hotel', title: 'Северная Гавань', kind: 'Бутик-отель у моря', tags: ['Сайт', 'Бронирование', 'Параллакс'], year: 2026 }

const serif = { fontFamily: '"Cormorant Garamond", Georgia, serif' }
const C = { sand: '#f1ebe1', navy: '#1d2b3a', sea: '#5d7f94', stone: '#8c8273' }

function Sea({ className = '' }) {
  return (
    <div className={`absolute inset-0 ${className}`} style={{ background: 'linear-gradient(180deg,#d9c9b0 0%,#e9dcc8 38%,#9db3bf 52%,#5d7f94 72%,#1d2b3a 100%)' }}>
      <div className="absolute left-[62%] top-[30%] h-24 w-24 rounded-full" style={{ background: '#f7efe2', boxShadow: '0 0 80px 30px rgba(247,239,226,.6)' }} />
      {[0, 1, 2].map(i => (
        <svg key={i} viewBox="0 0 1200 60" preserveAspectRatio="none" className="absolute left-0 w-[200%]" style={{ top: `${58 + i * 10}%`, height: 40, opacity: .35 - i * .08, animation: `marquee ${20 + i * 8}s linear infinite` }}>
          <path d="M0 30 Q75 0 150 30 T300 30 T450 30 T600 30 T750 30 T900 30 T1050 30 T1200 30 V60 H0 Z" fill="#f1ebe1" />
        </svg>
      ))}
    </div>
  )
}

export function Cover() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <Sea />
      <p className="absolute inset-x-0 top-8 text-center text-4xl italic" style={{ ...serif, color: C.navy }}>Северная Гавань</p>
    </div>
  )
}

const ROOMS = [
  { n: 'Каюта', d: '22 м², окно на сосны, кровать queen', p: 9800, h: 30 },
  { n: 'Маяк', d: '34 м², панорама на залив, ванна у окна', p: 16500, h: 200 },
  { n: 'Капитанский люкс', d: '58 м², терраса, камин, сауна', p: 29000, h: 20 },
]

export default function Hotel() {
  const [room, setRoom] = useState(1)
  const [nights, setNights] = useState(3)
  const [sent, setSent] = useState(false)
  const container = useScrollContainer()
  const { scrollYProgress } = useScroll(container ? { container } : undefined)
  const y = useTransform(scrollYProgress, [0, .3], [0, 120])

  return (
    <div className="min-h-full" style={{ background: C.sand, color: C.navy }}>
      <header className="relative h-[86vh] min-h-[520px] overflow-hidden">
        <motion.div style={{ y }} className="absolute inset-0"><Sea /></motion.div>
        <nav className="relative flex justify-between px-6 md:px-14 py-6 text-sm tracking-[.25em] uppercase"><span>Гавань</span><span className="hidden md:block">Номера · Ресторан · Спа</span><span>RU</span></nav>
        <div className="relative px-6 md:px-14 pt-[8vh] text-center">
          <motion.p initial={{ opacity: 0, letterSpacing: '1em' }} animate={{ opacity: 1, letterSpacing: '.4em' }} transition={{ duration: 2 }} className="text-xs uppercase">Териберка · Баренцево море</motion.p>
          <motion.h1 initial={{ opacity: 0, filter: 'blur(12px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 2.2, delay: .3 }} className="mt-6 text-6xl md:text-9xl font-light italic leading-[.9]" style={serif}>Где кончается<br />карта</motion.h1>
        </div>
      </header>

      <section className="px-6 md:px-14 py-24 grid md:grid-cols-2 gap-16 items-center">
        <Reveal><p className="text-3xl md:text-5xl leading-tight font-light" style={serif}>Двенадцать номеров, сауна над водой и северное сияние по расписанию природы, не нашему.</p></Reveal>
        <Reveal delay={.2}><p className="text-lg" style={{ color: C.stone }}>Мы построили отель из лиственницы и камня в посёлке, где живёт 900 человек. Здесь нет спешки, громкой музыки и вайфая в номерах по умолчанию, только если попросите.</p></Reveal>
      </section>

      <section className="px-6 md:px-14 pb-24">
        <Reveal><h2 className="text-5xl md:text-7xl font-light italic mb-12" style={serif}>Номера</h2></Reveal>
        <div className="grid md:grid-cols-[1fr_1.4fr] gap-10">
          <div className="grid gap-3 content-start">
            {ROOMS.map((r, i) => (
              <button key={r.n} onClick={() => setRoom(i)} className="relative text-left p-6 border transition" style={{ borderColor: room === i ? C.navy : '#d8cfc1' }}>
                {room === i && <motion.span layoutId="h-room" className="absolute inset-0" style={{ background: C.navy }} />}
                <span className="relative block text-3xl italic" style={{ ...serif, color: room === i ? C.sand : C.navy }}>{r.n}</span>
                <span className="relative text-sm" style={{ color: room === i ? '#c9c2b6' : C.stone }}>{r.d}</span>
              </button>
            ))}
          </div>
          <div className="relative aspect-[4/3] overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div key={room} className="absolute inset-0" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ opacity: 0 }} transition={{ duration: .9, ease: [.7, 0, .2, 1] }}
                style={{ background: `linear-gradient(160deg, hsl(${ROOMS[room].h} 25% 78%), hsl(${ROOMS[room].h} 20% 45%))` }}>
                <div className="absolute bottom-0 left-[10%] right-[10%] h-1/3" style={{ background: '#efe6d8' }} />
                <div className="absolute bottom-1/3 left-[18%] h-[38%] w-[30%] border-8" style={{ borderColor: '#efe6d8', background: 'linear-gradient(#a9bcc7,#5d7f94)' }} />
                <motion.p initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .6 }} className="absolute right-6 bottom-6 text-4xl italic" style={{ ...serif, color: C.navy }}>{ROOMS[room].p.toLocaleString('ru-RU')} ₽ / ночь</motion.p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      <section className="px-6 md:px-14 py-24 text-center" style={{ background: C.navy, color: C.sand }}>
        <Reveal><h2 className="text-5xl md:text-6xl italic font-light" style={serif}>Рассчитать поездку</h2></Reveal>
        <div className="mt-10 flex items-center justify-center gap-6">
          <button onClick={() => setNights(Math.max(1, nights - 1))} className="h-12 w-12 rounded-full border border-white/30 text-xl hover:bg-white/10">−</button>
          <div><motion.p key={nights} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-7xl italic" style={serif}>{nights}</motion.p><p className="text-sm tracking-widest uppercase opacity-60">ночей · {ROOMS[room].n}</p></div>
          <button onClick={() => setNights(Math.min(14, nights + 1))} className="h-12 w-12 rounded-full border border-white/30 text-xl hover:bg-white/10">+</button>
        </div>
        <p className="mt-8 text-3xl tabular-nums" style={serif}>Итого: {(nights * ROOMS[room].p).toLocaleString('ru-RU')} ₽</p>
        <button onClick={() => setSent(true)} className="mt-8 px-10 py-4 tracking-[.3em] uppercase text-xs transition hover:tracking-[.45em]" style={{ background: C.sand, color: C.navy }}>{sent ? 'Запрос отправлен ✓' : 'Запросить даты'}</button>
      </section>
    </div>
  )
}
