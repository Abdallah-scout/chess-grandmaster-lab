import { busOf, cfg, ensure, applyGains, S, schedule, sfx } from './engine'
import { musicSync } from './music'
import type { AudioConfig, Pack, SoundEvent, SoundOpts } from './types'

export { sfx, renderEvent } from './engine'
export { moveSound } from './moves'
export { PACKS } from './types'
export type { AudioConfig, Pack, SoundEvent, SoundOpts } from './types'

/** Partial update of the settings. Applies at once; with sound off nothing new is created and the context is suspended. */
export function configureAudio(p: Partial<AudioConfig>): void {
  for (const k of Object.keys(p) as (keyof AudioConfig)[]) if (p[k] !== undefined) (cfg as unknown as Record<string, unknown>)[k] = p[k]
  if (!cfg.sound) {
    if (S.g) {
      applyGains()
      setTimeout(() => { if (!cfg.sound && S.g) void S.g.ctx.suspend().catch(() => {}) }, 80)
    }
  } else {
    ensure()
    applyGains()
  }
  musicSync()
}

/** Short demo for the settings page: move, capture, check, win (about 2.5 s). Does nothing with sound off. */
export function demo(pack: Pack): void {
  try {
    const g = ensure()
    if (!g) return
    const seq: [SoundEvent, SoundOpts, number][] = [
      ['move', { square: 'e2' }, 0], ['capture', { square: 'd5', piece: 'q' }, 0.55], ['check', {}, 1.1], ['win', {}, 1.5],
    ]
    for (const [e, o, dt] of seq) schedule(g.ctx, g.buses[busOf(e)], e, o, pack, g.ctx.currentTime + 0.01 + dt)
  } catch { /* optional */ }
}

/** Buttons, links and switches answer with a small click. The board has its own sounds. */
function click(e: Event): void {
  const t = e.target instanceof Element ? e.target : null
  if (!t || t.closest('.board')) return
  if (t.closest('input[type=checkbox], [role=radio], [role=tab]')) sfx('uiToggle')
  else if (t.closest('button, a[href], summary')) sfx('uiTap')
}

let inited = false
/** Registers once: first gesture creates/resumes the context; visibility pauses and resumes the music. */
export function initAudio(): void {
  if (inited) return
  inited = true
  const gesture = () => { S.gestured = true; ensure(); musicSync() }
  try {
    for (const t of ['pointerdown', 'keydown', 'touchend']) globalThis.addEventListener?.(t, gesture, { capture: true, passive: true })
    if (typeof document !== 'undefined') {
      document.addEventListener('click', click, { capture: true, passive: true })
      document.addEventListener('visibilitychange', () => { S.hidden = document.hidden; musicSync() })
    }
  } catch { /* no DOM */ }
}

/** Test and debug state. */
export function audioState(): { created: boolean; state: string | null; voices: number } {
  return { created: S.g !== null, state: S.g?.ctx.state ?? null, voices: S.active }
}

export function lastSounds(): { event: SoundEvent; pack: Pack; opts: SoundOpts }[] {
  return S.ring.slice()
}

/** Replaces one event's synth with a recorded buffer (pass undefined to remove). */
export function setSample(event: SoundEvent, buffer?: AudioBuffer): void {
  if (buffer) S.samples[event] = buffer
  else delete S.samples[event]
}
