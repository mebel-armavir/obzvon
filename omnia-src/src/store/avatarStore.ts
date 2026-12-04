import { create } from 'zustand'
import type { AppSettings, AvatarSettings } from '../types/avatar'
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
  hair: { show: true, length: 0.95, lift: 0.7, density: 1.1, messy: 0.5 },
  source: 'base',
}

export const defaultApp: AppSettings = { userName: '', quality: 'auto', reduceMotion: false }


interface State {
  ready: boolean
  avatar: AvatarSettings
  app: AppSettings
  glbUrl: string | null
  glbName: string | null
  load(): Promise<void>
  setAvatar(p: Partial<AvatarSettings>): void
  setHair(p: Partial<AvatarSettings['hair']>): void
  setApp(p: Partial<AppSettings>): void
  resetAvatar(): void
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
    glbUrl: null,
    glbName: null,
    async load() {
      const [avatar, app, glb, glbName] = await Promise.all([
        kvGet<AvatarSettings>('avatar'),
        kvGet<AppSettings>('app'),
        blobGet('glb'),
        kvGet<string>('glbName'),
      ])
      set({
        ready: true,
        avatar: { ...defaultAvatar, ...avatar, hair: { ...defaultAvatar.hair, ...avatar?.hair } },
        app: { ...defaultApp, ...app },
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
