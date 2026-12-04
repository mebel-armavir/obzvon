"use client";
import { motion } from "framer-motion";
import { BookOpen, Brain, Pin, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Empty, ErrorBox, Field, Input, Modal, PageHeader, Spinner, Switch, Textarea, Select, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const KIND_COLOR = ["#8957ff", "#36dfff", "#3478ff", "#2ee6a6", "#ffb547", "#ff6fb1", "#b48cff", "#e9c46a"];

export default function KnowledgePage() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const { data, reload } = useApi<any>(`/memory?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ""}`);
  const [edit, setEdit] = useState<any>(null);
  const a = useAction();
  const kinds: [string, string][] = data ? Object.entries(data.kinds) as any : [];
  const colorOf = (k: string) => KIND_COLOR[Math.max(0, kinds.findIndex(([x]) => x === k)) % KIND_COLOR.length];

  const save = () => a.run(async () => {
    const body = { kind: edit.kind, title: edit.title, content: edit.content, source: edit.source || "owner", pinned: !!edit.pinned, tags: edit.tags || [] };
    if (edit.id) await api(`/memory/${edit.id}`, { method: "PATCH", body });
    else {
      const r = await api("/memory", { body });
      if (r.duplicate) throw new Error("Такая запись уже есть в памяти");
    }
    setEdit(null);
    reload();
  });
  const items: any[] = data?.items || [];
  const pinned = items.filter((m) => m.pinned);
  const rest = items.filter((m) => !m.pinned);

  return (
    <>
      <PageHeader code="NX/12 · Memory Core" title="База знаний" accent="violet" icon={<BookOpen className="h-5 w-5" />}
        subtitle="Общая долговременная память команды: предпочтения, цели, решения, исследования, выводы. Каждая запись — с датой и источником."
        actions={<Button variant="primary" onClick={() => setEdit({ kind: "preference", title: "", content: "", source: "owner" })}><Plus className="h-4 w-4" /> Запись</Button>} />

      <div className="grid gap-5 lg:grid-cols-[250px_1fr]">
        {/* индекс памяти */}
        <aside className="h-fit lg:sticky lg:top-24"><div className="panel rounded-[22px] p-4">
          <div className="relative mb-3"><Search className="absolute left-3 top-3 h-4 w-4 text-dim" /><Input className="pl-9" placeholder="Поиск по памяти" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="label-hud mb-2 flex items-center gap-1.5"><Brain className="h-3 w-3" /> Разделы памяти</div>
          <div className="flex flex-wrap gap-1.5 lg:flex-col">
            <KindBtn active={!kind} onClick={() => setKind("")} color="#8a93b2">Все записи</KindBtn>
            {kinds.map(([k, v], i) => <KindBtn key={k} active={kind === k} onClick={() => setKind(k)} color={KIND_COLOR[i % KIND_COLOR.length]}>{v}</KindBtn>)}
          </div>
          <div className="mt-4 rounded-xl bg-white/[0.02] p-3 text-[11px] leading-relaxed text-dim ring-1 ring-white/[0.05]">Закреплённые записи передаются агентам в каждой задаче. Остальные находятся поиском, когда нужны.</div>
        </div></aside>

        <div>
          {!data ? <Spinner /> : items.length === 0 ? <Empty icon={<Brain className="h-5 w-5" />}>Память пуста. Добавьте свои цели и предпочтения — агенты учитывают их в каждой задаче.</Empty> : (
            <>
              {pinned.length > 0 && (
                <div className="mb-5">
                  <div className="label-hud mb-2 flex items-center gap-1.5 !text-[#cdbbff]"><Pin className="h-3 w-3" /> Закреплено · всегда в контексте агентов</div>
                  <div className="grid gap-3 md:grid-cols-2">{pinned.map((m, i) => <MemCard key={m.id} m={m} i={i} color={colorOf(m.kind)} onClick={() => setEdit(m)} />)}</div>
                </div>
              )}
              <div className="columns-1 gap-3 md:columns-2 [&>*]:mb-3">
                {rest.map((m, i) => <MemCard key={m.id} m={m} i={i} color={colorOf(m.kind)} onClick={() => setEdit(m)} />)}
              </div>
            </>
          )}
        </div>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Редактировать запись" : "Новая запись"}>
        {edit && data && (
          <div className="space-y-3">
            <Field label="Тип"><Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{kinds.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Заголовок"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Содержание"><Textarea className="min-h-[140px]" value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} /></Field>
            <Field label="Источник"><Input value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /></Field>
            <div className="flex items-center gap-3 text-sm text-slate-200"><Switch on={!!edit.pinned} onChange={(v) => setEdit({ ...edit, pinned: v })} /> Закрепить (всегда передаётся агентам)</div>
            <ErrorBox error={a.error} />
            <div className="flex gap-2">
              <Button variant="primary" busy={a.busy} onClick={save}>Сохранить</Button>
              {edit.id && <Button variant="danger" onClick={() => a.run(async () => { await api(`/memory/${edit.id}`, { method: "DELETE" }); setEdit(null); reload(); })}><Trash2 className="h-4 w-4" /> Удалить</Button>}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function KindBtn({ active, onClick, color, children }: { active: boolean; onClick: () => void; color: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cx("flex items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition", active ? "bg-white/[0.07] text-white ring-1 ring-white/10" : "text-mute hover:bg-white/[0.03] hover:text-slate-200")}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color, boxShadow: active ? `0 0 8px ${color}` : "none" }} />{children}
    </button>
  );
}

function MemCard({ m, i, color, onClick }: { m: any; i: number; color: string; onClick: () => void }) {
  return (
    <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }} onClick={onClick}
      className="panel panel-hover relative block w-full break-inside-avoid overflow-hidden rounded-[18px] p-4 text-left">
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <Badge tone="slate"><span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />{m.kind_label}</Badge>
        {m.pinned && <Pin className="h-3.5 w-3.5 text-[#cdbbff]" />}
        <span className="mono text-[10.5px] text-dim">{fmtDate(m.updated_at)} · {m.created_by}</span>
      </div>
      <div className="font-medium text-white">{m.title}</div>
      <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-sm text-mute">{m.content}</p>
      <div className="mono mt-2 truncate text-[10.5px] text-dim">источник: {m.source}</div>
    </motion.button>
  );
}
