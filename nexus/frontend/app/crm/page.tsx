"use client";
import { motion } from "framer-motion";
import { CalendarClock, Columns3, ExternalLink, GripVertical, List, ListTodo, MessageCircle, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Badge, Button, Empty, ErrorBox, Field, Gauge, Input, Modal, PageHeader, Segmented, Select, Spinner, Textarea, cx, type Tone } from "@/components/ui";
import { api, fmtDate, fmtRub } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const STAGE_LABEL: Record<string, string> = {
  found: "Найден", researched: "Исследован", verified: "Проверен", proposal_ready: "Подготовлено предложение", awaiting_approval: "Ожидает подтверждения",
  contacted: "Связались", replied: "Получен ответ", negotiation: "Переговоры", won: "Сделка выиграна", lost: "Сделка проиграна",
};
const STAGE_TONE: Record<string, Tone> = { won: "ok", lost: "bad", awaiting_approval: "violet", proposal_ready: "violet", contacted: "blue", replied: "cyan", negotiation: "warn", researched: "blue", verified: "cyan" };

/** Колонки Kanban. Каждая объединяет реальные этапы CRM; при перетаскивании ставится основной этап колонки. */
const COLUMNS: { key: string; title: string; stages: string[]; color: string }[] = [
  { key: "new", title: "Новый клиент", stages: ["found"], color: "#8a93b2" },
  { key: "research", title: "Исследован", stages: ["researched", "verified"], color: "#3478ff" },
  { key: "proposal", title: "Предложение готово", stages: ["proposal_ready", "awaiting_approval"], color: "#8957ff" },
  { key: "contact", title: "Контакт установлен", stages: ["contacted", "replied"], color: "#36dfff" },
  { key: "negotiation", title: "Переговоры", stages: ["negotiation"], color: "#ffb547" },
  { key: "won", title: "Сделка закрыта", stages: ["won"], color: "#2ee6a6" },
  { key: "lost", title: "Отказ", stages: ["lost"], color: "#ff5c7a" },
];

function LeadModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const { data: l, reload } = useApi<any>(`/crm/leads/${id}`);
  const a = useAction();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [next, setNext] = useState({ next_action: "", next_action_at: "" });
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (l) {
      setNext({ next_action: l.next_action || "", next_action_at: l.next_action_at ? l.next_action_at.slice(0, 16) : "" });
      if (!msg) setMsg(`Здравствуйте! Меня зовут Денис, я делаю сайты для малого бизнеса.${l.demo_url ? ` Сделал для «${l.name}» демо-версию сайта: ${l.demo_url}` : ""} Если интересно — расскажу подробнее.`);
    }
  }, [l]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return <Modal open onClose={onClose} title="Клиент"><Spinner /></Modal>;
  const patch = (body: any) => a.run(async () => { await api(`/crm/leads/${id}`, { method: "PATCH", body }); reload(); onChanged(); });
  return (
    <Modal open onClose={onClose} title={l.name} wide subtitle={<span className="mono">LEAD #{l.id} · {[l.category, l.city].filter(Boolean).join(" · ")}</span>}>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-4 rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <Gauge value={l.score} size={64} stroke={5} />
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5"><Badge tone={STAGE_TONE[l.stage] || "slate"}>{l.stage_label}</Badge>{l.tags.map((t: string) => <Badge key={t}>#{t}</Badge>)}</div>
              {l.score_reason && <div className="mt-1.5 text-xs leading-relaxed text-mute">{l.score_reason}</div>}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Info k="Адрес" v={l.address} />
            <Info k="Сайт" v={l.website ? <a className="text-[#8fd8ff] underline" href={l.website.startsWith("http") ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer">{l.website}</a> : "нет"} />
            <Info k="Источник" v={l.source_url ? <a className="break-all text-[#8fd8ff] underline" href={l.source_url} target="_blank" rel="noopener noreferrer nofollow">{l.source_url.slice(0, 50)}</a> : null} />
            <Info k="Демо-сайт" v={l.demo_url ? <a className="inline-flex items-center gap-1 text-[#8fd8ff] underline" href={l.demo_url} target="_blank" rel="noreferrer">открыть <ExternalLink className="h-3 w-3" /></a> : null} />
          </div>
          <div>
            <div className="label-hud mb-2">Публичные контакты</div>
            {l.contacts.length === 0 ? <div className="text-mute">—</div> : l.contacts.map((c: any) => (
              <div key={c.id} className="mb-1.5 flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.05]">
                <Phone className="h-3.5 w-3.5 text-cyan" /><span className="text-mute">{c.kind}</span><b className="mono font-medium text-white">{c.value}</b>
                {c.source_url && <a className="ml-auto text-xs text-mute underline" href={c.source_url} target="_blank" rel="noopener noreferrer nofollow">источник</a>}
              </div>
            ))}
          </div>
          <Field label="Возможные потребности"><Textarea defaultValue={l.needs} onBlur={(e) => e.target.value !== l.needs && patch({ needs: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Предлагаемая услуга"><Input defaultValue={l.offered_service} onBlur={(e) => e.target.value !== l.offered_service && patch({ offered_service: e.target.value })} /></Field>
            <Field label="Стоимость заказа, ₽"><Input type="number" defaultValue={l.estimated_value ?? ""} onBlur={(e) => patch({ estimated_value: e.target.value ? Number(e.target.value) : null })} /></Field>
          </div>
          <Field label="Заметки"><Textarea defaultValue={l.notes} onBlur={(e) => e.target.value !== l.notes && patch({ notes: e.target.value })} /></Field>

          <div className="rounded-2xl bg-violet/[0.06] p-4 ring-1 ring-violet/30">
            <div className="label-hud mb-2">Сообщение клиенту</div>
            <Textarea value={msg} onChange={(e) => { setMsg(e.target.value); setSent(false); }} className="min-h-[110px]" />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api(`/crm/leads/${id}/outreach`, { body: { text: msg, reason: "Ручное сообщение владельца", channel: "whatsapp_link" } }); setSent(true); reload(); onChanged(); })}>
                <MessageCircle className="h-4 w-4" /> На подтверждение (WhatsApp)
              </Button>
              <span className="text-xs text-mute">{sent ? "Добавлено в «Подтверждение действий»" : "Сообщение появится в «Подтверждении действий»"}</span>
            </div>
          </div>
          <ErrorBox error={a.error} />
        </div>

        <div className="space-y-4">
          <Field label="Этап сделки">
            <Select value={l.stage} onChange={(e) => patch({ stage: e.target.value })}>
              {Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <div className="label-hud mb-2 flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5 text-cyan" /> Следующее действие</div>
            <div className="space-y-2">
              <Input value={next.next_action} onChange={(e) => setNext({ ...next, next_action: e.target.value })} placeholder="Перезвонить" />
              <Input type="datetime-local" value={next.next_action_at} onChange={(e) => setNext({ ...next, next_action_at: e.target.value })} />
              <Button size="sm" onClick={() => patch({ next_action: next.next_action, next_action_at: next.next_action_at ? new Date(next.next_action_at).toISOString() : null })}>Сохранить напоминание</Button>
            </div>
          </div>
          <div className="rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.06]">
            <div className="label-hud mb-2">История взаимодействий</div>
            <div className="mb-2 flex gap-2">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Заметка / ответ клиента" />
              <Button size="sm" onClick={() => note && a.run(async () => { await api(`/crm/leads/${id}/activities`, { body: { kind: "note", text: note } }); setNote(""); reload(); })} title="Добавить заметку">+</Button>
            </div>
            <Button size="sm" className="mb-3" onClick={() => note && a.run(async () => { await api(`/crm/leads/${id}/activities`, { body: { kind: "reply", text: note } }); setNote(""); reload(); onChanged(); })}>Записать как ответ клиента</Button>
            <ul className="relative max-h-72 space-y-2.5 overflow-y-auto text-xs before:absolute before:bottom-1 before:left-[3px] before:top-1 before:w-px before:bg-white/10">
              {[...l.activities].reverse().map((x: any) => (
                <li key={x.id} className="relative pl-4">
                  <span className="absolute left-0 top-1.5 h-[7px] w-[7px] rounded-full bg-cyan shadow-[0_0_6px_#36dfff]" />
                  <div className="mono text-[10px] text-dim">{fmtDate(x.created_at)} · {x.actor}</div>
                  <div className="text-slate-200">{x.text}</div>
                </li>
              ))}
            </ul>
          </div>
          <Button variant="danger" size="sm" onClick={() => confirm("Удалить клиента из CRM?") && a.run(async () => { await api(`/crm/leads/${id}`, { method: "DELETE" }); onChanged(); onClose(); })}><Trash2 className="h-3.5 w-3.5" /> Удалить</Button>
        </div>
      </div>
    </Modal>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]"><div className="label-hud mb-1 !text-[9.5px]">{k}</div><div className="text-slate-200">{v || "—"}</div></div>;
}

function NewLead({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ name: "", city: "", category: "", address: "", website: "", phone: "", source_url: "", needs: "" });
  const a = useAction();
  return (
    <Modal open onClose={onClose} title="Новый клиент" subtitle="Только реальные данные из источника">
      <div className="grid gap-3 sm:grid-cols-2">
        {([["name", "Название"], ["city", "Город"], ["category", "Категория"], ["address", "Адрес"], ["website", "Сайт"], ["phone", "Телефон"], ["source_url", "Источник (ссылка)"]] as const).map(([k, label]) => (
          <Field key={k} label={label}><Input value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
        ))}
        <div className="sm:col-span-2"><Field label="Потребности"><Textarea value={f.needs} onChange={(e) => setF({ ...f, needs: e.target.value })} /></Field></div>
      </div>
      <ErrorBox error={a.error} />
      <Button className="mt-4 w-full" variant="primary" size="lg" busy={a.busy} onClick={() => a.run(async () => {
        await api("/crm/leads", { body: { ...f, website: f.website || null, contacts: f.phone ? [{ kind: "phone", value: f.phone, source_url: f.source_url }] : [] } });
        onClose();
      })}><Plus className="h-4 w-4" /> Добавить</Button>
    </Modal>
  );
}

function KanbanCard({ l, onOpen, onDragStart }: { l: any; onOpen: () => void; onDragStart: (e: React.DragEvent) => void }) {
  const phone = l.contacts.find((x: any) => x.kind === "phone" || x.kind === "whatsapp");
  return (
    <motion.div layout layoutId={`lead-${l.id}`} draggable onDragStart={onDragStart as any} onClick={onOpen}
      className="group cursor-grab rounded-2xl bg-[linear-gradient(160deg,rgba(26,31,52,0.95),rgba(14,17,30,0.95))] p-3 ring-1 ring-white/[0.07] transition hover:ring-cyan/40 active:cursor-grabbing"
      whileHover={{ y: -2 }}>
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 hidden h-4 w-4 shrink-0 text-dim opacity-0 transition group-hover:opacity-100 sm:block" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-white">{l.name}</div>
          <div className="truncate text-[11px] text-mute">{[l.category, l.city].filter(Boolean).join(" · ") || "—"}</div>
        </div>
        <span className={cx("mono text-xs", l.score >= 70 ? "text-ok" : l.score >= 40 ? "text-cyan" : "text-mute")}>{l.score}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {l.stage !== "found" && <Badge tone={STAGE_TONE[l.stage] || "slate"} className="!text-[10px]">{l.stage_label}</Badge>}
        {l.estimated_value ? <Badge tone="ok" className="!text-[10px]">{fmtRub(l.estimated_value)}</Badge> : null}
        {phone && <span className="mono truncate text-[10px] text-dim">{phone.value}</span>}
      </div>
      {l.next_action && <div className="mt-2 flex items-center gap-1 truncate rounded-lg bg-warn/[0.08] px-2 py-1 text-[10.5px] text-[#ffd79c]"><CalendarClock className="h-3 w-3 shrink-0" />{l.next_action} · {fmtDate(l.next_action_at)}</div>}
    </motion.div>
  );
}

function Kanban({ items, open, reload }: { items: any[]; open: (id: number) => void; reload: () => void }) {
  const [over, setOver] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [local, setLocal] = useState<any[]>(items);
  useEffect(() => setLocal(items), [items]);
  const drop = async (col: (typeof COLUMNS)[number], id: number) => {
    setOver(null);
    const lead = local.find((l) => l.id === id);
    if (!lead || col.stages.includes(lead.stage)) return;
    const stage = col.stages[0];
    setLocal((ls) => ls.map((l) => (l.id === id ? { ...l, stage, stage_label: STAGE_LABEL[stage] } : l)));
    try {
      await api(`/crm/leads/${id}`, { method: "PATCH", body: { stage } });
      setErr(null);
    } catch (e: any) {
      setErr(e.message);
    }
    reload();
  };
  return (
    <>
      <ErrorBox error={err} />
      <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-4 sm:mx-0 sm:px-0">
        {COLUMNS.map((col) => {
          const list = local.filter((l) => col.stages.includes(l.stage));
          const sum = list.reduce((s, l) => s + (l.estimated_value || 0), 0);
          return (
            <section key={col.key}
              onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
              onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
              onDrop={(e) => { e.preventDefault(); drop(col, Number(e.dataTransfer.getData("text/lead"))); }}
              className={cx("panel flex max-h-[70vh] w-[78vw] shrink-0 snap-start flex-col rounded-[20px] transition sm:w-[290px]", over === col.key && "ring-2 ring-cyan/60")}
              style={over === col.key ? { boxShadow: `0 0 40px -12px ${col.color}` } : undefined}>
              <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: col.color, boxShadow: `0 0 8px ${col.color}` }} />
                  <span className="text-sm font-medium text-white">{col.title}</span>
                  <span className="mono rounded-md bg-white/5 px-1.5 text-[11px] text-mute">{list.length}</span>
                </div>
                {sum > 0 && <span className="mono text-[10.5px] text-dim">{fmtRub(sum)}</span>}
              </header>
              <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                {list.map((l) => <KanbanCard key={l.id} l={l} onOpen={() => open(l.id)} onDragStart={(e) => { e.dataTransfer.setData("text/lead", String(l.id)); e.dataTransfer.effectAllowed = "move"; }} />)}
                {list.length === 0 && <div className="rounded-xl border border-dashed border-white/[0.08] p-4 text-center text-xs text-dim">Перетащите сюда</div>}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-dim">Перетаскивайте карточки между колонками (на компьютере). На телефоне этап меняется в карточке клиента. Колонки объединяют этапы CRM: например «Исследован» = исследован + проверен.</p>
    </>
  );
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [sort, setSort] = useState("updated");
  const [tag, setTag] = useState("");
  const [view, setView] = useState<"board" | "list" | "tasks">("board");
  const [creating, setCreating] = useState(false);
  useEffect(() => { const v = localStorage.getItem("nexus:crm-view"); if (v === "list" || v === "board" || v === "tasks") setView(v); }, []);
  const qs = new URLSearchParams({ q, sort: view === "tasks" ? "next_action" : sort, ...(stage && { stage }), ...(tag && { tag }) }).toString();
  const { data, reload } = useApi<any>(`/crm/leads?${qs}`);
  const openId = params.get("id");
  const items: any[] = data?.items || [];
  const active = items.filter((l) => !["lost"].includes(l.stage));
  const pipeline = active.reduce((s: number, l: any) => s + (l.estimated_value || 0), 0);
  const won = items.filter((l) => l.stage === "won");
  const tasks = items.filter((l) => l.next_action);
  const setV = (v: "board" | "list" | "tasks") => { setView(v); localStorage.setItem("nexus:crm-view", v); };
  const open = (id: number) => router.push(`/crm/?id=${id}`, { scroll: false });

  return (
    <>
      <PageHeader code="NX/06 · CRM" title="Управление клиентами" accent="blue" icon={<Users className="h-5 w-5" />}
        subtitle="Компании, контакты, этапы сделок, история общения, задачи и напоминания."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Клиент</Button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi l="Клиентов" v={String(items.length)} c="#36dfff" />
        <Kpi l="Сумма сделок в работе" v={fmtRub(pipeline)} c="#8957ff" />
        <Kpi l="Закрыто сделок" v={`${won.length} · ${fmtRub(won.reduce((s, l) => s + (l.estimated_value || 0), 0))}`} c="#2ee6a6" />
        <Kpi l="Задач с напоминанием" v={String(tasks.length)} c="#ffb547" />
      </div>

      <div className="panel mb-4 flex flex-col gap-2 rounded-[20px] p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-dim" /><Input className="pl-9" placeholder="Поиск по названию, категории, адресу, заметкам" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <Select value={stage} onChange={(e) => setStage(e.target.value)} className="lg:w-48"><option value="">Все этапы</option>{data?.stages.map((s: any) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} className="lg:w-48">
            <option value="updated">Недавно изменённые</option><option value="score">По оценке</option><option value="name">По названию</option><option value="next_action">По напоминанию</option><option value="created">Новые</option>
          </Select>
          <Input placeholder="Тег" value={tag} onChange={(e) => setTag(e.target.value)} className="col-span-2 sm:col-span-1 lg:w-32" />
        </div>
        <Segmented value={view} onChange={setV} items={[
          { key: "board", label: <><Columns3 className="h-3.5 w-3.5" /> Доска</>, title: "Kanban" },
          { key: "list", label: <><List className="h-3.5 w-3.5" /> Список</> },
          { key: "tasks", label: <><ListTodo className="h-3.5 w-3.5" /> Задачи</> },
        ]} />
      </div>

      {!data ? <Spinner /> : items.length === 0 ? <Empty icon={<Users className="h-5 w-5" />}>Клиентов нет. Запустите поиск клиентов или импортируйте из obzvon.</Empty> : view === "board" ? (
        <Kanban items={items} open={open} reload={reload} />
      ) : view === "list" ? (
        <div className="panel overflow-hidden rounded-[20px]">
          <div className="max-h-[70vh] overflow-auto">
            <table className="data-table">
              <thead><tr><th>Компания</th><th>Город</th><th>Этап</th><th>Оценка</th><th className="hidden md:table-cell">Следующее действие</th><th className="hidden lg:table-cell">Изменён</th></tr></thead>
              <tbody>
                {items.map((l: any) => (
                  <tr key={l.id} onClick={() => open(l.id)} className="cursor-pointer">
                    <td><div className="font-medium text-white">{l.name}</div><div className="text-xs text-mute">{l.category}</div></td>
                    <td className="text-slate-300">{l.city}</td>
                    <td><Badge tone={STAGE_TONE[l.stage] || "slate"}>{l.stage_label}</Badge></td>
                    <td><span className={cx("mono", l.score >= 70 ? "text-ok" : l.score >= 40 ? "text-cyan" : "text-mute")}>{l.score}</span></td>
                    <td className="hidden text-xs text-mute md:table-cell">{l.next_action ? `${l.next_action} · ${fmtDate(l.next_action_at)}` : "—"}</td>
                    <td className="mono hidden text-xs text-dim lg:table-cell">{fmtDate(l.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        tasks.length === 0 ? <Empty icon={<ListTodo className="h-5 w-5" />}>Напоминаний нет. Задайте «следующее действие» в карточке клиента.</Empty> : (
          <div className="space-y-2">
            {tasks.map((l) => {
              const overdue = l.next_action_at && new Date(l.next_action_at) < new Date();
              return (
                <button key={l.id} onClick={() => open(l.id)} className={cx("panel panel-hover flex w-full items-center gap-4 rounded-2xl p-4 text-left", overdue && "ring-1 ring-bad/40")}>
                  <CalendarClock className={cx("h-5 w-5 shrink-0", overdue ? "text-bad" : "text-warn")} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm text-white">{l.next_action}</div><div className="truncate text-xs text-mute">{l.name} · {l.stage_label}</div></div>
                  <span className={cx("mono shrink-0 text-xs", overdue ? "text-bad" : "text-mute")}>{overdue ? "просрочено · " : ""}{fmtDate(l.next_action_at)}</span>
                </button>
              );
            })}
          </div>
        )
      )}
      {openId && <LeadModal id={Number(openId)} onClose={() => router.push("/crm/", { scroll: false })} onChanged={reload} />}
      {creating && <NewLead onClose={() => { setCreating(false); reload(); }} />}
    </>
  );
}

function Kpi({ l, v, c }: { l: string; v: string; c: string }) {
  return (
    <div className="panel relative overflow-hidden rounded-2xl p-3.5">
      <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${c}, transparent)` }} />
      <div className="label-hud !text-[9.5px]">{l}</div>
      <div className="mono mt-1 truncate text-lg text-white">{v}</div>
    </div>
  );
}

export default function CrmPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
