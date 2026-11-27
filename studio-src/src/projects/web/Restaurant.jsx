import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Reveal from '../../components/Reveal'

export const meta = { id: 'web-restaurant', title: 'Огонь и Соль', kind: 'Ресторан на открытом огне', tags: ['Сайт', 'Бронирование', 'Меню'], year: 2026 }

const serif = { fontFamily: '"Playfair Display", Georgia, serif' }
const C = { bg: '#141010', ember: '#ff6a2b', gold: '#e9b872', cream: '#f4e9dc', muted: '#a89384' }

function Plate({ hue = 20, size = 220, className = '' }) {
  return (
    <div className={`rounded-full ${className}`} style={{
      width: size, height: size,
      background: `radial-gradient(circle at 35% 30%, hsl(${hue} 70% 55%) 0 18%, hsl(${hue + 20} 60% 35%) 19% 34%, #f3ece2 35% 58%, #d9cfc2 59% 64%, #1d1716 65%)`,
      boxShadow: '0 40px 80px -30px rgba(0,0,0,.8), inset 0 -10px 30px rgba(0,0,0,.25)',
    }} />
  )
}

export function Cover() {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: C.bg }}>
      <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 h-72 w-72 rounded-full blur-3xl opacity-70" style={{ background: C.ember }} />
      <div className="absolute inset-0 grid place-items-center"><Plate size={170} hue={14} /></div>
      <p className="absolute left-5 top-5 text-2xl italic" style={{ ...serif, color: C.cream }}>Огонь <span style={{ color: C.ember }}>&</span> Соль</p>
    </div>
  )
}

const MENU = {
  'Огонь': [['Стейк рибай на углях', 'выдержка 28 дней, соус из запечённого чеснока', 3200, 8], ['Цыплёнок по-гриль', 'маринад из копчёной паприки и лимона', 1450, 30], ['Скумбрия с тлеющих углей', 'печёный перец, зелёная сальса', 1250, 200]],
  'Земля': [['Свёкла из печи', 'козий сыр, фундук, мёд с тимьяном', 690, 340], ['Картофель в золе', 'сметана, укроп, икра щуки', 590, 45], ['Тыква с углей', 'тахини, гранат, кинза', 640, 25]],
  'Сладкое': [['Груша в карамели', 'пломбир на сливках, крошка из бриоша', 520, 35], ['Шоколад и дым', 'тёплый фондан, копчёная соль', 580, 15]],
}

export default function Restaurant() {
  const [tab, setTab] = useState('Огонь')
  const [hover, setHover] = useState(0)
  const [form, setForm] = useState({ date: '', guests: 2, time: '19:00' })
  const [done, setDone] = useState(false)
  const dish = MENU[tab][hover] || MENU[tab][0]

  return (
    <div style={{ background: C.bg, color: C.cream }} className="min-h-full">
      <nav className="flex items-center justify-between px-6 md:px-12 py-6 text-sm" style={{ color: C.muted }}>
        <span className="text-xl italic" style={{ ...serif, color: C.cream }}>Огонь <span style={{ color: C.ember }}>&</span> Соль</span>
        <div className="hidden md:flex gap-8"><a href="#r-menu">Меню</a><a href="#r-book">Бронь</a><span>ул. Кузнечная, 9</span></div>
      </nav>

      <header className="relative px-6 md:px-12 pt-10 pb-24 overflow-hidden">
        <motion.div className="absolute -right-40 top-10 h-[520px] w-[520px] rounded-full blur-[90px]" style={{ background: C.ember }}
          animate={{ scale: [1, 1.15, 0.95, 1], opacity: [0.35, 0.55, 0.4, 0.35] }} transition={{ duration: 6, repeat: Infinity }} />
        <div className="relative grid md:grid-cols-2 gap-10 items-center">
          <div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .2 }} className="uppercase tracking-[.3em] text-xs mb-6" style={{ color: C.gold }}>Кухня на живом огне · с 2019</motion.p>
            <h1 className="text-5xl md:text-7xl leading-[1.02]" style={serif}>
              {['Всё,', 'что', 'мы', 'готовим,'].map((w, i) => (
                <motion.span key={i} className="inline-block mr-4" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .1 * i, duration: .8 }}>{w}</motion.span>
              ))}
              <motion.em className="block" style={{ color: C.ember }} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .5, duration: .8 }}>касалось пламени</motion.em>
            </h1>
            <p className="mt-8 max-w-md" style={{ color: C.muted }}>Дровяная печь, решётка над углями и тридцать посадочных мест. Меню меняется вместе с сезоном и тем, что привезли фермеры.</p>
            <a href="#r-book" className="mt-10 inline-flex items-center gap-3 rounded-full px-7 py-4 font-semibold transition hover:gap-5" style={{ background: C.ember, color: C.bg }}>Забронировать стол →</a>
          </div>
          <motion.div className="grid place-items-center" initial={{ rotate: -40, scale: .7, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ duration: 1.4, ease: [.2, .7, .2, 1] }}>
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}><Plate size={340} hue={14} /></motion.div>
          </motion.div>
        </div>
      </header>

      <section id="r-menu" className="px-6 md:px-12 py-24 border-t" style={{ borderColor: '#2a2120' }}>
        <Reveal><h2 className="text-4xl md:text-6xl italic mb-10" style={serif}>Меню</h2></Reveal>
        <div className="flex gap-2 mb-10">
          {Object.keys(MENU).map(k => (
            <button key={k} onClick={() => { setTab(k); setHover(0) }} className="relative px-5 py-2 rounded-full text-sm">
              {tab === k && <motion.span layoutId="r-tab" className="absolute inset-0 rounded-full" style={{ background: C.cream }} />}
              <span className="relative" style={{ color: tab === k ? C.bg : C.muted }}>{k}</span>
            </button>
          ))}
        </div>
        <div className="grid md:grid-cols-[1.3fr_1fr] gap-12 items-center">
          <AnimatePresence mode="wait">
            <motion.ul key={tab} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="divide-y" style={{ borderColor: '#2a2120' }}>
              {MENU[tab].map(([n, d, p], i) => (
                <li key={n} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} className="py-6 flex justify-between gap-6 cursor-pointer group" style={{ borderColor: '#2a2120' }}>
                  <div><p className="text-2xl transition group-hover:translate-x-2" style={{ ...serif, color: hover === i ? C.ember : C.cream }}>{n}</p><p className="text-sm mt-1" style={{ color: C.muted }}>{d}</p></div>
                  <span className="tabular-nums whitespace-nowrap" style={{ color: C.gold }}>{p} ₽</span>
                </li>
              ))}
            </motion.ul>
          </AnimatePresence>
          <div className="hidden md:grid place-items-center">
            <AnimatePresence mode="wait">
              <motion.div key={dish[0]} initial={{ scale: .6, rotate: -90, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: .6, rotate: 90, opacity: 0 }} transition={{ duration: .6 }}>
                <Plate size={300} hue={dish[3]} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      <section id="r-book" className="px-6 md:px-12 py-24" style={{ background: '#1b1514' }}>
        <div className="max-w-2xl mx-auto text-center">
          <Reveal><h2 className="text-4xl md:text-5xl italic" style={serif}>Стол у огня</h2></Reveal>
          <AnimatePresence mode="wait">
            {done ? (
              <motion.div key="ok" initial={{ scale: .9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-10 p-10 rounded-3xl" style={{ background: C.bg }}>
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: .2 }} className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full text-2xl" style={{ background: C.ember, color: C.bg }}>✓</motion.div>
                <p className="text-2xl" style={serif}>Ждём вас {form.date || 'в выбранный день'} в {form.time}</p>
                <p className="mt-2" style={{ color: C.muted }}>Гостей: {form.guests}. Подтвердим бронь звонком.</p>
                <button onClick={() => setDone(false)} className="mt-6 underline" style={{ color: C.gold }}>Изменить бронь</button>
              </motion.div>
            ) : (
              <motion.form key="f" exit={{ opacity: 0, y: -20 }} onSubmit={e => { e.preventDefault(); setDone(true) }} className="mt-10 grid sm:grid-cols-3 gap-3 text-left">
                <label className="grid gap-2 text-sm" style={{ color: C.muted }}>Дата<input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="rounded-xl px-4 py-3 bg-transparent border" style={{ borderColor: '#3a2e2c', color: C.cream }} /></label>
                <label className="grid gap-2 text-sm" style={{ color: C.muted }}>Время<select value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} className="rounded-xl px-4 py-3 border" style={{ background: C.bg, borderColor: '#3a2e2c', color: C.cream }}>{['18:00', '19:00', '20:00', '21:00'].map(t => <option key={t}>{t}</option>)}</select></label>
                <div className="grid gap-2 text-sm" style={{ color: C.muted }}>Гостей
                  <div className="flex items-center justify-between rounded-xl border px-2" style={{ borderColor: '#3a2e2c' }}>
                    <button type="button" onClick={() => setForm({ ...form, guests: Math.max(1, form.guests - 1) })} className="px-3 py-3 text-xl" style={{ color: C.cream }}>−</button>
                    <motion.span key={form.guests} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ color: C.cream }}>{form.guests}</motion.span>
                    <button type="button" onClick={() => setForm({ ...form, guests: Math.min(12, form.guests + 1) })} className="px-3 py-3 text-xl" style={{ color: C.cream }}>+</button>
                  </div>
                </div>
                <button className="sm:col-span-3 mt-3 rounded-full py-4 font-semibold transition hover:brightness-110" style={{ background: C.ember, color: C.bg }}>Забронировать</button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  )
}
