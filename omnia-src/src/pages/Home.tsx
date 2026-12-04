import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Move3d, ScanFace, Sparkles } from 'lucide-react'
import { useAvatar } from '../store/avatarStore'

const AvatarStage = lazy(() => import('../three/AvatarStage'))

function greeting(h: number) {
  if (h < 5) return 'Доброй ночи'
  if (h < 12) return 'Доброе утро'
  if (h < 18) return 'Добрый день'
  return 'Добрый вечер'
}

export default function Home() {
  const { app, face, avatar, glbName } = useAvatar()
  const now = new Date()
  const source = avatar.source === 'glb' && glbName ? `Модель: ${glbName}` : face ? 'Черты лица перенесены с фото' : 'Базовый образ'

  return (
    <div className="relative h-full min-h-[560px]">
      <Suspense fallback={null}>
        <AvatarStage className="absolute inset-0" togglePos="right-3 bottom-24 md:bottom-auto md:right-10 md:top-10" />
      </Suspense>

      {/* приветствие — слева сверху, не перекрывает модель */}
      <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3, duration: 0.6 }}
        className="pointer-events-none absolute left-5 top-6 md:left-10 md:top-10">
        <div className="label">{now.toLocaleDateString('ru-RU', { weekday: 'long' })} · {now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <h2 className="mt-2 text-2xl font-light tracking-tight text-white md:text-5xl">
          {greeting(now.getHours())}
          {app.userName && <span className="bg-gradient-to-r from-cyan to-violet bg-clip-text font-semibold text-transparent">, {app.userName}</span>}
        </h2>
        <p className="mt-1 hidden max-w-xs text-sm text-mute md:block">Твой цифровой двойник в OMNIA</p>
      </motion.div>

      {/* статус образа — слева снизу */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.6 }}
        className="glass absolute bottom-24 left-3 max-w-[300px] p-2 md:bottom-8 md:left-10 md:w-[300px] md:p-4">
        <div className="hidden items-center gap-3 md:flex">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet/15 text-cyan"><ScanFace size={20} strokeWidth={1.6} /></div>
          <div className="min-w-0">
            <div className="label">Цифровой двойник</div>
            <div className="truncate text-sm text-white">{source}</div>
          </div>
        </div>
        {!face && avatar.source === 'base' && (
          <p className="mt-3 hidden text-xs leading-relaxed text-mute md:block">Загрузи своё фото, и черты лица перенесутся на голографическую модель.</p>
        )}
        <Link to="/avatar" className="btn-primary w-full !px-3 !py-2 md:mt-4 md:!px-4 md:!py-2.5"><Sparkles size={16} />{face ? 'Настроить образ' : <><span className="md:hidden">Мой аватар</span><span className="hidden md:inline">Создать мой аватар</span></>}</Link>
      </motion.div>

      <div className="pointer-events-none absolute bottom-24 right-5 hidden items-center gap-2 text-xs text-mute md:bottom-8 md:right-10 md:flex">
        <Move3d size={15} /> Перетащи, чтобы повернуть · колесо — приблизить
      </div>
    </div>
  )
}
