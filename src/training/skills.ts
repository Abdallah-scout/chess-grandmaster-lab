import { tr } from '../i18n'
import type { Attempt, Skill } from '../db/db'
import { SKILLS } from '../db/db'

const DAY = 86_400_000
const HALF_LIFE = 30 // days: last month counts double the month before
const PRIOR = 6 // attempts worth of "as expected" before your own results dominate

/** 0.5 means "as expected for your level". Results with a known difficulty are judged against it, so easy wins do not inflate a skill. */
export const value = (a: Attempt) => Math.max(0, Math.min(1, a.expected === undefined ? a.score : 0.5 + (a.score - a.expected)))
const weight = (a: Attempt, now: number) => 0.5 ** ((now - a.ts) / DAY / HALF_LIFE)

export interface Stat { key: string; n: number; value: number; raw: number; confidence: number; trend: number; lastTs: number }
export function stat(key: string, as: Attempt[], now = Date.now()): Stat {
  let w = 0, v = 0, raw = 0
  for (const a of as) { const x = weight(a, now); w += x; v += x * value(a); raw += a.score }
  const recent = as.filter((a) => now - a.ts < 14 * DAY), older = as.filter((a) => now - a.ts >= 14 * DAY && now - a.ts < 42 * DAY)
  const mean = (xs: Attempt[]) => xs.reduce((s, a) => s + value(a), 0) / xs.length
  return { key, n: as.length, value: (v + PRIOR * 0.5) / (w + PRIOR), raw: as.length ? raw / as.length : 0, confidence: w / (w + PRIOR), trend: recent.length >= 5 && older.length >= 5 ? mean(recent) - mean(older) : 0, lastTs: as.reduce((m, a) => Math.max(m, a.ts), 0) }
}
export function skillStats(as: Attempt[], now = Date.now()): Record<Skill, Stat> {
  return Object.fromEntries((Object.keys(SKILLS) as Skill[]).map((k) => [k, stat(k, as.filter((a) => a.skill === k), now)])) as Record<Skill, Stat>
}
export function themeStats(as: Attempt[], now = Date.now()): Stat[] {
  const m = new Map<string, Attempt[]>()
  for (const a of as) for (const t of a.themes) (m.get(t) ?? m.set(t, []).get(t)!).push(a)
  return [...m].map(([k, v]) => stat(k, v, now))
}
/** Training weight: 1 is neutral, above 1 means "more of this", below 1 means mastered. Untested areas get a little extra so they are measured. */
export function priority(s: Stat | undefined): number {
  if (!s || s.n === 0) return 1.25
  const p = 1 + (0.5 - s.value) * 4 * s.confidence + (1 - s.confidence) * 0.25
  return Math.max(0.35, Math.min(3, p))
}
/** Share of scheduled reviews that were still remembered. */
export function retention(as: Attempt[]): { n: number; rate: number } {
  const r = as.filter((a) => a.review)
  return { n: r.length, rate: r.length ? r.filter((a) => a.score >= 0.6).length / r.length : 0 }
}
export function streak(days: Iterable<string>, today: string, prev: (d: string) => string): number {
  const s = new Set(days)
  let n = 0
  for (let d = s.has(today) ? today : prev(today); s.has(d); d = prev(d)) n++
  return n
}
/** A wide, honest range. Mixes the rating you entered with puzzle results; never an official rating. */
export function strengthRange(declared: number | null, puzzle: { r: number; rd: number }, puzzleAttempts: number): { low: number; high: number; basis: string } | null {
  const use = puzzleAttempts >= 15
  if (declared === null && !use) return null
  const p = puzzle.r - 150 // puzzle ratings usually run above playing ratings
  const mid = declared === null ? p : use ? 0.7 * declared + 0.3 * p : declared
  const half = declared === null ? 150 + puzzle.rd : use ? 125 : 175
  const r = (x: number) => Math.round(x / 25) * 25
  return { low: r(mid - half), high: r(mid + half), basis: declared === null ? tr`${puzzleAttempts} rated puzzles` : use ? tr`your entered rating and ${puzzleAttempts} rated puzzles` : tr`the rating you entered` }
}
