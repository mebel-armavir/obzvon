"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Inbox, Loader2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export type Tone = "slate" | "violet" | "blue" | "cyan" | "ok" | "warn" | "bad";

export const TONE_HEX: Record<Tone, string> = {
  slate: "#8a93b2", violet: "#8957ff", blue: "#3478ff", cyan: "#36dfff", ok: "#2ee6a6", warn: "#ffb547", bad: "#ff5c7a",
};

/** Заголовок раздела: код раздела, глиф, название, подзаголовок, действия. */
export function PageHeader({ title, subtitle, actions, icon, code, accent = "violet" }: {
  title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode; code?: string; accent?: Tone;
}) {
  const c = TONE_HEX[accent];
  return (
    <div className="relative mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {icon && (
          <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `radial-gradient(circle at 30% 20%, ${c}55, ${c}10 70%)`, boxShadow: `inset 0 0 0 1px ${c}66, 0 0 30px -8px ${c}` }}>
            <span style={{ color: "#fff" }}>{icon}</span>
            <span className="absolute -inset-1 rounded-[18px] border border-white/5" />
          </div>
        )}
        <div className="min-w-0">
          {code && <div className="label-hud mb-1 flex items-center gap-2"><span className="h-px w-6" style={{ background: c }} />{code}</div>}
          <h1 className="font-display truncate text-2xl font-semibold text-white sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-mute">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Панель: градиентная грань, подсветка под курсором, необязательные HUD-уголки. */
export function Card({ children, className, title, actions, delay = 0, hud, hover = true, icon, onClick }: {
  children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; delay?: number; hud?: boolean; hover?: boolean; icon?: ReactNode; onClick?: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el || !hover) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <motion.section
      ref={ref}
      onMouseMove={onMove}
      onClick={onClick}
      initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={cx("panel rounded-[20px] p-5", hover && "panel-hover", hud && "hud-corners", onClick && "cursor-pointer", className)}
    >
      {hud && <><i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" /></>}
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && (
            <h2 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-slate-200">
              {icon && <span className="text-cyan">{icon}</span>}
              <span className="truncate">{title}</span>
            </h2>
          )}
          {actions}
        </div>
      )}
      {children}
    </motion.section>
  );
}

type BtnProps = {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "ok" | "cyan"; disabled?: boolean; busy?: boolean;
  type?: "button" | "submit"; className?: string; title?: string; size?: "sm" | "md" | "lg";
};

export function Button({ children, onClick, variant = "ghost", disabled, busy, type = "button", className, title, size = "md" }: BtnProps) {
  const styles = {
    primary: "sheen text-white bg-[linear-gradient(120deg,#6a3cff,#3478ff_60%,#24b8ff)] shadow-[0_8px_30px_-10px_rgba(80,110,255,0.9),inset_0_1px_0_rgba(255,255,255,0.25)] hover:shadow-[0_10px_38px_-8px_rgba(90,130,255,1),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110",
    cyan: "sheen text-[#031018] bg-[linear-gradient(120deg,#7cf0ff,#36dfff)] shadow-[0_8px_26px_-10px_rgba(54,223,255,0.9)] hover:brightness-110",
    ghost: "text-slate-100 bg-white/[0.04] ring-1 ring-white/10 hover:bg-white/[0.08] hover:ring-cyan/40 hover:text-white",
    danger: "text-[#ffd0d9] bg-bad/12 ring-1 ring-bad/45 hover:bg-bad/22 hover:shadow-[0_0_24px_-8px_rgba(255,92,122,0.9)]",
    ok: "text-[#c8ffe9] bg-ok/12 ring-1 ring-ok/45 hover:bg-ok/22 hover:shadow-[0_0_24px_-8px_rgba(46,230,166,0.9)]",
  }[variant];
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan/70",
        size === "sm" ? "min-h-8 px-3 py-1.5 text-xs" : size === "lg" ? "min-h-12 px-6 py-3 text-[15px]" : "min-h-10 px-4 py-2 text-sm",
        styles,
        className,
      )}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </motion.button>
  );
}

const BADGE: Record<Tone, string> = {
  slate: "bg-white/[0.05] text-slate-300 ring-white/10",
  violet: "bg-violet/14 text-[#cdbbff] ring-violet/35",
  blue: "bg-electric/14 text-[#a9c4ff] ring-electric/35",
  cyan: "bg-cyan/10 text-[#a6f1ff] ring-cyan/35",
  ok: "bg-ok/12 text-[#9ff5d4] ring-ok/35",
  warn: "bg-warn/12 text-[#ffd79c] ring-warn/35",
  bad: "bg-bad/12 text-[#ffb3c1] ring-bad/35",
};

export function Badge({ children, tone = "slate", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ring-1 ring-inset", BADGE[tone], className)}>{children}</span>;
}

export const STATUS_TONE: Record<string, Tone> = {
  pending: "slate", running: "cyan", paused: "warn", awaiting_approval: "violet", completed: "ok", failed: "bad", cancelled: "slate",
  executed: "ok", approved: "blue", rejected: "slate", done: "ok", queued: "slate", skipped: "slate", expired: "slate",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = STATUS_TONE[status] || "slate";
  return (
    <Badge tone={tone}>
      <span className={cx("h-1.5 w-1.5 rounded-full", status === "running" && "pulse-dot")} style={{ background: TONE_HEX[tone], color: TONE_HEX[tone] }} />
      {label || status}
    </Badge>
  );
}

/** Показатель-«readout»: крупное число, метка HUD, подсказка, необязательная мини-диаграмма. */
export function Stat({ label, value, hint, tone = "violet", icon, spark, className }: {
  label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; icon?: ReactNode; spark?: number[]; className?: string;
}) {
  const c = TONE_HEX[tone];
  return (
    <div className={cx("panel panel-hover group relative overflow-hidden rounded-[18px] p-4", className)}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-40 blur-2xl transition-opacity group-hover:opacity-70" style={{ background: c }} />
      <div className="relative flex items-center justify-between gap-2">
        <span className="label-hud truncate">{label}</span>
        {icon && <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ color: c, background: `${c}18`, boxShadow: `inset 0 0 0 1px ${c}40` }}>{icon}</span>}
      </div>
      <div className="relative mt-3 text-[26px] font-semibold leading-none tabular-nums tracking-tight text-white" style={{ textShadow: `0 0 22px ${c}66` }}>{value}</div>
      {spark && spark.length > 1 && <Sparkline data={spark} color={c} />}
      {hint && <div className="relative mt-2 text-xs leading-snug text-mute">{hint}</div>}
      <div className="absolute inset-x-4 bottom-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${c}aa, transparent)` }} />
    </div>
  );
}

export function Sparkline({ data, color = "#36dfff", height = 28 }: { data: number[]; color?: string; height?: number }) {
  const max = Math.max(...data, 0.000001);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${height - (v / max) * (height - 4) - 2}`).join(" ");
  const id = `sp${color.replace("#", "")}`;
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="relative mt-2 h-7 w-full" aria-hidden>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,${height} ${pts} 100,${height}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="relative flex flex-col items-center gap-2 overflow-hidden rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-8 text-center text-sm text-mute">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.04] text-dim ring-1 ring-white/10">{icon || <Inbox className="h-5 w-5" />}</div>
      <div className="max-w-md">{children}</div>
    </div>
  );
}

export function ErrorBox({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2 rounded-xl bg-bad/10 px-3 py-2 text-sm text-[#ffc2cd] ring-1 ring-bad/35">
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-bad shadow-[0_0_8px_#ff5c7a]" />
      <span>{error}</span>
    </motion.div>
  );
}

/** Индикатор загрузки: вращающееся HUD-кольцо + скелетон строк. */
export function Spinner({ label = "Загрузка данных…" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-3 p-4" role="status">
      <div className="flex items-center gap-3 text-sm text-mute">
        <span className="relative h-5 w-5">
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-cyan/20 border-t-cyan" />
          <span className="absolute inset-1.5 rounded-full bg-violet/60 blur-[2px]" />
        </span>
        <span className="mono text-xs tracking-wider">{label}</span>
      </div>
      <div className="space-y-2">
        <div className="skeleton h-3 w-2/3 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-xl bg-[#070911]/80 px-3.5 py-2.5 text-sm text-slate-100 ring-1 ring-white/10 transition placeholder:text-dim hover:ring-white/20 focus:outline-none focus:ring-cyan/60 focus:shadow-[0_0_0_4px_rgba(54,223,255,0.08)]";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, "min-h-[90px] leading-relaxed", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cx(inputCls, "appearance-none bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-9", props.className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%2336dfff' stroke-width='1.6'/%3E%3C/svg%3E\")", ...props.style }}
    />
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label-hud mb-1.5 block !text-[10px]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-dim">{hint}</span>}
    </label>
  );
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-nexus text-sm text-slate-200">
      <ReactMarkdown components={{ a: (p) => <a {...p} target="_blank" rel="noopener noreferrer nofollow" /> }}>{children}</ReactMarkdown>
    </div>
  );
}

/** Модальное окно. На телефоне — лист снизу, на компьютере — по центру (или боковая панель, side). */
export function Modal({ open, onClose, title, children, wide, side, subtitle }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; side?: boolean; subtitle?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={cx("fixed inset-0 z-[60] flex bg-[#020308]/75 backdrop-blur-md", side ? "justify-end" : "items-end justify-center sm:items-center sm:p-6")}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={side ? { x: 60, opacity: 0 } : { y: 30, opacity: 0, scale: 0.98 }}
            animate={side ? { x: 0, opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
            exit={side ? { x: 60, opacity: 0 } : { y: 20, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className={cx(
              "panel relative w-full overflow-y-auto overscroll-contain",
              side ? "h-full max-w-2xl rounded-l-[24px] p-5 sm:p-7" : cx("max-h-[92vh] rounded-t-[24px] p-5 sm:rounded-[24px] sm:p-7", wide ? "max-w-5xl" : "max-w-xl"),
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky -top-5 z-10 -mx-5 -mt-5 mb-5 flex items-start justify-between gap-3 border-b border-white/5 bg-[#0c0f1b]/90 px-5 pb-4 pt-5 backdrop-blur sm:-top-7 sm:-mx-7 sm:-mt-7 sm:px-7 sm:pt-7">
              <div className="min-w-0">
                <h3 className="font-display truncate text-lg font-semibold text-white">{title}</h3>
                {subtitle && <div className="mt-0.5 text-xs text-mute">{subtitle}</div>}
              </div>
              <button onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-mute ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white" aria-label="Закрыть">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Полоса прогресса. active — идёт работа (бегущие полосы); значение берётся только из реальных данных. */
export function Progress({ value, active, tone = "cyan", height = 6 }: { value: number; active?: boolean; tone?: Tone; height?: number }) {
  const c = TONE_HEX[tone];
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div className="relative w-full overflow-hidden rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/5" style={{ height }} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className={cx("relative h-full rounded-full", active && "stripes")}
        style={{ background: `linear-gradient(90deg, #6a3cff, ${c})`, boxShadow: `0 0 12px ${c}aa` }}
        initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

/** Вкладки с плавающим выделением. */
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[]; className?: string }) {
  const id = useRef(`tabs-${Math.random().toString(36).slice(2)}`).current;
  return (
    <div className={cx("mb-5 flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-[#070911]/70 p-1 ring-1 ring-white/[0.06]", className)} role="tablist">
      {items.map((i) => {
        const on = value === i.key;
        return (
          <button
            key={i.key}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(i.key)}
            className={cx("relative whitespace-nowrap rounded-xl px-3.5 py-2 text-sm transition-colors", on ? "text-white" : "text-mute hover:text-slate-100")}
          >
            {on && (
              <motion.span layoutId={id} className="absolute inset-0 rounded-xl bg-[linear-gradient(120deg,rgba(137,87,255,0.32),rgba(52,120,255,0.22))] shadow-[inset_0_0_0_1px_rgba(137,87,255,0.5),0_0_20px_-6px_rgba(137,87,255,0.8)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            <span className="relative">{i.label}</span>
            {i.count !== undefined && <span className={cx("relative ml-1.5 rounded-md px-1.5 text-[11px] tabular-nums", on ? "bg-white/15 text-white" : "bg-white/5 text-dim")}>{i.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Кольцевой индикатор 0–100 (оценки, загрузка бюджета). */
export function Gauge({ value, size = 64, stroke = 5, label, color }: { value: number; size?: number; stroke?: number; label?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value || 0));
  const col = color || (v >= 70 ? "#2ee6a6" : v >= 45 ? "#36dfff" : v >= 25 ? "#8957ff" : "#ff5c7a");
  const gid = useRef(`g${Math.random().toString(36).slice(2)}`).current;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs><linearGradient id={gid}><stop offset="0" stopColor="#8957ff" /><stop offset="1" stopColor={col} /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r + stroke} stroke="rgba(255,255,255,0.04)" strokeWidth={1} fill="none" strokeDasharray="2 4" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={`url(#${gid})`} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v / 100) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${col})` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {label ?? <span className="font-semibold tabular-nums text-white" style={{ fontSize: size * 0.27 }}>{Math.round(v)}</span>}
      </div>
    </div>
  );
}

/** Строка «метка — значение» для HUD-панелей. */
export function Readout({ label, value, tone, mono }: { label: ReactNode; value: ReactNode; tone?: Tone; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.05] py-2 text-sm last:border-0">
      <span className="text-mute">{label}</span>
      <span className={cx("text-right tabular-nums", mono && "mono text-[13px]")} style={tone ? { color: TONE_HEX[tone] } : { color: "#eef1ff" }}>{value}</span>
    </div>
  );
}

/** Маленький заголовок-разделитель внутри страниц. */
export function SectionTitle({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-3 mt-8 flex items-center gap-3", className)}>
      <span className="h-px w-5 bg-gradient-to-r from-cyan to-violet" />
      <h2 className="label-hud !text-[11px] !text-slate-300">{children}</h2>
      <span className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" />
      {aside}
    </div>
  );
}

/** Сегментный переключатель (компактная альтернатива вкладкам). */
export function Segmented<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: ReactNode; title?: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-[#070911]/80 p-0.5 ring-1 ring-white/10">
      {items.map((i) => (
        <button key={i.key} title={i.title} onClick={() => onChange(i.key)}
          className={cx("flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs transition", value === i.key ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(54,223,255,0.35)]" : "text-mute hover:text-white")}>
          {i.label}
        </button>
      ))}
    </div>
  );
}

/** Предупреждающая/информационная плашка. */
export function Notice({ tone = "warn", icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  const c = TONE_HEX[tone];
  return (
    <div className={cx("relative flex gap-3 overflow-hidden rounded-2xl p-4 text-sm leading-relaxed", className)}
      style={{ background: `linear-gradient(110deg, ${c}1c, ${c}08 60%, transparent)`, boxShadow: `inset 0 0 0 1px ${c}40`, color: "#e8ecff" }}>
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: c, boxShadow: `0 0 12px ${c}` }} />
      {icon && <span className="shrink-0" style={{ color: c }}>{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Переключатель вкл/выкл. */
export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cx("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-[linear-gradient(90deg,#6a3cff,#36dfff)] shadow-[0_0_14px_-2px_rgba(54,223,255,0.8)]" : "bg-white/10")}>
      <motion.span layout className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" style={{ left: on ? 22 : 2 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} />
    </button>
  );
}

