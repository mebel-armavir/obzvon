import { create } from 'zustand'
import type { CollectionKey, FinanceSettings, OmniaData } from '../types/data'
import { kvGet, kvSet } from '../database/db'
import { seedData } from './seed'

type Item<K extends CollectionKey> = OmniaData[K][number]

interface DataState extends OmniaData {
  loaded: boolean
  lastSaved: number
  load(): Promise<void>
  add<K extends CollectionKey>(k: K, item: Item<K>): void
  update<K extends CollectionKey>(k: K, id: string, patch: Partial<Item<K>> | ((x: Item<K>) => Partial<Item<K>>)): void
  remove<K extends CollectionKey>(k: K, id: string): void
  setFinance(p: Partial<FinanceSettings>): void
  setWidgets(w: OmniaData['widgets']): void
  dismiss(id: string): void
  replaceAll(d: OmniaData): void
  removeStarter(): void
  resetAll(): void
}

const KEYS: CollectionKey[] = ['habits', 'goals', 'transactions', 'tasks', 'projects', 'clients', 'members', 'notes', 'ideas', 'skills', 'routines', 'focus']
export const snapshot = (s: DataState): OmniaData => ({
  version: 1, habits: s.habits, goals: s.goals, transactions: s.transactions, finance: s.finance, tasks: s.tasks, projects: s.projects,
  clients: s.clients, members: s.members, notes: s.notes, ideas: s.ideas, skills: s.skills, routines: s.routines, focus: s.focus,
  widgets: s.widgets, dismissed: s.dismissed,
})

let timer: number | undefined
export const useData = create<DataState>((set, get) => {
  /** автосохранение в IndexedDB с небольшой задержкой */
  const persist = () => {
    clearTimeout(timer)
    timer = window.setTimeout(async () => {
      await kvSet('data', snapshot(get()))
      set({ lastSaved: Date.now() })
    }, 300)
  }
  const mutate = (p: Partial<OmniaData>) => { set(p as Partial<DataState>); persist() }
  return {
    ...seedData(),
    loaded: false,
    lastSaved: 0,
    async load() {
      const saved = await kvGet<OmniaData>('data')
      if (saved?.version === 1) {
        const seed = seedData()
        set({ ...seed, ...saved, finance: { ...seed.finance, ...saved.finance }, widgets: { ...seed.widgets, ...saved.widgets }, loaded: true })
      } else {
        set({ loaded: true })
        persist()
      }
    },
    add(k, item) { mutate({ [k]: [item, ...(get()[k] as unknown[])] } as Partial<OmniaData>) },
    update(k, id, patch) {
      const list = get()[k] as { id: string }[]
      mutate({ [k]: list.map((x) => (x.id === id ? { ...x, ...(typeof patch === 'function' ? (patch as (x: unknown) => object)(x) : patch) } : x)) } as Partial<OmniaData>)
    },
    remove(k, id) { mutate({ [k]: (get()[k] as { id: string }[]).filter((x) => x.id !== id) } as Partial<OmniaData>) },
    setFinance(p) { mutate({ finance: { ...get().finance, ...p } }) },
    setWidgets(w) { mutate({ widgets: w }) },
    dismiss(id) { mutate({ dismissed: [...get().dismissed, id] }) },
    replaceAll(d) { mutate({ ...d }) },
    removeStarter() {
      const s = get()
      const p: Partial<OmniaData> = {}
      for (const k of KEYS) (p as Record<string, unknown>)[k] = (s[k] as { starter?: boolean }[]).filter((x) => !x.starter)
      mutate(p)
    },
    resetAll() {
      const empty: Partial<OmniaData> = {}
      for (const k of KEYS) (empty as Record<string, unknown>)[k] = []
      mutate({ ...empty, dismissed: [] })
    },
  }
})

/** Проверка импортируемого файла: структура и типы полей */
export function validateImport(raw: unknown): { ok: true; data: OmniaData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Файл не похож на резервную копию OMNIA.' }
  const r = raw as Record<string, unknown>
  const d = (r.app === 'OMNIA' ? r.data : r) as Record<string, unknown>
  if (!d || d.version !== 1) return { ok: false, error: 'Неизвестная версия резервной копии.' }
  for (const k of KEYS) {
    if (!Array.isArray(d[k])) return { ok: false, error: `В файле нет раздела «${k}» или он повреждён.` }
    for (const it of d[k] as unknown[]) if (!it || typeof it !== 'object' || typeof (it as { id?: unknown }).id !== 'string') return { ok: false, error: `Повреждена запись в разделе «${k}».` }
  }
  if (!d.finance || typeof d.finance !== 'object') return { ok: false, error: 'Нет настроек финансов.' }
  const seed = seedData()
  return { ok: true, data: { ...seed, ...(d as unknown as OmniaData), widgets: (d.widgets as OmniaData['widgets']) ?? seed.widgets, dismissed: (d.dismissed as string[]) ?? [] } }
}
