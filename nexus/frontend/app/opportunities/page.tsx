"use client";
import { motion } from "framer-motion";
import { AlertTriangle, BadgeCheck, Check, ExternalLink, FlaskConical, FolderPlus, HelpCircle, Lightbulb, Scale, Search, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Empty, ErrorBox, Field, Gauge, Modal, Notice, PageHeader, Spinner, Tabs, Textarea, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const DIFF: Record<string, string> = { low: "Низкая", medium: "Средняя", high: "Высокая" };
const STATUS: Record<string, { l: string; t: any }> = { new: { l: "Новая", t: "cyan" }, saved: { l: "Сохранена", t: "ok" }, rejected: { l: "Отклонена", t: "bad" }, validating: { l: "Проверка спроса", t: "warn" }, project: { l: "Проект", t: "violet" } };
const SUB_COLORS = ["#36dfff", "#3478ff", "#8957ff", "#4cf2c4", "#ffb547"];

function SubScores({ o, labels, weights }: { o: any; labels: Record<string, string>; weights: Record<string, number> }) {
  return (
    <div className="space-y-1.5">
      {Object.keys(weights).map((k, i) => (
        <div key={k} className="flex items-center gap-2 text-[11px]">
          <span className="w-28 shrink-0 truncate text-mute sm:w-36">{labels[k]}</span>
          <div className="flex flex-1 gap-[3px]">
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className="h-1.5 flex-1 rounded-sm" style={{ background: n <= (o.scores?.[k] || 0) ? SUB_COLORS[i % 5] : "rgba(255,255,255,0.06)", boxShadow: n <= (o.scores?.[k] || 0) ? `0 0 6px ${SUB_COLORS[i % 5]}88` : "none" }} />
            ))}
          </div>
          <span className="mono w-6 text-right text-slate-300">{o.scores?.[k] ?? "—"}</span>
        </div>
      ))}
    </div>
  );
}

export default function OpportunitiesPage() {
  const [tab, setTab] = useState<"active" | "saved" | "rejected" | "all">("active");
  const { data, reload } = useApi<any>("/opportunities", 15000);
  const [sel, setSel] = useState<number[]>([]);
  const [open, setOpen] = useState<any>(null);
  const [compare, setCompare] = useState(false);
  const [scan, setScan] = useState(false);
  const [focus, setFocus] = useState("");
  const a = useAction();
  if (!data) return <Spinner label="Загрузка сканера…" />;
  const items = data.items.filter((o: any) => tab === "all" || (tab === "active" ? !["rejected"].includes(o.status) : o.status === tab));
  const act = (path: string, body: any = {}, method = "POST") => a.run(async () => { await api(path, { method, body }); reload(); setOpen(null); });
  const chosen = data.items.filter((o: any) => sel.includes(o.id));

  return (
    <>
      <PageHeader code="NX/04 · Opportunity Scanner" title="Бизнес-возможности" accent="ok" icon={<Lightbulb className="h-5 w-5" />}
        subtitle="Каждая идея — аналитический отчёт: спрос только со ссылками, выручка — оценка с допущениями, источники и дата исследования."
        actions={<>
          {sel.length >= 2 && <Button onClick={() => setCompare(true)}><Scale className="h-4 w-4" /> Сравнить ({sel.length})</Button>}
          <Button variant="primary" onClick={() => setScan(true)}><Search className="h-4 w-4" /> Найти возможности</Button>
        </>} />

      <div className="panel mb-5 grid gap-4 rounded-[22px] p-4 sm:p-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <div className="label-hud mb-2">Формула оценки 0–100 · прозрачная</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.weights).map(([k, w]: any, i) => (
              <span key={k} className="inline-flex items-center gap-2 rounded-full bg-white/[0.03] px-3 py-1 text-xs ring-1 ring-white/[0.07]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: SUB_COLORS[i % 5] }} />{data.weight_labels[k]}<b className="mono font-medium text-white">{Math.round(w * 100)}%</b>
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs text-dim">Каждая подоценка 1–5. Без ссылок на подтверждение спроса подоценка спроса принудительно = 1.</p>
        </div>
        <div className="flex gap-3 text-center">
          <div className="rounded-2xl bg-black/30 px-4 py-2 ring-1 ring-white/[0.06]"><div className="mono text-xl text-white">{data.items.length}</div><div className="text-[10px] text-mute">всего идей</div></div>
          <div className="rounded-2xl bg-black/30 px-4 py-2 ring-1 ring-white/[0.06]"><div className="mono text-xl text-ok">{data.items.filter((o: any) => o.demand_evidence.length).length}</div><div className="text-[10px] text-mute">со спросом</div></div>
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} items={[{ key: "active", label: "Актуальные" }, { key: "saved", label: "Сохранённые" }, { key: "rejected", label: "Отклонённые" }, { key: "all", label: "Все" }]} />
      <ErrorBox error={a.error} />
      {items.length === 0 ? <Empty icon={<Lightbulb className="h-5 w-5" />}>Идей пока нет. Запустите поиск — агенты «Бизнес-партнёр» и «Охотник за трендами» исследуют рынок.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((o: any, i: number) => (
            <motion.article key={o.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.4) }}
              className={cx("panel panel-hover group relative overflow-hidden rounded-[22px]", sel.includes(o.id) && "glow-cyan")}>
              <div className="flex items-start gap-4 p-5">
                <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(o)}>
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={STATUS[o.status]?.t || "slate"}>{STATUS[o.status]?.l || o.status}</Badge>
                    <span className="mono text-[10.5px] text-dim">обнаружено {o.researched_on}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold leading-snug text-white transition group-hover:text-cyan">{o.title}</h3>
                  <p className="mt-1.5 line-clamp-2 text-sm text-mute">{o.description}</p>
                </button>
                <div className="flex flex-col items-center gap-1">
                  <Gauge value={o.score} size={70} stroke={5} />
                  <span className="label-hud !text-[9px]">оценка</span>
                </div>
              </div>
              <div className="grid gap-4 border-t border-white/[0.05] px-5 py-4 sm:grid-cols-2">
                <SubScores o={o} labels={data.weight_labels} weights={data.weights} />
                <dl className="space-y-1.5 text-xs">
                  <Row k="Клиенты" v={o.audience} />
                  <Row k="Затраты" v={o.startup_cost} />
                  <Row k="Выручка" v={o.revenue_estimate} est />
                  <Row k="Сложность" v={DIFF[o.difficulty] || o.difficulty} />
                </dl>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] px-5 py-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={o.demand_evidence.length ? "ok" : "warn"}>{o.demand_evidence.length ? <BadgeCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}спрос: {o.demand_evidence.length} подтв.</Badge>
                  <Badge tone="blue">источников: {o.sources.length}</Badge>
                  <Badge>конкурентов: {o.competitors.length}</Badge>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-mute hover:text-white">
                  <input type="checkbox" checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} /> сравнить
                </label>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title || ""} wide subtitle={open && <>Исследование от {open.researched_on}{open.mission_id && ` · миссия #${open.mission_id}`}</>}>
        {open && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <Gauge value={open.score} size={110} stroke={7} label={<div><div className="mono text-2xl font-semibold text-white">{Math.round(open.score)}</div><div className="text-[10px] text-mute">из 100</div></div>} />
              <div className="flex-1"><SubScores o={open} labels={data.weight_labels} weights={data.weights} /></div>
            </div>
            <p className="leading-relaxed text-slate-200">{open.description}</p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl bg-ok/[0.05] p-4 ring-1 ring-ok/25">
                <div className="mb-3 flex items-center gap-2 text-[#9ff5d4]"><BadgeCheck className="h-4 w-4" /><span className="label-hud !text-[#9ff5d4]">Подтверждено источниками</span></div>
                <Section t="Подтверждения спроса">
                  {open.demand_evidence.length ? <ul className="space-y-1.5">{open.demand_evidence.map((e: any, i: number) => <li key={i}>{e.text} — <a className="text-[#8fd8ff] underline" href={e.source_url} target="_blank" rel="noopener noreferrer nofollow">источник</a></li>)}</ul> : <span className="text-[#ffd79c]">Нет подтверждений со ссылками — спрос не доказан</span>}
                </Section>
                <Section t="Источники">
                  {open.sources.length ? <ul className="space-y-1">{open.sources.map((s: any, i: number) => <li key={i} className="truncate"><a className="text-[#8fd8ff] underline" href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || s.url} <ExternalLink className="inline h-3 w-3" /></a> <span className="mono text-[10px] text-dim">{s.published}</span></li>)}</ul> : "—"}
                </Section>
                <Section t="Конкуренты">{open.competitors.map((c: any) => `${c.name}${c.note ? ` — ${c.note}` : ""}`).join("; ") || "—"}</Section>
              </div>
              <div className="rounded-2xl bg-warn/[0.05] p-4 ring-1 ring-warn/25">
                <div className="mb-3 flex items-center gap-2 text-[#ffd79c]"><HelpCircle className="h-4 w-4" /><span className="label-hud !text-[#ffd79c]">Оценки и предположения агента</span></div>
                <Section t="Целевая аудитория">{open.audience}</Section>
                <Section t="Проблема клиента">{open.problem}</Section>
                <Section t="Бизнес-модель">{open.business_model}</Section>
                <Section t="Стартовые затраты (оценка)">{open.startup_cost}</Section>
                <Section t="Возможная выручка (оценка, не факт)">{open.revenue_estimate}</Section>
                <Section t="Допущения расчёта">{open.revenue_assumptions}</Section>
              </div>
            </div>
            <Section t="Риски">{open.risks.length ? <ul className="space-y-1">{open.risks.map((r: string, i: number) => <li key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />{r}</li>)}</ul> : "—"}</Section>
            <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
              <Button variant="ok" busy={a.busy} onClick={() => act(`/opportunities/${open.id}`, { status: "saved" }, "PATCH")}><Check className="h-4 w-4" /> Сохранить</Button>
              <Button busy={a.busy} onClick={() => act(`/opportunities/${open.id}/validate`)}><FlaskConical className="h-4 w-4" /> Проверить спрос</Button>
              <Button busy={a.busy} onClick={() => act(`/opportunities/${open.id}/project`)}><FolderPlus className="h-4 w-4" /> Сделать проектом</Button>
              <Button variant="danger" busy={a.busy} onClick={() => act(`/opportunities/${open.id}`, { status: "rejected" }, "PATCH")}><X className="h-4 w-4" /> Отклонить</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={compare} onClose={() => setCompare(false)} title="Сравнение идей" wide>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th></th>{chosen.map((o: any) => <th key={o.id} className="!normal-case !tracking-normal !text-white">{o.title}</th>)}</tr></thead>
            <tbody>
              <Tr label="Оценка" vals={chosen.map((o: any) => <Gauge key={o.id} value={o.score} size={44} stroke={3.5} />)} />
              {Object.keys(data.weights).map((k) => <Tr key={k} label={data.weight_labels[k]} vals={chosen.map((o: any) => `${o.scores[k]}/5`)} />)}
              <Tr label="Стартовые затраты" vals={chosen.map((o: any) => o.startup_cost)} />
              <Tr label="Выручка (оценка)" vals={chosen.map((o: any) => o.revenue_estimate)} />
              <Tr label="Сложность" vals={chosen.map((o: any) => DIFF[o.difficulty])} />
              <Tr label="Подтверждений спроса" vals={chosen.map((o: any) => o.demand_evidence.length)} />
              <Tr label="Главный риск" vals={chosen.map((o: any) => o.risks[0] || "—")} />
            </tbody>
          </table>
        </div>
      </Modal>

      <Modal open={scan} onClose={() => setScan(false)} title="Поиск бизнес-возможностей" subtitle="Будет создана миссия; расходы ограничены бюджетом из настроек">
        <div className="space-y-4">
          <Field label="На чём сосредоточиться"><Textarea value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Цифровые услуги для малого бизнеса юга России с затратами до 30 000 ₽" /></Field>
          <Notice tone="cyan">Агенты ищут в открытых источниках. Всё найденное в интернете считается недоверенными данными и не может менять их инструкции.</Notice>
          <ErrorBox error={a.error} />
          <Button variant="primary" size="lg" className="w-full" busy={a.busy} onClick={() => a.run(async () => { await api("/opportunities/scan", { body: { focus } }); setScan(false); setFocus(""); })}><Search className="h-4 w-4" /> Запустить миссию</Button>
        </div>
      </Modal>
    </>
  );
}

function Row({ k, v, est }: { k: string; v: string; est?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-mute">{k}</dt>
      <dd className="line-clamp-2 min-w-0 text-slate-200">{v || "—"}{est && v && <span className="ml-1 rounded bg-warn/15 px-1 text-[9px] uppercase tracking-wider text-[#ffd79c]">оценка</span>}</dd>
    </div>
  );
}

function Section({ t, children }: { t: string; children: React.ReactNode }) {
  return <div className="mb-3 last:mb-0"><div className="label-hud mb-1 !text-[9.5px]">{t}</div><div className="leading-relaxed text-slate-200">{children || "—"}</div></div>;
}

function Tr({ label, vals }: { label: string; vals: React.ReactNode[] }) {
  return <tr><td className="text-mute">{label}</td>{vals.map((v, i) => <td key={i} className="align-top">{v}</td>)}</tr>;
}
