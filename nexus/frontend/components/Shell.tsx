"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell, Bot, Brain, BookOpen, Briefcase, CheckSquare, ChevronsLeft, ChevronsRight, Cpu, FileText, Globe, LayoutDashboard, LogOut,
  Menu, Octagon, Settings, ShieldCheck, Target, Users, Wallet, Workflow, X, Lightbulb, Rocket, Radio, Activity,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { api, fmtDate, fmtUsd, setCsrf } from "@/lib/api";
import { DEVICE } from "@/lib/device";
import { DeviceGate } from "./DeviceGate";
import { Button, ErrorBox, Input, cx } from "./ui";

const CoreScene = dynamic(() => import("./three/CoreScene"), { ssr: false });

type NavItem = { href: string; label: string; icon: typeof Bot; code: string };
export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Командование",
    items: [
      { href: "/", label: "Главная панель", icon: LayoutDashboard, code: "00" },
      { href: "/core/", label: "Главный ИИ", icon: Brain, code: "01" },
      { href: "/agents/", label: "Комната агентов", icon: Bot, code: "02" },
      { href: "/missions/", label: "Автономные миссии", icon: Rocket, code: "03" },
    ],
  },
  {
    title: "Рост бизнеса",
    items: [
      { href: "/opportunities/", label: "Бизнес-возможности", icon: Lightbulb, code: "04" },
      { href: "/clients/", label: "Поиск клиентов", icon: Target, code: "05" },
      { href: "/crm/", label: "CRM", icon: Users, code: "06" },
      { href: "/market/", label: "Аналитика рынка", icon: Globe, code: "07" },
      { href: "/council/", label: "Бизнес-совет", icon: Briefcase, code: "08" },
      { href: "/sites/", label: "Создание сайтов", icon: Cpu, code: "09" },
    ],
  },
  {
    title: "Система",
    items: [
      { href: "/finance/", label: "Финансы", icon: Wallet, code: "10" },
      { href: "/automation/", label: "Автоматизация", icon: Workflow, code: "11" },
      { href: "/knowledge/", label: "База знаний", icon: BookOpen, code: "12" },
      { href: "/reports/", label: "Отчёты", icon: FileText, code: "13" },
      { href: "/settings/", label: "Настройки", icon: Settings, code: "14" },
    ],
  },
];
export const NAV = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_TABS = [
  { href: "/", label: "Центр", icon: LayoutDashboard },
  { href: "/core/", label: "ИИ", icon: Brain },
  { href: "/agents/", label: "Агенты", icon: Bot },
  { href: "/crm/", label: "CRM", icon: Users },
];

type Me = { email: string; csrf_token: string };

/* ─────────────── Вход ─────────────── */

function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [setup, setSetup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (DEVICE) api("/device/status").then((s) => setSetup(!!s.setup_needed)).catch(() => {});
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (setup) {
        if (password !== password2) throw new Error("Пароли не совпадают");
        onDone(await api<Me>("/device/setup", { body: { email, password } }));
        return;
      }
      onDone(await api<Me>("/auth/login", { body: { email, password } }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-4">
      <CoreScene state="ready" compact interactive={false} className="pointer-events-none absolute left-1/2 top-1/2 h-[min(120vw,820px)] w-[min(120vw,820px)] -translate-x-1/2 -translate-y-1/2 opacity-70" />
      <motion.form
        initial={{ opacity: 0, y: 20, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={submit} className="panel hud-corners relative w-full max-w-sm space-y-4 rounded-[24px] p-7"
      >
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <div>
            <div className="font-display text-2xl font-bold tracking-wide text-gradient">NEXUS AI</div>
            <div className="label-hud">Personal Command Center</div>
          </div>
        </div>
        {setup ? (
          <p className="text-sm text-mute">Первый запуск на этом устройстве. Придумайте логин и пароль — они хранятся только здесь. Пароль: не короче 10 символов, буквы и цифры.</p>
        ) : (
          <p className="text-sm text-mute">Закрытая система управления бизнесом. Вход только для владельца.</p>
        )}
        <Input type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input type="password" autoComplete={setup ? "new-password" : "current-password"} placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {setup && <Input type="password" autoComplete="new-password" placeholder="Повторите пароль" value={password2} onChange={(e) => setPassword2(e.target.value)} required />}
        <ErrorBox error={error} />
        <Button type="submit" variant="primary" size="lg" busy={busy} className="w-full">{setup ? "Создать вход и начать" : "Войти в систему"}</Button>
      </motion.form>
    </div>
  );
}

/* ─────────────── Эмблема ─────────────── */

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="nxg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8957ff" /><stop offset="0.55" stopColor="#3478ff" /><stop offset="1" stopColor="#36dfff" /></linearGradient>
        <radialGradient id="nxc"><stop offset="0" stopColor="#ffffff" /><stop offset="0.35" stopColor="#7cf0ff" /><stop offset="1" stopColor="#8957ff" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="#070911" stroke="url(#nxg)" strokeWidth="1.2" />
      <g className="origin-center motion-safe:animate-[spin_16s_linear_infinite]" style={{ transformOrigin: "24px 24px" }}>
        <ellipse cx="24" cy="24" rx="18" ry="7" fill="none" stroke="#36dfff" strokeOpacity="0.55" strokeWidth="0.9" transform="rotate(-30 24 24)" />
        <ellipse cx="24" cy="24" rx="18" ry="7" fill="none" stroke="#8957ff" strokeOpacity="0.6" strokeWidth="0.9" transform="rotate(35 24 24)" />
      </g>
      <circle cx="24" cy="24" r="8.5" fill="url(#nxc)" />
      <path d="M19.5 28.5v-9l9 9v-9" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ─────────────── Экстренная остановка ─────────────── */

function EmergencyButton({ active, onChange, compact }: { active: boolean; onChange: () => void; compact?: boolean }) {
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
        <ShieldCheck className="h-4 w-4" /> <span className={cx(compact && "hidden sm:inline")}>Снять остановку</span>
      </Button>
    );
  return (
    <div className="relative">
      <button
        onClick={() => setConfirm(true)}
        className="group relative inline-flex min-h-9 items-center gap-2 overflow-hidden rounded-xl bg-[linear-gradient(120deg,#d1123f,#ff3d64)] px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-white shadow-[0_0_0_1px_rgba(255,92,122,0.6),0_0_26px_-4px_rgba(255,61,100,0.85)] transition hover:brightness-110"
      >
        <span className="absolute inset-0 bg-[repeating-linear-gradient(-45deg,transparent_0_8px,rgba(0,0,0,0.12)_8px_16px)]" />
        <Octagon className="relative h-4 w-4" />
        <span className="relative hidden sm:inline">Экстренная остановка</span><span className="relative sm:hidden">Стоп</span>
      </button>
      <AnimatePresence>
        {confirm && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}
            className="panel absolute right-0 z-50 mt-2 w-72 rounded-2xl p-4 text-sm">
            <div className="mb-1 font-semibold text-white">Остановить всё?</div>
            <p className="mb-3 text-xs leading-relaxed text-mute">Фоновые миссии встанут на паузу, очередь задач будет отменена, внешние действия — заблокированы до снятия остановки.</p>
            <div className="flex gap-2">
              <Button variant="danger" size="sm" busy={busy} onClick={toggle}>Да, остановить всё</Button>
              <Button size="sm" onClick={() => setConfirm(false)}>Отмена</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────── Уведомления ─────────────── */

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
      <button onClick={toggle} className="relative grid h-9 w-9 place-items-center rounded-xl text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-cyan/40" aria-label="Уведомления">
        <Bell className="h-[18px] w-[18px]" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[linear-gradient(135deg,#8957ff,#3478ff)] px-1 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(137,87,255,0.9)]">{count > 99 ? "99+" : count}</span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
              className="panel fixed inset-x-3 top-16 z-50 max-h-[70vh] overflow-y-auto rounded-2xl p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
              <div className="flex items-center justify-between px-3 py-2">
                <span className="label-hud !text-slate-200">Уведомления</span>
                <button className="text-xs text-cyan hover:underline" onClick={readAll}>Прочитать все</button>
              </div>
              {items.length === 0 && <div className="p-3 text-sm text-mute">Пока пусто</div>}
              {items.map((n) => (
                <Link key={n.id} href={n.link || "#"} onClick={() => setOpen(false)} className={cx("relative block rounded-xl px-3 py-2.5 transition hover:bg-white/5", !n.read && "bg-violet/[0.07]")}>
                  {!n.read && <span className="absolute left-0 top-3 h-6 w-[2px] rounded bg-cyan shadow-[0_0_8px_#36dfff]" />}
                  <div className={cx("text-sm", n.level === "error" ? "text-[#ffb3c1]" : n.level === "warning" ? "text-[#ffd79c]" : "text-slate-100")}>{n.title}</div>
                  {n.body && <div className="mt-0.5 line-clamp-2 text-xs text-mute">{n.body}</div>}
                  <div className="mono mt-1 text-[10px] text-dim">{fmtDate(n.created_at)}</div>
                </Link>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─────────────── Каркас приложения ─────────────── */

export default function Shell({ children }: { children: ReactNode }) {
  return <DeviceGate logo={<Logo size={56} />}><ShellInner>{children}</ShellInner></DeviceGate>;
}

/** Версия для iPad: показать, что движок занят фоновой задачей (запросы подождут её окончания). */
function useEngineBusy() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!DEVICE) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      clearTimeout(t);
      if (d.on) t = setTimeout(() => setBusy(true), 1500);
      else setBusy(false);
    };
    window.addEventListener("nexus:busy", on);
    return () => { window.removeEventListener("nexus:busy", on); clearTimeout(t); };
  }, []);
  return busy;
}

function ShellInner({ children }: { children: ReactNode }) {
  const engineBusy = useEngineBusy();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [status, setStatus] = useState<any>(null);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const path = usePathname();
  const reduce = useReducedMotion();

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await api("/dashboard"));
    } catch {}
  }, []);

  useEffect(() => {
    setCollapsed(localStorage.getItem("nexus:sidebar") === "collapsed");
    api<Me>("/auth/me")
      .then((m) => { setCsrf(m.csrf_token); setMe(m); })
      .catch(() => setMe(null));
    const out = () => setMe(null);
    window.addEventListener("nexus:logout", out);
    window.addEventListener("nexus:status", loadStatus);
    return () => { window.removeEventListener("nexus:logout", out); window.removeEventListener("nexus:status", loadStatus); };
  }, [loadStatus]);

  useEffect(() => {
    if (!me) return;
    loadStatus();
    const t = setInterval(loadStatus, 20000);
    return () => clearInterval(t);
  }, [me, loadStatus, path]);

  useEffect(() => { setDrawer(false); }, [path]);

  if (me === undefined)
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex flex-col items-center gap-4"><Logo size={56} /><div className="label-hud animate-pulse">NEXUS AI · инициализация</div></div>
      </div>
    );
  if (me === null) return <Login onDone={(m) => { setCsrf(m.csrf_token); setMe(m); }} />;

  const budget = status?.budget;
  const active = (h: string) => (h === "/" ? path === "/" : !!path?.startsWith(h.replace(/\/$/, "")));
  const current = NAV.find((n) => active(n.href));
  const approvals = status?.approvals_pending || 0;
  const aiReady = !!status?.ai?.ready;
  const sys = budget?.emergency_stop ? { t: "Экстренная остановка", c: "#ff5c7a" } : budget?.budget_paused ? { t: "Пауза: бюджет", c: "#ffb547" } : !status ? { t: "Подключение…", c: "#5d6584" } : !aiReady ? { t: "ИИ не подключён", c: "#ffb547" } : { t: "Системы в норме", c: "#2ee6a6" };
  const toggleCollapse = () => { const v = !collapsed; setCollapsed(v); localStorage.setItem("nexus:sidebar", v ? "collapsed" : "open"); };
  const logout = async () => { await api("/auth/logout", { body: {} }).catch(() => {}); setMe(null); };

  const nav = (mini: boolean, id: string) => (
    <nav className="space-y-5">
      {NAV_GROUPS.map((g) => (
        <div key={g.title}>
          {!mini && <div className="label-hud mb-2 px-3 !text-[9.5px] !text-dim">{g.title}</div>}
          {mini && <div className="mx-auto mb-2 h-px w-6 bg-white/10" />}
          <div className="space-y-0.5">
            {g.items.map(({ href, label, icon: Icon, code }) => {
              const on = active(href);
              const badge = href === "/clients/" && approvals > 0 ? approvals : 0;
              return (
                <Link key={href} href={href} title={mini ? label : undefined}
                  className={cx("group relative flex items-center gap-3 rounded-xl py-2 text-[13.5px] transition-colors", mini ? "justify-center px-0" : "px-3", on ? "text-white" : "text-mute hover:text-slate-100")}>
                  {on && (
                    <motion.span layoutId={`nav-active-${id}`} transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[linear-gradient(100deg,rgba(137,87,255,0.28),rgba(52,120,255,0.12)_60%,transparent)] shadow-[inset_0_0_0_1px_rgba(137,87,255,0.35)]">
                      <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-cyan shadow-[0_0_12px_#36dfff,0_0_2px_#fff]" />
                    </motion.span>
                  )}
                  <span className={cx("relative grid h-7 w-7 shrink-0 place-items-center rounded-lg transition", on ? "text-cyan drop-shadow-[0_0_6px_rgba(54,223,255,0.8)]" : "text-dim group-hover:text-slate-200 group-hover:bg-white/5")}>
                    <Icon className="h-[17px] w-[17px]" strokeWidth={1.7} />
                  </span>
                  {!mini && <span className="relative flex-1 truncate">{label}</span>}
                  {!mini && <span className={cx("mono relative text-[10px] transition", on ? "text-cyan/80" : "text-white/15 group-hover:text-white/30")}>{code}</span>}
                  {badge > 0 && (
                    <span className={cx("relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-violet px-1 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(137,87,255,0.9)]", mini && "absolute right-1 top-0.5")}>{badge}</span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const statusBlock = (mini: boolean) => (
    <div className={cx("space-y-2 border-t border-white/[0.06] pt-4", mini && "flex flex-col items-center")}>
      <div className={cx("flex items-center gap-2 rounded-xl bg-white/[0.03] p-2 ring-1 ring-white/[0.06]", mini && "justify-center")} title={aiReady ? "ИИ подключён" : DEVICE ? "ИИ не подключён: добавьте ключ в Настройки → Ключи" : "ИИ не подключён: задайте ключ в .env"}>
        <span className="pulse-dot h-2 w-2 shrink-0 rounded-full" style={{ background: aiReady ? "#2ee6a6" : "#ffb547", color: aiReady ? "#2ee6a6" : "#ffb547" }} />
        {!mini && <div className="min-w-0 text-xs"><div className="text-slate-200">{aiReady ? "ИИ подключён" : "ИИ не подключён"}</div><div className="mono truncate text-[10px] text-dim">{status?.ai?.core_model || "—"}</div></div>}
      </div>
      {!mini && <div className="truncate px-1 text-xs text-dim">{me.email}</div>}
      <button className="flex items-center gap-1.5 px-1 text-xs text-mute transition hover:text-white" onClick={logout} title="Выйти">
        <LogOut className="h-3.5 w-3.5" /> {!mini && "Выйти"}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Боковая панель (компьютер) */}
      <motion.aside
        animate={{ width: collapsed ? 84 : 272 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-white/[0.06] bg-[linear-gradient(180deg,rgba(11,13,22,0.88),rgba(5,6,10,0.92))] p-4 backdrop-blur-xl lg:flex"
      >
        <div className={cx("mb-7 flex items-center", collapsed ? "justify-center" : "justify-between")}>
          <Link href="/" className="flex items-center gap-3 px-1">
            <Logo size={38} />
            {!collapsed && (
              <div>
                <div className="font-display text-[17px] font-bold tracking-[0.08em] text-gradient">NEXUS AI</div>
                <div className="label-hud !text-[9px]">Command Center</div>
              </div>
            )}
          </Link>
        </div>
        <div className="-mx-1 flex-1 overflow-y-auto overflow-x-hidden px-1">{nav(collapsed, "desk")}</div>
        {statusBlock(collapsed)}
        <button onClick={toggleCollapse} className="absolute -right-3 top-20 grid h-6 w-6 place-items-center rounded-full bg-panel text-mute ring-1 ring-white/15 transition hover:text-cyan hover:ring-cyan/50" aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}>
          {collapsed ? <ChevronsRight className="h-3.5 w-3.5" /> : <ChevronsLeft className="h-3.5 w-3.5" />}
        </button>
      </motion.aside>

      {/* Выдвижное меню (телефон/планшет) */}
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[55] bg-[#020308]/80 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)}>
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full w-[86vw] max-w-[320px] flex-col overflow-y-auto border-r border-white/10 bg-[linear-gradient(180deg,#0b0d16,#05060a)] p-4" onClick={(e) => e.stopPropagation()}>
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3"><Logo size={34} /><span className="font-display font-bold tracking-[0.08em] text-gradient">NEXUS AI</span></div>
                <button onClick={() => setDrawer(false)} className="grid h-9 w-9 place-items-center rounded-xl ring-1 ring-white/10" aria-label="Закрыть меню"><X className="h-5 w-5" /></button>
              </div>
              <div className="flex-1">{nav(false, "mob")}</div>
              <div className="mt-5">{statusBlock(false)}</div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Верхняя HUD-панель */}
        <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05060a]/70 backdrop-blur-xl">
          <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
            <button className="grid h-9 w-9 place-items-center rounded-xl text-slate-200 ring-1 ring-white/10 lg:hidden" onClick={() => setDrawer(true)} aria-label="Меню">
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="lg:hidden"><Logo size={30} /></Link>
            <div className="hidden min-w-0 items-center gap-2 md:flex">
              <span className="mono text-[11px] text-dim">NX/{current?.code || "--"}</span>
              <span className="truncate text-sm text-slate-200">{current?.label || "NEXUS AI"}</span>
            </div>
            <div className="hidden h-5 w-px bg-white/10 md:block" />
            <div className="flex min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none]">
              <span className="hidden items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-1 text-xs ring-1 sm:flex" style={{ color: sys.c, background: `${sys.c}14`, boxShadow: `inset 0 0 0 1px ${sys.c}40` }}>
                <span className="pulse-dot h-1.5 w-1.5 rounded-full" style={{ background: sys.c, color: sys.c }} />{sys.t}
              </span>
              {status?.agents && (
                <Link href="/agents/" className="hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10 transition hover:ring-cyan/40 xl:flex" title="Агенты в работе / включено">
                  <Bot className="h-3.5 w-3.5 text-cyan" /> {status.agents.working}/{status.agents.enabled} в работе
                </Link>
              )}
              {status?.missions && (
                <Link href="/missions/" className="hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10 transition hover:ring-cyan/40 2xl:flex">
                  <Rocket className="h-3.5 w-3.5 text-violet" /> миссий: {(status.missions.running || 0) + (status.missions.pending || 0)}
                </Link>
              )}
              {budget && (
                <Link href="/finance/" className="hidden items-center gap-2 whitespace-nowrap rounded-full bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 ring-1 ring-white/10 transition hover:ring-cyan/40 sm:flex" title="Расходы на ИИ сегодня / дневной лимит">
                  <Activity className="h-3.5 w-3.5 text-cyan" />
                  <b className="mono font-medium text-white">{fmtUsd(budget.today_usd)}</b><span className="text-dim">/ {fmtUsd(budget.daily_limit_usd)}</span>
                  <span className="relative h-1 w-10 overflow-hidden rounded-full bg-white/10"><span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet to-cyan" style={{ width: `${Math.min(100, (budget.today_usd / Math.max(0.0001, budget.daily_limit_usd)) * 100)}%` }} /></span>
                </Link>
              )}
              {engineBusy && (
                <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-cyan/10 px-2.5 py-1 text-xs text-[#a6f1ff] ring-1 ring-cyan/30" title="NEXUS выполняет фоновую задачу на этом устройстве. Остальные действия выполнятся сразу после неё.">
                  <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-cyan text-cyan" /> <span className="hidden sm:inline">Фоновая задача…</span>
                </span>
              )}
              {approvals > 0 && (
                <Link href="/clients/?tab=approvals" className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-violet/15 px-2.5 py-1 text-xs text-[#d9ccff] ring-1 ring-violet/45 shadow-[0_0_16px_-6px_rgba(137,87,255,0.9)]">
                  <CheckSquare className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Подтвердить:</span> {approvals}
                </Link>
              )}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <EmergencyButton active={!!budget?.emergency_stop} onChange={loadStatus} compact />
              <Notifications count={status?.notifications_unread || 0} onRead={loadStatus} />
            </div>
          </div>
          {budget?.emergency_stop && (
            <div className="flex items-center gap-2 border-t border-bad/40 bg-[linear-gradient(90deg,rgba(255,92,122,0.22),rgba(255,92,122,0.05))] px-4 py-2 text-sm text-[#ffd0d9] sm:px-6">
              <Radio className="h-4 w-4 animate-pulse" /> Экстренная остановка включена: фоновые миссии остановлены, внешние действия заблокированы.
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1480px] flex-1 px-3 pb-28 pt-5 sm:px-6 sm:pt-7 lg:pb-10">
          <Suspense fallback={null}>
            <motion.div
              key={path}
              initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none", transform: "none" } }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              {children}
            </motion.div>
          </Suspense>
          <RouteBar path={path} />
        </main>

        {/* Нижняя панель вкладок (телефон) */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#070911]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Быстрая навигация">
          <div className="grid grid-cols-5">
            {MOBILE_TABS.map(({ href, label, icon: Icon }) => {
              const on = active(href);
              return (
                <Link key={href} href={href} className={cx("relative flex flex-col items-center gap-1 py-2.5 text-[11px] transition", on ? "text-white" : "text-mute")}>
                  {on && <motion.span layoutId="mtab" className="absolute top-0 h-[2px] w-10 rounded-full bg-cyan shadow-[0_0_10px_#36dfff]" />}
                  <Icon className={cx("h-5 w-5", on && "text-cyan drop-shadow-[0_0_6px_rgba(54,223,255,0.8)]")} strokeWidth={1.7} />
                  {label}
                </Link>
              );
            })}
            <button onClick={() => setDrawer(true)} className="relative flex flex-col items-center gap-1 py-2.5 text-[11px] text-mute">
              <Menu className="h-5 w-5" strokeWidth={1.7} />
              Ещё
              {approvals > 0 && <span className="absolute right-[calc(50%-18px)] top-1.5 h-2 w-2 rounded-full bg-violet shadow-[0_0_8px_#8957ff]" />}
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

/** Тонкая светящаяся линия загрузки при смене раздела. */
function RouteBar({ path }: { path: string | null }) {
  const [k, setK] = useState(0);
  useEffect(() => { setK((x) => x + 1); }, [path]);
  return (
    <AnimatePresence>
      <motion.div key={k} className="route-bar pointer-events-none fixed left-0 top-0 z-[70] h-[2px]"
        initial={{ width: "0%", opacity: 1 }} animate={{ width: "100%", opacity: 0 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
    </AnimatePresence>
  );
}
