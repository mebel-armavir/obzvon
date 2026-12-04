"use client";
import { motion } from "framer-motion";
import { Building2, Download, ExternalLink, Globe, MapPin, MessageCircle, Phone, Radar, ShieldCheck, Target } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ApprovalsPanel } from "@/components/approvals";
import { Badge, Button, Empty, ErrorBox, Field, Gauge, Input, Modal, Notice, PageHeader, Progress, SectionTitle, Spinner, StatusBadge, Tabs, Textarea, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const VERIFY: Record<string, { l: string; t: any }> = {
  found: { l: "Найден", t: "slate" }, researched: { l: "Исследован", t: "blue" }, verified: { l: "Проверен", t: "cyan" },
};
const CONTACT: Record<string, { l: string; t: any }> = {
  proposal_ready: { l: "Предложение готово", t: "violet" }, awaiting_approval: { l: "Ждёт подтверждения", t: "violet" },
  contacted: { l: "Написали", t: "blue" }, replied: { l: "Ответил", t: "ok" }, negotiation: { l: "Переговоры", t: "warn" }, won: { l: "Клиент", t: "ok" }, lost: { l: "Отказ", t: "bad" },
};

function Hunt() {
  const [f, setF] = useState({ niche: "", city: "", count: "10", budget_usd: "1" });
  const a = useAction();
  const [done, setDone] = useState<any>(null);
  const imp = useAction();
  const [impRes, setImpRes] = useState<any>(null);
  const missions = useApi<any[]>("/missions", 8000);
  const leads = useApi<any>("/crm/leads?sort=created", 20000);
  const settings = useApi<any>("/settings");
  const [sel, setSel] = useState<number | null>(null);
  const hunts = (missions.data || []).filter((m) => m.kind === "client_hunt").slice(0, 8);
  const wa = settings.data?.integrations?.find((i: any) => i.key === "whatsapp");
  const items: any[] = leads.data?.items?.slice(0, 24) || [];

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        {/* Новая кампания */}
        <section className="panel hud-corners relative overflow-hidden rounded-[24px] p-5 sm:p-6">
          <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
          <RadarGlyph active={hunts.some((m) => m.status === "running")} />
          <div className="relative">
            <div className="label-hud mb-1">Новая поисковая кампания</div>
            <h2 className="font-display mb-4 text-xl font-semibold text-white">Кого ищем?</h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ниша"><Input value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })} placeholder="шиномонтаж" /></Field>
              <Field label="Город"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Армавир" /></Field>
              <Field label="Сколько компаний"><Input type="number" min="1" max="30" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></Field>
              <Field label="Бюджет, $"><Input type="number" min="0.05" step="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-mute">Агент «Искатель клиентов» ищет в открытых источниках и сохраняет в CRM только компании с публичными контактами и ссылкой на источник. Для WhatsApp — только мобильные номера +7 9xx. Сообщения уходят только после вашего подтверждения.</p>
            <ErrorBox error={a.error} />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="primary" size="lg" busy={a.busy} onClick={() => a.run(async () => { setDone(await api("/crm/hunt", { body: { ...f, count: Number(f.count), budget_usd: Number(f.budget_usd) } })); missions.reload(); })}>
                <Target className="h-4 w-4" /> Запустить поиск
              </Button>
              {done && <span className="text-sm text-ok">Миссия создана: <Link className="underline" href={`/missions/?id=${done.id}`}>#{done.id}</Link></span>}
            </div>
          </div>
        </section>

        {/* Кампании + интеграции */}
        <section className="flex flex-col gap-5">
          <div className="panel rounded-[24px] p-5">
            <div className="mb-3 flex items-center justify-between"><span className="label-hud">Поисковые кампании</span><span className="mono text-xs text-dim">{hunts.length}</span></div>
            {hunts.length === 0 ? <div className="text-sm text-mute">Пока не было</div> : (
              <ul className="space-y-2.5">
                {hunts.map((m) => (
                  <li key={m.id}>
                    <Link href={`/missions/?id=${m.id}`} className="block rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05] transition hover:ring-cyan/30">
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-slate-200">{m.title}</span>
                        <span className="flex shrink-0 items-center gap-2"><span className="mono text-[11px] text-mute">{fmtUsd(m.cost_usd)}</span><StatusBadge status={m.status} label={m.status_label} /></span>
                      </div>
                      <Progress value={m.progress} active={m.status === "running"} height={3} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="panel rounded-[24px] p-5">
            <div className="label-hud mb-3">Каналы и интеграции</div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05]">
                <span className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-ok" /> WhatsApp Business Platform</span>
                <Badge tone={wa?.configured ? "ok" : "warn"}>{wa ? (wa.configured ? "подключено" : "ручной режим wa.me") : "…"}</Badge>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05]">
                <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-cyan" /> Подтверждение каждого сообщения</span>
                <Badge tone="cyan">всегда</Badge>
              </div>
              <div className="pt-1">
                <div className="mb-2 text-xs text-mute">Импорт клиентов из проекта obzvon (с готовыми демо-сайтами)</div>
                <Button size="sm" busy={imp.busy} onClick={() => imp.run(async () => { setImpRes(await api("/crm/import-obzvon", { body: {} })); leads.reload(); })}><Download className="h-3.5 w-3.5" /> Импортировать из obzvon</Button>
                {impRes && <div className="mt-2 text-xs text-ok">Добавлено: {impRes.created}, обновлено: {impRes.updated} из {impRes.total}</div>}
                <ErrorBox error={imp.error} />
              </div>
            </div>
          </div>
        </section>
      </div>

      <SectionTitle aside={<Link href="/crm/" className="text-xs text-cyan hover:underline">Вся CRM →</Link>}>Найденные компании · последние {items.length}</SectionTitle>
      {!leads.data ? <Spinner /> : items.length === 0 ? <Empty icon={<Building2 className="h-5 w-5" />}>Компаний пока нет. Запустите поиск или импортируйте из obzvon.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((l, i) => {
            const v = VERIFY[l.stage];
            const c = CONTACT[l.stage];
            const phone = l.contacts.find((x: any) => x.kind === "phone" || x.kind === "whatsapp");
            return (
              <motion.button key={l.id} onClick={() => setSel(l.id)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.4) }}
                className="panel panel-hover group rounded-[20px] p-4 text-left">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,rgba(54,223,255,0.18),rgba(137,87,255,0.22))] font-semibold text-white ring-1 ring-white/10">{l.name.slice(0, 1)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-white transition group-hover:text-cyan">{l.name}</div>
                    <div className="flex items-center gap-1 truncate text-xs text-mute"><MapPin className="h-3 w-3 shrink-0" />{[l.category, l.city].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                  <Gauge value={l.score} size={40} stroke={3.5} />
                </div>
                {l.needs && <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-300"><span className="text-mute">Почему подходит: </span>{l.needs}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {v ? <Badge tone={v.t}>{v.l}</Badge> : <Badge tone="cyan">Проверен</Badge>}
                  {c && <Badge tone={c.t}>{c.l}</Badge>}
                  {phone && <Badge><Phone className="h-3 w-3" />{phone.value}</Badge>}
                  {!l.website && <Badge tone="warn">нет сайта</Badge>}
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
      {sel && <LeadAnalysis id={sel} onClose={() => setSel(null)} onChanged={() => leads.reload()} />}
    </>
  );
}

/** Панель анализа потенциального клиента. */
function LeadAnalysis({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const { data: l, reload } = useApi<any>(`/crm/leads/${id}`);
  const a = useAction();
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const text = msg ?? (l ? `Здравствуйте! Меня зовут Денис, я делаю сайты для малого бизнеса.${l.demo_url ? ` Сделал для «${l.name}» демо-версию сайта: ${l.demo_url}` : ""} Если интересно — расскажу подробнее.` : "");
  return (
    <Modal open onClose={onClose} side title={l?.name || "Клиент"} subtitle={l && [l.category, l.city].filter(Boolean).join(" · ")}>
      {!l ? <Spinner /> : (
        <div className="space-y-5 text-sm">
          <div className="flex items-center gap-4 rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <Gauge value={l.score} size={78} stroke={6} />
            <div><div className="label-hud mb-1">Оценка потенциала</div><div className="leading-relaxed text-slate-200">{l.score_reason || "Обоснование оценки не указано"}</div></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Info k="Почему может быть интересно" v={l.needs} />
            <Info k="Подходящая услуга" v={l.offered_service} />
            <Info k="Адрес" v={l.address} />
            <Info k="Сайт" v={l.website ? <a className="text-[#8fd8ff] underline" href={l.website.startsWith("http") ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer">{l.website}</a> : "нет — повод предложить"} />
          </div>
          <div>
            <div className="label-hud mb-2">Публичные контакты</div>
            {l.contacts.length === 0 ? <div className="text-mute">Нет публичных контактов</div> : l.contacts.map((c: any) => (
              <div key={c.id} className="mb-1.5 flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05]">
                <Phone className="h-3.5 w-3.5 text-cyan" /><span className="text-mute">{c.kind}</span><b className="mono font-medium text-white">{c.value}</b>
                {c.source_url && <a className="ml-auto text-xs text-mute underline" href={c.source_url} target="_blank" rel="noopener noreferrer nofollow">источник</a>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {l.source_url && <a className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[#8fd8ff] ring-1 ring-white/10" href={l.source_url} target="_blank" rel="noopener noreferrer nofollow"><Globe className="h-3.5 w-3.5" /> Источник данных <ExternalLink className="h-3 w-3" /></a>}
            {l.demo_url && <a className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[#8fd8ff] ring-1 ring-white/10" href={l.demo_url} target="_blank" rel="noreferrer">Демо-сайт <ExternalLink className="h-3 w-3" /></a>}
            <Link className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-cyan ring-1 ring-white/10" href={`/crm/?id=${l.id}`}>Открыть в CRM →</Link>
          </div>
          <div className="rounded-2xl bg-violet/[0.06] p-4 ring-1 ring-violet/30">
            <div className="label-hud mb-2">Сообщение клиенту · WhatsApp</div>
            <Textarea value={text} onChange={(e) => { setMsg(e.target.value); setOk(false); }} className="min-h-[120px]" />
            <ErrorBox error={a.error} />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api(`/crm/leads/${id}/outreach`, { body: { text, reason: "Ручное сообщение владельца", channel: "whatsapp_link" } }); setOk(true); reload(); onChanged(); })}>
                <MessageCircle className="h-4 w-4" /> На подтверждение
              </Button>
              {ok ? <span className="text-xs text-ok">Готово — смотрите вкладку «Подтверждение действий»</span> : <span className="text-xs text-mute">Ничего не отправится без вашего решения</span>}
            </div>
          </div>
          <div className="text-[11px] text-dim">Добавлен {fmtDate(l.created_at)} · изменён {fmtDate(l.updated_at)}</div>
        </div>
      )}
    </Modal>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]"><div className="label-hud mb-1 !text-[9.5px]">{k}</div><div className="leading-relaxed text-slate-200">{v || "—"}</div></div>;
}

/** Декоративно-информационный радар: вращается только когда идёт реальный поиск. */
function RadarGlyph({ active }: { active: boolean }) {
  return (
    <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 opacity-60" aria-hidden>
      <svg viewBox="0 0 200 200" className="h-full w-full">
        <defs><radialGradient id="rg"><stop offset="0" stopColor="#36dfff" stopOpacity="0.35" /><stop offset="1" stopColor="#36dfff" stopOpacity="0" /></radialGradient>
          <linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stopColor="#36dfff" stopOpacity="0" /><stop offset="1" stopColor="#36dfff" stopOpacity="0.55" /></linearGradient></defs>
        {[90, 66, 42, 18].map((r) => <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="#36dfff" strokeOpacity="0.18" />)}
        <line x1="10" y1="100" x2="190" y2="100" stroke="#36dfff" strokeOpacity="0.12" /><line x1="100" y1="10" x2="100" y2="190" stroke="#36dfff" strokeOpacity="0.12" />
        <circle cx="100" cy="100" r="90" fill="url(#rg)" opacity="0.4" />
        <g className={cx(active && "motion-safe:animate-[spin_3s_linear_infinite]")} style={{ transformOrigin: "100px 100px" }}>
          <path d="M100 100 L190 100 A90 90 0 0 0 163.6 36.4 Z" fill="url(#sweep)" opacity={active ? 1 : 0.35} />
        </g>
      </svg>
    </div>
  );
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "approvals" ? "approvals" : "hunt";
  return (
    <>
      <PageHeader code="NX/05 · Client Hunter" title="Поиск клиентов" accent="cyan" icon={<Radar className="h-5 w-5" />}
        subtitle="Поисковые кампании, анализ компаний и персональные предложения. Ни одно сообщение не уходит без вашего подтверждения — никаких рассылок." />
      <Tabs value={tab} onChange={(v) => router.replace(v === "approvals" ? "/clients/?tab=approvals" : "/clients/")} items={[{ key: "hunt", label: "Поиск и анализ" }, { key: "approvals", label: "Подтверждение действий" }]} />
      {tab === "hunt" ? <Hunt /> : <ApprovalsPanel />}
      <Notice tone="slate" className="mt-8 text-xs text-mute">Работа идёт только с публичными данными компаний. Холодные сообщения через WhatsApp Business API требуют одобренного шаблона Meta; без ключей используется ручной режим — ссылка wa.me, которую вы открываете и отправляете сами.</Notice>
    </>
  );
}

export default function ClientsPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
