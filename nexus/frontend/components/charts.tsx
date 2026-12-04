"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "#5d6584", fontSize: 11, tickLine: false, axisLine: false, fontFamily: "var(--font-mono)" } as const;

function Tip({ active, payload, label, fmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-[#070911]/95 px-3 py-2 text-xs shadow-[0_10px_30px_-10px_rgba(0,0,0,0.9)] ring-1 ring-cyan/30 backdrop-blur">
      {label !== undefined && <div className="mono mb-1 text-[10px] text-mute">{label}</div>}
      {payload.map((p: any) => (
        <div key={p.dataKey + p.name} className="flex items-center gap-2 text-slate-100">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.payload?.fill, boxShadow: `0 0 6px ${p.color || p.payload?.fill}` }} />
          <span className="text-mute">{p.name}</span>
          <b className="mono ml-auto font-medium">{fmt ? fmt(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  );
}

/** Площадной график с неоновой линией (расходы на ИИ). */
export function CostArea({ data, xKey, yKey, unit = "$", height = 210, name = "Расход" }: { data: any[]; xKey: string; yKey: string; unit?: string; height?: number; name?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: -8, right: 8, top: 10 }}>
        <defs>
          <linearGradient id="ca-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#36dfff" stopOpacity={0.45} />
            <stop offset="0.6" stopColor="#8957ff" stopOpacity={0.12} />
            <stop offset="1" stopColor="#8957ff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="ca-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8957ff" /><stop offset="1" stopColor="#36dfff" />
          </linearGradient>
          <filter id="ca-glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
        <XAxis dataKey={xKey} {...axis} />
        <YAxis {...axis} width={54} tickFormatter={(v) => `${unit}${Number(v).toFixed(v < 1 ? 2 : 0)}`} />
        <Tooltip content={<Tip fmt={(v: number) => `${unit}${Number(v).toFixed(4)}`} />} cursor={{ stroke: "rgba(54,223,255,0.35)", strokeDasharray: "3 3" }} />
        <Area type="monotone" dataKey={yKey} name={name} stroke="url(#ca-line)" strokeWidth={2.2} fill="url(#ca-fill)" filter="url(#ca-glow)" animationDuration={1200}
          activeDot={{ r: 4, fill: "#fff", stroke: "#36dfff", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export const PALETTE = ["#8957ff", "#3478ff", "#36dfff", "#4cf2c4", "#b48cff", "#5fa8ff", "#ffb547", "#ff6fb1", "#e9c46a", "#7a8cff"];

/** Горизонтальные полосы (воронка, расходы по агентам). */
export function HBars({ data, fmt, label = "Значение" }: { data: { name: string; value: number; color?: string }[]; fmt?: (v: number) => string; label?: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 18 }}>
        <defs>
          {data.map((d, i) => (
            <linearGradient key={i} id={`hb${i}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={d.color || PALETTE[i % PALETTE.length]} stopOpacity={0.35} />
              <stop offset="1" stopColor={d.color || PALETTE[i % PALETTE.length]} stopOpacity={1} />
            </linearGradient>
          ))}
        </defs>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" {...axis} stroke="#a3abc8" width={150} fontFamily="var(--font-sans)" fontSize={12} />
        <Tooltip content={<Tip fmt={fmt} />} cursor={{ fill: "rgba(137,87,255,0.07)" }} />
        <Bar dataKey="value" name={label} radius={[0, 8, 8, 0]} barSize={14} animationDuration={1000} background={{ fill: "rgba(255,255,255,0.025)", radius: 8 }}>
          {data.map((_, i) => <Cell key={i} fill={`url(#hb${i})`} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Доходы/расходы по месяцам (только фактические деньги). */
export function MoneyBars({ data }: { data: { month: string; income: number; expense: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 10 }} barGap={4}>
        <defs>
          <linearGradient id="mb-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4cf2c4" /><stop offset="1" stopColor="#2ee6a6" stopOpacity={0.25} /></linearGradient>
          <linearGradient id="mb-out" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff6f8e" /><stop offset="1" stopColor="#ff5c7a" stopOpacity={0.25} /></linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis {...axis} width={60} tickFormatter={(v) => `${(v / 1000).toFixed(0)}к`} />
        <Tooltip content={<Tip fmt={(v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`} />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
        <Legend wrapperStyle={{ fontSize: 12, color: "#a3abc8" }} iconType="circle" />
        <Bar dataKey="income" name="Доход" fill="url(#mb-in)" radius={[8, 8, 2, 2]} maxBarSize={42} animationDuration={1000} />
        <Bar dataKey="expense" name="Расход" fill="url(#mb-out)" radius={[8, 8, 2, 2]} maxBarSize={42} animationDuration={1000} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Кольцевая диаграмма с подписью в центре. */
export function Donut({ data, fmt, center, height = 220 }: { data: { name: string; value: number; color?: string }[]; fmt?: (v: number) => string; center?: React.ReactNode; height?: number }) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip content={<Tip fmt={fmt} />} />
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="86%" paddingAngle={2} stroke="none" animationDuration={1000}>
            {data.map((d, i) => <Cell key={i} fill={d.color || PALETTE[i % PALETTE.length]} style={{ filter: `drop-shadow(0 0 6px ${d.color || PALETTE[i % PALETTE.length]}88)` }} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  );
}
