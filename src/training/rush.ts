import type { Puzzle } from './puzzles'
import { pick } from './puzzles'

/** Puzzle Rush: pure rules. Times are passed in, so the logic runs the same in tests and with a fake clock. */
export type Variant = '3' | '5' | 'strikes'
export const VARIANTS: Variant[] = ['3', '5', 'strikes']
export const SECONDS: Record<Variant, number | null> = { '3': 180, '5': 300, strikes: null }
/** Three misses end every run. */
export const STRIKES = 3
/** The first puzzle is about 600; every solve adds STEP, up to CAP. */
export const START_RATING = 600, STEP = 30, CAP = 2200

export interface Rush {
  variant: Variant; startedAt: number; endsAt: number | null
  solved: number; missed: number; combo: number; bestCombo: number; hardest: number
  /** Every puzzle this run has shown, solved or missed. */
  ids: string[]
  /** The missed puzzles, in order. */
  misses: string[]
  over: 'strikes' | 'time' | null; endedAt: number | null
}

export const newRun = (variant: Variant, now: number): Rush => {
  const s = SECONDS[variant]
  return { variant, startedAt: now, endsAt: s ? now + s * 1000 : null, solved: 0, missed: 0, combo: 0, bestCombo: 0, hardest: 0, ids: [], misses: [], over: null, endedAt: null }
}
/** The rating of the next puzzle: it rises with every solve, and a miss does not make it easier. */
export const targetRating = (solved: number) => Math.min(CAP, START_RATING + STEP * solved)
/** Milliseconds left, or null for the run without a clock. */
export const remainingMs = (r: Rush, now: number) => (r.endsAt === null ? null : Math.max(0, r.endsAt - now))
/** Ends the run once the clock has reached zero. A solve or miss after that time does not count. */
export function expire(r: Rush, now: number): Rush {
  if (r.over || r.endsAt === null || now < r.endsAt) return r
  return { ...r, over: 'time', endedAt: r.endsAt }
}
export function solve(r: Rush, p: Puzzle, now: number): Rush {
  const x = expire(r, now)
  if (x.over) return x
  const combo = x.combo + 1
  return { ...x, solved: x.solved + 1, combo, bestCombo: Math.max(x.bestCombo, combo), hardest: Math.max(x.hardest, p.rating), ids: [...x.ids, p.id] }
}
export function miss(r: Rush, p: Puzzle, now: number): Rush {
  const x = expire(r, now)
  if (x.over) return x
  const missed = x.missed + 1, over = missed >= STRIKES ? 'strikes' as const : null
  return { ...x, missed, combo: 0, ids: [...x.ids, p.id], misses: [...x.misses, p.id], over, endedAt: over ? now : null }
}
/** Solved over attempted, as a whole percentage. */
export const accuracy = (r: Rush) => (r.solved + r.missed ? Math.round((100 * r.solved) / (r.solved + r.missed)) : 0)
/** The next puzzle near the target rating; puzzles already shown in this run or in the saved history are avoided. */
export function nextPuzzle(all: Puzzle[], r: Rush, saved: Set<string>, rand?: () => number): Puzzle | null {
  return pick(all, { target: targetRating(r.solved), seen: new Set([...r.ids, ...saved]), rand })
}

/** Saved bests, one per variant. The old "Timed" best becomes the three-minute best. */
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const bestKey = (v: Variant) => `gml-rush-best-${v}`
export function migrateBest(kv: KV) {
  const old = kv.getItem('gml-best-timed')
  if (old === null) return
  const cur = Number(kv.getItem(bestKey('3'))) || 0
  kv.setItem(bestKey('3'), String(Math.max(cur, Number(old) || 0)))
  kv.removeItem('gml-best-timed')
}
export function readBest(v: Variant, kv: KV): number {
  migrateBest(kv)
  return Number(kv.getItem(bestKey(v))) || 0
}
/** Saves the score if it beats the best. Returns true for a new personal best. */
export function saveBest(v: Variant, score: number, kv: KV): boolean {
  if (score <= 0 || score <= readBest(v, kv)) return false
  kv.setItem(bestKey(v), String(score))
  return true
}
