import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-estate', title: 'Квадрат', kind: 'Жилой комплекс', tags: ['Сайт', 'Подбор квартир', 'Ипотека'], year: 2026 }

const f = { fontFamily: 'Onest, system-ui, sans-serif' }
const G = '#0f3d2e', L = '#c8f169'

const FLATS = [
  { id: 101, r: 1, s: 38, fl: 4, p: 7.2 }, { id: 102, r: 1, s: 42, fl: 9, p: 8.1 }, { id: 201, r: 2, s: 58, fl: 6, p: 10.9 },
  { id: 202, r: 2, s: 64, fl: 14, p: 12.6 }, { id: 301, r: 3, s: 82, fl: 11, p: 15.8 }, { id: 302, r: 3, s: 91, fl: 17, p: 18.4 },
  { id: 0, r: 0, s: 26, fl: 3, p: 5.1 }, { id: 401, r: 4, s: 118, fl: 18, p: 25.9 },
]
const rn = r => (r === 0 ? 'Студия' : `${r}-комн.`)

function Plan({ r }) {
  const rooms = Math.max(1, r)
  return (
    <svg viewBox="0 0 100 70" className="w-full">
      <rect x="2" y="2" width="96" height="66" fill="none" stroke={G} strokeWidth="1.5" />
      {[...Array(rooms)].map((_, i) => <rect key={i} x={2 + i * 96 / rooms} y="2" width={96 / rooms} height="40" fill="none" stroke={G} strokeWidth=".8" />)}
      <rect x="2" y="42" width="40" height="26" fill={L} opacity=".5" />
      <text x="22" y="58" fontSize="5" textAnchor="middle" fill={G}>кухня</text>
    </svg>
  )
}

export function Cover() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-white" style={f}>
      <div className="absolute bottom-0 left-6 right-6 flex items-end gap-2">
        {[60, 85, 120, 95, 140, 70].map((h, i) => <div key={i} className="flex-1 rounded-t-md" style={{ height: h, background: i === 4 ? G : '#e7ece9' }} />)}
      </div>
      <p className="absolute left-5 top-5 text-3xl font-extrabold" style={{ color: G }}>Квадрат<span style={{ color: '#8fbf2f' }}>.</span></p>
      <span className="absolute right-5 top-6 rounded-full px-3 py-1 text-xs font-bold" style={{ background: L, color: G }}>от 5,1 млн ₽</span>
    </div>
  )
}

export default function RealEstate() {
  const [rooms, setRooms] = useState('all')
  const [max, setMax] = useState(26)
  const [sel, setSel] = useState(null)
  const [down, setDown] = useState(20)
  const [years, setYears] = useState(20)
  const list = useMemo(() => FLATS.filter(x => (rooms === 'all' || x.r === rooms) && x.p <= max).sort((a, b) => a.p - b.p), [rooms, max])
  const flat = sel ?? list[0]
  const loan = flat ? flat.p * 1e6 * (1 - down / 100) : 0
  const m = .06 / 12, n = years * 12
  const pay = loan ? Math.round(loan * m / (1 - Math.pow(1 + m, -n))) : 0

  return (
    <div className="min-h-full bg-[#f7f8f6]" style={{ ...f, color: G }}>
      <nav className="flex items-center justify-between px-6 md:px-12 py-5">
        <span className="text-2xl font-extrabold">Квадрат<span style={{ color: '#8fbf2f' }}>.</span></span>
        <span className="hidden md:inline text-sm">Сдача: IV квартал 2027</span>
        <a href="#e-pick" className="rounded-full px-5 py-2 text-sm font-semibold" style={{ background: G, color: L }}>Выбрать квартиру</a>
      </nav>

      <header className="px-6 md:px-12 pt-10 pb-16 grid md:grid-cols-[1.2fr_1fr] gap-10 items-end">
        <h1 className="text-5xl md:text-8xl font-extrabold leading-[.92] tracking-tight">
          {['Дом,', 'где', 'каждый', 'метр', 'работает'].map((w, i) => (
            <motion.span key={i} className="inline-block mr-3" initial={{ y: '110%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * .08, duration: .7 }}>{w === 'метр' ? <span className="px-2 rounded-xl" style={{ background: L }}>{w}</span> : w}</motion.span>
          ))}
        </h1>
        <div className="flex items-end gap-2 h-56">
          {[40, 65, 100, 80, 120, 55].map((h, i) => (
            <motion.div key={i} className="flex-1 rounded-t-xl" style={{ background: i === 4 ? G : '#dfe6e2' }} initial={{ height: 0 }} animate={{ height: `${h / 1.2}%` }} transition={{ delay: .3 + i * .1, duration: 1, ease: [.2, .7, .2, 1] }} />
          ))}
        </div>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[#dfe6e2] border-y border-[#dfe6e2]">
        {[['7 мин', 'пешком до метро'], ['1,2 га', 'парк во дворе'], ['3,2 м', 'высота потолков'], ['0 машин', 'во дворе']].map(([a, b]) => (
          <Reveal key={a} className="bg-[#f7f8f6] p-6 md:p-8"><p className="text-3xl md:text-4xl font-extrabold">{a}</p><p className="text-sm opacity-70">{b}</p></Reveal>
        ))}
      </section>

      <section id="e-pick" className="px-6 md:px-12 py-20">
        <Reveal><h2 className="text-4xl md:text-6xl font-extrabold">Подбор квартиры</h2></Reveal>
        <div className="mt-8 flex flex-wrap gap-2">
          {['all', 0, 1, 2, 3, 4].map(r => (
            <button key={r} onClick={() => { setRooms(r); setSel(null) }} className="rounded-full px-4 py-2 text-sm font-semibold border transition" style={{ background: rooms === r ? G : 'transparent', color: rooms === r ? L : G, borderColor: G }}>{r === 'all' ? 'Все' : rn(r)}</button>
          ))}
        </div>
        <label className="mt-6 block max-w-md text-sm font-semibold">Бюджет до {max} млн ₽
          <input type="range" min="5" max="26" step=".5" value={max} onChange={e => { setMax(+e.target.value); setSel(null) }} className="mt-2 w-full accent-[#0f3d2e]" />
        </label>
        <div className="mt-8 grid lg:grid-cols-[1.3fr_1fr] gap-8">
          <motion.div layout className="grid sm:grid-cols-2 gap-3 content-start">
            <AnimatePresence>
              {list.map(x => (
                <motion.button layout key={x.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .9 }} whileHover={{ y: -4 }} onClick={() => setSel(x)}
                  className="text-left rounded-2xl bg-white p-5 border-2 transition" style={{ borderColor: flat?.id === x.id ? G : 'transparent' }}>
                  <div className="flex justify-between"><span className="font-bold">{rn(x.r)} · {x.s} м²</span><span className="text-sm opacity-60">{x.fl} этаж</span></div>
                  <p className="mt-3 text-2xl font-extrabold">{x.p.toString().replace('.', ',')} млн ₽</p>
                </motion.button>
              ))}
            </AnimatePresence>
            {list.length === 0 && <p className="opacity-70">В этом бюджете вариантов нет. Сдвиньте ползунок.</p>}
          </motion.div>
          {flat && (
            <div className="rounded-3xl p-6 md:p-8" style={{ background: G, color: '#eaf3ee' }}>
              <AnimatePresence mode="wait"><motion.div key={flat.id} initial={{ opacity: 0, scale: .95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="rounded-xl bg-[#eaf3ee] p-4"><Plan r={flat.r} /></motion.div></AnimatePresence>
              <p className="mt-6 text-sm opacity-70">Ипотека 6% · {rn(flat.r)} за {flat.p.toString().replace('.', ',')} млн ₽</p>
              <label className="mt-4 block text-sm">Первый взнос: {down}%<input type="range" min="10" max="80" value={down} onChange={e => setDown(+e.target.value)} className="w-full accent-[#c8f169]" /></label>
              <label className="mt-3 block text-sm">Срок: {years} лет<input type="range" min="5" max="30" value={years} onChange={e => setYears(+e.target.value)} className="w-full accent-[#c8f169]" /></label>
              <p className="mt-6 text-sm opacity-70">Платёж в месяц</p>
              <motion.p key={pay} initial={{ opacity: .4 }} animate={{ opacity: 1 }} className="text-4xl font-extrabold tabular-nums" style={{ color: L }}>{pay.toLocaleString('ru-RU')} ₽</motion.p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
