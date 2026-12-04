"use client";
import { BookOpen, Pin, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

export default function KnowledgePage() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const { data, reload } = useApi<any>(`/memory?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ""}`);
  const [edit, setEdit] = useState<any>(null);
  const a = useAction();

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

  return (
    <>
      <PageHeader title="База знаний" subtitle="Общая долговременная память команды: предпочтения, цели, решения, исследования, выводы. Каждая запись — с датой и источником" icon={<BookOpen className="h-5 w-5" />}
        actions={<Button variant="primary" onClick={() => setEdit({ kind: "preference", title: "", content: "", source: "owner" })}><Plus className="h-4 w-4" /> Запись</Button>} />
      <Card className="mb-4 p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_220px]">
          <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><Input className="pl-9" placeholder="Поиск по памяти" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Все типы</option>{data && Object.entries(data.kinds).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</Select>
        </div>
      </Card>
      {!data ? <Spinner /> : data.items.length === 0 ? <Empty>Память пуста. Добавьте свои цели и предпочтения — агенты учитывают их в каждой задаче.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.items.map((m: any) => (
            <Card key={m.id} className={cx("cursor-pointer p-4 hover:ring-1 hover:ring-violet/40", m.pinned && "ring-1 ring-violet/40")}>
              <div onClick={() => setEdit(m)}>
                <div className="mb-1 flex flex-wrap items-center gap-2"><Badge tone="violet">{m.kind_label}</Badge>{m.pinned && <Pin className="h-3.5 w-3.5 text-violet-300" />}<span className="text-xs text-slate-500">{fmtDate(m.updated_at)} · {m.created_by}</span></div>
                <div className="font-medium text-white">{m.title}</div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-slate-400">{m.content}</p>
                <div className="mt-2 truncate text-xs text-slate-500">Источник: {m.source}</div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Редактировать запись" : "Новая запись"}>
        {edit && data && (
          <div className="space-y-3">
            <Field label="Тип"><Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{Object.entries(data.kinds).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Заголовок"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Содержание"><Textarea className="min-h-[140px]" value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} /></Field>
            <Field label="Источник"><Input value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!edit.pinned} onChange={(e) => setEdit({ ...edit, pinned: e.target.checked })} /> Закрепить (всегда передаётся агентам)</label>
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
