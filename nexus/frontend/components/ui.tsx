"use client";
import { motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function PageHeader({ title, subtitle, actions, icon }: { title: string; subtitle?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-center gap-3">
        {icon && <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet/15 text-violet ring-1 ring-violet/30">{icon}</div>}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className, title, actions, delay = 0 }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className={cx("glass rounded-2xl p-5", className)}
    >
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </motion.section>
  );
}

type BtnProps = { children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "ok"; disabled?: boolean; busy?: boolean; type?: "button" | "submit"; className?: string; title?: string; size?: "sm" | "md" };

export function Button({ children, onClick, variant = "ghost", disabled, busy, type = "button", className, title, size = "md" }: BtnProps) {
  const styles = {
    primary: "bg-gradient-to-r from-violet-deep to-electric text-white shadow-[0_0_20px_-6px_rgba(139,92,246,0.7)] hover:brightness-110",
    ghost: "bg-white/5 text-slate-200 ring-1 ring-white/10 hover:bg-white/10",
    danger: "bg-bad/15 text-red-300 ring-1 ring-bad/40 hover:bg-bad/25",
    ok: "bg-ok/15 text-emerald-300 ring-1 ring-ok/40 hover:bg-ok/25",
  }[variant];
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-4 py-2 text-sm",
        styles,
        className,
      )}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "violet" | "blue" | "ok" | "warn" | "bad" }) {
  const t = {
    slate: "bg-white/5 text-slate-300 ring-white/10",
    violet: "bg-violet/15 text-violet-300 ring-violet/30",
    blue: "bg-electric/15 text-blue-300 ring-electric/30",
    ok: "bg-ok/15 text-emerald-300 ring-ok/30",
    warn: "bg-warn/15 text-amber-300 ring-warn/30",
    bad: "bg-bad/15 text-red-300 ring-bad/30",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs ring-1", t)}>{children}</span>;
}

const STATUS_TONE: Record<string, "slate" | "violet" | "blue" | "ok" | "warn" | "bad"> = {
  pending: "slate", running: "blue", paused: "warn", awaiting_approval: "violet", completed: "ok", failed: "bad", cancelled: "slate",
  executed: "ok", approved: "blue", rejected: "slate", done: "ok", queued: "slate", skipped: "slate",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge tone={STATUS_TONE[status] || "slate"}>
      {status === "running" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400" />}
      {label || status}
    </Badge>
  );
}

export function Stat({ label, value, hint, tone = "violet", icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "violet" | "blue" | "ok" | "warn" | "bad"; icon?: ReactNode }) {
  const c = { violet: "text-violet-300", blue: "text-blue-300", ok: "text-emerald-300", warn: "text-amber-300", bad: "text-red-300" }[tone];
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
        {label}
        {icon && <span className={c}>{icon}</span>}
      </div>
      <div className={cx("mt-2 text-2xl font-semibold tabular-nums", c)}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function ErrorBox({ error }: { error?: string | null }) {
  if (!error) return null;
  return <div className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-red-300 ring-1 ring-bad/30">{error}</div>;
}

export function Spinner({ label = "Загрузка…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 p-4 text-sm text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

const inputCls = "w-full rounded-xl bg-black/40 px-3 py-2 text-sm text-slate-100 ring-1 ring-white/10 placeholder:text-slate-500 focus:outline-none focus:ring-violet/60";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, "min-h-[90px]", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, "appearance-none", props.className)} />;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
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

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={cx("glass max-h-[92vh] w-full overflow-y-auto rounded-t-2xl p-5 sm:rounded-2xl", wide ? "max-w-4xl" : "max-w-xl")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
      <motion.div className="h-full rounded-full bg-gradient-to-r from-violet to-electric" initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 0.6 }} />
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number }[] }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-black/30 p-1 ring-1 ring-white/5">
      {items.map((i) => (
        <button
          key={i.key}
          onClick={() => onChange(i.key)}
          className={cx("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition", value === i.key ? "bg-violet/20 text-white ring-1 ring-violet/40" : "text-slate-400 hover:text-white")}
        >
          {i.label}
          {i.count !== undefined && <span className="ml-1.5 text-xs text-slate-500">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}
