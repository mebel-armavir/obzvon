"use client";
import { Globe, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, PageHeader, Spinner, StatusBadge, Tabs, Textarea } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const CONF: Record<string, any> = { high: ["Высокая", "ok"], medium: ["Средняя", "warn"], low: ["Низкая", "bad"] };

export default function MarketPage() {
  const [tab, setTab] = useState<"findings" | "trends" | "competitors" | "history">("findings");
  const [q, setQ] = useState("");
  const kind = tab === "trends" ? "trend" : tab === "findings" ? "market" : "";
  const research = useApi<any>(`/research?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ""}`, 15000);
  const competitors = useApi<any[]>("/competitors");
  const [question, setQuestion] = useState("");
  const a = useAction();
  const [created, setCreated] = useState<any>(null);

  return (
    <>
      <PageHeader title="Аналитика рынка" subtitle="Центр исследований: каждый вывод — с источником, датой публикации, датой проверки и оценкой достоверности" icon={<Globe className="h-5 w-5" />} />
      <Card className="mb-4" title="Новое исследование">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Textarea className="min-h-[48px] flex-1" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Например: сколько стоят сайты для салонов красоты в Краснодаре и кто их делает?" />
          <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { setCreated(await api("/research", { body: { question } })); setQuestion(""); })}><Search className="h-4 w-4" /> Исследовать</Button>
        </div>
        <ErrorBox error={a.error} />
        {created && <div className="mt-2 text-sm text-emerald-300">Исследование запущено: <Link className="underline" href={`/missions/?id=${created.id}`}>миссия #{created.id}</Link></div>}
      </Card>
      <Tabs value={tab} onChange={setTab} items={[{ key: "findings", label: "Рынок и спрос" }, { key: "trends", label: "Тренды" }, { key: "competitors", label: "Конкуренты", count: competitors.data?.length }, { key: "history", label: "История исследований" }]} />
      {(tab === "findings" || tab === "trends") && (
        <>
          <Input className="mb-3" placeholder="Поиск по выводам" value={q} onChange={(e) => setQ(e.target.value)} />
          {!research.data ? <Spinner /> : research.data.findings.length === 0 ? <Empty>Выводов пока нет</Empty> : (
            <div className="space-y-2">
              {research.data.findings.map((f: any) => (
                <Card key={f.id} className="p-4">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone={CONF[f.confidence]?.[1]}>Достоверность: {CONF[f.confidence]?.[0]}</Badge>
                    {f.verified ? <Badge tone="ok">источник найден поиском</Badge> : <Badge tone="warn">источник не подтверждён</Badge>}
                    {f.topic && <span className="text-slate-500">{f.topic}</span>}
                  </div>
                  <div className="text-sm text-slate-100">{f.claim}</div>
                  <div className="mt-1.5 text-xs text-slate-500">
                    <a className="text-blue-300 underline" href={f.source_url} target="_blank" rel="noopener noreferrer nofollow">{f.source_title || f.source_url}</a>
                    {" · "}опубликовано: {f.published || "неизвестно"} · проверено: {fmtDate(f.checked_at)}
                    {f.mission_id && <> · <Link className="underline" href={`/missions/?id=${f.mission_id}`}>миссия #{f.mission_id}</Link></>}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
      {tab === "competitors" && (!competitors.data ? <Spinner /> : competitors.data.length === 0 ? <Empty>Конкурентов пока нет — запустите исследование</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {competitors.data.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex items-center justify-between"><div className="font-medium text-white">{c.name}</div>{c.website && <a className="text-xs text-blue-300 underline" href={c.website} target="_blank" rel="noreferrer">сайт</a>}</div>
              <div className="text-xs text-slate-500">{c.niche}</div>
              <dl className="mt-2 space-y-1 text-sm">
                <Row k="Продукты" v={c.products} /><Row k="Публичные цены" v={c.prices} /><Row k="Сильные стороны" v={c.strengths} /><Row k="Слабые стороны" v={c.weaknesses} />
                <Row k="Наша возможность" v={c.opportunity} />
              </dl>
              {c.sources?.length > 0 && <div className="mt-2 text-xs">{c.sources.map((s: any, i: number) => <a key={i} className="mr-2 text-blue-300 underline" href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || "источник"}</a>)}</div>}
            </Card>
          ))}
        </div>
      ))}
      {tab === "history" && (!research.data ? <Spinner /> : (
        <div className="space-y-2">
          {research.data.history.map((m: any) => (
            <Link key={m.id} href={`/missions/?id=${m.id}`} className="glass flex items-center justify-between gap-3 rounded-xl p-3 text-sm hover:ring-1 hover:ring-violet/40">
              <span className="truncate">{m.title}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">{fmtDate(m.created_at)} · {fmtUsd(m.cost_usd)} <StatusBadge status={m.status} label={m.status_label} /></span>
            </Link>
          ))}
          <div className="text-xs text-slate-500">Всего сохранено источников: {research.data.sources_total}</div>
        </div>
      ))}
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return v ? <div><span className="text-slate-500">{k}: </span><span className="text-slate-200">{v}</span></div> : null;
}
