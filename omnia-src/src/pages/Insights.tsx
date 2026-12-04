import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, EyeOff, RotateCcw, Sparkles } from 'lucide-react'
import { useData, snapshot } from '../store/dataStore'
import { Empty, PageHeader, Tabs } from '../components/ui'
import { Emblem } from '../three/Emblem'
import { insights, type Insight } from '../features/metrics'

const LVL: Record<Insight['level'], { label: string; color: string }> = {
  high: { label: 'Важно', color: '#fb7185' }, mid: { label: 'Стоит сделать', color: '#fbbf24' }, info: { label: 'Совет', color: '#22d3ee' }, good: { label: 'Хорошо', color: '#34d399' },
}

export default function Insights() {
  const s = useData()
  const list = useMemo(() => insights(snapshot(s)), [s])
  const [lvl, setLvl] = useState<'all' | Insight['level']>('all')
  const shown = list.filter((x) => lvl === 'all' || x.level === lvl)
  return (
    <div className="page">
      <PageHeader title="Рекомендации системы" subtitle="Без ИИ: OMNIA проверяет твои данные по правилам — просрочки, лимиты, темп дохода, сейф, застывшие цели и проекты." emblem={<Emblem kind="crystal" />}
        actions={s.dismissed.length > 0 ? <button className="btn-ghost" onClick={() => s.replaceAll({ ...snapshot(s), dismissed: [] })}><RotateCcw size={15} />Вернуть скрытые ({s.dismissed.length})</button> : undefined} />
      <Tabs value={lvl} onChange={setLvl} options={[{ value: 'all', label: 'Все', count: list.length }, ...(Object.keys(LVL) as Insight['level'][]).map((l) => ({ value: l, label: LVL[l].label, count: list.filter((x) => x.level === l).length }))]} />
      <div className="mt-4 space-y-3">
        <AnimatePresence initial={false}>
          {shown.map((x) => (
            <motion.div key={x.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} className="glass glass-hover flex gap-4 p-4">
              <span className="mt-1.5 h-2.5 w-2.5 flex-none rounded-full" style={{ background: LVL[x.level].color, boxShadow: `0 0 10px ${LVL[x.level].color}` }} />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-wider" style={{ color: LVL[x.level].color }}>{LVL[x.level].label}</div>
                <div className="mt-0.5 text-white">{x.title}</div>
                <p className="mt-1 text-sm text-mute">{x.text}</p>
                <div className="mt-3 flex gap-2">
                  <Link to={x.link} className="btn-ghost !px-3 !py-1.5 text-xs">Перейти<ArrowRight size={13} /></Link>
                  <button onClick={() => s.dismiss(x.id)} className="btn-ghost !px-3 !py-1.5 text-xs"><EyeOff size={13} />Скрыть</button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {!shown.length && <Empty icon={list.length ? <Sparkles size={24} /> : <CheckCircle2 size={24} />} title={list.length ? 'В этой группе пусто' : 'Всё под контролем'} text="Рекомендации появляются сами, когда в данных что-то требует внимания." />}
      </div>
    </div>
  )
}
