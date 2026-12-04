/** Все сущности OMNIA. Даты — строки YYYY-MM-DD (локальные), время — ISO. */

export interface Check { id: string; title: string; done: boolean }
export interface LogEntry { at: string; text: string }

export interface Habit {
  id: string
  title: string
  category: string
  /** дни недели: 1 — пн … 7 — вс */
  days: number[]
  color: string
  done: string[] // даты выполнения
  createdAt: string
  starter?: boolean
}

export type GoalHorizon = 'month' | '1y' | '3y' | '5y'
export interface Goal {
  id: string
  title: string
  result: string
  category: string
  horizon: GoalHorizon
  deadline?: string
  /** stages — по этапам; capital — по капиталу (targetAmount); manual — вручную */
  mode: 'stages' | 'capital' | 'income' | 'manual'
  targetAmount?: number
  manual: number
  stages: Check[]
  /** связи с другими целями (ведут к …) */
  links: string[]
  history: LogEntry[]
  createdAt: string
  updatedAt: string
  starter?: boolean
}

export type TxType = 'income' | 'expense' | 'toSafe' | 'fromSafe'
export interface Transaction {
  id: string
  type: TxType
  amount: number
  category: string
  date: string
  note: string
  starter?: boolean
}

export interface FinanceSettings {
  incomeGoal: number // доход в месяц
  funLimit: number // лимит на гулянки в месяц
  safePercent: number // сколько процентов дохода предлагать отложить
  budgets: Record<string, number> // лимиты расходов по категориям
}

export type Priority = 'low' | 'mid' | 'high'
export type TaskStatus = 'todo' | 'doing' | 'done'
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'
export interface Task {
  id: string
  title: string
  notes: string
  priority: Priority
  status: TaskStatus
  category: string
  due?: string
  time?: string
  repeat: Repeat
  subtasks: Check[]
  projectId?: string
  createdAt: string
  doneAt?: string
  starter?: boolean
}

export type ProjectStatus = 'idea' | 'active' | 'paused' | 'done'
export interface Project {
  id: string
  title: string
  description: string
  status: ProjectStatus
  color: string
  deadline?: string
  stages: Check[]
  notes: string
  minutes: number
  history: LogEntry[]
  createdAt: string
  updatedAt: string
  starter?: boolean
}

export type ClientStatus = 'lead' | 'agreed' | 'work' | 'paid' | 'lost'
export interface Client {
  id: string
  name: string
  contact: string
  service: string
  amount: number
  status: ClientStatus
  date: string
  /** кто из команды работает и за какой процент */
  team: { memberId: string; percent: number }[]
  note: string
  paidTxId?: string
  starter?: boolean
}
export interface Member {
  id: string
  name: string
  role: string
  percent: number
  starter?: boolean
}

export interface Note {
  id: string
  title: string
  content: string
  kind: 'note' | 'link'
  url: string
  category: string
  tags: string[]
  fav: boolean
  createdAt: string
  updatedAt: string
  starter?: boolean
}

export interface Idea {
  id: string
  title: string
  description: string
  category: string
  tags: string[]
  fav: boolean
  createdAt: string
  projectId?: string
  starter?: boolean
}

export interface SkillSession { id: string; date: string; minutes: number; note: string }
export interface Skill {
  id: string
  title: string
  level: number // 1..10
  goal: string
  plan: Check[]
  practice: Check[]
  sessions: SkillSession[]
  createdAt: string
  starter?: boolean
}

export interface RoutineStep { id: string; title: string; minutes: number }
export interface Routine {
  id: string
  title: string
  kind: 'morning' | 'evening' | 'custom'
  start: string // HH:MM
  steps: RoutineStep[]
  log: Record<string, string[]> // дата -> выполненные шаги
  starter?: boolean
}

export interface FocusSession {
  id: string
  start: string // ISO
  planned: number // минут
  minutes: number // фактически
  label: string
  completed: boolean
}

export interface OmniaData {
  version: 1
  habits: Habit[]
  goals: Goal[]
  transactions: Transaction[]
  finance: FinanceSettings
  tasks: Task[]
  projects: Project[]
  clients: Client[]
  members: Member[]
  notes: Note[]
  ideas: Idea[]
  skills: Skill[]
  routines: Routine[]
  focus: FocusSession[]
  widgets: { order: string[]; hidden: string[] }
  dismissed: string[] // скрытые рекомендации
}

export type CollectionKey = 'habits' | 'goals' | 'transactions' | 'tasks' | 'projects' | 'clients' | 'members' | 'notes' | 'ideas' | 'skills' | 'routines' | 'focus'
