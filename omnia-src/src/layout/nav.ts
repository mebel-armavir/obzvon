import { Activity, BarChart3, Briefcase, Brain, CalendarDays, FolderKanban, GraduationCap, LayoutDashboard, Lightbulb, Rocket, Sparkles as Bulb, ScanFace, Settings, Sunrise, Target, Timer, Wallet, type LucideIcon } from 'lucide-react'

export interface NavItem { to: string; label: string; icon: LucideIcon; group: string }
export const NAV: NavItem[] = [
  { to: '/', label: 'Обзор', icon: LayoutDashboard, group: 'Главное' },
  { to: '/finance', label: 'Финансы', icon: Wallet, group: 'Главное' },
  { to: '/business', label: 'Бизнес', icon: Briefcase, group: 'Главное' },
  { to: '/goals', label: 'Цели', icon: Target, group: 'Главное' },
  { to: '/planner', label: 'Планировщик', icon: CalendarDays, group: 'Главное' },
  { to: '/habits', label: 'Привычки', icon: Activity, group: 'Развитие' },
  { to: '/routine', label: 'Распорядок', icon: Sunrise, group: 'Развитие' },
  { to: '/focus', label: 'Фокус', icon: Timer, group: 'Развитие' },
  { to: '/skills', label: 'Навыки', icon: GraduationCap, group: 'Развитие' },
  { to: '/projects', label: 'Проекты', icon: FolderKanban, group: 'Создание' },
  { to: '/ideas', label: 'Мои идеи', icon: Lightbulb, group: 'Создание' },
  { to: '/knowledge', label: 'База знаний', icon: Brain, group: 'Создание' },
  { to: '/future', label: 'Будущее', icon: Rocket, group: 'Обзор' },
  { to: '/analytics', label: 'Аналитика', icon: BarChart3, group: 'Обзор' },
  { to: '/insights', label: 'Рекомендации', icon: Bulb, group: 'Обзор' },
  { to: '/avatar', label: 'Мой аватар', icon: ScanFace, group: 'Система' },
  { to: '/settings', label: 'Настройки и данные', icon: Settings, group: 'Система' },
]
export const MOBILE_MAIN = ['/', '/finance', '/planner', '/business']
