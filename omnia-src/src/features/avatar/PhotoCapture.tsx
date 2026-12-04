import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ImageUp, Loader2, RefreshCw, ScanFace, Trash2, Wand2 } from 'lucide-react'
import { useAvatar } from '../../store/avatarStore'
import type { FaceCapture } from '../../types/avatar'
import { KEY_POINTS, mediapipeReconstructor } from './faceCapture'

type Phase = 'idle' | 'chosen' | 'working' | 'preview' | 'error'

/** Кадр лица с найденными точками — пользователь видит, что именно перенесётся в 3D */
function LandmarkPreview({ capture }: { capture: FaceCapture }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const img = new Image()
    const url = URL.createObjectURL(capture.image)
    img.onload = () => {
      const S = c.width
      g.clearRect(0, 0, S, S)
      g.filter = 'grayscale(1) brightness(.55) contrast(1.2)'
      g.drawImage(img, 0, 0, S, S)
      g.filter = 'none'
      const P = capture.points
      // сетка
      g.strokeStyle = 'rgba(139,92,255,.35)'
      g.lineWidth = 0.6
      const T = capture.triangles
      g.beginPath()
      for (let i = 0; i < T.length; i += 3) {
        const a = T[i] * 3, b = T[i + 1] * 3, d = T[i + 2] * 3
        g.moveTo(P[a] * S, P[a + 1] * S); g.lineTo(P[b] * S, P[b + 1] * S); g.lineTo(P[d] * S, P[d + 1] * S); g.closePath()
      }
      g.stroke()
      g.fillStyle = '#22d3ee'
      g.shadowColor = '#22d3ee'
      g.shadowBlur = 6
      for (const i of KEY_POINTS) { g.beginPath(); g.arc(P[i * 3] * S, P[i * 3 + 1] * S, 1.8, 0, 7); g.fill() }
      URL.revokeObjectURL(url)
    }
    img.src = url
  }, [capture])
  return <canvas ref={ref} width={420} height={420} className="aspect-square w-full rounded-xl" />
}

export default function PhotoCapture() {
  const { face, photoUrl, saveFace, removeFace } = useAvatar()
  const [phase, setPhase] = useState<Phase>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [step, setStep] = useState({ text: '', p: 0 })
  const [result, setResult] = useState<FaceCapture | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => () => { fileUrl && URL.revokeObjectURL(fileUrl) }, [fileUrl])

  const choose = (f?: File | null) => {
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('Нужен файл изображения (JPG, PNG, HEIC).'); setPhase('error'); return }
    setFile(f)
    setFileUrl(URL.createObjectURL(f))
    setResult(null)
    setPhase('chosen')
  }

  const run = async () => {
    if (!file) return
    setPhase('working')
    try {
      const r = await mediapipeReconstructor.reconstruct(file, (text, p) => setStep({ text, p }))
      setResult(r)
      setPhase('preview')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не получилось обработать фото')
      setPhase('error')
    }
  }

  const apply = async () => {
    if (!result || !file) return
    await saveFace(result, file)
    setPhase('idle'); setFile(null); setResult(null)
  }

  const reset = () => { setPhase('idle'); setFile(null); setResult(null); setError('') }

  return (
    <div className="space-y-4">
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />

      <AnimatePresence mode="wait">
        {phase === 'idle' && (
          <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {face && photoUrl ? (
              <div className="flex gap-4">
                <div className="relative h-24 w-24 flex-none overflow-hidden rounded-xl border border-white/10">
                  <img src={photoUrl} alt="Твоё фото" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 text-sm">
                  <div className="flex items-center gap-1.5 text-cyan"><Check size={15} /> Лицо перенесено</div>
                  <p className="mt-1 text-xs leading-relaxed text-mute">{face.points.length / 3} точек · {new Date(face.createdAt).toLocaleDateString('ru-RU')}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="btn-ghost !px-3 !py-1.5" onClick={() => input.current?.click()}><RefreshCw size={14} />Заменить фото</button>
                    <button className="btn-danger !px-3 !py-1.5" onClick={() => confirm('Удалить фото и перенесённое лицо?') && removeFace()}><Trash2 size={14} />Удалить</button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files?.[0]) }}
                className="group flex w-full flex-col items-center gap-3 rounded-2xl border border-dashed border-violet/30 bg-violet/[0.04] px-6 py-8 text-center transition-all hover:border-cyan/60 hover:bg-cyan/[0.05]"
              >
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet/30 to-cyan/20 text-white shadow-[0_0_30px_-6px_#8b5cff] transition-transform group-hover:scale-105"><ImageUp size={24} strokeWidth={1.6} /></span>
                <span className="text-sm text-white">Загрузи свою фотографию</span>
                <span className="text-xs leading-relaxed text-mute">Анфас, лицо целиком, ровный свет.<br />Фото хранится только в этом браузере.</span>
              </button>
            )}
          </motion.div>
        )}

        {phase === 'chosen' && fileUrl && (
          <motion.div key="chosen" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <img src={fileUrl} alt="Выбранное фото" className="mx-auto max-h-64 rounded-xl border border-white/10 object-contain" />
            <p className="text-sm text-silver">Подготовить цифровую модель по этому фото?</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={run}><Wand2 size={16} />Подготовить модель</button>
              <button className="btn-ghost" onClick={() => input.current?.click()}>Другое фото</button>
            </div>
          </motion.div>
        )}

        {phase === 'working' && (
          <motion.div key="working" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3 py-4">
            <div className="flex items-center gap-2 text-sm text-silver"><Loader2 size={16} className="animate-spin text-cyan" />{step.text}</div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-violet to-cyan shadow-[0_0_12px_#22d3ee]" animate={{ width: `${step.p * 100}%` }} />
            </div>
            <p className="text-xs text-mute">Первый раз загружается модель распознавания (~4 МБ), дальше быстрее.</p>
          </motion.div>
        )}

        {phase === 'preview' && result && (
          <motion.div key="preview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <LandmarkPreview capture={result} />
            <p className="flex items-center gap-2 text-sm text-silver"><ScanFace size={16} className="text-cyan" />Найдено {result.points.length / 3} точек лица. Применить к аватару?</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={apply}><Check size={16} />Применить</button>
              <button className="btn-ghost" onClick={reset}>Отмена</button>
            </div>
          </motion.div>
        )}

        {phase === 'error' && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
            <p className="rounded-xl border border-rose-400/20 bg-rose-500/5 p-3 text-sm text-rose-200">{error}</p>
            <button className="btn-ghost w-full" onClick={() => { reset(); input.current?.click() }}>Выбрать другое фото</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
