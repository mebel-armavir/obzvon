"use client";
import { CalendarDays, FileText, RefreshCw, ScrollText } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Empty, ErrorBox, Markdown, PageHeader, Spinner, Tabs, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const KINDS: Record<string, { l: string; c: string }> = {
  daily_report: { l: "Ежедневный", c: "#36dfff" }, weekly_report: { l: "Еженедельный", c: "#3478ff" }, mission_report: { l: "Миссия", c: "#8957ff" },
  council_report: { l: "Бизнес-совет", c: "#b48cff" }, proposal: { l: "КП", c: "#ffb547" }, note: { l: "Заметка", c: "#8a93b2" }, site: { l: "Сайт", c: "#5fa8ff" },
};

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<"reports" | "missions" | "other">("reports");
  const kinds = { reports: "daily_report,weekly_report", missions: "mission_report,council_report", other: "proposal,note" }[tab];
  const list = useApi<any[]>(`/documents?kind=${kinds}`, 15000);
  const id = params.get("id");
  const doc = useApi<any>(id ? `/documents/${id}` : null);
  const a = useAction();
  const gen = (kind: string) => a.run(async () => { const r = await api("/reports/generate", { body: { kind } }); list.reload(); router.push(`/reports/?id=${r.id}`); });
  const k = doc.data ? KINDS[doc.data.kind] : null;

  return (
    <>
      <PageHeader code="NX/13 · Reports" title="Отчёты" accent="cyan" icon={<FileText className="h-5 w-5" />}
        subtitle="Ежедневные и еженедельные отчёты, отчёты миссий и бизнес-совета. Время отправки — в настройках."
        actions={<><Button busy={a.busy} onClick={() => gen("daily")}><RefreshCw className="h-4 w-4" /> За день</Button><Button variant="cyan" busy={a.busy} onClick={() => gen("weekly")}><CalendarDays className="h-4 w-4" /> За неделю</Button></>} />
      <ErrorBox error={a.error} />
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        {/* архив */}
        <div className={cx(id && "hidden lg:block")}>
          <Tabs value={tab} onChange={setTab} items={[{ key: "reports", label: "Регулярные" }, { key: "missions", label: "Миссии" }, { key: "other", label: "Прочее" }]} />
          {!list.data ? <Spinner /> : list.data.length === 0 ? <Empty icon={<ScrollText className="h-5 w-5" />}>Документов нет</Empty> : (
            <ol className="relative space-y-1.5 before:absolute before:bottom-3 before:left-[9px] before:top-3 before:w-px before:bg-white/10">
              {list.data.map((d) => {
                const kk = KINDS[d.kind] || { l: d.kind, c: "#8a93b2" };
                const on = String(d.id) === id;
                return (
                  <li key={d.id} className="relative pl-7">
                    <span className="absolute left-[5px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-[#05060a]" style={{ background: kk.c, boxShadow: on ? `0 0 10px ${kk.c}` : "none" }} />
                    <button onClick={() => router.push(`/reports/?id=${d.id}`)}
                      className={cx("panel panel-hover block w-full rounded-2xl p-3 text-left text-sm transition", on && "!bg-white/[0.06] ring-1 ring-cyan/40")}>
                      <div className="mb-0.5 flex items-center justify-between gap-2"><span className="label-hud !text-[9.5px]" style={{ color: kk.c }}>{kk.l}</span><span className="mono text-[10.5px] text-dim">{fmtDate(d.created_at)}</span></div>
                      <div className="truncate text-slate-200">{d.title}</div>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        {/* «лист» документа */}
        <article className={cx("panel hud-corners relative min-h-[50vh] overflow-hidden rounded-[24px]", !id && "hidden lg:block")}>
          <i className="hc tl" /><i className="hc tr" /><i className="hc bl" /><i className="hc br" />
          {!id ? <div className="grid h-full min-h-[50vh] place-items-center"><Empty icon={<FileText className="h-5 w-5" />}>Выберите документ слева</Empty></div> : !doc.data ? <Spinner /> : (
            <>
              <header className="border-b border-white/[0.06] bg-black/30 px-5 py-4 sm:px-8">
                <button className="mb-2 text-xs text-cyan lg:hidden" onClick={() => router.push("/reports/")}>← к списку</button>
                <div className="flex flex-wrap items-center gap-2"><span className="label-hud" style={{ color: k?.c }}>{k?.l || doc.data.kind}</span><span className="mono text-[11px] text-dim">DOC-{doc.data.id} · {fmtDate(doc.data.created_at)}</span></div>
                <h2 className="font-display mt-1 text-xl font-semibold text-white">{doc.data.title}</h2>
              </header>
              <div className="px-5 py-5 sm:px-8"><Markdown>{doc.data.content}</Markdown></div>
            </>
          )}
        </article>
      </div>
    </>
  );
}

export default function ReportsPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
