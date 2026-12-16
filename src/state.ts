import { tr } from './i18n'
import { liveQuery } from 'dexie'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { db, dayOf, defaultProfile, defaultSettings, getProfile, getSettings, logAttempt, type Attempt, type Profile, type Settings } from './db/db'
import { PRESETS, getEngine, resources, type Budget } from './engine/engine'
import { newCard, review, type Card } from './training/srs'
import { decay, expected, update } from './training/rating'
import { configureAudio, sfx } from './ui/audio'
import { setFx } from './ui/fx'

export interface Toast { text: string; id: number; out?: boolean }
const TOAST_MS = 4500, MAX_TOASTS = 3, LEAVE_MS = 240
let seq = 0
/** Removes a toast after its slide-out. */
const remove = (id: number) => setTimeout(() => useApp.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), LEAVE_MS)

interface App {
  ready: boolean; error: string | null; settings: Settings; profile: Profile; toasts: Toast[]
  load: () => Promise<void>
  setSettings: (p: Partial<Settings>) => Promise<void>
  setProfile: (p: Partial<Profile>) => Promise<void>
  say: (text: string) => void
}
export const useApp = create<App>((set, get) => ({
  ready: false, error: null, settings: defaultSettings(), profile: defaultProfile(), toasts: [],
  load: async () => {
    try {
      const [settings, profile] = [await getSettings(), await getProfile()]
      set({ settings, profile, ready: true })
      setFx(settings.effects); applyAudio(settings)
      // Sound used to be off for everybody. Who saved settings back then keeps "off" and hears about it once.
      const saved = await db.settings.get('app')
      if (saved && !saved.sound && saved.volume === undefined) { await db.settings.put(settings); get().say(tr`The app has new sounds. You can turn them on in Settings.`) }
      applyEngine(settings)
    } catch (e) { set({ error: (e as Error).message, ready: true }) }
  },
  setSettings: async (p) => {
    const settings = { ...get().settings, ...p }
    set({ settings })
    if ('effects' in p) setFx(settings.effects)
    applyAudio(settings) // before saving, so that a test sound right after a change uses the new volume
    await db.settings.put(settings)
    if ('hash' in p || 'threads' in p) applyEngine(settings)
  },
  setProfile: async (p) => { const profile = { ...get().profile, ...p }; set({ profile }); await db.profile.put(profile) },
  // Up to three toasts stack. The oldest one leaves when a fourth comes; the same text twice in a row is shown once.
  say: (text) => {
    const list = get().toasts, last = list.at(-1), live = list.filter((t) => !t.out), id = ++seq
    if (last && !last.out && last.text === text) return
    const leaving = new Set(live.slice(0, Math.max(0, live.length - MAX_TOASTS + 1)).map((t) => t.id))
    set({ toasts: [...list.map((t) => (leaving.has(t.id) ? { ...t, out: true } : t)), { text, id }] })
    sfx('notify')
    leaving.forEach(remove)
    setTimeout(() => { set({ toasts: get().toasts.map((t) => (t.id === id ? { ...t, out: true } : t)) }); remove(id) }, TOAST_MS)
  },
}))

const applyAudio = (s: Settings) => configureAudio({ sound: s.sound, volume: s.volume, sfx: s.sfxVolume, ui: s.uiVolume, music: s.music, musicVolume: s.musicVolume, pack: s.soundPack })

/** 0 means automatic. */
function applyEngine(s: Settings) {
  const r = resources()
  void getEngine('analysis').configure({ hash: s.hash || r.hash, threads: r.multi ? s.threads || r.threads : 1 })
}
export function budget(s: Settings, preset = s.preset): Required<Pick<Budget, 'depth' | 'movetime' | 'multipv'>> {
  if (preset === 'custom') return { depth: s.customDepth, movetime: s.customTime * 1000, multipv: s.customLines }
  const p = PRESETS[preset as keyof typeof PRESETS] ?? PRESETS.standard
  return { depth: p.depth, movetime: p.movetime, multipv: p.multipv }
}

/** Live database query. Returns undefined until the first result. */
export function useLive<T>(fn: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [v, setV] = useState<T>()
  useEffect(() => { const s = liveQuery(fn).subscribe({ next: setV, error: (e) => console.error(e) }); return () => s.unsubscribe() }, deps) // eslint-disable-line
  return v
}

/** Counts visible, active time on a training page. Idle time (2 minutes without input) is not study. */
export function useStudy(activity: string) {
  const last = useRef(Date.now())
  useEffect(() => {
    let seconds = 0
    const touch = () => { last.current = Date.now() }
    const flush = () => { if (seconds >= 5) { const s = seconds; seconds = 0; void db.time.add({ ts: Date.now(), day: dayOf(), activity, seconds: s }) } }
    const tick = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last.current < 120_000) seconds++; if (seconds >= 30) flush() }, 1000)
    const evs = ['pointerdown', 'pointermove', 'keydown'] as const
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    window.addEventListener('pagehide', flush)
    return () => { clearInterval(tick); flush(); evs.forEach((e) => window.removeEventListener(e, touch)); window.removeEventListener('pagehide', flush) }
  }, [activity])
}

/** Stores a rated puzzle result and moves the puzzle rating. */
export async function ratePuzzle(difficulty: number, score: number, a: Omit<Attempt, 'id' | 'ts' | 'expected' | 'score' | 'kind' | 'skill'> & Partial<Pick<Attempt, 'kind' | 'skill'>>, rated = true) {
  const { profile, setProfile } = useApp.getState()
  const last = await db.ratings.where('kind').equals('puzzle').last()
  const p = decay(profile.puzzle, last ? (Date.now() - last.ts) / 86_400_000 : 0)
  await logAttempt({ kind: 'puzzle', skill: 'tactics', ...a, score, expected: expected(p, difficulty) })
  if (!rated) return profile.puzzle
  const next = update(p, difficulty, score)
  await setProfile({ puzzle: next })
  await db.ratings.add({ ts: Date.now(), kind: 'puzzle', value: Math.round(next.r), rd: Math.round(next.rd) })
  return next
}
/** Adds a position to spaced repetition or records a review of it. */
export async function schedule(kind: Card['kind'], ref: string, quality: number): Promise<Card> {
  const c = (await db.cards.get(`${kind}:${ref}`)) ?? newCard(kind, ref)
  const n = review(c, quality)
  await db.cards.put(n)
  return n
}
