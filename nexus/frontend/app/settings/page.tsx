"use client";
import { Archive, Bell, Bot, Cable, Gauge as GaugeIcon, HardDrive, KeyRound, MonitorCog, Radar, Save, Settings, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { getGfxMode, setGfxMode } from "@/components/three/gfx";
import { Badge, Button, ErrorBox, Field, Input, Notice, PageHeader, Segmented, Select, Spinner, Switch, Textarea, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const SECTIONS = [
  { id: "autonomy", l: "Автономная работа", icon: Radar },
  { id: "budget", l: "Budget Guardian", icon: GaugeIcon },
  { id: "models", l: "ИИ-модели", icon: Bot },
  { id: "reports", l: "Отчёты и уведомления", icon: Bell },
  { id: "integrations", l: "Подключения", icon: Cable },
  { id: "backups", l: "Резервные копии", icon: Archive },
  { id: "ui", l: "Интерфейс", icon: MonitorCog },
  { id: "security", l: "Безопасность", icon: ShieldCheck },
];

export default function SettingsPage() {
  const { data, reload } = useApi<any>("/settings");
  const [s, setS] = useState<any>(null);
  const a = useAction();
  const [ok, setOk] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [pwOk, setPwOk] = useState(false);
  const pwa = useAction();
  const [gfx, setGfx] = useState<"auto" | "low" | "high">("auto");
  useEffect(() => { setGfx(getGfxMode()); }, []);
  useEffect(() => { if (data) setS({ ...data.settings, niches: data.settings.niches.join("\n"), cities: data.settings.cities.join("\n"), countries: data.settings.countries.join("\n") }); }, [data]);
  if (!data || !s) return <Spinner />;
  const set = (k: string, v: any) => { setS({ ...s, [k]: v }); setOk(false); };
  const save = () => a.run(async () => {
    const lines = (x: string) => x.split("\n").map((t) => t.trim()).filter(Boolean);
    const { emergency_stop, budget_paused, ...rest } = s;
    await api("/settings", { method: "PATCH", body: { ...rest, niches: lines(s.niches), cities: lines(s.cities), countries: lines(s.countries),
      research_interval_hours: Number(s.research_interval_hours), daily_budget_usd: Number(s.daily_budget_usd), monthly_budget_usd: Number(s.monthly_budget_usd),
      default_mission_budget_usd: Number(s.default_mission_budget_usd), budget_alert_ratio: Number(s.budget_alert_ratio), weekly_report_day: Number(s.weekly_report_day) } });
    setOk(true);
    reload();
  });

  return (
    <>
      <PageHeader code="NX/14 · System Config" title="Настройки" accent="slate" icon={<Settings className="h-5 w-5" />}
        subtitle="Автономная работа, бюджет, модели, уведомления, подключения, интерфейс."
        actions={<Button variant="primary" busy={a.busy} onClick={save}><Save className="h-4 w-4" /> Сохранить</Button>} />
      <ErrorBox error={a.error} />
      {ok && <Notice tone="ok" className="mb-4">Настройки сохранены</Notice>}

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="hidden h-fit space-y-1 lg:sticky lg:top-24 lg:block">
          {SECTIONS.map(({ id, l, icon: I }) => (
            <a key={id} href={`#${id}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-mute transition hover:bg-white/[0.04] hover:text-white">
              <I className="h-4 w-4" />{l}
            </a>
          ))}
        </nav>

        <div className="min-w-0 space-y-5">
          <Block id="autonomy" icon={Radar} title="Автономная работа" color="#36dfff">
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
                <Switch on={!!s.autonomy_enabled} onChange={(v) => set("autonomy_enabled", v)} />
                <div className="text-sm text-slate-200">Команда сама исследует рынок и ищет клиентов по расписанию<div className="text-xs text-dim">Внешние действия всё равно ждут вашего подтверждения</div></div>
              </div>
              <Field label="Частота исследований, часов" hint="Не чаще одного цикла за период; пока предыдущие автономные миссии не завершены — новые не создаются"><Input type="number" min="1" value={s.research_interval_hours} onChange={(e) => set("research_interval_hours", e.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Ниши (по строке)"><Textarea value={s.niches} onChange={(e) => set("niches", e.target.value)} /></Field>
                <Field label="Города"><Textarea value={s.cities} onChange={(e) => set("cities", e.target.value)} /></Field>
                <Field label="Страны"><Textarea value={s.countries} onChange={(e) => set("countries", e.target.value)} /></Field>
              </div>
              <Field label="Ваши услуги и цены (агенты учитывают в предложениях)"><Textarea value={s.services} onChange={(e) => set("services", e.target.value)} /></Field>
              <Field label="Ваше имя (подпись в сообщениях)"><Input value={s.owner_name} onChange={(e) => set("owner_name", e.target.value)} /></Field>
            </div>
          </Block>

          <Block id="budget" icon={GaugeIcon} title="Budget Guardian" color="#ffb547">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Дневной лимит, $"><Input type="number" step="0.1" value={s.daily_budget_usd} onChange={(e) => set("daily_budget_usd", e.target.value)} /></Field>
              <Field label="Месячный лимит, $"><Input type="number" step="1" value={s.monthly_budget_usd} onChange={(e) => set("monthly_budget_usd", e.target.value)} /></Field>
              <Field label="Бюджет миссии по умолчанию, $"><Input type="number" step="0.1" value={s.default_mission_budget_usd} onChange={(e) => set("default_mission_budget_usd", e.target.value)} /></Field>
              <Field label="Предупреждать при, доля" hint="0.8 = при 80% лимита"><Input type="number" step="0.05" min="0" max="1" value={s.budget_alert_ratio} onChange={(e) => set("budget_alert_ratio", e.target.value)} /></Field>
            </div>
            <p className="mt-3 text-xs text-dim">При исчерпании лимита фоновые миссии приостанавливаются автоматически; лимиты каждого агента — в «Комнате агентов».</p>
            {s.budget_paused && <Notice tone="warn" className="mt-3">Сейчас фоновая работа на паузе из-за бюджета.</Notice>}
          </Block>

          <Block id="models" icon={Bot} title="ИИ-модели" color="#8957ff">
            <div className="space-y-3">
              <Field label="Провайдер"><Select value={s.provider} onChange={(e) => set("provider", e.target.value)}><option value="anthropic">Claude (Anthropic API)</option><option value="ollama">Ollama (локально, без интернета и инструментов)</option></Select></Field>
              <div className="grid gap-3 md:grid-cols-3">
                {(["economy", "standard", "power"] as const).map((t, i) => (
                  <div key={t} className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
                    <div className="mb-2 flex items-center gap-1">{[0, 1, 2].map((n) => <span key={n} className="h-1.5 w-4 rounded-full" style={{ background: n <= i ? "#8957ff" : "rgba(255,255,255,0.08)" }} />)}</div>
                    <Field label={{ economy: "Экономичная (простые задачи)", standard: "Стандартная", power: "Мощная (сложный анализ)" }[t]}>
                      <Input className="mono text-xs" value={s.model_tiers[t]} onChange={(e) => set("model_tiers", { ...s.model_tiers, [t]: e.target.value })} />
                    </Field>
                  </div>
                ))}
              </div>
              <Field label="Модель Ollama"><Input value={s.ollama_model} onChange={(e) => set("ollama_model", e.target.value)} /></Field>
            </div>
          </Block>

          <Block id="reports" icon={Bell} title="Отчёты и уведомления" color="#3478ff">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Время ежедневного отчёта"><Input type="time" value={s.daily_report_time} onChange={(e) => set("daily_report_time", e.target.value)} /></Field>
              <Field label="Часовой пояс"><Input value={s.timezone} onChange={(e) => set("timezone", e.target.value)} /></Field>
              <Field label="День еженедельного отчёта"><Select value={s.weekly_report_day} onChange={(e) => set("weekly_report_day", e.target.value)}>{DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}</Select></Field>
              <div className="flex items-center gap-3 self-end pb-2 text-sm text-slate-200"><Switch on={!!s.notify_telegram} onChange={(v) => set("notify_telegram", v)} /> Дублировать в Telegram</div>
            </div>
          </Block>

          <Block id="integrations" icon={Cable} title="Подключения" color="#2ee6a6" hint="Ключи хранятся только в файле .env на вашем компьютере (папка NEXUS-AI-data) — в интерфейсе их не видно">
            <ul className="grid gap-2 md:grid-cols-2">
              {data.integrations.map((i: any) => (
                <li key={i.key} className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
                  <div className="min-w-0"><div className="flex items-center gap-2 text-sm text-slate-100"><span className={cx("h-2 w-2 rounded-full", i.configured ? "bg-ok shadow-[0_0_8px_#2ee6a6]" : "bg-[#3a4058]")} />{i.name}</div><div className="mt-0.5 text-xs text-dim">{i.need}</div></div>
                  <Badge tone={i.configured ? "ok" : "warn"}>{i.configured ? "подключено" : "нет"}</Badge>
                </li>
              ))}
            </ul>
          </Block>

          <Backups />

          <Block id="ui" icon={MonitorCog} title="Интерфейс · качество графики" color="#36dfff" hint="Хранится в этом браузере. «Авто» снижает нагрузку на слабых устройствах и телефонах">
            <Segmented value={gfx} onChange={(v) => { setGfxMode(v); setGfx(v); location.reload(); }}
              items={[{ key: "auto", label: "Авто" }, { key: "low", label: "Экономно (меньше 3D и эффектов)" }, { key: "high", label: "Максимум" }]} />
            <p className="mt-2 text-xs text-dim">Если в системе включено «уменьшение движения», анимации и вращение 3D отключаются автоматически.</p>
          </Block>

          <Block id="security" icon={ShieldCheck} title="Безопасность" color="#ff5c7a">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Текущий пароль"><Input type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => { setPw({ ...pw, current_password: e.target.value }); setPwOk(false); }} /></Field>
              <Field label="Новый пароль" hint="Не короче 10 символов, буквы и цифры. Остальные сессии будут завершены."><Input type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => { setPw({ ...pw, new_password: e.target.value }); setPwOk(false); }} /></Field>
            </div>
            <ErrorBox error={pwa.error} />
            {pwOk && <Notice tone="ok" className="mt-3">Пароль изменён</Notice>}
            <Button className="mt-3" busy={pwa.busy} onClick={() => pwa.run(async () => { await api("/auth/password", { body: pw }); setPw({ current_password: "", new_password: "" }); setPwOk(true); })}><KeyRound className="h-4 w-4" /> Сменить пароль</Button>
          </Block>
        </div>
      </div>
    </>
  );
}

function Backups() {
  const { data, reload } = useApi<any>("/backups", 30000);
  const a = useAction();
  const [made, setMade] = useState<string | null>(null);
  return (
    <Block id="backups" icon={Archive} title="Резервные копии" color="#e9c46a"
      hint="Копия базы и опубликованных сайтов. Автоматически — раз в день, перед обновлением и перед восстановлением">
      {!data ? <Spinner /> : !data.available ? (
        <Notice tone="slate">Встроенные копии работают для локальной базы SQLite. Сейчас используется другая база — её копии делает сервис backup в docker-compose.</Notice>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]"><div className="label-hud mb-1 flex items-center gap-1.5 !text-[9.5px]"><HardDrive className="h-3 w-3" />База данных</div><div className="mono break-all text-xs text-slate-200">{data.database}</div></div>
            <div className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]"><div className="label-hud mb-1 flex items-center gap-1.5 !text-[9.5px]"><Archive className="h-3 w-3" />Папка копий · хранение {data.keep_days} дн.</div><div className="mono break-all text-xs text-slate-200">{data.dir}</div></div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="cyan" busy={a.busy} onClick={() => a.run(async () => { const r = await api("/backups", { body: {} }); setMade(r.file); reload(); })}><Archive className="h-4 w-4" /> Сделать копию сейчас</Button>
            {made && <span className="text-sm text-ok">Готово: {made}</span>}
          </div>
          <ErrorBox error={a.error} />
          <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto pr-1">
            {data.items.length === 0 ? <li className="text-sm text-dim">Копий пока нет — первая появится автоматически в течение минуты после запуска.</li> : data.items.map((b: any) => (
              <li key={b.name} className="flex items-center justify-between gap-3 rounded-lg bg-black/25 px-3 py-2 text-xs ring-1 ring-white/[0.04]">
                <span className="mono truncate text-slate-200">{b.name}</span>
                <span className="mono shrink-0 text-dim">{fmtDate(b.created_at)} · {(b.size / 1024 / 1024).toFixed(2)} МБ</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-dim">Восстановление: закройте NEXUS и выполните в папке nexus команду <span className="mono text-slate-300">python nexus.py restore ИМЯ_ФАЙЛА.zip</span> (текущее состояние сначала сохранится отдельной копией). Для надёжности иногда копируйте папку копий на флешку или в облако.</p>
        </>
      )}
    </Block>
  );
}

function Block({ id, icon: I, title, color, hint, children }: { id: string; icon: any; title: string; color: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-24 rounded-[22px] p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${color}18`, boxShadow: `inset 0 0 0 1px ${color}50` }}><I className="h-4 w-4" style={{ color }} /></span>
        <div><h2 className="font-display text-base font-semibold text-white">{title}</h2>{hint && <p className="text-xs text-dim">{hint}</p>}</div>
      </div>
      {children}
    </section>
  );
}
