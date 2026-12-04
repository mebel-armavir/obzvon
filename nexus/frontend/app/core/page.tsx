"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, ChevronDown, History, Link2, MessageSquarePlus, PanelLeft, Send, SlidersHorizontal, Trash2, Wrench } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, ErrorBox, Markdown, Notice, Switch, cx } from "@/components/ui";
import { api, fmtDate, fmtUsd } from "@/lib/api";
import { CORE_LABEL, coreStateFrom } from "@/lib/core";
import { useApi } from "@/lib/hooks";

const CoreScene = dynamic(() => import("@/components/three/CoreScene"), { ssr: false, loading: () => <div className="h-full w-full" /> });

const SUGGESTIONS = [
  "Найди 20 компаний в Армавире, которым нужен сайт",
  "Какие ниши сейчас лучше всего подходят для продажи сайтов малому бизнесу?",
  "Покритикуй идею: продавать сайты шиномонтажам по подписке 790 ₽/мес",
  "Что мне сделать сегодня, чтобы получить первого клиента?",
];

export default function CorePage() {
  const convs = useApi<any[]>("/conversations");
  const dash = useApi<any>("/dashboard", 20000);
  const [cid, setCid] = useState<number | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState(false);
  const [settings, setSettings] = useState(false);
  const [showTech, setShowTech] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setShowTech(localStorage.getItem("nexus:chat-tech") !== "off"); }, []);
  useEffect(() => {
    if (cid === null && convs.data?.length) setCid(convs.data[0].id);
  }, [convs.data, cid]);
  useEffect(() => {
    if (cid) api(`/conversations/${cid}`).then((c) => setMessages(c.messages));
    else setMessages([]);
  }, [cid]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);
  useEffect(() => {
    const t = taRef.current;
    if (t) { t.style.height = "0px"; t.style.height = `${Math.min(200, t.scrollHeight)}px`; }
  }, [text]);

  const d = dash.data;
  const state = coreStateFrom(d, busy);
  const label = CORE_LABEL[state];

  const send = async (t = text) => {
    if (!t.trim() || busy) return;
    setError(null);
    let id = cid;
    if (!id) {
      id = (await api("/conversations", { body: {} })).id as number;
      setCid(id);
    }
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: t, created_at: new Date().toISOString() }]);
    setText("");
    setBusy(true);
    try {
      const reply = await api(`/conversations/${id}/messages`, { body: { text: t } });
      setMessages((m) => [...m, reply]);
      convs.reload();
      window.dispatchEvent(new Event("nexus:status"));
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
    setSide(false);
  };
  const delConv = async (id: number) => {
    if (!confirm("Удалить разговор вместе с историей?")) return;
    await api(`/conversations/${id}`, { method: "DELETE" });
    if (cid === id) setCid(null);
    convs.reload();
  };
  const title = convs.data?.find((c) => c.id === cid)?.title;

  const history = (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between px-1">
        <span className="label-hud flex items-center gap-2"><History className="h-3.5 w-3.5" /> История</span>
        <button onClick={newConv} className="grid h-8 w-8 place-items-center rounded-lg text-cyan ring-1 ring-cyan/30 transition hover:bg-cyan/10" aria-label="Новый разговор" title="Новый разговор"><MessageSquarePlus className="h-4 w-4" /></button>
      </div>
      <div className="-mx-1 flex-1 space-y-1 overflow-y-auto px-1">
        {(convs.data || []).map((c) => (
          <div key={c.id} className={cx("group relative flex items-center rounded-xl transition", cid === c.id ? "bg-[linear-gradient(100deg,rgba(137,87,255,0.22),rgba(52,120,255,0.08))] ring-1 ring-violet/40" : "hover:bg-white/[0.04]")}>
            {cid === c.id && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-cyan shadow-[0_0_10px_#36dfff]" />}
            <button onClick={() => { setCid(c.id); setSide(false); }} className="min-w-0 flex-1 px-3 py-2.5 text-left">
              <div className="truncate text-sm text-slate-200">{c.title}</div>
              <div className="mono text-[10px] text-dim">{fmtDate(c.updated_at)}</div>
            </button>
            <button className="mr-1 p-2 text-dim opacity-100 transition hover:text-bad sm:opacity-0 sm:group-hover:opacity-100" aria-label="Удалить разговор" onClick={() => delConv(c.id)}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {convs.data?.length === 0 && <div className="px-2 py-4 text-xs text-mute">Разговоров пока нет</div>}
      </div>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[270px_1fr]">
      <aside className="panel hidden h-[calc(100vh-140px)] min-h-[520px] rounded-[22px] p-3 lg:block">{history}</aside>

      <AnimatePresence>
        {side && (
          <motion.div className="fixed inset-0 z-[55] bg-black/70 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSide(false)}>
            <motion.div initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-[84vw] max-w-[320px] bg-[#0b0d16] p-3 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
              {history}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <section className="panel relative flex h-[calc(100dvh-180px)] min-h-[520px] flex-col overflow-hidden rounded-[22px] lg:h-[calc(100vh-140px)]">
        {/* Шапка чата */}
        <header className="relative z-10 flex items-center gap-3 border-b border-white/[0.06] bg-[#0a0c16]/70 px-3 py-2.5 backdrop-blur sm:px-4">
          <button onClick={() => setSide(true)} className="grid h-9 w-9 place-items-center rounded-xl ring-1 ring-white/10 lg:hidden" aria-label="История разговоров"><PanelLeft className="h-4 w-4" /></button>
          <div className="relative h-12 w-12 shrink-0">
            <CoreScene state={state} compact interactive={false} className="absolute -inset-3" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display truncate font-semibold text-white">NEXUS CORE</span>
              <span className="mono hidden truncate rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-mute ring-1 ring-white/10 sm:inline">{d?.ai?.core_model || "…"}</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5" style={{ color: label.color }}><span className={cx("h-1.5 w-1.5 rounded-full", (busy || state === "working") && "pulse-dot")} style={{ background: label.color, color: label.color }} />{label.title}</span>
              <span className={cx("hidden sm:inline", d?.ai?.ready ? "text-ok" : "text-warn")}>{d ? (d.ai.ready ? "● API подключён" : "● API не подключён") : ""}</span>
            </div>
          </div>
          <div className="relative">
            <button onClick={() => setSettings(!settings)} className="grid h-9 w-9 place-items-center rounded-xl text-mute ring-1 ring-white/10 transition hover:text-white hover:ring-cyan/40" aria-label="Настройки разговора"><SlidersHorizontal className="h-4 w-4" /></button>
            <AnimatePresence>
              {settings && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSettings(false)} />
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="panel absolute right-0 z-30 mt-2 w-72 space-y-3 rounded-2xl p-4 text-sm">
                    <div className="label-hud">Настройки разговора</div>
                    <label className="flex items-center justify-between gap-3"><span className="text-slate-200">Источники, стоимость и действия под ответами</span>
                      <Switch on={showTech} onChange={(v) => { setShowTech(v); localStorage.setItem("nexus:chat-tech", v ? "on" : "off"); }} /></label>
                    <Button size="sm" className="w-full" onClick={() => { setSettings(false); newConv(); }}><MessageSquarePlus className="h-3.5 w-3.5" /> Новый разговор</Button>
                    {cid && <Button size="sm" variant="danger" className="w-full" onClick={() => { setSettings(false); delConv(cid); }}><Trash2 className="h-3.5 w-3.5" /> Удалить этот разговор</Button>}
                    <p className="text-[11px] leading-relaxed text-dim">Модели и лимиты настраиваются в разделе <Link className="text-cyan" href="/settings/">Настройки</Link> и в карточке агента.</p>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Лента сообщений */}
        <div className="relative flex-1 overflow-y-auto px-3 py-5 sm:px-6">
          {title && messages.length > 0 && <div className="mb-5 text-center"><span className="label-hud rounded-full bg-white/[0.03] px-3 py-1 ring-1 ring-white/[0.06]">{title}</span></div>}
          {messages.length === 0 && !busy && (
            <div className="mx-auto flex max-w-2xl flex-col items-center py-4 text-center">
              <div className="relative h-56 w-56 sm:h-64 sm:w-64">
                <CoreScene state={state} compact interactive={false} className="absolute inset-0" />
              </div>
              <h2 className="font-display mt-2 text-2xl font-semibold text-white">Чем займёмся?</h2>
              <p className="mb-6 mt-2 max-w-md text-sm leading-relaxed text-mute">Поставьте задачу или задайте вопрос. Большие задачи CORE превратит в миссию для команды агентов. Плохие идеи — покритикует.</p>
              {d && !d.ai.ready && <Notice tone="warn" className="mb-5 text-left">ИИ не подключён: ответов не будет, пока не задан ключ <code className="mono">ANTHROPIC_API_KEY</code>. Сообщение вернёт понятную ошибку.</Notice>}
              <div className="grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s, i) => (
                  <motion.button key={s} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }} onClick={() => send(s)}
                    className="group rounded-2xl bg-white/[0.025] p-3.5 text-left text-sm text-slate-300 ring-1 ring-white/[0.07] transition hover:bg-violet/10 hover:text-white hover:ring-violet/40">
                    <span className="mr-1 text-cyan transition group-hover:mr-2">›</span>{s}
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          <div className="mx-auto max-w-3xl space-y-5">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div key={m.id} layout="position" initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className={cx("flex gap-3", m.role === "user" ? "justify-end" : "justify-start")}>
                  {m.role !== "user" && (
                    <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[radial-gradient(circle_at_30%_25%,#b9a3ff,#5b2fd6_55%,#1a1240)] shadow-[0_0_18px_-4px_rgba(137,87,255,0.9)] ring-1 ring-white/15">
                      <Brain className="h-4 w-4 text-white" />
                    </div>
                  )}
                  <div className={cx("min-w-0", m.role === "user" ? "max-w-[88%] sm:max-w-[75%]" : "max-w-[92%] flex-1 sm:max-w-[85%]")}>
                    {m.role === "user" ? (
                      <div className="rounded-2xl rounded-tr-md bg-[linear-gradient(135deg,#5b2fd6,#3478ff)] px-4 py-3 text-sm leading-relaxed text-white shadow-[0_12px_30px_-14px_rgba(52,120,255,0.9)]">
                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                      </div>
                    ) : (
                      <div className="rounded-2xl rounded-tl-md bg-white/[0.035] px-4 py-3 ring-1 ring-white/[0.08]">
                        <Markdown>{m.content}</Markdown>
                        {m.meta && showTech && <Meta meta={m.meta} />}
                      </div>
                    )}
                    <div className={cx("mono mt-1 text-[10px] text-dim", m.role === "user" && "text-right")}>{m.created_at ? fmtDate(m.created_at) : ""}</div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {busy && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-[radial-gradient(circle_at_30%_25%,#b9a3ff,#5b2fd6_55%,#1a1240)] ring-1 ring-white/15"><Brain className="h-4 w-4 animate-pulse text-white" /></div>
                <div className="relative overflow-hidden rounded-2xl rounded-tl-md bg-white/[0.035] px-4 py-3 ring-1 ring-cyan/25">
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <span className="flex items-end gap-[3px]">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <motion.span key={i} className="w-[3px] rounded-full bg-gradient-to-t from-violet to-cyan" animate={{ height: [4, 14, 4] }} transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.12 }} />
                      ))}
                    </span>
                    NEXUS CORE формирует ответ и при необходимости ищет в интернете…
                  </div>
                  <div className="skeleton absolute inset-x-0 bottom-0 h-px" />
                </div>
              </motion.div>
            )}
            <ErrorBox error={error} />
            <div ref={endRef} />
          </div>
        </div>

        {/* Поле ввода */}
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="relative border-t border-white/[0.06] bg-[#080a13]/80 p-3 backdrop-blur sm:p-4">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl bg-[#05060a]/80 p-2 ring-1 ring-white/10 transition focus-within:shadow-[0_0_0_4px_rgba(54,223,255,0.07),0_0_30px_-10px_rgba(54,223,255,0.6)] focus-within:ring-cyan/50">
            <textarea ref={taRef} value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Напишите задачу для NEXUS CORE…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="max-h-[200px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] leading-relaxed text-white placeholder:text-dim focus:outline-none" />
            <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()} className="h-10 w-10 !px-0" title="Отправить"><Send className="h-4 w-4" /></Button>
          </div>
          <div className="mx-auto mt-1.5 hidden max-w-3xl justify-between text-[10.5px] text-dim sm:flex">
            <span>Enter — отправить · Shift+Enter — новая строка</span>
            <span>Внешние действия ИИ выполняются только после вашего подтверждения</span>
          </div>
        </form>
      </section>
    </div>
  );
}

function Meta({ meta }: { meta: any }) {
  const [open, setOpen] = useState(false);
  const missions = meta.created?.missions || [];
  return (
    <div className="mt-3 space-y-2 border-t border-white/[0.07] pt-2.5 text-xs text-mute">
      {missions.length > 0 && (
        <div className="flex flex-wrap gap-2">{missions.map((id: number) => <Link key={id} href={`/missions/?id=${id}`} className="rounded-lg bg-violet/15 px-2 py-1 text-[#d9ccff] ring-1 ring-violet/35 transition hover:bg-violet/25">Миссия #{id} →</Link>)}</div>
      )}
      {meta.sources?.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1 text-slate-300"><Link2 className="h-3 w-3" /> Источники · {meta.sources.length}</div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {meta.sources.slice(0, 8).map((s: any) => (
              <li key={s.url} className="truncate rounded-lg bg-black/25 px-2 py-1 ring-1 ring-white/5">
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-[#8fd8ff] hover:underline">{s.title || s.url}</a>{s.page_age && <span className="text-dim"> · {s.page_age}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex items-center gap-3">
        <span className="mono">Стоимость: {fmtUsd(meta.cost_usd)}</span>
        {meta.tool_calls?.length > 0 && (
          <button onClick={() => setOpen(!open)} className="flex items-center gap-1 transition hover:text-slate-200">
            <Wrench className="h-3 w-3" /> Действия: {meta.tool_calls.length} <ChevronDown className={cx("h-3 w-3 transition", open && "rotate-180")} />
          </button>
        )}
      </div>
      {open && <pre className="mono max-h-60 overflow-auto rounded-xl bg-black/40 p-3 text-[11px] text-slate-300 ring-1 ring-white/5">{JSON.stringify(meta.tool_calls, null, 2)}</pre>}
    </div>
  );
}

