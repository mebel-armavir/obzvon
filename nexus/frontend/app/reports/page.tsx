"use client";
import { FileText, RefreshCw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Markdown, PageHeader, Spinner, Tabs, cx } from "@/components/ui";
import { api, fmtDate } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const KINDS: Record<string, string> = { daily_report: "Ежедневный", weekly_report: "Еженедельный", mission_report: "Миссия", council_report: "Бизнес-совет", proposal: "КП", note: "Заметка", site: "Сайт" };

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

  return (
    <>
      <PageHeader title="Отчёты" subtitle="Ежедневные и еженедельные отчёты, отчёты миссий и бизнес-совета. Время отправки — в настройках" icon={<FileText className="h-5 w-5" />}
        actions={<><Button busy={a.busy} onClick={() => gen("daily")}><RefreshCw className="h-4 w-4" /> Отчёт за день</Button><Button busy={a.busy} onClick={() => gen("weekly")}>Отчёт за неделю</Button></>} />
      <ErrorBox error={a.error} />
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div>
          <Tabs value={tab} onChange={setTab} items={[{ key: "reports", label: "Регулярные" }, { key: "missions", label: "Миссии" }, { key: "other", label: "Прочее" }]} />
          {!list.data ? <Spinner /> : list.data.length === 0 ? <Empty>Документов нет</Empty> : (
            <div className="space-y-1.5">
              {list.data.map((d) => (
                <button key={d.id} onClick={() => router.push(`/reports/?id=${d.id}`)} className={cx("glass block w-full rounded-xl p-3 text-left text-sm transition hover:ring-1 hover:ring-violet/40", String(d.id) === id && "ring-1 ring-violet/60")}>
                  <div className="mb-1 flex items-center justify-between"><Badge tone="violet">{KINDS[d.kind] || d.kind}</Badge><span className="text-xs text-slate-500">{fmtDate(d.created_at)}</span></div>
                  <div className="truncate text-slate-200">{d.title}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <Card>{!id ? <Empty>Выберите документ слева</Empty> : !doc.data ? <Spinner /> : <Markdown>{doc.data.content}</Markdown>}</Card>
      </div>
    </>
  );
}

export default function ReportsPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
