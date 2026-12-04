"use client";
import { Check, FlaskConical, FolderPlus, Lightbulb, Scale, Search, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Spinner, Tabs, Textarea, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";

const DIFF: Record<string, string> = { low: "Низкая", medium: "Средняя", high: "Высокая" };

export default function OpportunitiesPage() {
  const [tab, setTab] = useState<"active" | "saved" | "rejected" | "all">("active");
  const { data, reload } = useApi<any>("/opportunities", 15000);
  const [sel, setSel] = useState<number[]>([]);
  const [open, setOpen] = useState<any>(null);
  const [compare, setCompare] = useState(false);
  const [scan, setScan] = useState(false);
  const [focus, setFocus] = useState("");
  const a = useAction();
  if (!data) return <Spinner />;
  const items = data.items.filter((o: any) => tab === "all" || (tab === "active" ? !["rejected"].includes(o.status) : o.status === tab));
  const act = (path: string, body: any = {}, method = "POST") => a.run(async () => { await api(path, { method, body }); reload(); setOpen(null); });
  const chosen = data.items.filter((o: any) => sel.includes(o.id));

  return (
    <>
      <PageHeader title="Бизнес-возможности" subtitle="Сканер идей с прозрачной оценкой: спрос только со ссылками, выручка — с допущениями" icon={<Lightbulb className="h-5 w-5" />}
        actions={<>
          {sel.length >= 2 && <Button onClick={() => setCompare(true)}><Scale className="h-4 w-4" /> Сравнить ({sel.length})</Button>}
          <Button variant="primary" onClick={() => setScan(true)}><Search className="h-4 w-4" /> Найти возможности</Button>
        </>} />
      <Card className="mb-4 p-4">
        <div className="text-xs text-slate-400">Формула оценки (0–100): {Object.entries(data.weights).map(([k, w]: any) => `${data.weight_labels[k]} ${Math.round(w * 100)}%`).join(" · ")}. Каждая подоценка 1–5; без ссылок на спрос подоценка спроса = 1.</div>
      </Card>
      <Tabs value={tab} onChange={setTab} items={[{ key: "active", label: "Актуальные" }, { key: "saved", label: "Сохранённые" }, { key: "rejected", label: "Отклонённые" }, { key: "all", label: "Все" }]} />
      <ErrorBox error={a.error} />
      {items.length === 0 ? <Empty>Идей пока нет. Запустите поиск — агенты «Бизнес-партнёр» и «Охотник за трендами» исследуют рынок.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((o: any) => (
            <Card key={o.id} className="p-4">
              <div className="flex items-start gap-3">
                <input type="checkbox" className="mt-1.5" checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} aria-label="Выбрать для сравнения" />
                <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(o)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium text-white">{o.title}</div>
                    <ScoreRing score={o.score} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">{o.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={o.status === "saved" ? "ok" : o.status === "rejected" ? "bad" : o.status === "project" ? "violet" : "slate"}>{({ new: "Новая", saved: "Сохранена", rejected: "Отклонена", validating: "Проверка спроса", project: "Проект" } as any)[o.status]}</Badge>
                    <Badge>Сложность: {DIFF[o.difficulty] || o.difficulty}</Badge>
                    <Badge tone="blue">Подтверждений спроса: {o.demand_evidence.length}</Badge>
                    <Badge>{o.researched_on}</Badge>
                  </div>
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title || ""} wide>
        {open && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-5">
              {Object.entries(open.scores).map(([k, v]: any) => (
                <div key={k} className="rounded-xl bg-white/[0.04] p-2 text-center"><div className="text-lg font-semibold text-violet-300">{v}/5</div><div className="text-[11px] text-slate-400">{data.weight_labels[k]}</div></div>
              ))}
            </div>
            <Section t="Описание">{open.description}</Section>
            <Section t="Целевая аудитория">{open.audience}</Section>
            <Section t="Проблема клиента">{open.problem}</Section>
            <Section t="Подтверждения спроса">
              {open.demand_evidence.length ? <ul className="list-disc pl-5">{open.demand_evidence.map((e: any, i: number) => <li key={i}>{e.text} — <a className="text-blue-300 underline" href={e.source_url} target="_blank" rel="noopener noreferrer nofollow">источник</a></li>)}</ul> : <span className="text-amber-300">Нет подтверждений со ссылками</span>}
            </Section>
            <Section t="Конкуренты">{open.competitors.map((c: any) => `${c.name}${c.note ? ` — ${c.note}` : ""}`).join("; ") || "—"}</Section>
            <div className="grid gap-4 sm:grid-cols-2">
              <Section t="Бизнес-модель">{open.business_model}</Section>
              <Section t="Стартовые затраты">{open.startup_cost}</Section>
              <Section t="Возможная выручка">{open.revenue_estimate}</Section>
              <Section t="Допущения расчёта выручки">{open.revenue_assumptions}</Section>
            </div>
            <Section t="Риски"><ul className="list-disc pl-5">{open.risks.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul></Section>
            <Section t="Источники"><ul className="space-y-1">{open.sources.map((s: any, i: number) => <li key={i}><a className="text-blue-300 underline" href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}</a> <span className="text-slate-500">{s.published}</span></li>)}</ul></Section>
            <div className="text-xs text-slate-500">Дата исследования: {open.researched_on}{open.mission_id && ` · миссия #${open.mission_id}`}</div>
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <Button variant="ok" busy={a.busy} onClick={() => act(`/opportunities/${open.id}`, { status: "saved" }, "PATCH")}><Check className="h-4 w-4" /> Сохранить</Button>
              <Button busy={a.busy} onClick={() => act(`/opportunities/${open.id}/validate`)}><FlaskConical className="h-4 w-4" /> Проверить спрос</Button>
              <Button busy={a.busy} onClick={() => act(`/opportunities/${open.id}/project`)}><FolderPlus className="h-4 w-4" /> Сделать проектом</Button>
              <Button variant="danger" busy={a.busy} onClick={() => act(`/opportunities/${open.id}`, { status: "rejected" }, "PATCH")}><X className="h-4 w-4" /> Отклонить</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={compare} onClose={() => setCompare(false)} title="Сравнение идей" wide>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400"><th className="p-2"></th>{chosen.map((o: any) => <th key={o.id} className="p-2 text-white">{o.title}</th>)}</tr></thead>
            <tbody>
              <Tr label="Оценка" vals={chosen.map((o: any) => <b className="text-violet-300">{o.score.toFixed(0)}</b>)} />
              {Object.keys(data.weights).map((k) => <Tr key={k} label={data.weight_labels[k]} vals={chosen.map((o: any) => `${o.scores[k]}/5`)} />)}
              <Tr label="Стартовые затраты" vals={chosen.map((o: any) => o.startup_cost)} />
              <Tr label="Выручка" vals={chosen.map((o: any) => o.revenue_estimate)} />
              <Tr label="Сложность" vals={chosen.map((o: any) => DIFF[o.difficulty])} />
              <Tr label="Подтверждений спроса" vals={chosen.map((o: any) => o.demand_evidence.length)} />
              <Tr label="Главный риск" vals={chosen.map((o: any) => o.risks[0] || "—")} />
            </tbody>
          </table>
        </div>
      </Modal>

      <Modal open={scan} onClose={() => setScan(false)} title="Поиск бизнес-возможностей">
        <div className="space-y-3">
          <Field label="На чём сосредоточиться" hint="Будет создана миссия; бюджет ограничен настройками"><Textarea value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Цифровые услуги для малого бизнеса юга России с затратами до 30 000 ₽" /></Field>
          <ErrorBox error={a.error} />
          <Button variant="primary" busy={a.busy} onClick={() => a.run(async () => { await api("/opportunities/scan", { body: { focus } }); setScan(false); setFocus(""); })}>Запустить миссию</Button>
        </div>
      </Modal>
    </>
  );
}

function ScoreRing({ score }: { score: number }) {
  const c = 2 * Math.PI * 16;
  const color = score >= 70 ? "#34d399" : score >= 45 ? "#a78bfa" : "#f87171";
  return (
    <svg width="44" height="44" viewBox="0 0 40 40" className="shrink-0">
      <circle cx="20" cy="20" r="16" stroke="#1f2333" strokeWidth="4" fill="none" />
      <circle cx="20" cy="20" r="16" stroke={color} strokeWidth="4" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} strokeLinecap="round" transform="rotate(-90 20 20)" />
      <text x="20" y="24" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="600">{Math.round(score)}</text>
    </svg>
  );
}

function Section({ t, children }: { t: string; children: React.ReactNode }) {
  return <div><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{t}</div><div className={cx("text-slate-200")}>{children || "—"}</div></div>;
}

function Tr({ label, vals }: { label: string; vals: React.ReactNode[] }) {
  return <tr className="border-t border-line/60"><td className="p-2 text-slate-400">{label}</td>{vals.map((v, i) => <td key={i} className="p-2 align-top">{v}</td>)}</tr>;
}
