import type { OmniaData } from '../types/data'
import { addDays, nowIso, today } from '../utils/date'
import { uid } from '../utils/format'

/**
 * Стартовые данные — из интервью, а не выдуманные: цели по капиталу и доходу,
 * бизнес на сайтах и команде, мойка машин, привычки, распорядок 7:00–23:30.
 * Все помечены starter: их можно удалить одной кнопкой в «Настройки и данные».
 */
export function seedData(): OmniaData {
  const t = today()
  const now = nowIso()
  const ck = (title: string, done = false) => ({ id: uid(), title, done })
  const g1y = uid(), g3y = uid(), g5y = uid(), gInc = uid(), gPort = uid(), gClients = uid(), gTeam = uid()
  const pPort = uid(), pWash = uid()
  const m1 = uid(), m2 = uid()
  const base = { createdAt: now, updatedAt: now, starter: true as const }
  return {
    version: 1,
    finance: { incomeGoal: 50000, funLimit: 3000, safePercent: 30, budgets: { 'Гулянки': 3000, 'Еда вне дома': 2000 } },
    transactions: [
      { id: uid(), type: 'income', amount: 15000, category: 'Сайты', date: t, note: 'Стартовый капитал (заработано на сайтах)', starter: true },
    ],
    goals: [
      { id: g1y, title: 'Капитал 100 000 ₽', result: 'На счету и в сейфе 100 000 ₽', category: 'Капитал', horizon: '1y', deadline: addDays(t, 365), mode: 'capital', targetAmount: 100000, manual: 0, stages: [ck('Первые 25 000 ₽'), ck('50 000 ₽'), ck('75 000 ₽'), ck('100 000 ₽')], links: [g3y], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: g3y, title: 'Капитал 500 000 ₽', result: 'Капитал 500 000 ₽, часть вложена в активы', category: 'Капитал', horizon: '3y', deadline: addDays(t, 365 * 3), mode: 'capital', targetAmount: 500000, manual: 0, stages: [], links: [g5y], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: g5y, title: 'Первые 3 000 000 ₽', result: 'Капитал 3 млн ₽ — работающие активы', category: 'Капитал', horizon: '5y', deadline: addDays(t, 365 * 5), mode: 'capital', targetAmount: 3000000, manual: 0, stages: [], links: [], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: gInc, title: 'Доход 50 000 ₽ в месяц', result: 'Стабильно 50 000 ₽ дохода каждый месяц', category: 'Доход', horizon: 'month', deadline: addDays(t, 90), mode: 'income', targetAmount: 50000, manual: 0, stages: [], links: [g1y], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: gPort, title: 'Сайт-портфолио', result: 'Готовый сайт, который можно показать клиенту', category: 'Бизнес', horizon: 'month', deadline: addDays(t, 30), mode: 'stages', manual: 0, stages: [ck('Выбрать дизайн'), ck('Собрать 3 работы-примера'), ck('Опубликовать сайт')], links: [gClients], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: gClients, title: 'Первые 3–5 клиентов', result: 'Оплаченные заказы от 3–5 клиентов', category: 'Бизнес', horizon: 'month', deadline: addDays(t, 75), mode: 'stages', manual: 0, stages: [ck('Клиент 1'), ck('Клиент 2'), ck('Клиент 3'), ck('Клиент 4'), ck('Клиент 5')], links: [gInc], history: [{ at: now, text: 'Цель создана' }], ...base },
      { id: gTeam, title: 'Команда и уличная услуга', result: 'Друзья работают за 15%, услуга приносит доход', category: 'Бизнес', horizon: 'month', deadline: addDays(t, 90), mode: 'stages', manual: 0, stages: [ck('Договориться с 2 друзьями'), ck('Выбрать услугу (мойка машин?)'), ck('Первый заказ командой')], links: [gInc], history: [{ at: now, text: 'Цель создана' }], ...base },
    ],
    habits: [
      { id: uid(), title: 'Отложить часть дохода в сейф', category: 'Финансы', days: [1, 2, 3, 4, 5, 6, 7], color: '#22d3ee', done: [], createdAt: now, starter: true },
      { id: uid(), title: 'Час на поиск клиентов', category: 'Бизнес', days: [1, 2, 3, 4, 5], color: '#8b5cff', done: [], createdAt: now, starter: true },
      { id: uid(), title: 'Спорт', category: 'Внешность', days: [1, 3, 5], color: '#5b7bff', done: [], createdAt: now, starter: true },
      { id: uid(), title: 'Уход за собой', category: 'Внешность', days: [1, 2, 3, 4, 5, 6, 7], color: '#a78bfa', done: [], createdAt: now, starter: true },
      { id: uid(), title: 'Без трат на гулянки сверх лимита', category: 'Финансы', days: [1, 2, 3, 4, 5, 6, 7], color: '#38bdf8', done: [], createdAt: now, starter: true },
    ],
    tasks: [
      { id: uid(), title: 'Сделать сайт-портфолио', notes: '', priority: 'high', status: 'doing', category: 'Бизнес', due: addDays(t, 7), repeat: 'none', subtasks: [ck('Структура страниц'), ck('Примеры работ'), ck('Контакты и цены')], projectId: pPort, createdAt: now, starter: true },
      { id: uid(), title: 'Найти 3 бизнеса без сайта и написать им', notes: '', priority: 'high', status: 'todo', category: 'Бизнес', due: addDays(t, 3), repeat: 'none', subtasks: [], createdAt: now, starter: true },
      { id: uid(), title: 'Обсудить с друзьями мойку машин за 15%', notes: '', priority: 'mid', status: 'todo', category: 'Команда', due: addDays(t, 5), repeat: 'none', subtasks: [], projectId: pWash, createdAt: now, starter: true },
      { id: uid(), title: 'Записать доходы и расходы за день', notes: '', priority: 'low', status: 'todo', category: 'Финансы', due: t, time: '22:30', repeat: 'daily', subtasks: [], createdAt: now, starter: true },
    ],
    projects: [
      { id: pPort, title: 'Сайт-портфолио', description: 'Свой сайт, чтобы показывать клиентам работы и цены.', status: 'active', color: '#22d3ee', deadline: addDays(t, 30), stages: [ck('Дизайн'), ck('Наполнение'), ck('Публикация')], notes: '', minutes: 0, history: [{ at: now, text: 'Проект создан' }], ...base },
      { id: pWash, title: 'Мойка машин командой', description: 'Обход машин, друзья ищут клиентов и моют, получают 15%.', status: 'idea', color: '#8b5cff', stages: [ck('Инвентарь и цены'), ck('Распределить роли'), ck('Первые 5 машин')], notes: '', minutes: 0, history: [{ at: now, text: 'Проект создан' }], ...base },
    ],
    members: [
      { id: m1, name: 'Друг 1', role: 'Поиск клиентов', percent: 15, starter: true },
      { id: m2, name: 'Друг 2', role: 'Выполнение работы', percent: 15, starter: true },
    ],
    clients: [],
    notes: [
      { id: uid(), title: 'Правило денег', content: 'Пришли деньги — сразу часть в сейф. Гулянки только из лимита месяца.', kind: 'note', url: '', category: 'Финансы', tags: ['деньги', 'правило'], fav: true, createdAt: now, updatedAt: now, starter: true },
      { id: uid(), title: 'Скрипт первого сообщения клиенту', content: 'Здравствуйте! Увидел, что у вас нет сайта. Сделал для вас бесплатный пример — посмотрите? Если понравится, доведу до готового.', kind: 'note', url: '', category: 'Продажи', tags: ['клиенты', 'скрипт'], fav: false, createdAt: now, updatedAt: now, starter: true },
    ],
    ideas: [
      { id: uid(), title: 'Мойка машин с командой', description: 'Хожу по дворам, нахожу машины, друзья моют за 15%.', category: 'Уличные услуги', tags: ['команда', 'актив'], fav: true, createdAt: now, projectId: pWash, starter: true },
      { id: uid(), title: 'Сайты для бизнесов без сайта', description: 'Ищу бизнесы на картах без сайта, делаю пример и предлагаю.', category: 'Онлайн', tags: ['сайты'], fav: true, createdAt: now, starter: true },
    ],
    skills: [
      { id: uid(), title: 'Поиск клиентов и маркетинг', level: 2, goal: 'Без проблем находить клиентов и из каждого дела делать бизнес', plan: [ck('Разобрать 5 способов поиска клиентов'), ck('Написать 3 варианта первого сообщения'), ck('Посчитать конверсию: сколько написал → сколько ответили')], practice: [ck('Написать 10 бизнесам за день'), ck('Сделать 1 бесплатный пример сайта')], sessions: [], createdAt: now, starter: true },
      { id: uid(), title: 'Создание сайтов', level: 4, goal: 'Делать сайт за 1–2 дня под любую нишу', plan: [ck('Шаблон сайта под 3 ниши')], practice: [], sessions: [], createdAt: now, starter: true },
    ],
    routines: [
      { id: uid(), title: 'Утро', kind: 'morning', start: '07:00', steps: [{ id: uid(), title: 'Подъём, вода', minutes: 5 }, { id: uid(), title: 'Зарядка', minutes: 10 }, { id: uid(), title: 'Уход за собой', minutes: 10 }, { id: uid(), title: 'План дня в OMNIA', minutes: 5 }], log: {}, starter: true },
      { id: uid(), title: 'Вечер', kind: 'evening', start: '22:30', steps: [{ id: uid(), title: 'Записать деньги за день', minutes: 5 }, { id: uid(), title: 'Отметить привычки', minutes: 3 }, { id: uid(), title: 'План на завтра', minutes: 7 }, { id: uid(), title: 'Без телефона, сон в 23:30', minutes: 30 }], log: {}, starter: true },
    ],
    focus: [],
    widgets: { order: ['today', 'capital', 'income', 'fun', 'habits', 'goals', 'business', 'projects', 'events', 'insights'], hidden: [] },
    dismissed: [],
  }
}
