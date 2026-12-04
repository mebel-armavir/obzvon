import { create } from 'zustand'
import type { AppSettings, AvatarSettings, FaceCapture } from '../types/avatar'
import { blobDel, blobGet, blobSet, kvDel, kvGet, kvSet } from '../database/db'

export const defaultAvatar: AvatarSettings = {
  colorA: '#22d3ee',
  colorB: '#8b5cff',
  intensity: 1,
  particles: 1,
  animSpeed: 1,
  autoRotate: false,
  rotateSpeed: 0.6,
  mouseFollow: true,
  showFace: true,
  faceDepth: 1,
  faceScale: 1,
  faceOffsetY: 0,
  hair: { show: true, length: 0.95, lift: 0.7, density: 1.1, messy: 0.5 },
  source: 'base',
}

export const defaultApp: AppSettings = { userName: '', quality: 'auto', reduceMotion: false }

type FaceMeta = Omit<FaceCapture, 'image'>

interface State {
  ready: boolean
  avatar: AvatarSettings
  app: AppSettings
  face: FaceCapture | null
  faceUrl: string | null
  photoUrl: string | null
  glbUrl: string | null
  glbName: string | null
  load(): Promise<void>
  setAvatar(p: Partial<AvatarSettings>): void
  setHair(p: Partial<AvatarSettings['hair']>): void
  setApp(p: Partial<AppSettings>): void
  resetAvatar(): void
  saveFace(face: FaceCapture, photo: Blob): Promise<void>
  removeFace(): Promise<void>
  saveGlb(file: File): Promise<void>
  removeGlb(): Promise<void>
}

const url = (b?: Blob | null) => (b ? URL.createObjectURL(b) : null)
let saveTimer: number | undefined

export const useAvatar = create<State>((set, get) => {
  const persist = () => {
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      kvSet('avatar', get().avatar)
      kvSet('app', get().app)
    }, 250)
  }
  return {
    ready: false,
    avatar: defaultAvatar,
    app: defaultApp,
    face: null,
    faceUrl: null,
    photoUrl: null,
    glbUrl: null,
    glbName: null,
    async load() {
      const [avatar, app, faceMeta, faceImg, photo, glb, glbName] = await Promise.all([
        kvGet<AvatarSettings>('avatar'),
        kvGet<AppSettings>('app'),
        kvGet<FaceMeta>('face'),
        blobGet('faceImage'),
        blobGet('photo'),
        blobGet('glb'),
        kvGet<string>('glbName'),
      ])
      set({
        ready: true,
        avatar: { ...defaultAvatar, ...avatar, hair: { ...defaultAvatar.hair, ...avatar?.hair } },
        app: { ...defaultApp, ...app },
        face: faceMeta && faceImg ? { ...faceMeta, image: faceImg } : null,
        faceUrl: url(faceImg),
        photoUrl: url(photo),
        glbUrl: url(glb),
        glbName: glbName ?? null,
      })
    },
    setAvatar(p) {
      set({ avatar: { ...get().avatar, ...p } })
      persist()
    },
    setHair(p) {
      set({ avatar: { ...get().avatar, hair: { ...get().avatar.hair, ...p } } })
      persist()
    },
    setApp(p) {
      set({ app: { ...get().app, ...p } })
      persist()
    },
    resetAvatar() {
      set({ avatar: { ...defaultAvatar, source: get().avatar.source } })
      persist()
    },
    async saveFace(face, photo) {
      const { image, ...meta } = face
      await Promise.all([kvSet('face', meta), blobSet('faceImage', image), blobSet('photo', photo)])
      const s = get()
      s.faceUrl && URL.revokeObjectURL(s.faceUrl)
      s.photoUrl && URL.revokeObjectURL(s.photoUrl)
      set({ face, faceUrl: url(image), photoUrl: url(photo), avatar: { ...s.avatar, showFace: true } })
      persist()
    },
    async removeFace() {
      await Promise.all([kvDel('face'), blobDel('faceImage'), blobDel('photo')])
      const s = get()
      s.faceUrl && URL.revokeObjectURL(s.faceUrl)
      s.photoUrl && URL.revokeObjectURL(s.photoUrl)
      set({ face: null, faceUrl: null, photoUrl: null })
    },
    async saveGlb(file) {
      await Promise.all([blobSet('glb', file), kvSet('glbName', file.name)])
      const s = get()
      s.glbUrl && URL.revokeObjectURL(s.glbUrl)
      set({ glbUrl: url(file), glbName: file.name, avatar: { ...s.avatar, source: 'glb' } })
      persist()
    },
    async removeGlb() {
      await Promise.all([blobDel('glb'), kvDel('glbName')])
      const s = get()
      s.glbUrl && URL.revokeObjectURL(s.glbUrl)
      set({ glbUrl: null, glbName: null, avatar: { ...s.avatar, source: 'base' } })
      persist()
    },
  }
})
