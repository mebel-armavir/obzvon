"use client";
import { MessageCircle, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx } from "@/components/ui";
import { api, fmtDate, fmtRub } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const STAGE_TONE: Record<string, any> = { won: "ok", lost: "bad", awaiting_approval: "violet", contacted: "blue", replied: "blue", negotiation: "warn" };

function LeadModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const { data: l, reload } = useApi<any>(`/crm/leads/${id}`);
  const a = useAction();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [next, setNext] = useState({ next_action: "", next_action_at: "" });
  useEffect(() => {
    if (l) {
      setNext({ next_action: l.next_action || "", next_action_at: l.next_action_at ? l.next_action_at.slice(0, 16) : "" });
      if (!msg) setMsg(`Здравствуйте! Меня зовут Денис, я делаю сайты для малого бизнеса.${l.demo_url ? ` Сделал для «${l.name}» демо-версию сайта: ${l.demo_url}` : ""} Если интересно — расскажу подробнее.`);
    }
  }, [l]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return <Modal open onClose={onClose} title="Клиент"><Spinner /></Modal>;
  const patch = (body: any) => a.run(async () => { await api(`/crm/leads/${id}`, { method: "PATCH", body }); reload(); onChanged(); });
  return (
    <Modal open onClose={onClose} title={l.name} wide>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge tone="violet">{l.category || "без категории"}</Badge><Badge>{l.city || "город не указан"}</Badge><Badge tone="blue">Оценка {l.score}/100</Badge>
            {l.tags.map((t: string) => <Badge key={t}>#{t}</Badge>)}
          </div>
          {l.score_reason && <div className="text-slate-400">{l.score_reason}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div><div className="text-xs text-slate-500">Адрес</div>{l.address || "—"}</div>
            <div><div className="text-xs text-slate-500">Сайт</div>{l.website ? <a className="text-blue-300 underline" href={l.website.startsWith("http") ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer">{l.website}</a> : "нет"}</div>
            <div><div className="text-xs text-slate-500">Источник</div>{l.source_url ? <a className="break-all text-blue-300 underline" href={l.source_url} target="_blank" rel="noopener noreferrer nofollow">{l.source_url.slice(0, 50)}</a> : "—"}</div>
            <div><div className="text-xs text-slate-500">Демо-сайт</div>{l.demo_url ? <a className="text-blue-300 underline" href={l.demo_url} target="_blank" rel="noreferrer">открыть</a> : "—"}</div>
          </div>
          <div>
            <div className="mb-1 text-xs text-slate-500">Публичные контакты</div>
            {l.contacts.length === 0 ? "—" : l.contacts.map((c: any) => (
              <div key={c.id} className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-500" />{c.kind}: <b>{c.value}</b>{c.source_url && <a className="text-xs text-slate-500 underline" href={c.source_url} target="_blank" rel="noopener noreferrer nofollow">источник</a>}</div>
            ))}
          </div>
          <Field label="Возможные потребности"><Textarea defaultValue={l.needs} onBlur={(e) => e.target.value !== l.needs && patch({ needs: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Предлагаемая услуга"><Input defaultValue={l.offered_service} onBlur={(e) => e.target.value !== l.offered_service && patch({ offered_service: e.target.value })} /></Field>
            <Field label="Стоимость заказа, ₽"><Input type="number" defaultValue={l.estimated_value ?? ""} onBlur={(e) => patch({ estimated_value: e.target.value ? Number(e.target.value) : null })} /></Field>
          </div>
          <Field label="Заметки"><Textarea defaultValue={l.notes} onBlur={(e) => e.target.value !== l.notes && patch({ notes: e.target.value })} /></Field>

          <Card title="Сообщение клиенту" className="p-4">
            <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} className="min-h-[110px]" />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api(`/crm/leads/${id}/outreach`, { body: { text: msg, reason: "Ручное сообщение владельца", channel: "whatsapp_link" } }); reload(); onChanged(); })}>
                <MessageCircle className="h-4 w-4" /> На подтверждение (WhatsApp)
              </Button>
              <span className="text-xs text-slate-500">Сообщение появится в «Подтверждении действий»</span>
            </div>
          </Card>
          <ErrorBox error={a.error} />
        </div>

        <div className="space-y-4">
          <Field label="Этап сделки">
            <Select value={l.stage} onChange={(e) => patch({ stage: e.target.value })}>
              {["found", "researched", "verified", "proposal_ready", "awaiting_approval", "contacted", "replied", "negotiation", "won", "lost"].map((s) => (
                <option key={s} value={s}>{({ found: "Найден", researched: "Исследован", verified: "Проверен", proposal_ready: "Подготовлено предложение", awaiting_approval: "Ожидает подтверждения", contacted: "Связались", replied: "Получен ответ", negotiation: "Переговоры", won: "Сделка выиграна", lost: "Сделка проиграна" } as any)[s]}</option>
              ))}
            </Select>
          </Field>
          <Card title="Следующее действие" className="p-4">
            <div className="space-y-2">
              <Input value={next.next_action} onChange={(e) => setNext({ ...next, next_action: e.target.value })} placeholder="Перезвонить" />
              <Input type="datetime-local" value={next.next_action_at} onChange={(e) => setNext({ ...next, next_action_at: e.target.value })} />
              <Button size="sm" onClick={() => patch({ next_action: next.next_action, next_action_at: next.next_action_at ? new Date(next.next_action_at).toISOString() : null })}>Сохранить напоминание</Button>
            </div>
          </Card>
          <Card title="История общения" className="p-4">
            <div className="mb-2 flex gap-2">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Заметка / ответ клиента" />
              <Button size="sm" onClick={() => note && a.run(async () => { await api(`/crm/leads/${id}/activities`, { body: { kind: "note", text: note } }); setNote(""); reload(); })}>+</Button>
            </div>
            <Button size="sm" className="mb-3" onClick={() => note && a.run(async () => { await api(`/crm/leads/${id}/activities`, { body: { kind: "reply", text: note } }); setNote(""); reload(); onChanged(); })}>Записать как ответ клиента</Button>
            <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
              {[...l.activities].reverse().map((x: any) => (
                <li key={x.id} className="border-l-2 border-violet/40 pl-2"><div className="text-slate-500">{fmtDate(x.created_at)} · {x.actor}</div><div className="text-slate-200">{x.text}</div></li>
              ))}
            </ul>
          </Card>
          <Button variant="danger" size="sm" onClick={() => confirm("Удалить клиента из CRM?") && a.run(async () => { await api(`/crm/leads/${id}`, { method: "DELETE" }); onChanged(); onClose(); })}><Trash2 className="h-3.5 w-3.5" /> Удалить</Button>
        </div>
      </div>
    </Modal>
  );
}

function NewLead({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: "", city: "", category: "", address: "", website: "", phone: "", source_url: "", needs: "" });
  const a = useAction();
  return (
    <Modal open onClose={onClose} title="Новый клиент">
      <div className="grid gap-3 sm:grid-cols-2">
        {([["name", "Название"], ["city", "Город"], ["category", "Категория"], ["address", "Адрес"], ["website", "Сайт"], ["phone", "Телефон"], ["source_url", "Источник (ссылка)"]] as const).map(([k, label]) => (
          <Field key={k} label={label}><Input value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
        ))}
        <div className="sm:col-span-2"><Field label="Потребности"><Textarea value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} /></Field></div>
      </div>
      <ErrorBox error={a.error} />
      <Button className="mt-3" variant="primary" busy={a.busy} onClick={() => a.run(async () => {
        await api("/crm/leads", { body: { ...f, website: f.website || null, contacts: f.phone ? [{ kind: "phone", value: f.phone, source_url: f.source_url }] : [] } });
        onClose();
      })}>Добавить</Button>
    </Modal>
  );
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [sort, setSort] = useState("updated");
  const [tag, setTag] = useState("");
  const [creating, setCreating] = useState(false);
  const qs = new URLSearchParams({ q, sort, ...(stage && { stage }), ...(tag && { tag }) }).toString();
  const { data, reload } = useApi<any>(`/crm/leads?${qs}`);
  const openId = params.get("id");
  const totalValue = (data?.items || []).filter((l: any) => !["lost"].includes(l.stage)).reduce((s: number, l: any) => s + (l.estimated_value || 0), 0);
  return (
    <>
      <PageHeader title="CRM" subtitle="Клиенты, этапы сделок, история общения и напоминания" icon={<Users className="h-5 w-5" />}
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Клиент</Button>} />
      <Card className="mb-4 p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_200px_160px_140px]">
          <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><Input className="pl-9" placeholder="Поиск по названию, категории, адресу, заметкам" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Все этапы</option>{data?.stages.map((s: any) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="updated">Недавно изменённые</option><option value="score">По оценке</option><option value="name">По названию</option><option value="next_action">По напоминанию</option><option value="created">Новые</option>
          </Select>
          <Input placeholder="Тег" value={tag} onChange={(e) => setTag(e.target.value)} />
        </div>
      </Card>
      {!data ? <Spinner /> : data.items.length === 0 ? <Empty>Клиентов нет. Запустите поиск клиентов или импортируйте из obzvon.</Empty> : (
        <>
          <div className="mb-2 text-xs text-slate-500">Найдено: {data.items.length} · потенциальная сумма сделок: {fmtRub(totalValue)}</div>
          <div className="glass overflow-x-auto rounded-2xl">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-slate-500">
                <tr><th className="p-3">Компания</th><th className="p-3">Город</th><th className="p-3">Этап</th><th className="p-3">Оценка</th><th className="hidden p-3 md:table-cell">Следующее действие</th><th className="hidden p-3 lg:table-cell">Изменён</th></tr>
              </thead>
              <tbody>
                {data.items.map((l: any) => (
                  <tr key={l.id} onClick={() => router.push(`/crm/?id=${l.id}`)} className="cursor-pointer border-t border-line/60 transition hover:bg-violet/5">
                    <td className="p-3"><div className="font-medium text-white">{l.name}</div><div className="text-xs text-slate-500">{l.category}</div></td>
                    <td className="p-3 text-slate-300">{l.city}</td>
                    <td className="p-3"><Badge tone={STAGE_TONE[l.stage] || "slate"}>{l.stage_label}</Badge></td>
                    <td className="p-3"><span className={cx("tabular-nums", l.score >= 70 ? "text-emerald-300" : l.score >= 40 ? "text-violet-300" : "text-slate-400")}>{l.score}</span></td>
                    <td className="hidden p-3 text-xs text-slate-400 md:table-cell">{l.next_action ? `${l.next_action} · ${fmtDate(l.next_action_at)}` : "—"}</td>
                    <td className="hidden p-3 text-xs text-slate-500 lg:table-cell">{fmtDate(l.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {openId && <LeadModal id={Number(openId)} onClose={() => router.push("/crm/")} onChanged={reload} />}
      {creating && <NewLead onClose={() => { setCreating(false); reload(); }} />}
    </>
  );
}

export default function CrmPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
