"use client";
import { Code2, Cpu, Eye, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

export default function SitesPage() {
  const sites = useApi<any[]>("/sites", 10000);
  const leads = useApi<any>("/crm/leads?sort=score");
  const [f, setF] = useState({ brief: "", lead_id: "", budget_usd: "1.5" });
  const a = useAction();
  const [preview, setPreview] = useState<any>(null);
  const [showCode, setShowCode] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Создание сайтов" subtitle="Агент «Создатель сайтов» делает концепцию и готовый адаптивный код; публикация — только после подтверждения" icon={<Cpu className="h-5 w-5" />} />
      <Card title="Новый сайт">
        <div className="grid gap-3 lg:grid-cols-[1fr_260px]">
          <Field label="Задание" hint="Ниша, цель сайта, разделы, стиль, цены, что важно клиенту"><Textarea className="min-h-[120px]" value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} placeholder="Лендинг шиномонтажа: услуги и цены, калькулятор по радиусу, кнопка WhatsApp, тёмная тема…" /></Field>
          <div className="space-y-3">
            <Field label="Клиент из CRM (необязательно)">
              <Select value={f.lead_id} onChange={(e) => setF({ ...f, lead_id: e.target.value })}>
                <option value="">— без привязки —</option>
                {leads.data?.items.slice(0, 200).map((l: any) => <option key={l.id} value={l.id}>{l.name} ({l.city})</option>)}
              </Select>
            </Field>
            <Field label="Бюджет, $"><Input type="number" step="0.1" value={f.budget_usd} onChange={(e) => setF({ ...f, budget_usd: e.target.value })} /></Field>
            <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => {
              const m = await api("/sites", { body: { brief: f.brief, lead_id: f.lead_id ? Number(f.lead_id) : null, budget_usd: Number(f.budget_usd) } });
              setMsg(`Создана миссия #${m.id}`);
              setF({ ...f, brief: "" });
            })}>Создать сайт</Button>
          </div>
        </div>
        <ErrorBox error={a.error} />
        {msg && <div className="mt-2 text-sm text-emerald-300">{msg}. <Link className="underline" href="/missions/">Следить за миссиями</Link></div>}
      </Card>

      <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wider text-slate-400">Черновики сайтов</h2>
      {!sites.data ? <Spinner /> : sites.data.length === 0 ? <Empty>Черновиков пока нет</Empty> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sites.data.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="font-medium text-white">{s.title}</div>
              <div className="text-xs text-slate-500">{fmtDate(s.created_at)} · {(s.size / 1024).toFixed(1)} КБ{s.mission_id && ` · миссия #${s.mission_id}`}</div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={async () => { setShowCode(false); setPreview(await api(`/documents/${s.id}`)); }}><Eye className="h-3.5 w-3.5" /> Просмотр</Button>
                <Button size="sm" variant="primary" onClick={() => a.run(async () => { const r = await api(`/sites/${s.id}/publish`, { body: {} }); setMsg(`Запрос на публикацию #${r.approval_id} ждёт подтверждения в «Поиск клиентов → Подтверждение действий»`); })}>
                  <Upload className="h-3.5 w-3.5" /> Опубликовать…
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.title || ""} wide>
        {preview && (
          <>
            <div className="mb-2 flex gap-2"><Button size="sm" onClick={() => setShowCode(!showCode)}><Code2 className="h-3.5 w-3.5" /> {showCode ? "Просмотр" : "Код"}</Button></div>
            {showCode ? <pre className="max-h-[70vh] overflow-auto rounded-xl bg-black/50 p-3 text-xs">{preview.content}</pre>
              : <iframe title="Предпросмотр" sandbox="allow-scripts" srcDoc={preview.content} className="h-[70vh] w-full rounded-xl bg-white" />}
          </>
        )}
      </Modal>
    </>
  );
}
