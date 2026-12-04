"use client";
import { KeyRound, Save, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Button, Card, ErrorBox, Field, Input, PageHeader, Select, Spinner, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];

export default function SettingsPage() {
  const { data, reload } = useApi<any>("/settings");
  const [s, setS] = useState<any>(null);
  const a = useAction();
  const [ok, setOk] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const pwa = useAction();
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
      <PageHeader title="Настройки" subtitle="Автономная работа, бюджет, модели, уведомления, подключения" icon={<Settings className="h-5 w-5" />}
        actions={<Button variant="primary" busy={a.busy} onClick={save}><Save className="h-4 w-4" /> Сохранить</Button>} />
      <ErrorBox error={a.error} />
      {ok && <div className="mb-3 rounded-xl bg-ok/10 p-2 text-sm text-emerald-300">Сохранено</div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Автономная работа">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.autonomy_enabled} onChange={(e) => set("autonomy_enabled", e.target.checked)} /> Команда сама исследует рынок и ищет клиентов по расписанию</label>
            <Field label="Частота исследований, часов" hint="Не чаще одного цикла за период; пока предыдущие автономные миссии не завершены — новые не создаются"><Input type="number" min="1" value={s.research_interval_hours} onChange={(e) => set("research_interval_hours", e.target.value)} /></Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Ниши (по строке)"><Textarea value={s.niches} onChange={(e) => set("niches", e.target.value)} /></Field>
              <Field label="Города"><Textarea value={s.cities} onChange={(e) => set("cities", e.target.value)} /></Field>
              <Field label="Страны"><Textarea value={s.countries} onChange={(e) => set("countries", e.target.value)} /></Field>
            </div>
            <Field label="Ваши услуги и цены (агенты учитывают в предложениях)"><Textarea value={s.services} onChange={(e) => set("services", e.target.value)} /></Field>
            <Field label="Ваше имя (подпись в сообщениях)"><Input value={s.owner_name} onChange={(e) => set("owner_name", e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Budget Guardian">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Дневной лимит, $"><Input type="number" step="0.1" value={s.daily_budget_usd} onChange={(e) => set("daily_budget_usd", e.target.value)} /></Field>
            <Field label="Месячный лимит, $"><Input type="number" step="1" value={s.monthly_budget_usd} onChange={(e) => set("monthly_budget_usd", e.target.value)} /></Field>
            <Field label="Бюджет миссии по умолчанию, $"><Input type="number" step="0.1" value={s.default_mission_budget_usd} onChange={(e) => set("default_mission_budget_usd", e.target.value)} /></Field>
            <Field label="Предупреждать при, доля" hint="0.8 = при 80% лимита"><Input type="number" step="0.05" min="0" max="1" value={s.budget_alert_ratio} onChange={(e) => set("budget_alert_ratio", e.target.value)} /></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">При исчерпании лимита фоновые миссии приостанавливаются автоматически; лимиты каждого агента — в «Комнате агентов».{s.budget_paused && <b className="text-amber-300"> Сейчас фоновая работа на паузе из-за бюджета.</b>}</p>
        </Card>
        <Card title="ИИ-модели">
          <div className="space-y-3">
            <Field label="Провайдер"><Select value={s.provider} onChange={(e) => set("provider", e.target.value)}><option value="anthropic">Claude (Anthropic API)</option><option value="ollama">Ollama (локально, без интернета и инструментов)</option></Select></Field>
            {(["economy", "standard", "power"] as const).map((t) => (
              <Field key={t} label={{ economy: "Экономичная модель (простые задачи)", standard: "Стандартная модель", power: "Мощная модель (сложный анализ)" }[t]}>
                <Input value={s.model_tiers[t]} onChange={(e) => set("model_tiers", { ...s.model_tiers, [t]: e.target.value })} />
              </Field>
            ))}
            <Field label="Модель Ollama"><Input value={s.ollama_model} onChange={(e) => set("ollama_model", e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Отчёты и уведомления">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Время ежедневного отчёта"><Input type="time" value={s.daily_report_time} onChange={(e) => set("daily_report_time", e.target.value)} /></Field>
            <Field label="Часовой пояс"><Input value={s.timezone} onChange={(e) => set("timezone", e.target.value)} /></Field>
            <Field label="День еженедельного отчёта"><Select value={s.weekly_report_day} onChange={(e) => set("weekly_report_day", e.target.value)}>{DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}</Select></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={s.notify_telegram} onChange={(e) => set("notify_telegram", e.target.checked)} /> Дублировать в Telegram</label>
          </div>
        </Card>
        <Card title="Подключения (ключи хранятся только в файле .env на сервере)">
          <ul className="space-y-3 text-sm">
            {data.integrations.map((i: any) => (
              <li key={i.key} className="flex items-start justify-between gap-3">
                <div><div>{i.name}</div><div className="text-xs text-slate-500">{i.need}</div></div>
                <Badge tone={i.configured ? "ok" : "warn"}>{i.configured ? "подключено" : "нет"}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Безопасность">
          <div className="space-y-3">
            <Field label="Текущий пароль"><Input type="password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
            <Field label="Новый пароль" hint="Не короче 10 символов, буквы и цифры. Остальные сессии будут завершены."><Input type="password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
            <ErrorBox error={pwa.error} />
            <Button busy={pwa.busy} onClick={() => pwa.run(async () => { await api("/auth/password", { body: pw }); setPw({ current_password: "", new_password: "" }); alert("Пароль изменён"); })}><KeyRound className="h-4 w-4" /> Сменить пароль</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
