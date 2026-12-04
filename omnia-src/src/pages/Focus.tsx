import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Square, Timer } from 'lucide-react'
import { Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../store/dataStore'
import { Card, DeleteButton, Input, PageHeader, Stat } from '../components/ui'
import { FocusSphere } from '../three/scenes'
import { addDays, diffDays, fmtDate, today, WD, weekday } from '../utils/date'
import { minutesLabel, uid } from '../utils/format'
import { AX, GRID, TIP } from '../components/chart'

const PRESETS = [15, 25, 45, 60]
interface Run { start: string; planned: number; elapsed: number; resumedAt: number | null; label: string }
const LS = 'omnia.focus.run'

/** Таймер фокуса: переживает перезагрузку страницы, пауза/продолжить/завершить */
export default function Focus() {
  const { focus, add, remove, projects, skills, update } = useData()
  const [planned, setPlanned] = useState(25)
  const [label, setLabel] = useState('')
  const [run, setRun] = useState<Run | null>(() => { try { return JSON.parse(localStorage.getItem(LS) ?? 'null') } catch { return null } })
  const [, tick] = useState(0)
  const done = useRef(false)
  useEffect(() => { run ? localStorage.setItem(LS, JSON.stringify(run)) : localStorage.removeItem(LS) }, [run])
  useEffect(() => { if (!run?.resumedAt) return; const id = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(id) }, [run?.resumedAt])

  const elapsed = run ? run.elapsed + (run.resumedAt ? (Date.now() - run.resumedAt) / 1000 : 0) : 0
  const total = (run?.planned ?? planned) * 60
  const left = Math.max(0, total - elapsed)
  const progress = run ? Math.min(1, elapsed / total) : 0

  const finish = (completed: boolean) => {
    if (!run) return
    const minutes = Math.round(elapsed / 60)
    if (minutes >= 1) {
      add('focus', { id: uid(), start: run.start, planned: run.planned, minutes, label: run.label || 'Фокус', completed })
      const p = projects.find((x) => x.title === run.label); if (p) update('projects', p.id, { minutes: p.minutes + minutes, updatedAt: new Date().toISOString() })
      const s = skills.find((x) => x.title === run.label); if (s) update('skills', s.id, { sessions: [{ id: uid(), date: today(), minutes, note: 'Фокус-сессия' }, ...s.sessions] })
    }
    setRun(null)
  }
  useEffect(() => {
    if (run && left <= 0 && !done.current) {
      done.current = true
      if ('vibrate' in navigator) navigator.vibrate?.(300)
      finish(true)
    }
    if (!run) done.current = false
  })

  const start = () => setRun({ start: new Date().toISOString(), planned, elapsed: 0, resumedAt: Date.now(), label })
  const pause = () => run && setRun({ ...run, elapsed, resumedAt: null })
  const resume = () => run && setRun({ ...run, resumedAt: Date.now() })
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(Math.floor(left % 60)).padStart(2, '0')

  const t = today()
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, -6 + i)).map((d) => ({ d: WD[weekday(d) - 1], m: focus.filter((f) => f.start.slice(0, 10) === d).reduce((s, f) => s + f.minutes, 0) }))
  const todayMin = focus.filter((f) => f.start.slice(0, 10) === t).reduce((s, f) => s + f.minutes, 0)
  const weekMin = focus.filter((f) => diffDays(t, f.start.slice(0, 10)) < 7).reduce((s, f) => s + f.minutes, 0)
  const rate = focus.length ? focus.filter((f) => f.completed).length / focus.length : 0
  const targets = [...projects.map((p) => p.title), ...skills.map((s) => s.title)]

  return (
    <div className="page">
      <PageHeader title="Фокус" subtitle="Одна задача, без телефона. Сфера наполняется светом, пока ты работаешь." />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="glass relative flex min-h-[460px] flex-col items-center justify-end overflow-hidden p-6">
          <FocusSphere className="absolute inset-0" progress={progress} running={!!run?.resumedAt} />
          <div className="pointer-events-none absolute inset-x-0 top-[38%] -translate-y-1/2 text-center">
            <div className="text-6xl font-extralight tabular-nums tracking-tight text-white drop-shadow-[0_0_20px_rgba(139,92,255,.8)] md:text-7xl">{mm}:{ss}</div>
            <div className="mt-1 text-sm text-silver">{run ? (run.resumedAt ? run.label || 'Фокус' : 'Пауза') : 'Готов к фокусу'}</div>
          </div>
          <div className="relative z-10 w-full max-w-md space-y-3">
            {!run && (<>
              <div className="flex gap-1.5">{PRESETS.map((p) => <button key={p} onClick={() => setPlanned(p)} className={`flex-1 rounded-xl border py-2 text-sm transition ${planned === p ? 'border-violet/60 bg-violet/20 text-white' : 'border-white/10 bg-black/30 text-mute'}`}>{p} мин</button>)}</div>
              <div className="flex gap-2">
                <Input value={label} onChange={(e) => setLabel(e.target.value)} list="focus-targets" placeholder="Над чем работаешь? (проект или навык)" className="!bg-black/40" />
                <datalist id="focus-targets">{targets.map((x) => <option key={x} value={x} />)}</datalist>
              </div>
              <button onClick={start} className="btn-primary w-full !py-3"><Play size={18} />Начать</button>
            </>)}
            {run && (
              <div className="flex gap-2">
                {run.resumedAt ? <button onClick={pause} className="btn-ghost flex-1 !bg-black/40 !py-3"><Pause size={18} />Пауза</button> : <button onClick={resume} className="btn-primary flex-1 !py-3"><Play size={18} />Продолжить</button>}
                <button onClick={() => finish(elapsed >= total * 0.9)} className="btn-ghost flex-1 !bg-black/40 !py-3"><Square size={16} />Завершить</button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Card className="!p-4"><Stat label="Сегодня" value={minutesLabel(todayMin)} /></Card>
            <Card className="!p-4" delay={0.05}><Stat label="Неделя" value={minutesLabel(weekMin)} /></Card>
            <Card className="!p-4" delay={0.1}><Stat label="Доведено" value={`${Math.round(rate * 100)}%`} /></Card>
          </div>
          <Card>
            <div className="label mb-3">Минуты фокуса · 7 дней</div>
            <div className="h-40"><ResponsiveContainer><BarChart data={week}><CartesianGrid {...GRID} /><XAxis dataKey="d" {...AX} /><YAxis {...AX} width={30} /><Tooltip {...TIP} formatter={(v: number) => `${v} мин`} /><RBar dataKey="m" name="Фокус" fill="#8b5cff" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </Card>
          <Card>
            <div className="mb-2 flex items-center justify-between"><span className="label">История</span><span className="text-xs text-mute">{focus.length} сессий</span></div>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {focus.slice(0, 50).map((f) => (
                <div key={f.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-sm">
                  <Timer size={15} className={f.completed ? 'text-cyan' : 'text-mute'} />
                  <span className="flex-1 truncate text-silver">{f.label}</span>
                  <span className="text-xs text-mute">{fmtDate(f.start.slice(0, 10))} · {f.minutes}/{f.planned} мин</span>
                  <DeleteButton what="сессию" onConfirm={() => remove('focus', f.id)} />
                </div>
              ))}
              {!focus.length && <p className="py-4 text-center text-sm text-mute">Пока нет сессий. Начни с 25 минут.</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
