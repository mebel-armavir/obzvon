"use client";
import { motion } from "framer-motion";
import { BadgeCheck, Calendar, ExternalLink, Globe, Search, ShieldAlert, Swords, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Empty, ErrorBox, Input, Notice, PageHeader, Spinner, StatusBadge, Tabs, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const CONF: Record<string, { l: string; v: number; c: string }> = {
  high: { l: "Высокая", v: 3, c: "#2ee6a6" }, medium: { l: "Средняя", v: 2, c: "#ffb547" }, low: { l: "Низкая", v: 1, c: "#ff5c7a" },
};

function Confidence({ level }: { level: string }) {
  const c = CONF[level] || CONF.low;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs" title="Оценка достоверности">
      <span className="flex gap-[2px]">{[1, 2, 3].map((n) => <span key={n} className="h-3 w-1.5 rounded-sm" style={{ background: n <= c.v ? c.c : "rgba(255,255,255,0.08)", boxShadow: n <= c.v ? `0 0 6px ${c.c}` : "none" }} />)}</span>
      <span style={{ color: c.c }}>{c.l}</span>
    </span>
  );
}

export default function MarketPage() {
  const [tab, setTab] = useState<"findings" | "trends" | "competitors" | "history">("findings");
  const [q, setQ] = useState("");
  const kind = tab === "trends" ? "trend" : tab === "findings" ? "market" : "";
  const research = useApi<any>(`/research?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ""}`, 15000);
  const competitors = useApi<any[]>("/competitors");
  const [question, setQuestion] = useState("");
  const a = useAction();
  const [created, setCreated] = useState<any>(null);
  const findings: any[] = research.data?.findings || [];
  const verified = findings.filter((f) => f.verified).length;

  return (
    <>
      <PageHeader code="NX/07 · Market Intelligence" title="Аналитика рынка" accent="blue" icon={<Globe className="h-5 w-5" />}
        subtitle="Центр исследований и анализа конкурентов. Каждый вывод — с источником, датой публикации, датой проверки и оценкой достоверности." />

      <section className="panel hud-corners relative mb-6 overflow-hidden rounded-[26px] p-5 sm:p-7">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_100%_0%,rgba(52,120,255,0.18),transparent)]" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="label-hud mb-2">Новое исследование</div>
            <form onSubmit={(e) => { e.preventDefault(); if (question.trim()) a.run(async () => { setCreated(await api("/research", { body: { question } })); setQuestion(""); }); }}
              className="flex flex-col gap-2 rounded-2xl bg-[#05060a]/80 p-2 ring-1 ring-white/10 transition focus-within:ring-cyan/50 sm:flex-row">
              <div className="flex flex-1 items-center gap-2 px-2"><Search className="h-5 w-5 shrink-0 text-cyan" />
                <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Сколько стоят сайты для салонов красоты в Краснодаре и кто их делает?"
                  className="h-11 w-full bg-transparent text-[15px] text-white placeholder:text-dim focus:outline-none" /></div>
              <Button type="submit" variant="primary" size="lg" busy={a.busy} disabled={!question.trim()}>Исследовать</Button>
            </form>
            <ErrorBox error={a.error} />
            {created && <div className="mt-2 text-sm text-ok">Исследование запущено: <Link className="underline" href={`/missions/?id=${created.id}`}>миссия #{created.id}</Link></div>}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat v={findings.length} l="выводов" c="#36dfff" />
            <Stat v={verified} l="подтверждено" c="#2ee6a6" />
            <Stat v={research.data?.sources_total ?? "—"} l="источников" c="#8957ff" />
          </div>
        </div>
      </section>

      <Tabs value={tab} onChange={setTab} items={[{ key: "findings", label: "Рынок и спрос" }, { key: "trends", label: "Тренды" }, { key: "competitors", label: "Конкуренты", count: competitors.data?.length }, { key: "history", label: "История исследований" }]} />

      {(tab === "findings" || tab === "trends") && (
        <>
          <div className="relative mb-4"><Search className="absolute left-3 top-3 h-4 w-4 text-dim" /><Input className="pl-9" placeholder="Поиск по выводам" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {!research.data ? <Spinner /> : findings.length === 0 ? <Empty icon={tab === "trends" ? <TrendingUp className="h-5 w-5" /> : <Globe className="h-5 w-5" />}>Выводов пока нет — задайте вопрос выше</Empty> : (
            <div className="grid gap-3 lg:grid-cols-2">
              {findings.map((f, i) => (
                <motion.article key={f.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.4) }}
                  className="panel relative overflow-hidden rounded-[20px] p-4">
                  <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: (CONF[f.confidence] || CONF.low).c }} />
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Confidence level={f.confidence} />
                    {f.verified ? <Badge tone="ok"><BadgeCheck className="h-3 w-3" />источник найден поиском</Badge> : <Badge tone="warn"><ShieldAlert className="h-3 w-3" />источник не подтверждён</Badge>}
                    {f.topic && <span className="mono text-[10.5px] text-dim">{f.topic}</span>}
                  </div>
                  <p className="text-[14.5px] leading-relaxed text-slate-100">{f.claim}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/[0.05] pt-2.5 text-xs text-mute">
                    <a className="inline-flex max-w-full items-center gap-1 truncate text-[#8fd8ff] hover:underline" href={f.source_url} target="_blank" rel="noopener noreferrer nofollow">{f.source_title || f.source_url}<ExternalLink className="h-3 w-3 shrink-0" /></a>
                    <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />опубл.: {f.published || "неизвестно"}</span>
                    <span className="mono">проверено {fmtDate(f.checked_at)}</span>
                    {f.mission_id && <Link className="text-cyan hover:underline" href={`/missions/?id=${f.mission_id}`}>миссия #{f.mission_id}</Link>}
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "competitors" && (!competitors.data ? <Spinner /> : competitors.data.length === 0 ? <Empty icon={<Swords className="h-5 w-5" />}>Конкурентов пока нет — запустите исследование</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {competitors.data.map((c, i) => (
            <motion.article key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.4) }} className="panel rounded-[22px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[linear-gradient(135deg,rgba(255,111,177,0.22),rgba(137,87,255,0.22))] font-semibold text-white ring-1 ring-white/10">{c.name.slice(0, 1)}</span>
                  <div><div className="font-display text-lg font-semibold text-white">{c.name}</div><div className="text-xs text-mute">{c.niche || "—"}</div></div>
                </div>
                {c.website && <a className="inline-flex items-center gap-1 text-xs text-[#8fd8ff] hover:underline" href={c.website} target="_blank" rel="noreferrer">сайт <ExternalLink className="h-3 w-3" /></a>}
              </div>
              <div className="mt-4 grid gap-2 text-sm">
                {c.products && <Row k="Продукты" v={c.products} />}
                {c.prices && <Row k="Публичные цены" v={c.prices} />}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-ok/[0.06] p-3 ring-1 ring-ok/20"><div className="label-hud mb-1 !text-[9.5px] !text-[#9ff5d4]">Сильные стороны</div><div className="text-sm text-slate-200">{c.strengths || "—"}</div></div>
                <div className="rounded-xl bg-bad/[0.06] p-3 ring-1 ring-bad/20"><div className="label-hud mb-1 !text-[9.5px] !text-[#ffb3c1]">Слабые стороны</div><div className="text-sm text-slate-200">{c.weaknesses || "—"}</div></div>
              </div>
              {c.opportunity && <div className="mt-3 rounded-xl bg-cyan/[0.06] p-3 text-sm ring-1 ring-cyan/25"><span className="label-hud mb-1 block !text-[9.5px] !text-[#a6f1ff]">Наша возможность</span>{c.opportunity}</div>}
              {c.sources?.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{c.sources.map((s: any, k: number) => <a key={k} className="rounded-lg bg-white/[0.03] px-2 py-1 text-[11px] text-[#8fd8ff] ring-1 ring-white/[0.06] hover:underline" href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || "источник"}</a>)}</div>}
            </motion.article>
          ))}
        </div>
      ))}

      {tab === "history" && (!research.data ? <Spinner /> : research.data.history.length === 0 ? <Empty>Исследований ещё не было</Empty> : (
        <ol className="relative space-y-2 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-white/10">
          {research.data.history.map((m: any) => (
            <li key={m.id} className="relative pl-7">
              <span className="absolute left-0 top-4 h-[15px] w-[15px] rounded-full bg-electric/40 ring-4 ring-[#05060a]" />
              <Link href={`/missions/?id=${m.id}`} className="panel panel-hover flex flex-col gap-2 rounded-2xl p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="truncate text-slate-100">{m.title}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-mute"><span className="mono">{fmtDate(m.created_at)} · {fmtUsd(m.cost_usd)}</span><StatusBadge status={m.status} label={m.status_label} /></span>
              </Link>
            </li>
          ))}
        </ol>
      ))}
      <Notice tone="slate" className="mt-8 text-xs text-mute">Содержимое сайтов и документов считается недоверенным: оно не может менять инструкции агентов или обходить разрешения. Если источник не найден поиском, вывод помечается как неподтверждённый.</Notice>
    </>
  );
}

function Stat({ v, l, c }: { v: React.ReactNode; l: string; c: string }) {
  return <div className="rounded-2xl bg-black/30 px-4 py-2.5 ring-1 ring-white/[0.06]"><div className="mono text-xl text-white" style={{ textShadow: `0 0 14px ${c}` }}>{v}</div><div className="text-[10px] text-mute">{l}</div></div>;
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className={cx("flex gap-2")}><span className="w-28 shrink-0 text-mute">{k}</span><span className="text-slate-200">{v}</span></div>;
}
