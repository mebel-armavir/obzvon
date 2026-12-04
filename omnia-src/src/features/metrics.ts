import type { Goal, Habit, OmniaData, Project, Task, Transaction } from '../types/data'
import { addDays, daysAgoIso, diffDays, monthKey, prevMonth, today, weekday } from '../utils/date'
import { clamp01, money } from '../utils/format'

export const FUN = 'Гулянки'

// ---------- финансы ----------
export function totals(tx: Transaction[]) {
  let income = 0, expense = 0, toSafe = 0, fromSafe = 0
  for (const t of tx) {
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
    else if (t.type === 'toSafe') toSafe += t.amount
    else fromSafe += t.amount
  }
  const safe = toSafe - fromSafe
  const cash = income - expense - safe
  return { income, expense, safe, cash, capital: cash + safe }
}

export function monthStats(tx: Transaction[], month = monthKey(today())) {
  const m = tx.filter((t) => monthKey(t.date) === month)
  const income = m.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = m.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const saved = m.filter((t) => t.type === 'toSafe').reduce((s, t) => s + t.amount, 0) - m.filter((t) => t.type === 'fromSafe').reduce((s, t) => s + t.amount, 0)
  const fun = m.filter((t) => t.type === 'expense' && t.category === FUN).reduce((s, t) => s + t.amount, 0)
  const byCat: Record<string, number> = {}
  for (const t of m) if (t.type === 'expense') byCat[t.category] = (byCat[t.category] ?? 0) + t.amount
  const incByCat: Record<string, number> = {}
  for (const t of m) if (t.type === 'income') incByCat[t.category] = (incByCat[t.category] ?? 0) + t.amount
  return { income, expense, saved, fun, byCat, incByCat, net: income - expense }
}

/** Капитал на конец каждого из последних n месяцев */
export function capitalSeries(tx: Transaction[], n = 6) {
  const months: string[] = []
  let m = monthKey(today())
  for (let i = 0; i < n; i++) { months.unshift(m); m = prevMonth(m) }
  return months.map((mk) => {
    const upto = tx.filter((t) => monthKey(t.date) <= mk)
    const t = totals(upto)
    const s = monthStats(tx, mk)
    return { month: mk, capital: t.capital, safe: t.safe, income: s.income, expense: s.expense }
  })
}

// ---------- привычки ----------
export const scheduled = (h: Habit, d: string) => h.days.includes(weekday(d))
export function streak(h: Habit, from = today()) {
  let s = 0
  let d = h.done.includes(from) ? from : addDays(from, -1)
  for (let i = 0; i < 400; i++) {
    if (!scheduled(h, d)) { d = addDays(d, -1); continue }
    if (!h.done.includes(d)) break
    s++
    d = addDays(d, -1)
  }
  return s
}
export function habitRate(h: Habit, days: number, end = today()) {
  let need = 0, got = 0
  const created = h.createdAt.slice(0, 10)
  for (let i = 0; i < days; i++) {
    const d = addDays(end, -i)
    if (d < created) break
    if (!scheduled(h, d)) continue
    need++
    if (h.done.includes(d)) got++
  }
  return need ? got / need : 0
}

// ---------- задачи ----------
export const isOverdue = (t: Task, d = today()) => t.status !== 'done' && !!t.due && t.due < d
export const tasksOn = (tasks: Task[], d: string) => tasks.filter((t) => t.due === d)

// ---------- цели ----------
export function goalProgress(g: Goal, data: Pick<OmniaData, 'transactions'>) {
  if (g.mode === 'capital' && g.targetAmount) return clamp01(totals(data.transactions).capital / g.targetAmount)
  if (g.mode === 'income' && g.targetAmount) return clamp01(monthStats(data.transactions).income / g.targetAmount)
  if (g.mode === 'manual') return clamp01(g.manual / 100)
  return g.stages.length ? g.stages.filter((s) => s.done).length / g.stages.length : 0
}

export function projectProgress(p: Project, tasks: Task[]) {
  const pt = tasks.filter((t) => t.projectId === p.id)
  const n = p.stages.length + pt.length
  if (!n) return p.status === 'done' ? 1 : 0
  return (p.stages.filter((s) => s.done).length + pt.filter((t) => t.status === 'done').length) / n
}

// ---------- рекомендации системы (без ИИ, только правила по данным) ----------
export interface Insight {
  id: string
  level: 'high' | 'mid' | 'info' | 'good'
  title: string
  text: string
  link: string
}

export function insights(d: OmniaData): Insight[] {
  const r: Insight[] = []
  const t = today()
  const overdue = d.tasks.filter((x) => isOverdue(x, t))
  if (overdue.length)
    r.push({ id: `overdue-${t}`, level: 'high', title: `Просрочено задач: ${overdue.length}`, text: overdue.slice(0, 3).map((x) => `«${x.title}»`).join(', ') + '. Сделай их первыми или перенеси срок.', link: '/planner' })
  const todayTasks = d.tasks.filter((x) => x.due === t && x.status !== 'done')
  if (todayTasks.length > 7)
    r.push({ id: `overload-${t}`, level: 'mid', title: 'Слишком много задач на сегодня', text: `${todayTasks.length} задач на один день — реально сделать 5–7. Перенеси часть на завтра.`, link: '/planner' })

  const ms = monthStats(d.transactions)
  if (d.finance.funLimit > 0 && ms.fun > 0) {
    const share = ms.fun / d.finance.funLimit
    if (share >= 1) r.push({ id: `fun-over-${monthKey(t)}`, level: 'high', title: 'Лимит на гулянки превышен', text: `Потрачено ${money(ms.fun)} из ${money(d.finance.funLimit)}. Всё сверх лимита — минус из капитала.`, link: '/finance' })
    else if (share >= 0.8) r.push({ id: `fun-80-${monthKey(t)}`, level: 'mid', title: 'Гулянки: лимит почти исчерпан', text: `Осталось ${money(d.finance.funLimit - ms.fun)} до конца месяца.`, link: '/finance' })
  }
  // доход месяца: идём ли в темп цели
  const dayOfMonth = Number(t.slice(8, 10))
  const pace = d.finance.incomeGoal * (dayOfMonth / 30)
  if (d.finance.incomeGoal > 0 && dayOfMonth >= 10 && ms.income < pace * 0.6)
    r.push({ id: `income-pace-${monthKey(t)}`, level: 'mid', title: 'Доход отстаёт от цели месяца', text: `Сейчас ${money(ms.income)}, к этому дню нужно около ${money(pace)}. Добавь задачи по поиску клиентов.`, link: '/business' })
  // сейф: деньги пришли, но не отложены
  const unsavedIncome = ms.income > 0 && ms.saved < ms.income * (d.finance.safePercent / 100) * 0.5
  if (unsavedIncome)
    r.push({ id: `safe-${monthKey(t)}`, level: 'mid', title: 'Отложи в сейф', text: `В этом месяце пришло ${money(ms.income)}, а в сейф ушло ${money(Math.max(0, ms.saved))}. По твоему правилу — ${d.finance.safePercent}%: ${money(ms.income * d.finance.safePercent / 100)}.`, link: '/finance' })
  // накопления растут
  const series = capitalSeries(d.transactions, 2)
  if (series.length === 2 && series[1].capital > series[0].capital && series[0].capital > 0)
    r.push({ id: `cap-up-${monthKey(t)}`, level: 'good', title: 'Капитал растёт', text: `+${money(series[1].capital - series[0].capital)} к прошлому месяцу. Так держать.`, link: '/finance' })

  for (const g of d.goals) {
    const p = goalProgress(g, d)
    if (p < 1 && daysAgoIso(g.updatedAt) >= 14)
      r.push({ id: `goal-stale-${g.id}`, level: 'mid', title: `Цель давно не обновлялась`, text: `«${g.title}» — ${daysAgoIso(g.updatedAt)} дн. без изменений. Пересмотри этапы или срок.`, link: '/goals' })
    if (g.deadline && p < 1 && diffDays(g.deadline, t) < 0)
      r.push({ id: `goal-late-${g.id}`, level: 'high', title: 'Срок цели прошёл', text: `«${g.title}»: прогресс ${Math.round(p * 100)}%. Поставь новый срок или раздели на этапы.`, link: '/goals' })
  }
  for (const h of d.habits) {
    const age = -diffDays(h.createdAt.slice(0, 10), t)
    if (age >= 10 && habitRate(h, 14) < 0.4)
      r.push({ id: `habit-skip-${h.id}-${monthKey(t)}`, level: 'mid', title: 'Привычка часто пропускается', text: `«${h.title}» — выполнено ${Math.round(habitRate(h, 14) * 100)}% за 2 недели. Сделай расписание проще: меньше дней в неделю.`, link: '/habits' })
  }
  for (const p of d.projects) {
    if (p.status === 'active' && daysAgoIso(p.updatedAt) >= 10)
      r.push({ id: `proj-stale-${p.id}`, level: 'mid', title: 'Проект без движения', text: `«${p.title}» не обновлялся ${daysAgoIso(p.updatedAt)} дн. Запиши следующий шаг.`, link: '/projects' })
  }
  const unpaid = d.clients.filter((c) => c.status === 'work' && diffDays(t, c.date) > 14)
  if (unpaid.length)
    r.push({ id: `clients-${t}`, level: 'mid', title: 'Заказы долго в работе', text: unpaid.map((c) => c.name).join(', ') + ' — больше 2 недель. Доведи до оплаты.', link: '/business' })
  const focusWeek = d.focus.filter((f) => diffDays(t, f.start.slice(0, 10)) < 7).reduce((s, f) => s + f.minutes, 0)
  if (d.focus.length && focusWeek === 0)
    r.push({ id: `focus-${t}`, level: 'info', title: 'Нет фокус-сессий за неделю', text: 'Одна сессия 25 минут в день — и проекты сдвинутся.', link: '/focus' })
  const order = { high: 0, mid: 1, info: 2, good: 3 }
  return r.filter((x) => !d.dismissed.includes(x.id)).sort((a, b) => order[a.level] - order[b.level])
}
