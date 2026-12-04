import { lazy, Suspense, useRef } from 'react'
import { Box, Gauge, Palette, RotateCcw, ScanFace, Scissors, Sparkles, Trash2, Upload, User } from 'lucide-react'
import { useAvatar } from '../store/avatarStore'
import { Panel, Segmented, Slider, Toggle } from '../components/Controls'
import PhotoCapture from '../features/avatar/PhotoCapture'
import type { AppSettings } from '../types/avatar'

const AvatarStage = lazy(() => import('../three/AvatarStage'))

const PALETTES = [
  { name: 'OMNIA', a: '#22d3ee', b: '#8b5cff' },
  { name: 'Лёд', a: '#9cc9ff', b: '#5b6cff' },
  { name: 'Плазма', a: '#f0abfc', b: '#7c3aed' },
  { name: 'Изумруд', a: '#5eead4', b: '#0ea5e9' },
  { name: 'Золото', a: '#fde68a', b: '#f59e0b' },
]

const pct = (v: number) => `${Math.round(v * 100)}%`

export default function AvatarStudio() {
  const s = useAvatar()
  const { avatar, app, face, glbName } = s
  const glbInput = useRef<HTMLInputElement>(null)

  const onGlb = async (f?: File) => {
    if (!f) return
    if (!/\.(glb|gltf)$/i.test(f.name)) return alert('Нужен файл .glb (или .gltf со встроенными ресурсами).')
    if (f.size > 60 * 1024 * 1024) return alert('Файл больше 60 МБ — слишком тяжёлый для браузера.')
    await s.saveGlb(f)
  }

  return (
    <div className="grid min-h-full gap-6 p-4 md:p-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* превью */}
      <div className="glass relative h-[58vh] min-h-[420px] overflow-hidden lg:sticky lg:top-0 lg:h-[calc(100vh-8rem)]">
        <Suspense fallback={null}>
          <AvatarStage className="absolute inset-0" />
        </Suspense>
        <div className="pointer-events-none absolute left-5 top-5 hidden sm:block">
          <div className="label">Предпросмотр</div>
          <div className="mt-1 text-sm text-white">{avatar.source === 'glb' && glbName ? glbName : face ? 'Твоё лицо · базовое тело OMNIA' : 'Базовый образ OMNIA'}</div>
        </div>
      </div>

      {/* настройки */}
      <div className="space-y-5">
        <Panel title="Фото и лицо" icon={<ScanFace size={18} />}>
          <PhotoCapture />
          {face && (
            <div className="space-y-4 border-t border-white/[0.06] pt-4">
              <Toggle label="Показывать лицо с фото" checked={avatar.showFace} onChange={(v) => s.setAvatar({ showFace: v })} />
              <Slider label="Объём (глубина) лица" value={avatar.faceDepth} min={0.6} max={1.5} onChange={(v) => s.setAvatar({ faceDepth: v })} format={pct} />
              <Slider label="Размер лица" value={avatar.faceScale} min={0.85} max={1.2} onChange={(v) => s.setAvatar({ faceScale: v })} format={pct} />
              <Slider label="Высота лица" value={avatar.faceOffsetY} min={-0.015} max={0.015} step={0.0005} onChange={(v) => s.setAvatar({ faceOffsetY: v })} format={(v) => `${(v * 1000).toFixed(1)} мм`} />
            </div>
          )}
          <details className="group text-xs leading-relaxed text-mute">
            <summary className="cursor-pointer text-silver">Как это работает и насколько точно</summary>
            <div className="mt-2 space-y-2">
              <p>Форма лица и волос строится по глубине каждого пикселя фото (нейросеть Depth Anything V2) и маске «кожа / волосы» (MediaPipe). Опорные точки нужны только для кадрирования и масштаба. Фото под углом уточняют, насколько выступают нос и подбородок. Всё считается в этом браузере.</p>
              <p>Ограничения: затылок и то, чего нет ни на одном снимке, достраиваются приблизительно; глубина по фото — оценка, а не измерение. Для точной копии головы и тела нужен 3D-скан (приложение-сканер на iPhone/iPad) — загрузи его файлом GLB ниже.</p>
            </div>
          </details>
        </Panel>

        <Panel title="3D-модель" icon={<Box size={18} />}>
          <input ref={glbInput} type="file" accept=".glb,.gltf" className="hidden" onChange={(e) => { onGlb(e.target.files?.[0]); e.target.value = '' }} />
          <Segmented
            value={avatar.source}
            options={[{ value: 'base', label: 'Базовое тело + фото' }, { value: 'glb', label: 'Своя модель GLB' }]}
            onChange={(v) => (v === 'glb' && !glbName ? glbInput.current?.click() : s.setAvatar({ source: v }))}
          />
          {glbName ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-sm">
              <span className="truncate text-silver">{glbName}</span>
              <span className="flex flex-none gap-2">
                <button className="btn-ghost !px-2.5 !py-1.5" onClick={() => glbInput.current?.click()} title="Заменить модель"><Upload size={14} /></button>
                <button className="btn-danger !px-2.5 !py-1.5" onClick={() => confirm('Удалить загруженную модель?') && s.removeGlb()} title="Удалить модель"><Trash2 size={14} /></button>
              </span>
            </div>
          ) : (
            <button className="btn-ghost w-full" onClick={() => glbInput.current?.click()}><Upload size={16} />Загрузить модель .glb</button>
          )}
          <p className="text-xs leading-relaxed text-mute">
            Подойдёт модель, сделанная 3D-сканированием (например, приложением сканера на iPhone/iPad). Модель
            автоматически масштабируется, получает неоновые материалы, а если в ней есть анимация — она проигрывается.
          </p>
        </Panel>

        <Panel title="Свечение" icon={<Palette size={18} />}>
          <div className="grid grid-cols-5 gap-2">
            {PALETTES.map((p) => {
              const on = avatar.colorA === p.a && avatar.colorB === p.b
              return (
                <button key={p.name} onClick={() => s.setAvatar({ colorA: p.a, colorB: p.b })} className="group text-center" title={p.name}>
                  <span className={`mx-auto block h-10 w-10 rounded-full transition-all ${on ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-[#10121b]' : 'group-hover:scale-110'}`}
                    style={{ background: `linear-gradient(135deg, ${p.a}, ${p.b})`, boxShadow: `0 0 18px -2px ${p.b}` }} />
                  <span className="mt-1.5 block text-[11px] text-mute">{p.name}</span>
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(['colorA', 'colorB'] as const).map((k) => (
              <label key={k} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-sm text-silver">
                <input type="color" value={avatar[k]} onChange={(e) => s.setAvatar({ [k]: e.target.value })} className="h-8 w-8 cursor-pointer rounded-lg border-0 bg-transparent" />
                {k === 'colorA' ? 'Основной' : 'Второй'}
              </label>
            ))}
          </div>
          <Slider label="Интенсивность свечения" value={avatar.intensity} min={0.3} max={2} onChange={(v) => s.setAvatar({ intensity: v })} format={pct} />
          <Slider label="Частицы" value={avatar.particles} min={0} max={2} onChange={(v) => s.setAvatar({ particles: v })} format={pct} />
        </Panel>

        <Panel title="Причёска" icon={<Scissors size={18} />}>
          <Toggle label="Волосы из света" checked={avatar.hair.show} onChange={(v) => s.setHair({ show: v })} />
          <Slider label="Длина" value={avatar.hair.length} min={0.5} max={1.6} onChange={(v) => s.setHair({ length: v })} format={pct} />
          <Slider label="Подъём вверх" value={avatar.hair.lift} min={0} max={1.6} onChange={(v) => s.setHair({ lift: v })} format={pct} />
          <Slider label="Густота" value={avatar.hair.density} min={0.3} max={1.5} onChange={(v) => s.setHair({ density: v })} format={pct} />
          <Slider label="Небрежность" value={avatar.hair.messy} min={0} max={1} onChange={(v) => s.setHair({ messy: v })} format={pct} />
        </Panel>

        <Panel title="Анимация и вращение" icon={<Sparkles size={18} />}>
          <Slider label="Скорость анимации" value={avatar.animSpeed} min={0} max={2} onChange={(v) => s.setAvatar({ animSpeed: v })} format={pct} />
          <Toggle label="Голова следит за курсором" checked={avatar.mouseFollow} onChange={(v) => s.setAvatar({ mouseFollow: v })} />
          <Toggle label="Автовращение" checked={avatar.autoRotate} onChange={(v) => s.setAvatar({ autoRotate: v })} />
          {avatar.autoRotate && <Slider label="Скорость вращения" value={avatar.rotateSpeed} min={0.1} max={2} onChange={(v) => s.setAvatar({ rotateSpeed: v })} format={pct} />}
        </Panel>

        <Panel title="Графика и профиль" icon={<Gauge size={18} />}>
          <label className="block">
            <span className="mb-2 flex items-center gap-2 text-sm text-silver"><User size={15} />Имя в приветствии</span>
            <input value={app.userName} onChange={(e) => s.setApp({ userName: e.target.value.slice(0, 24) })} placeholder="Как к тебе обращаться"
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-white outline-none placeholder:text-mute focus:border-violet/60" />
          </label>
          <div>
            <div className="mb-2 text-sm text-silver">Качество графики</div>
            <Segmented<AppSettings['quality']>
              value={app.quality}
              options={[{ value: 'auto', label: 'Авто' }, { value: 'low', label: 'Низкое' }, { value: 'medium', label: 'Среднее' }, { value: 'high', label: 'Высокое' }]}
              onChange={(v) => s.setApp({ quality: v })}
            />
          </div>
          <Toggle label="Меньше анимации" hint="Замедляет движения, отключает автовращение" checked={app.reduceMotion} onChange={(v) => s.setApp({ reduceMotion: v })} />
          <button className="btn-ghost w-full" onClick={() => confirm('Сбросить настройки образа? Фото и модель останутся.') && s.resetAvatar()}><RotateCcw size={15} />Сбросить настройки образа</button>
        </Panel>
      </div>
    </div>
  )
}
