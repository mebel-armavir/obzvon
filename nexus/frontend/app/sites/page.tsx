"use client";
import { motion } from "framer-motion";
import { Code2, Cpu, Eye, Laptop, Monitor, Smartphone, Upload, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentAvatar, AvatarStage } from "@/components/three/AgentAvatar";
import type { AgentState } from "@/components/three/looks";
import { Button, Empty, ErrorBox, Field, Input, Modal, Notice, PageHeader, SectionTitle, Segmented, Select, Spinner, Textarea, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

export default function SitesPage() {
  const sites = useApi<any[]>("/sites", 10000);
  const leads = useApi<any>("/crm/leads?sort=score");
  const agents = useApi<any[]>("/agents", 15000);
  const [f, setF] = useState({ brief: "", lead_id: "", budget_usd: "1.5" });
  const a = useAction();
  const [preview, setPreview] = useState<any>(null);
  const [showCode, setShowCode] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [msg, setMsg] = useState<string | null>(null);
  const builder = agents.data?.find((x) => x.key === "sitebuilder");

  return (
    <AvatarStage>
      <PageHeader code="NX/09 · Site Studio" title="Создание сайтов" accent="blue" icon={<Cpu className="h-5 w-5" />}
        subtitle="Агент «Создатель сайтов» делает концепцию и готовый адаптивный код. Публикация — только после вашего подтверждения." />

      <section className="panel hud-corners relative overflow-hidden rounded-[26px]">
        <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
        <div className="grid lg:grid-cols-[260px_1fr]">
          <div className="relative flex flex-col items-center justify-center border-b border-white/[0.06] p-5 lg:border-b-0 lg:border-r">
            <div className="relative h-44 w-44">
              <div className="absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(95,168,255,0.25),transparent_70%)]" />
              <AgentAvatar agentKey="sitebuilder" state={(builder?.state as AgentState) || "offline"} className="absolute inset-0" />
            </div>
            <div className="mt-1 text-center"><div className="font-medium text-white">Создатель сайтов</div><div className="mono text-[10px] text-dim">SB-06 · {builder?.model || "—"}</div></div>
          </div>
          <div className="p-5 sm:p-6">
            <div className="label-hud mb-3 flex items-center gap-2"><Wand2 className="h-3.5 w-3.5 text-cyan" /> Техническое задание</div>
            <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
              <Field label="Задание" hint="Ниша, цель сайта, разделы, стиль, цены, что важно клиенту"><Textarea className="min-h-[140px]" value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} placeholder="Лендинг шиномонтажа: услуги и цены, калькулятор по радиусу, кнопка WhatsApp, тёмная тема…" /></Field>
              <div className="space-y-3">
                <Field label="Клиент из CRM">
                  <Select value={f.lead_id} onChange={(e) => setF({ ...f, lead_id: e.target.value })}>
                    <option value="">— без привязки —</option>
                    {leads.data?.items.slice(0, 200).map((l: any) => <option key={l.id} value={l.id}>{l.name} ({l.city})</option>)}
                  </Select>
                </Field>
                <Field label="Бюджет, $"><Input type="number" step="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
                <Button variant="primary" size="lg" className="w-full" busy={a.busy} disabled={!f.brief.trim()} onClick={() => a.run(async () => {
                  const m = await api("/sites", { body: { brief: f.brief, lead_id: f.lead_id ? Number(f.lead_id) : null, budget_usd: Number(f.budget_usd) } });
                  setMsg(`Создана миссия #${m.id}`);
                  setF({ ...f, brief: "" });
                })}><Wand2 className="h-4 w-4" /> Создать сайт</Button>
              </div>
            </div>
            <ErrorBox error={a.error} />
            {msg && <Notice tone="ok" className="mt-3">{msg}. <Link className="underline" href="/missions/">Следить за миссиями</Link></Notice>}
          </div>
        </div>
      </section>

      <SectionTitle>Черновики сайтов · {sites.data?.length ?? 0}</SectionTitle>
      {!sites.data ? <Spinner /> : sites.data.length === 0 ? <Empty icon={<Laptop className="h-5 w-5" />}>Черновиков пока нет</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sites.data.map((s, i) => (
            <motion.article key={s.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.4) }} className="panel panel-hover group overflow-hidden rounded-[22px]">
              <div className="flex items-center gap-1.5 border-b border-white/[0.06] bg-black/40 px-3 py-2">
                {["#ff5c7a", "#ffb547", "#2ee6a6"].map((c) => <span key={c} className="h-2 w-2 rounded-full" style={{ background: c }} />)}
                <span className="mono ml-2 truncate text-[10px] text-dim">draft://site-{s.id}</span>
              </div>
              <SiteThumb id={s.id} />
              <div className="p-4">
                <div className="truncate font-medium text-white">{s.title}</div>
                <div className="mono text-[11px] text-dim">{fmtDate(s.created_at)} · {(s.size / 1024).toFixed(1)} КБ{s.mission_id && ` · миссия #${s.mission_id}`}</div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={async () => { setShowCode(false); setPreview(await api(`/documents/${s.id}`)); }}><Eye className="h-3.5 w-3.5" /> Просмотр</Button>
                  <Button size="sm" variant="primary" onClick={() => a.run(async () => { const r = await api(`/sites/${s.id}/publish`, { body: {} }); setMsg(`Запрос на публикацию #${r.approval_id} ждёт подтверждения в «Поиск клиентов → Подтверждение действий»`); })}>
                    <Upload className="h-3.5 w-3.5" /> Опубликовать…
                  </Button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}
      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.title || ""} wide>
        {preview && (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              <Segmented value={showCode ? "code" : device} onChange={(v) => { if (v === "code") setShowCode(true); else { setShowCode(false); setDevice(v as any); } }}
                items={[{ key: "desktop", label: <><Monitor className="h-3.5 w-3.5" /> Компьютер</> }, { key: "mobile", label: <><Smartphone className="h-3.5 w-3.5" /> Телефон</> }, { key: "code", label: <><Code2 className="h-3.5 w-3.5" /> Код</> }]} />
            </div>
            {showCode ? <pre className="mono max-h-[70vh] overflow-auto rounded-2xl bg-black/60 p-4 text-xs text-[#cfe6ff] ring-1 ring-white/5">{preview.content}</pre>
              : (
                <div className={cx("mx-auto overflow-hidden rounded-2xl bg-white ring-1 ring-white/10 transition-all", device === "mobile" ? "max-w-[390px]" : "w-full")}>
                  <iframe title="Предпросмотр" sandbox="allow-scripts" srcDoc={preview.content} className="h-[70vh] w-full" />
                </div>
              )}
          </>
        )}
      </Modal>
    </AvatarStage>
  );
}

/** Миниатюра черновика (без скриптов, загружается лениво). */
function SiteThumb({ id }: { id: number }) {
  const { data } = useApi<any>(`/documents/${id}`);
  return (
    <div className="relative h-44 overflow-hidden bg-[#0b0d16]">
      {data ? (
        <iframe title="Миниатюра" sandbox="" loading="lazy" srcDoc={data.content} className="pointer-events-none absolute left-0 top-0 h-[880px] w-[1280px] origin-top-left scale-[0.3] bg-white" tabIndex={-1} aria-hidden />
      ) : <div className="skeleton h-full w-full" />}
      <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0d1020] to-transparent" />
    </div>
  );
}
