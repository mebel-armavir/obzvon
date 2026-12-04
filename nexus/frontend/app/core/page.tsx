"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, Link2, Plus, Send, Trash2, Wrench } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Card, ErrorBox, Markdown, PageHeader, cx } from "@/components/ui";
import { api, fmtUsd } from "@/lib/api";
import { useApi } from "@/lib/hooks";

const SUGGESTIONS = [
  "Найди 20 компаний в Армавире, которым нужен сайт",
  "Какие ниши сейчас лучше всего подходят для продажи сайтов малому бизнесу?",
  "Покритикуй идею: продавать сайты шиномонтажам по подписке 790 ₽/мес",
  "Что мне сделать сегодня, чтобы получить первого клиента?",
];

export default function CorePage() {
  const convs = useApi<any[]>("/conversations");
  const [cid, setCid] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (cid === null && convs.data?.length) setCid(convs.data[0].id);
  }, [convs.data, cid]);

  useEffect(() => {
    if (cid) api(`/conversations/${cid}`).then((c) => setMessages(c.messages));
    else setMessages([]);
  }, [cid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const send = async (t = text) => {
    if (!t.trim() || busy) return;
    setError(null);
    let id = cid;
    if (!id) {
      id = (await api("/conversations", { body: {} })).id as number;
      setCid(id);
    }
    setMessages((m) => [...m, { id: Date.now(), role: "user", content: t }]);
    setText("");
    setBusy(true);
    try {
      const reply = await api(`/conversations/${id}/messages`, { body: { text: t } });
      setMessages((m) => [...m, reply]);
      convs.reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const newConv = async () => {
    const c = await api("/conversations", { body: {} });
    await convs.reload();
    setCid(c.id);
  };

  return (
    <>
      <PageHeader title="NEXUS CORE" subtitle="Главный ИИ-директор: отвечает, ищет в интернете, ставит задачи команде, спорит с плохими идеями" icon={<Brain className="h-5 w-5" />}
        actions={<Button onClick={newConv}><Plus className="h-4 w-4" /> Новый разговор</Button>} />
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="hidden max-h-[70vh] overflow-y-auto p-2 lg:block">
          {(convs.data || []).map((c) => (
            <div key={c.id} className={cx("group flex items-center gap-1 rounded-xl", cid === c.id && "bg-violet/15 ring-1 ring-violet/30")}>
              <button onClick={() => setCid(c.id)} className="flex-1 truncate px-3 py-2 text-left text-sm text-slate-300">{c.title}</button>
              <button className="p-2 text-slate-600 opacity-0 hover:text-red-300 group-hover:opacity-100" aria-label="Удалить"
                onClick={async () => { await api(`/conversations/${c.id}`, { method: "DELETE" }); if (cid === c.id) setCid(null); convs.reload(); }}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {convs.data?.length === 0 && <div className="p-3 text-xs text-slate-500">Разговоров пока нет</div>}
        </Card>

        <Card className="flex h-[calc(100vh-210px)] min-h-[480px] flex-col p-0">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 && !busy && (
              <div className="mx-auto max-w-xl py-10 text-center">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-violet/15 ring-1 ring-violet/40 glow-violet"><Brain className="h-7 w-7 text-violet-300" /></div>
                <p className="mb-5 text-slate-400">Поставьте задачу или задайте вопрос. Большие задачи CORE превратит в миссию для команды агентов.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl bg-white/5 p-3 text-left text-sm text-slate-300 ring-1 ring-white/10 transition hover:bg-violet/10 hover:ring-violet/30">{s}</button>
                  ))}
                </div>
              </div>
            )}
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cx("max-w-[85%] rounded-2xl px-4 py-3", m.role === "user" ? "bg-gradient-to-br from-violet-deep/70 to-electric/50 text-white" : "bg-white/[0.04] ring-1 ring-white/10")}>
                    {m.role === "user" ? <div className="whitespace-pre-wrap text-sm">{m.content}</div> : <Markdown>{m.content}</Markdown>}
                    {m.meta && <Meta meta={m.meta} />}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {busy && (
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <span className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-violet-300" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }} />)}</span>
                NEXUS CORE думает и при необходимости ищет в интернете…
              </div>
            )}
            <ErrorBox error={error} />
            <div ref={endRef} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-line p-3">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Напишите задачу…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="min-h-[44px] flex-1 resize-none rounded-xl bg-black/40 px-3 py-2.5 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-violet/60" />
            <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
          </form>
        </Card>
      </div>
    </>
  );
}

function Meta({ meta }: { meta: any }) {
  const [open, setOpen] = useState(false);
  const missions = meta.created?.missions || [];
  return (
    <div className="mt-3 space-y-2 border-t border-white/10 pt-2 text-xs text-slate-400">
      {missions.length > 0 && (
        <div className="flex flex-wrap gap-2">{missions.map((id: number) => <Link key={id} href={`/missions/?id=${id}`} className="rounded-lg bg-violet/15 px-2 py-1 text-violet-200">Миссия #{id} →</Link>)}</div>
      )}
      {meta.sources?.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1"><Link2 className="h-3 w-3" /> Источники:</div>
          <ul className="space-y-0.5">
            {meta.sources.slice(0, 8).map((s: any) => (
              <li key={s.url} className="truncate"><a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-300 hover:underline">{s.title || s.url}</a>{s.page_age && <span className="text-slate-500"> · {s.page_age}</span>}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex items-center gap-3">
        <span>Стоимость: {fmtUsd(meta.cost_usd)}</span>
        {meta.tool_calls?.length > 0 && <button onClick={() => setOpen(!open)} className="flex items-center gap-1 hover:text-slate-200"><Wrench className="h-3 w-3" /> Действия: {meta.tool_calls.length}</button>}
      </div>
      {open && <pre className="max-h-60 overflow-auto rounded-lg bg-black/40 p-2 text-[11px]">{JSON.stringify(meta.tool_calls, null, 2)}</pre>}
    </div>
  );
}
