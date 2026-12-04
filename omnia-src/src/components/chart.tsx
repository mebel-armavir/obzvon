/** Общий вид графиков Recharts в стиле OMNIA */
export const AX = { stroke: 'rgba(200,206,220,.35)', fontSize: 11, tickLine: false, axisLine: false } as const
export const GRID = { stroke: 'rgba(255,255,255,.05)', vertical: false } as const
export const TIP = {
  contentStyle: { background: 'rgba(14,16,26,.95)', border: '1px solid rgba(139,92,255,.35)', borderRadius: 12, fontSize: 12, color: '#e8ebf5' },
  labelStyle: { color: '#9aa3b8' },
  itemStyle: { color: '#e8ebf5' },
  cursor: { fill: 'rgba(139,92,255,.08)' },
} as const
export const PALETTE = ['#8b5cff', '#22d3ee', '#5b7bff', '#f472b6', '#fbbf24', '#34d399', '#fb923c', '#a78bfa', '#38bdf8', '#94a3b8']
