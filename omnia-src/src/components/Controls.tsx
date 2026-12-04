import type { ReactNode } from 'react'

export function Slider(p: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="block">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-silver">{p.label}</span>
        <span className="tabular-nums text-mute">{p.format ? p.format(p.value) : p.value.toFixed(2)}</span>
      </div>
      <input type="range" className="w-full" min={p.min} max={p.max} step={p.step ?? 0.01} value={p.value} onChange={(e) => p.onChange(parseFloat(e.target.value))} />
    </label>
  )
}

export function Toggle(p: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" onClick={() => p.onChange(!p.checked)} className="flex w-full items-center justify-between gap-4 py-1 text-left">
      <span>
        <span className="block text-sm text-silver">{p.label}</span>
        {p.hint && <span className="block text-xs text-mute">{p.hint}</span>}
      </span>
      <span className={`relative h-6 w-11 flex-none rounded-full transition-colors ${p.checked ? 'bg-violet shadow-[0_0_16px_rgba(139,92,255,.6)]' : 'bg-white/10'}`}>
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${p.checked ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>(p: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {p.options.map((o) => (
        <button key={o.value} type="button" onClick={() => p.onChange(o.value)}
          className={`flex-1 rounded-lg px-3 py-1.5 text-sm transition-all ${p.value === o.value ? 'bg-violet/25 text-white shadow-[0_0_0_1px_rgba(139,92,255,.5)_inset]' : 'text-mute hover:text-silver'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Panel(p: { title: string; icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="glass p-5">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2.5 text-[15px] font-semibold text-white">
          {p.icon && <span className="text-cyan">{p.icon}</span>}
          {p.title}
        </h3>
        {p.right}
      </header>
      <div className="space-y-4">{p.children}</div>
    </section>
  )
}
