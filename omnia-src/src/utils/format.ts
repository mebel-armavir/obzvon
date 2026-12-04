export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4)
export const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₽`
export const short = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)} млн` : Math.abs(n) >= 1e3 ? `${Math.round(n / 1e3)} тыс.` : `${Math.round(n)}`)
export const pct = (v: number) => `${Math.round(v * 100)}%`
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10
  if (a > 10 && a < 20) return many
  if (b > 1 && b < 5) return few
  if (b === 1) return one
  return many
}
export const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60 ? `${m % 60} мин` : ''}`.trim() : `${m} мин`)
