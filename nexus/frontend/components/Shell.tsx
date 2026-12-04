"use client";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, Bell, Bot, Brain, BookOpen, Briefcase, CheckSquare, Cpu, FileText, Globe, LayoutDashboard, LogOut,
  Menu, Octagon, Settings, ShieldCheck, Target, Users, Wallet, Workflow, X, Lightbulb, Rocket,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { api, fmtDate, fmtUsd, setCsrf } from "@/lib/api";
import { Button, ErrorBox, Input, cx } from "./ui";

export const NAV = [
  { href: "/", label: "Главная панель", icon: LayoutDashboard },
  { href: "/core/", label: "Главный ИИ", icon: Brain },
  { href: "/agents/", label: "Комната агентов", icon: Bot },
  { href: "/missions/", label: "Автономные миссии", icon: Rocket },
  { href: "/opportunities/", label: "Бизнес-возможности", icon: Lightbulb },
  { href: "/clients/", label: "Поиск клиентов", icon: Target },
  { href: "/crm/", label: "CRM", icon: Users },
  { href: "/market/", label: "Аналитика рынка", icon: Globe },
  { href: "/council/", label: "Бизнес-совет", icon: Briefcase },
  { href: "/sites/", label: "Создание сайтов", icon: Cpu },
  { href: "/finance/", label: "Финансы", icon: Wallet },
  { href: "/automation/", label: "Автоматизация", icon: Workflow },
  { href: "/knowledge/", label: "База знаний", icon: BookOpen },
  { href: "/reports/", label: "Отчёты", icon: FileText },
  { href: "/settings/", label: "Настройки", icon: Settings },
];

type Me = { email: string; csrf_token: string };

function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<Me>("/auth/login", { body: { email, password } });
      onDone(r);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid min-h-screen place-items-center p-4">
      <motion.form initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} onSubmit={submit} className="glass w-full max-w-sm space-y-4 rounded-2xl p-7">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <div className="text-xl font-bold tracking-wide text-gradient">NEXUS AI</div>
            <div className="text-xs text-slate-500">Закрытая система управления бизнесом</div>
          </div>
        </div>
        <Input type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input type="password" autoComplete="current-password" placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <ErrorBox error={error} />
        <Button type="submit" variant="primary" busy={busy} className="w-full">Войти</Button>
      </motion.form>
    </div>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#0d0f16" stroke="url(#lg)" strokeWidth="1.5" />
      <path d="M12 28V12l16 16V12" fill="none" stroke="url(#lg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.2" fill="#c4b5fd" />
      <circle cx="28" cy="28" r="2.2" fill="#93c5fd" />
    </svg>
  );
}

function EmergencyButton({ active, onChange }: { active: boolean; onChange: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      await api("/emergency-stop", { body: { active: !active } });
      onChange();
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  if (active)
    return (
      <Button variant="ok" size="sm" busy={busy} onClick={toggle} title="Снять экстренную остановку">
        <ShieldCheck className="h-4 w-4" /> Снять остановку
      </Button>
    );
  return confirm ? (
    <div className="flex items-center gap-1">
      <Button variant="danger" size="sm" busy={busy} onClick={toggle}>Да, остановить всё</Button>
      <Button size="sm" onClick={() => setConfirm(false)}>Отмена</Button>
    </div>
  ) : (
    <button
      onClick={() => setConfirm(true)}
      className="inline-flex items-center gap-2 rounded-xl bg-red-600/90 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_0_18px_-4px_rgba(239,68,68,0.8)] transition hover:bg-red-500"
    >
      <Octagon className="h-4 w-4" /> <span className="hidden sm:inline">Экстренная остановка</span><span className="sm:hidden">Стоп</span>
    </button>
  );
}

function Notifications({ count, onRead }: { count: number; onRead: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const toggle = async () => {
    if (!open) setItems(await api("/notifications"));
    setOpen(!open);
  };
  const readAll = async () => {
    await api("/notifications/read-all", { body: {} });
    setItems(items.map((i) => ({ ...i, read: true })));
    onRead();
  };
  return (
    <div className="relative">
      <button onClick={toggle} className="relative rounded-xl p-2 text-slate-300 hover:bg-white/10" aria-label="Уведомления">
        <Bell className="h-5 w-5" />
        {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-violet px-1 text-[10px] font-bold text-white">{count}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass absolute right-0 z-40 mt-2 max-h-[70vh] w-80 overflow-y-auto rounded-2xl p-2">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-sm font-semibold">Уведомления</span>
              <button className="text-xs text-violet-300 hover:underline" onClick={readAll}>Прочитать все</button>
            </div>
            {items.length === 0 && <div className="p-3 text-sm text-slate-500">Пока пусто</div>}
            {items.map((n) => (
              <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={cx("block rounded-xl px-3 py-2 hover:bg-white/5", !n.read && "bg-violet/5")}>
                <div className={cx("text-sm", n.level === "error" ? "text-red-300" : n.level === "warning" ? "text-amber-300" : "text-slate-100")}>{n.title}</div>
                {n.body && <div className="line-clamp-2 text-xs text-slate-400">{n.body}</div>}
                <div className="mt-0.5 text-[10px] text-slate-500">{fmtDate(n.created_at)}</div>
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [status, setStatus] = useState<any>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const path = usePathname();

  const loadStatus = useCallback(async () => {
    try {
      const d = await api("/dashboard");
      setStatus(d);
    } catch {}
  }, []);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => {
        setCsrf(m.csrf_token);
        setMe(m);
      })
      .catch(() => setMe(null));
    const out = () => setMe(null);
    window.addEventListener("nexus:logout", out);
    return () => window.removeEventListener("nexus:logout", out);
  }, []);

  useEffect(() => {
    if (!me) return;
    loadStatus();
    const t = setInterval(loadStatus, 20000);
    return () => clearInterval(t);
  }, [me, loadStatus, path]);

  useEffect(() => {
    setMobileNav(false);
  }, [path]);

  if (me === undefined) return <div className="grid min-h-screen place-items-center text-slate-500">NEXUS AI…</div>;
  if (me === null)
    return (
      <Login
        onDone={(m) => {
          setCsrf(m.csrf_token);
          setMe(m);
        }}
      />
    );

  const budget = status?.budget;
  const active = (h: string) => (h === "/" ? path === "/" : path?.startsWith(h.replace(/\/$/, "")));

  const nav = (
    <nav className="space-y-0.5">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cx(
            "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
            active(href) ? "bg-gradient-to-r from-violet/25 to-electric/10 text-white ring-1 ring-violet/40" : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
          )}
        >
          <Icon className={cx("h-4 w-4 shrink-0", active(href) ? "text-violet-300" : "text-slate-500 group-hover:text-slate-300")} />
          {label}
          {href === "/clients/" && status?.approvals_pending > 0 && <span className="ml-auto rounded-full bg-violet px-1.5 text-[10px] font-bold text-white">{status.approvals_pending}</span>}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line/70 bg-graphite/60 p-4 backdrop-blur lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 px-1">
          <Logo />
          <div>
            <div className="font-bold tracking-wider text-gradient">NEXUS AI</div>
            <div className="text-[11px] text-slate-500">Командный центр</div>
          </div>
        </Link>
        <div className="flex-1 overflow-y-auto pr-1">{nav}</div>
        <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Activity className={cx("h-3.5 w-3.5", status?.ai?.anthropic_configured ? "text-ok" : "text-warn")} />
            {status?.ai?.anthropic_configured ? "ИИ подключён" : "ИИ не подключён"}
          </div>
          <div className="truncate">{me.email}</div>
          <button
            className="flex items-center gap-1.5 hover:text-slate-300"
            onClick={async () => {
              await api("/auth/logout", { body: {} }).catch(() => {});
              setMe(null);
            }}
          >
            <LogOut className="h-3.5 w-3.5" /> Выйти
          </button>
        </div>
      </aside>

      <AnimatePresence>
        {mobileNav && (
          <motion.div className="fixed inset-0 z-50 bg-black/70 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)}>
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} className="h-full w-72 overflow-y-auto bg-graphite p-4" onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2"><Logo size={30} /><span className="font-bold text-gradient">NEXUS AI</span></div>
                <button onClick={() => setMobileNav(false)} aria-label="Закрыть меню"><X className="h-5 w-5" /></button>
              </div>
              {nav}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line/60 bg-ink/70 px-4 py-2.5 backdrop-blur-md sm:px-6">
          <button className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden" onClick={() => setMobileNav(true)} aria-label="Меню">
            <Menu className="h-5 w-5" />
          </button>
          {budget && (
            <Link href="/finance/" className="hidden items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-white/10 sm:flex" title="Расходы на ИИ сегодня / лимит">
              <Wallet className="h-3.5 w-3.5 text-violet-300" />
              ИИ сегодня: <b className="tabular-nums text-white">{fmtUsd(budget.today_usd)}</b> / {fmtUsd(budget.daily_limit_usd)}
              {budget.budget_paused && <span className="text-amber-300">• пауза</span>}
            </Link>
          )}
          {status?.approvals_pending > 0 && (
            <Link href="/clients/?tab=approvals" className="flex items-center gap-1.5 rounded-xl bg-violet/15 px-3 py-1.5 text-xs text-violet-200 ring-1 ring-violet/40">
              <CheckSquare className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Ждут подтверждения:</span> {status.approvals_pending}
            </Link>
          )}
          <div className="ml-auto flex items-center gap-2">
            <EmergencyButton active={!!budget?.emergency_stop} onChange={loadStatus} />
            <Notifications count={status?.notifications_unread || 0} onRead={loadStatus} />
          </div>
        </header>
        {budget?.emergency_stop && (
          <div className="border-b border-red-500/40 bg-red-600/15 px-6 py-2 text-sm text-red-200">
            Экстренная остановка включена: фоновые миссии остановлены, внешние действия заблокированы.
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Suspense fallback={null}>
            <motion.div key={path} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              {children}
            </motion.div>
          </Suspense>
        </main>
      </div>
    </div>
  );
}

