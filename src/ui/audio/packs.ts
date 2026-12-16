import type { Note, Pack, SoundEvent, SoundOpts } from './types'

/** Timbre = the data that makes a pack. Knocks are modal partials plus contact noise; tones are plucked or FM. */
export interface Timbre { root: number; lvl: number; kw: OscillatorType; tw: OscillatorType; modes: number[]; kr: number; nz: number; td: number; fm: number; lp: number }
export const TIMBRE: Record<Pack, Timbre> = {
  walnut: { root: 60, lvl: 0.44, kw: 'sine', tw: 'triangle', modes: [1, 2.2, 3.4], kr: 1, nz: 0.5, td: 0.35, fm: 0, lp: 2400 },
  crystal: { root: 72, lvl: 0.33, kw: 'sine', tw: 'sine', modes: [1, 2.76, 5.4], kr: 4, nz: 0.05, td: 0.9, fm: 1.2, lp: 9000 },
  arcade: { root: 64, lvl: 0.3, kw: 'square', tw: 'square', modes: [1], kr: 0.8, nz: 0.1, td: 0.12, fm: 0, lp: 3000 },
  minimal: { root: 66, lvl: 0.36, kw: 'sine', tw: 'sine', modes: [1], kr: 0.5, nz: 0.25, td: 0.18, fm: 0, lp: 6000 },
}

const PENT = [0, 2, 4, 7, 9]
/** Semitones a piece lowers a capture knock by: heavier pieces sound lower and ring longer. */
const DROP: Record<string, number> = { p: 0, n: 4, b: 4, r: 7, q: 10, k: 12 }

/** Shared motifs: the same score for every pack, so events are recognisable whatever the timbre. */
export const SCORE: Record<SoundEvent, (o: SoundOpts) => Note[]> = {
  move: () => [['k', 0, 0, 0.08, 1]],
  capture: o => { const d = DROP[o.piece ?? 'p'] ?? 0, len = 0.09 + d * 0.008; return [['k', 0, -d, len, 1], ['k', 0.045, 5 - d, len * 1.1, 0.7]] },
  castle: () => [['k', 0, 0, 0.08, 1], ['k', 0.07, 5, 0.08, 0.9]],
  check: () => [['k', 0, 0, 0.08, 1], ['t', 0.08, -12, 0.28, 0.5]],
  promote: () => [['t', 0, 7, 0.12, 0.6], ['t', 0.1, 12, 0.3, 0.7]],
  illegal: () => [['k', 0, -9, 0.05, 0.6], ['k', 0.08, -11, 0.06, 0.5]],
  gameStart: () => [['t', 0, 0, 0.18, 0.5], ['t', 0.12, 4, 0.18, 0.5], ['t', 0.24, 7, 0.32, 0.6]],
  win: () => [['t', 0, 0, 0.3, 0.5], ['t', 0.12, 4, 0.3, 0.55], ['t', 0.24, 7, 0.3, 0.6], ['t', 0.36, 12, 0.7, 0.7]],
  loss: () => [['t', 0, 4, 0.35, 0.5], ['t', 0.32, 0, 0.8, 0.5]],
  draw: () => [['t', 0, 0, 0.9, 0.5], ['t', 0, 7, 0.9, 0.45]],
  lowTime: o => o.urgent ? [['c', 0, 12, 0.03, 2.5], ['c', 0.12, 12, 0.03, 2.5]] : [['c', 0, 7, 0.03, 2]],
  puzzleRight: () => [['t', 0, 4, 0.14, 0.5], ['t', 0.1, 11, 0.3, 0.6]],
  puzzleWrong: () => [['t', 0, 3, 0.2, 0.4], ['t', 0.15, -1, 0.3, 0.4]],
  streak: o => { const i = Math.min(Math.max(o.n ?? 1, 1) - 1, 14); return [['t', 0, 12 + 12 * Math.floor(i / 5) + PENT[i % 5], 0.16, 0.6]] },
  levelUp: () => [['t', 0, 0, 0.12, 0.5], ['t', 0.1, 4, 0.12, 0.5], ['t', 0.2, 7, 0.12, 0.55], ['t', 0.3, 12, 0.45, 0.7]],
  achievement: () => [['t', 0, 7, 0.1, 0.5], ['t', 0.09, 12, 0.1, 0.55], ['t', 0.18, 16, 0.1, 0.6], ['t', 0.27, 19, 0.6, 0.7]],
  uiTap: () => [['c', 0, 12, 0.02, 3]],
  uiToggle: () => [['c', 0, 7, 0.025, 2], ['c', 0.03, 12, 0.025, 2]],
  notify: () => [['t', 0, 12, 0.12, 0.5], ['t', 0.1, 16, 0.2, 0.5]],
  brilliant: () => PENT.map((p, i): Note => ['t', i * 0.045, 12 + p, 0.12, 0.4 + 0.05 * i]),
  great: () => [['t', 0, 7, 0.14, 0.5], ['t', 0.11, 12, 0.3, 0.6]],
  best: () => [['t', 0, 4, 0.16, 0.4], ['t', 0.12, 7, 0.3, 0.45]],
  good: () => [['t', 0, 7, 0.25, 0.4]],
  book: () => [['t', 0, 2, 0.2, 0.4], ['t', 0.14, 9, 0.28, 0.35]],
  inaccuracy: () => [['t', 0, 3, 0.2, 0.4], ['t', 0.13, -1, 0.3, 0.4]],
  mistake: () => [['t', 0, 0, 0.2, 0.4], ['t', 0.14, -3, 0.3, 0.4]],
  blunder: () => [['t', 0, -2, 0.18, 0.4], ['t', 0.12, -5, 0.18, 0.4], ['t', 0.24, -9, 0.25, 0.4]],
}
