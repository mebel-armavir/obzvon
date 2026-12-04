import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Check, ImagePlus, Loader2, RefreshCw, Trash2, Wand2, X } from 'lucide-react'
import { useAvatar } from '../../store/avatarStore'
import type { FaceCapture, PhotoSet, ViewKind } from '../../types/avatar'
import { photoReconstructor, VIEW_LABELS } from './faceCapture'
import FaceLab from './FaceLab'

type Phase = 'idle' | 'collect' | 'working' | 'preview' | 'error'
type SlotKind = Exclude<ViewKind, 'extra'>

const SLOTS: { kind: SlotKind; hint: string; required?: boolean }[] = [
  { kind: 'front', hint: 'Прямо в камеру, лицо целиком, лоб открыт', required: true },
  { kind: 'left45', hint: 'Голова повёрнута влево на 30–45°' },
  { kind: 'right45', hint: 'Голова повёрнута вправо на 30–45°' },
  { kind: 'profile', hint: 'Поворот 60–80° (строгий профиль хуже)' },
]

function Thumb({ blob }: { blob: Blob }) {
  const [u, setU] = useState('')
  useEffect(() => {
    const x = URL.createObjectURL(blob)
    setU(x)
    return () => URL.revokeObjectURL(x)
  }, [blob])
  return u ? <img src={u} alt="" className="h-full w-full object-cover" /> : null
}

function ViewReport({ face }: { face: FaceCapture }) {
  return (
    <ul className="space-y-1.5 text-xs">
      {face.views.map((v, i) => (
        <li key={i} className="flex items-start gap-2">
          {v.ok ? <Check size={14} className="mt-0.5 flex-none text-cyan" /> : <AlertTriangle size={14} className="mt-0.5 flex-none text-amber-300" />}
          <span><span className="text-silver">{VIEW_LABELS[v.kind]}:</span> <span className="text-mute">{v.note}</span></span>
        </li>
      ))}
      {face.views.length === 1 && (
        <li className="flex items-start gap-2 text-mute"><AlertTriangle size={14} className="mt-0.5 flex-none text-amber-300" />Глубина взята только с анфаса — нос и подбородок могут выступать неточно. Добавь фото под углом.</li>
      )}
    </ul>
  )
}

export default function PhotoCapture() {
  const { face, photoUrl, saveFace, removeFace, avatar } = useAvatar()
  const [phase, setPhase] = useState<Phase>('idle')
  const [photos, setPhotos] = useState<Partial<Record<SlotKind, Blob>>>({})
  const [extra, setExtra] = useState<Blob[]>([])
  const [step, setStep] = useState({ text: '', p: 0 })
  const [result, setResult] = useState<FaceCapture | null>(null)
  const [resultPhoto, setResultPhoto] = useState<string | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<SlotKind | 'extra'>('front')

  useEffect(() => () => { resultPhoto && URL.revokeObjectURL(resultPhoto) }, [resultPhoto])

  const pick = (k: SlotKind | 'extra') => { target.current = k; input.current?.click() }
  const onFile = (f?: File | null) => {
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('Нужен файл изображения (JPG, PNG, HEIC).'); setPhase('error'); return }
    if (target.current === 'extra') setExtra((e) => [...e, f].slice(0, 4))
    else setPhotos((p) => ({ ...p, [target.current]: f }))
    setPhase('collect')
  }

  const run = async () => {
    if (!photos.front) return
    setPhase('working')
    try {
      const set: PhotoSet = { front: photos.front, left45: photos.left45, right45: photos.right45, profile: photos.profile, extra }
      const r = await photoReconstructor.reconstruct(set, (text, p) => setStep({ text, p }))
      setResult(r)
      setResultPhoto(URL.createObjectURL(photos.front))
      setPhase('preview')
    } catch (e) {
      console.error(e)
      setError(e instanceof Error ? e.message : 'Не получилось обработать фото')
      setPhase('error')
    }
  }

  const apply = async () => {
    if (!result || !photos.front) return
    await saveFace(result, photos.front)
    setPhase('idle'); setPhotos({}); setExtra([]); setResult(null)
  }
  const reset = () => { setPhase('idle'); setPhotos({}); setExtra([]); setResult(null); setError('') }

  return (
    <div className="space-y-4">
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      <AnimatePresence mode="wait">
        {phase === 'idle' && (
          <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
            {face ? (
              <>
                <FaceLab face={face} photoUrl={photoUrl} s={avatar} />
                <ViewReport face={face} />
                <div className="flex flex-wrap gap-2">
                  <button className="btn-ghost !px-3 !py-1.5" onClick={() => setPhase('collect')}><RefreshCw size={14} />Пересоздать по новым фото</button>
                  <button className="btn-danger !px-3 !py-1.5" onClick={() => confirm('Удалить фото и восстановленное лицо?') && removeFace()}><Trash2 size={14} />Удалить</button>
                </div>
              </>
            ) : (
              <button onClick={() => setPhase('collect')}
                className="group flex w-full flex-col items-center gap-3 rounded-2xl border border-dashed border-violet/30 bg-violet/[0.04] px-6 py-8 text-center transition-all hover:border-cyan/60 hover:bg-cyan/[0.05]">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet/30 to-cyan/20 text-white shadow-[0_0_30px_-6px_#8b5cff] transition-transform group-hover:scale-105"><ImagePlus size={24} strokeWidth={1.6} /></span>
                <span className="text-sm text-white">Создать лицо по моим фото</span>
                <span className="text-xs leading-relaxed text-mute">Анфас обязательно, ракурсы под углом — для точности.<br />Фото обрабатываются и хранятся только в этом браузере.</span>
              </button>
            )}
          </motion.div>
        )}

        {phase === 'collect' && (
          <motion.div key="collect" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {SLOTS.map((sl) => {
                const b = photos[sl.kind]
                return (
                  <div key={sl.kind} className="group relative">
                    <button onClick={() => pick(sl.kind)}
                      className={`relative flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border text-center transition-all ${b ? 'border-cyan/40' : 'border-dashed border-white/15 hover:border-violet/50 hover:bg-violet/[0.05]'}`}>
                      {b ? <Thumb blob={b} /> : <ImagePlus size={20} className="text-mute" />}
                      <span className={`${b ? 'absolute inset-x-0 bottom-0 bg-black/65 py-1.5' : ''} px-2 text-xs text-silver`}>
                        {VIEW_LABELS[sl.kind]}{sl.required && !b ? ' *' : ''}
                      </span>
                      {!b && <span className="px-3 text-[10.5px] leading-snug text-mute">{sl.hint}</span>}
                    </button>
                    {b && (
                      <button onClick={() => setPhotos((p) => ({ ...p, [sl.kind]: undefined }))} title="Убрать"
                        className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-silver hover:text-white"><X size={13} /></button>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {extra.map((b, i) => (
                <div key={i} className="relative h-14 w-14 overflow-hidden rounded-lg border border-white/10">
                  <Thumb blob={b} />
                  <button onClick={() => setExtra((e) => e.filter((_, j) => j !== i))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-silver"><X size={11} /></button>
                </div>
              ))}
              {extra.length < 4 && <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => pick('extra')}><ImagePlus size={14} />Доп. ракурс</button>}
            </div>
            <p className="text-xs leading-relaxed text-mute">Снимай при ровном дневном свете, без вспышки, с расстояния вытянутой руки или дальше. Волосы не закрывают лоб и уши, выражение лица спокойное, одинаковое на всех фото.</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={!photos.front} onClick={run}><Wand2 size={16} />Восстановить 3D-лицо</button>
              <button className="btn-ghost" onClick={reset}>Отмена</button>
            </div>
          </motion.div>
        )}

        {phase === 'working' && (
          <motion.div key="working" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3 py-4">
            <div className="flex items-center gap-2 text-sm text-silver"><Loader2 size={16} className="animate-spin text-cyan" />{step.text}</div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-violet to-cyan shadow-[0_0_12px_#22d3ee]" animate={{ width: `${step.p * 100}%` }} />
            </div>
            <p className="text-xs text-mute">В первый раз загружаются нейросети (~50 МБ), это может занять минуту. Всё считается на твоём устройстве.</p>
          </motion.div>
        )}

        {phase === 'preview' && result && (
          <motion.div key="preview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <FaceLab face={result} photoUrl={resultPhoto} s={{ ...avatar, faceDepth: 1, faceScale: 1, faceOffsetY: 0 }} />
            <ViewReport face={result} />
            <p className="text-sm text-silver">Похоже? Применить это лицо к аватару?</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={apply}><Check size={16} />Применить</button>
              <button className="btn-ghost" onClick={() => setPhase('collect')}>Изменить фото</button>
            </div>
          </motion.div>
        )}

        {phase === 'error' && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
            <p className="rounded-xl border border-rose-400/20 bg-rose-500/5 p-3 text-sm text-rose-200">{error}</p>
            <button className="btn-ghost w-full" onClick={() => setPhase('collect')}>Вернуться к фото</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
