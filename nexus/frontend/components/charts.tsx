"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "#4b5167", fontSize: 11, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { background: "#12141d", border: "1px solid #2b2f40", borderRadius: 12, fontSize: 12 }, labelStyle: { color: "#cbd5e1" } };

export function CostArea({ data, xKey, yKey, unit = "$" }: { data: any[]; xKey: string; yKey: string; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ left: -10, right: 8, top: 8 }}>
        <defs>
          <linearGradient id="ca" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b5cf6" stopOpacity={0.5} />
            <stop offset="1" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#1b1e2b" vertical={false} />
        <XAxis dataKey={xKey} {...axis} />
        <YAxis {...axis} width={50} tickFormatter={(v) => `${unit}${v}`} />
        <Tooltip {...tip} formatter={(v: any) => [`${unit}${Number(v).toFixed(3)}`, "Расход"]} />
        <Area type="monotone" dataKey={yKey} stroke="#a78bfa" strokeWidth={2} fill="url(#ca)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const PALETTE = ["#8b5cf6", "#6d72f6", "#3b82f6", "#22d3ee", "#34d399", "#a3e635", "#fbbf24", "#f472b6", "#94a3b8", "#f87171"];

export function HBars({ data }: { data: { name: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 30)}>
      <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" {...axis} width={150} />
        <Tooltip {...tip} cursor={{ fill: "rgba(139,92,246,0.08)" }} />
        <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={16}>
          {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MoneyBars({ data }: { data: { month: string; income: number; expense: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 0, right: 8 }}>
        <CartesianGrid stroke="#1b1e2b" vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis {...axis} width={70} tickFormatter={(v) => `${(v / 1000).toFixed(0)}к`} />
        <Tooltip {...tip} formatter={(v: any) => `${Math.round(v).toLocaleString("ru-RU")} ₽`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="income" name="Доход" fill="#34d399" radius={[6, 6, 0, 0]} />
        <Bar dataKey="expense" name="Расход" fill="#f87171" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
