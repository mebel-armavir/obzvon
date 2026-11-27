import { useState, useEffect } from 'react'
import { motion, useMotionValue, animate, useTransform } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-auto', title: 'VOLTA', kind: 'Электромобили', tags: ['Сайт', 'Конфигуратор', '3D-ощущение'], year: 2026 }

const font = { fontFamily: '"Exo 2", system-ui, sans-serif' }
const COLORS = [['Арктик', '#e8edf0'], ['Графит', '#2b2f33'], ['Электрик', '#00d1ff'], ['Магма', '#ff3b30']]

function Car({ color = '#00d1ff', className = '' }) {
  return (
    <svg viewBox="0 0 600 200" className={className}>
      <defs>
        <linearGradient id="carshine" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse cx="300" cy="182" rx="250" ry="10" fill="#000" opacity=".5" />
      <path d="M40 140 C40 110 70 100 120 95 L210 60 C250 42 360 40 420 62 L500 95 C540 100 565 112 565 140 L565 150 L40 150 Z" fill={color} style={{ transition: 'fill .6s' }} />
      <path d="M40 140 C40 110 70 100 120 95 L210 60 C250 42 360 40 420 62 L500 95 C540 100 565 112 565 140 L565 150 L40 150 Z" fill="url(#carshine)" />
      <path d="M225 66 C260 52 350 52 405 68 L460 95 L180 95 Z" fill="#0d1418" opacity=".9" />
      <rect x="520" y="112" width="40" height="6" rx="3" fill="#bff6ff" />
      {[150, 455].map(x => (<g key={x}><circle cx={x} cy="150" r="34" fill="#0b0d0f" /><circle cx={x} cy="150" r="20" fill="#3a4046" /><circle cx={x} cy="150" r="6" fill="#9aa4ab" /></g>))}
    </svg>
  )
}

function Count({ to, suffix = '' }) {
  const v = useMotionValue(0)
  const r = useTransform(v, x => Math.round(x).toLocaleString('ru-RU') + suffix)
  const [s, setS] = useState('0')
  useEffect(() => r.on('change', setS), [r])
  return <motion.span onViewportEnter={() => animate(v, to, { duration: 1.8, ease: 'easeOut' })}>{s}</motion.span>
}

export function Cover() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#06080a]">
      {[...Array(8)].map((_, i) => <div key={i} className="absolute h-px bg-cyan-300/40" style={{ top: `${15 + i * 10}%`, left: 0, right: `${20 + (i % 3) * 20}%` }} />)}
      <Car color="#00d1ff" className="absolute bottom-6 left-1/2 w-[90%] -translate-x-1/2" />
      <p className="absolute left-5 top-4 text-3xl font-black italic tracking-tight text-white" style={font}>VOLTA</p>
    </div>
  )
}

export default function Auto() {
  const [c, setC] = useState(2)
  const [range, setRange] = useState(70)
  const km = Math.round(620 * range / 100)

  return (
    <div className="min-h-full bg-[#06080a] text-white" style={font}>
      <nav className="flex items-center justify-between px-6 md:px-12 py-5 border-b border-white/10">
        <span className="text-2xl font-black italic">VOLTA</span>
        <div className="hidden md:flex gap-8 text-sm text-white/60"><span>Модели</span><span>Зарядка</span><span>Тест-драйв</span></div>
        <button className="rounded-none skew-x-[-12deg] bg-cyan-400 px-5 py-2 text-sm font-bold text-black"><span className="inline-block skew-x-[12deg]">Заказать</span></button>
      </nav>

      <header className="relative overflow-hidden px-6 md:px-12 pt-16 pb-10">
        {[...Array(14)].map((_, i) => (
          <motion.div key={i} className="absolute h-px bg-gradient-to-r from-transparent via-cyan-300 to-transparent" style={{ top: `${8 + i * 6.5}%`, width: '40%' }}
            initial={{ x: '-50vw' }} animate={{ x: '150vw' }} transition={{ duration: 1.2 + (i % 4) * .4, repeat: Infinity, delay: i * .23, ease: 'linear' }} />
        ))}
        <motion.p initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} className="relative text-cyan-300 tracking-[.4em] text-xs uppercase">Volta GT · 2027</motion.p>
        <motion.h1 initial={{ opacity: 0, x: -80, skewX: -20 }} animate={{ opacity: 1, x: 0, skewX: 0 }} transition={{ duration: .9 }} className="relative mt-4 text-6xl md:text-[140px] leading-[.85] font-black italic tracking-tighter">
          ТИШИНА<br /><span className="text-transparent" style={{ WebkitTextStroke: '2px #00d1ff' }}>НА 3,1 С</span>
        </motion.h1>
        <motion.div initial={{ x: '100%', opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 1.2, delay: .3, ease: [.2, .7, .2, 1] }}>
          <Car color={COLORS[c][1]} className="relative mx-auto -mt-4 md:-mt-16 w-full max-w-4xl drop-shadow-[0_30px_60px_rgba(0,209,255,.25)]" />
        </motion.div>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 border-y border-white/10">
        {[[3.1, ' с', '0–100 км/ч'], [620, ' км', 'запас хода'], [780, ' л.с.', 'мощность'], [18, ' мин', 'до 80% заряда']].map(([v, s, l], i) => (
          <div key={l} className="p-6 md:p-10 border-white/10 border-r last:border-r-0">
            <p className="text-4xl md:text-5xl font-black italic tabular-nums">{v % 1 ? v.toString().replace('.', ',') + s : <Count to={v} suffix={s} />}</p>
            <p className="mt-2 text-white/50 text-sm">{l}</p>
          </div>
        ))}
      </section>

      <section className="px-6 md:px-12 py-20 grid md:grid-cols-2 gap-12 items-center">
        <div>
          <Reveal><h2 className="text-4xl md:text-6xl font-black italic">Соберите свой GT</h2></Reveal>
          <p className="mt-6 text-white/60 text-sm uppercase tracking-widest">Цвет: {COLORS[c][0]}</p>
          <div className="mt-4 flex gap-3">
            {COLORS.map(([n, col], i) => (
              <motion.button key={n} whileHover={{ scale: 1.15 }} whileTap={{ scale: .9 }} onClick={() => setC(i)} aria-label={n} className="h-12 w-12 rounded-full border-2" style={{ background: col, borderColor: c === i ? '#00d1ff' : 'transparent', boxShadow: c === i ? '0 0 24px #00d1ff' : 'none' }} />
            ))}
          </div>
          <p className="mt-10 text-white/60 text-sm uppercase tracking-widest">Батарея: {range}%</p>
          <input type="range" min="20" max="100" value={range} onChange={e => setRange(+e.target.value)} className="mt-3 w-full accent-cyan-400" />
          <p className="mt-4 text-5xl font-black italic tabular-nums">{km} <span className="text-xl text-white/50">км</span></p>
          <div className="mt-3 h-2 bg-white/10"><motion.div className="h-full bg-cyan-400" animate={{ width: `${range}%` }} /></div>
        </div>
        <motion.div key={c} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 80 }}>
          <Car color={COLORS[c][1]} className="w-full" />
          <p className="text-right text-3xl font-black italic">от 7 900 000 ₽</p>
        </motion.div>
      </section>
    </div>
  )
}
