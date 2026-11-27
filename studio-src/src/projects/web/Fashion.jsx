import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-fashion', title: 'ТКАНЬ', kind: 'Магазин уличной одежды', tags: ['E-commerce', 'Корзина', 'Брутализм'], year: 2025 }

const disp = { fontFamily: 'Rubik, system-ui, sans-serif' }
const RED = '#ff2d1a'

const ITEMS = [
  { n: 'Худи «Бетон»', p: 6900, c: '#8d8a84', s: ['S', 'M', 'L', 'XL'] },
  { n: 'Карго «Склад»', p: 7400, c: '#3f4a36', s: ['M', 'L', 'XL'] },
  { n: 'Футболка «Шум»', p: 2900, c: '#e9e4da', s: ['XS', 'S', 'M', 'L'] },
  { n: 'Куртка «Сигнал»', p: 14900, c: RED, s: ['M', 'L'] },
  { n: 'Шапка «Лёд»', p: 1900, c: '#1c1c1c', s: ['ONE'] },
  { n: 'Лонгслив «Код»', p: 3900, c: '#c9c3b6', s: ['S', 'M', 'L'] },
]

function Garment({ color, kind = 0 }) {
  const shapes = [
    'M30 20 L50 10 Q60 22 70 10 L90 20 L100 45 L85 50 L85 110 L35 110 L35 50 L20 45 Z',
    'M38 10 L82 10 L86 110 L66 110 L60 45 L54 110 L34 110 Z',
    'M28 20 L48 10 Q60 18 72 10 L92 20 L100 40 L86 46 L86 108 L34 108 L34 46 L20 40 Z',
  ]
  return <svg viewBox="0 0 120 120" className="w-3/5"><path d={shapes[kind % 3]} fill={color} stroke="#111" strokeWidth="1.5" /></svg>
}

export function Cover() {
  return (
    <div className="absolute inset-0 bg-[#efebe4] overflow-hidden" style={disp}>
      <p className="absolute -left-2 top-2 text-[96px] font-black leading-none tracking-tighter text-[#111]">ТКАНЬ</p>
      <div className="absolute bottom-0 left-0 right-0 grid grid-cols-3 border-t-2 border-black">
        {ITEMS.slice(0, 3).map((it, i) => <div key={i} className="grid h-28 place-items-center border-r-2 border-black last:border-0"><Garment color={it.c} kind={i} /></div>)}
      </div>
      <span className="absolute right-4 top-6 rotate-12 bg-[#ff2d1a] px-3 py-1 text-xs font-bold text-white">ДРОП 07</span>
    </div>
  )
}

export default function Fashion() {
  const [cart, setCart] = useState([])
  const [size, setSize] = useState({})
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('Всё')
  const total = cart.reduce((a, b) => a + b.p, 0)
  const list = filter === 'Всё' ? ITEMS : ITEMS.filter(i => (filter === 'До 5000' ? i.p < 5000 : i.p >= 5000))

  return (
    <div className="min-h-full bg-[#efebe4] text-[#111]" style={disp}>
      <div className="overflow-hidden border-b-2 border-black bg-[#111] py-2 text-[#efebe4]">
        <div className="flex w-max gap-10 text-sm font-bold" style={{ animation: 'marquee 18s linear infinite' }}>
          {[...Array(2)].map((_, k) => <span key={k} className="flex gap-10">{['ДРОП 07 УЖЕ В ПРОДАЖЕ', 'ДОСТАВКА ПО РОССИИ ОТ 1 ДНЯ', 'ВОЗВРАТ 30 ДНЕЙ', 'ШЬЁМ В МОСКВЕ'].map(t => <span key={t}>✕ {t}</span>)}</span>)}
        </div>
      </div>
      <nav className="flex items-center justify-between border-b-2 border-black px-4 md:px-8 py-4">
        <span className="text-3xl font-black tracking-tighter">ТКАНЬ</span>
        <motion.button whileTap={{ scale: .9 }} onClick={() => setOpen(true)} className="flex items-center gap-2 border-2 border-black bg-white px-4 py-2 font-bold">
          Корзина <motion.span key={cart.length} initial={{ scale: 2 }} animate={{ scale: 1 }} className="grid h-6 min-w-6 place-items-center px-1 text-white" style={{ background: RED }}>{cart.length}</motion.span>
        </motion.button>
      </nav>

      <header className="grid md:grid-cols-[2fr_1fr] border-b-2 border-black">
        <div className="p-4 md:p-8 border-b-2 md:border-b-0 md:border-r-2 border-black">
          <motion.h1 initial={{ clipPath: 'inset(0 100% 0 0)' }} animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={{ duration: 1.1, ease: [.7, 0, .2, 1] }} className="text-[18vw] md:text-[150px] font-black leading-[.8] tracking-tighter">НОСИ<br />ГРОМКО</motion.h1>
        </div>
        <div className="flex flex-col justify-between p-4 md:p-8 gap-6">
          <p className="text-lg">Седьмой дроп. Плотный хлопок 420 г/м², швы наружу, оверсайз без компромиссов. 300 единиц на всю страну.</p>
          <motion.span animate={{ rotate: [0, 6, -6, 0] }} transition={{ repeat: Infinity, duration: 3 }} className="self-start px-4 py-2 text-xl font-black text-white" style={{ background: RED }}>−0% СКИДОК. ТОЛЬКО ЧЕСТНЫЕ ЦЕНЫ</motion.span>
        </div>
      </header>

      <div className="flex gap-0 border-b-2 border-black">
        {['Всё', 'До 5000', 'От 5000'].map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`flex-1 border-r-2 border-black py-3 font-bold last:border-0 transition ${filter === f ? 'bg-black text-white' : 'hover:bg-white'}`}>{f}</button>
        ))}
      </div>

      <motion.section layout className="grid grid-cols-2 md:grid-cols-3">
        <AnimatePresence>
          {list.map((it) => {
            const i = ITEMS.indexOf(it)
            return (
              <motion.article layout key={it.n} initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .9 }} className="group border-b-2 border-r-2 border-black">
                <div className="relative grid aspect-square place-items-center overflow-hidden bg-white">
                  <motion.div className="grid w-full place-items-center" whileHover={{ scale: 1.12, rotate: -3 }} transition={{ type: 'spring', stiffness: 200 }}><Garment color={it.c} kind={i} /></motion.div>
                  <span className="absolute left-2 top-2 text-xs font-bold">#{String(i + 1).padStart(3, '0')}</span>
                </div>
                <div className="p-3 md:p-4 grid gap-3">
                  <div className="flex justify-between gap-2 font-bold"><span>{it.n}</span><span className="tabular-nums">{it.p.toLocaleString('ru-RU')} ₽</span></div>
                  <div className="flex flex-wrap gap-1">
                    {it.s.map(s => <button key={s} onClick={() => setSize({ ...size, [i]: s })} className={`border-2 border-black px-2 text-xs font-bold ${size[i] === s ? 'bg-black text-white' : ''}`}>{s}</button>)}
                  </div>
                  <motion.button whileTap={{ scale: .95 }} onClick={() => setCart([...cart, { ...it, size: size[i] || it.s[0], k: Date.now() }])} className="border-2 border-black py-2 font-black transition hover:text-white" style={{ background: 'transparent' }}
                    onMouseEnter={e => (e.currentTarget.style.background = RED)} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>В КОРЗИНУ</motion.button>
                </div>
              </motion.article>
            )
          })}
        </AnimatePresence>
      </motion.section>

      <Reveal className="p-8 md:p-16 text-center"><p className="text-5xl md:text-8xl font-black tracking-tighter">ШЬЁМ<span style={{ color: RED }}>.</span> НЕ ПЕРЕПРОДАЁМ<span style={{ color: RED }}>.</span></p></Reveal>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-[80] bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed right-0 top-0 bottom-0 z-[81] w-full max-w-sm border-l-2 border-black bg-[#efebe4] p-6 flex flex-col" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 28 }}>
              <div className="flex justify-between items-center"><p className="text-3xl font-black">КОРЗИНА</p><button onClick={() => setOpen(false)} className="text-3xl">✕</button></div>
              <div className="mt-6 flex-1 overflow-auto divide-y-2 divide-black">
                {cart.length === 0 && <p className="py-6">Пока пусто. Добавьте что-нибудь громкое.</p>}
                <AnimatePresence>
                  {cart.map(it => (
                    <motion.div key={it.k} layout initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} className="flex justify-between py-3 gap-2">
                      <span>{it.n} · {it.size}</span>
                      <button onClick={() => setCart(cart.filter(x => x.k !== it.k))} className="font-bold" style={{ color: RED }}>убрать</button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
              <p className="mt-4 text-2xl font-black tabular-nums">ИТОГО: {total.toLocaleString('ru-RU')} ₽</p>
              <button className="mt-3 py-4 font-black text-white" style={{ background: RED }}>ОФОРМИТЬ</button>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
