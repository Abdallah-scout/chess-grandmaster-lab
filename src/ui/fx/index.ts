import { useSyncExternalStore } from 'react'
import type { Settings } from '../../db/db'

/** Effects: one setting decides how much the page moves. The device's reduced-motion request always means off. */
export type Fx = Settings['effects']
export type Haptic = 'tap' | 'capture' | 'check' | 'error' | 'win'

const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
const coarse = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null
const subs = new Set<() => void>()
let stored: Fx = 'subtle'

/** Effective level, read without React. */
export const reducedMotion = () => !!motion?.matches
export const fxLevel = (): Fx => (reducedMotion() ? 'off' : stored)
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

function apply() {
  if (typeof document !== 'undefined') document.documentElement.dataset.fx = fxLevel()
  subs.forEach((f) => f())
}
/** Sets the user's Effects choice and puts the effective level on <html> as data-fx. */
export function setFx(level: Fx) { stored = level; apply() }
motion?.addEventListener('change', apply)
apply()

/** Effective level, reactive. */
export const useFx = (): Fx => useSyncExternalStore(sub, fxLevel, () => 'subtle')

const PATTERN: Record<Haptic, number[]> = { tap: [8], capture: [14, 30, 10], check: [10, 40, 10], error: [30, 60, 30], win: [20, 60, 20, 60, 40] }
/** Short vibration on Android. Does nothing where the browser has no vibration (iPhone) or the pointer is not a finger. */
export function haptic(kind: Haptic) {
  if (fxLevel() === 'off' || !('vibrate' in navigator) || !coarse?.matches) return
  navigator.vibrate(PATTERN[kind])
}

/** Web Animations helper. Returns null when effects are off, so callers can ignore it. */
export function springTo(el: Element, frames: Keyframe[] | PropertyIndexedKeyframes, opts: KeyframeAnimationOptions = {}): Animation | null {
  if (fxLevel() === 'off') return null
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-spring').trim() || 'ease-out'
  return el.animate(frames, { duration: 320, easing, ...opts })
}

