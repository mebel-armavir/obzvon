import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutGrid, Move3d, Sparkles } from 'lucide-react'
import { useAvatar } from '../store/avatarStore'
import { useData } from '../store/dataStore'
import { WIDGETS, WIDGET_VIEW } from '../features/widgets'
import { Modal } from '../components/ui'
import { monthStats, totals } from '../features/metrics'
import { money } from '../utils/format'

const AvatarStage = lazy(() => import('../three/AvatarStage'))

function greeting(h: number) {
  if (h < 5) return 'Доброй ночи'
  if (h < 12) return 'Доброе утро'
  if (h < 18) return 'Добрый день'
  return 'Добрый вечер'
}

function WidgetSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { widgets, setWidgets } = useData()
  const all = [...widgets.order, ...Object.keys(WIDGETS).filter((k) => !widgets.order.includes(k))]
  const move = (i: number, d: number) => { const a = [...all]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setWidgets({ ...widgets, order: a }) }
  const toggle = (k: string) => setWidgets({ ...widgets, order: all, hidden: widgets.hidden.includes(k) ? widgets.hidden.filter((x) => x !== k) : [...widgets.hidden, k] })
  return (
    <Modal open={open} onClose={onClose} title="Виджеты главного экрана">
      <p className="mb-3 text-sm text-mute">Первые четыре стоят вокруг аватара, остальные — ниже. Порядок и видимость сохраняются.</p>
      <div className="space-y-1.5">
        {all.map((k, i) => {
          const hidden = widgets.hidden.includes(k)
          return (
            <div key={k} className={`row-item ${hidden ? 'opacity-50' : ''}`}>
              <span className="w-5 text-xs text-mute">{i + 1}</span>
              <span className="flex-1 text-sm text-silver">{WIDGETS[k]}</span>
              <button onClick={() => move(i, -1)} className="p-1 text-mute hover:text-white" title="Выше"><ArrowUp size={15} /></button>
              <button onClick={() => move(i, 1)} className="p-1 text-mute hover:text-white" title="Ниже"><ArrowDown size={15} /></button>
              <button onClick={() => toggle(k)} className="p-1 text-mute hover:text-white" title={hidden ? 'Показать' : 'Скрыть'}>{hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

export default function Home() {
  const { app } = useAvatar()
  const { widgets, transactions } = useData()
  const [edit, setEdit] = useState(false)
  const now = new Date()
  const list = widgets.order.filter((k) => WIDGET_VIEW[k] && !widgets.hidden.includes(k))
  const side = list.slice(0, 4), rest = list.slice(4)
  const t = totals(transactions), m = monthStats(transactions)
  const render = (k: string, i: number) => { const C = WIDGET_VIEW[k]; return <motion.div key={k} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06, duration: 0.5 }}><C /></motion.div> }

  return (
    <div className="page">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
          <div className="label">{now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <h2 className="mt-1.5 text-3xl font-light tracking-tight text-white md:text-4xl">
            {greeting(now.getHours())}
            {app.userName && <span className="bg-gradient-to-r from-cyan to-violet bg-clip-text font-semibold text-transparent">, {app.userName}</span>}
          </h2>
          <p className="mt-1 text-sm text-mute">Капитал {money(t.capital)} · доход за месяц {money(m.income)}</p>
        </motion.div>
        <button onClick={() => setEdit(true)} className="btn-ghost !py-2"><LayoutGrid size={16} />Виджеты</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(340px,1.15fr)_1fr]">
        <div className="order-2 space-y-4 lg:order-1">{side.slice(0, 2).map(render)}</div>
        <div className="glass relative order-1 h-[440px] overflow-hidden md:h-[560px] lg:order-2 lg:h-auto lg:min-h-[600px]">
          <Suspense fallback={null}>
            <AvatarStage className="absolute inset-0" togglePos="right-3 top-3" />
          </Suspense>
          <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-2 text-xs text-mute md:flex"><Move3d size={14} />Перетащи, чтобы повернуть</div>
          <Link to="/avatar" className="btn-ghost absolute bottom-3 right-3 !px-3 !py-1.5 text-xs"><Sparkles size={14} />Мой аватар</Link>
        </div>
        <div className="order-3 space-y-4">{side.slice(2, 4).map((k, i) => render(k, i + 2))}</div>
      </div>

      {rest.length > 0 && <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rest.map((k, i) => render(k, i + 4))}</div>}
      <WidgetSettings open={edit} onClose={() => setEdit(false)} />
    </div>
  )
}
