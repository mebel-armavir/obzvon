export const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => ymd(new Date())
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d) }
export const diffDays = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 86400000)
/** 1 — пн … 7 — вс */
export const weekday = (s: string) => { const w = parse(s).getDay(); return w === 0 ? 7 : w }
export const monthKey = (s: string) => s.slice(0, 7)
export const startOfWeek = (s: string) => addDays(s, 1 - weekday(s))
export const daysBetween = (from: string, to: string) => { const r: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) r.push(d); return r }
export const fmtDate = (s?: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => (s ? parse(s).toLocaleDateString('ru-RU', opts) : '')
export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const monthLabel = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}` }
export const prevMonth = (key: string) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
export const nowIso = () => new Date().toISOString()
export const daysAgoIso = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
