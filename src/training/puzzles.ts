import type { Stat } from './skills'
import { priority } from './skills'

/** [id, fen, moves (first one is played by the opponent), rating, themes, opening] */
export type RawPuzzle = [string, string, string, number, string, string]
export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; opening: string }
export const toPuzzle = (r: RawPuzzle): Puzzle => ({ id: r[0], fen: r[1], moves: r[2].split(' '), rating: r[3], themes: r[4] ? r[4].split(' ') : [], opening: r[5] })

export const THEMES: Record<string, { label: string; tip: string; group: string }> = {
  fork: { label: 'Forks and double attacks', tip: 'One move, two targets.', group: 'Attack' },
  pin: { label: 'Pins', tip: 'A pinned piece does not protect anything.', group: 'Attack' },
  skewer: { label: 'Skewers', tip: 'Attack the valuable piece in front, take the one behind.', group: 'Attack' },
  discoveredAttack: { label: 'Discovered attacks', tip: 'Which piece opens a line by moving away?', group: 'Attack' },
  doubleCheck: { label: 'Double check', tip: 'The king must move. Nothing else helps.', group: 'Attack' },
  xRayAttack: { label: 'X-ray attacks', tip: 'Look through pieces along the line.', group: 'Attack' },
  hangingPiece: { label: 'Loose pieces', tip: 'Count attackers and defenders.', group: 'Attack' },
  trappedPiece: { label: 'Trapped pieces', tip: 'Which piece has no safe square?', group: 'Attack' },
  deflection: { label: 'Deflection and overloading', tip: 'A defender with two duties cannot do both.', group: 'Removing defenders' },
  attraction: { label: 'Decoy and attraction', tip: 'Force a piece onto a bad square.', group: 'Removing defenders' },
  capturingDefender: { label: 'Removing the defender', tip: 'What holds the position together? Take it.', group: 'Removing defenders' },
  interference: { label: 'Interference', tip: 'Cut the line between two defenders.', group: 'Removing defenders' },
  clearance: { label: 'Clearance sacrifices', tip: 'Your own piece is in the way. Move it with tempo.', group: 'Removing defenders' },
  intermezzo: { label: 'Zwischenzug', tip: 'Before you recapture, look for something stronger.', group: 'Subtle moves' },
  quietMove: { label: 'Quiet moves', tip: 'No check, no capture, and still decisive.', group: 'Subtle moves' },
  defensiveMove: { label: 'Defensive tactics', tip: 'Find the only move that holds.', group: 'Subtle moves' },
  zugzwang: { label: 'Zugzwang', tip: 'Make the opponent move.', group: 'Subtle moves' },
  sacrifice: { label: 'Sacrifices', tip: 'Material is only a means.', group: 'Combinations' },
  kingsideAttack: { label: 'Attack on the king', tip: 'Bring one more attacker than there are defenders.', group: 'Combinations' },
  exposedKing: { label: 'Exposed king', tip: 'Look at every check.', group: 'Combinations' },
  veryLong: { label: 'Long combinations', tip: 'Four moves or more. Write the line in your head first.', group: 'Combinations' },
  mateIn1: { label: 'Mate in 1', tip: 'Check every check.', group: 'Mates' }, mateIn2: { label: 'Mate in 2', tip: 'Take away squares first.', group: 'Mates' }, mateIn3: { label: 'Mate in 3', tip: 'Forcing moves only.', group: 'Mates' },
  mateIn4: { label: 'Mate in 4', tip: 'Follow the king’s path.', group: 'Mates' }, mateIn5: { label: 'Mate in 5 or more', tip: 'Follow the king’s path.', group: 'Mates' }, backRankMate: { label: 'Back rank', tip: 'Does the king have an escape square?', group: 'Mates' },
  promotion: { label: 'Promotion', tip: 'Count the steps of the pawn.', group: 'Endgame tactics' }, advancedPawn: { label: 'Advanced pawns', tip: 'A pawn on the seventh ties pieces down.', group: 'Endgame tactics' },
  pawnEndgame: { label: 'Pawn endings', tip: 'Opposition and tempo.', group: 'Endgame tactics' }, rookEndgame: { label: 'Rook endings', tip: 'Activity comes first.', group: 'Endgame tactics' }, bishopEndgame: { label: 'Bishop endings', tip: 'Colour decides.', group: 'Endgame tactics' },
  knightEndgame: { label: 'Knight endings', tip: 'Look for forks.', group: 'Endgame tactics' }, queenEndgame: { label: 'Queen endings', tip: 'Checks and centralisation.', group: 'Endgame tactics' },
}
export const themeLabel = (t: string) => THEMES[t]?.label ?? t

/** Deterministic random numbers, for daily selections. */
export function seeded(text: string): () => number {
  let h = 1779033703
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 3432918353) | 0
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 }
}

/** Nearest unseen puzzles around a target rating; one of them is chosen at random. */
export function pick(all: Puzzle[], o: { target: number; theme?: string; opening?: string; seen?: Set<string>; rand?: () => number; spread?: number }): Puzzle | null {
  const rand = o.rand ?? Math.random
  let pool = all.filter((p) => (!o.theme || p.themes.includes(o.theme)) && (!o.opening || p.opening === o.opening))
  const fresh = pool.filter((p) => !o.seen?.has(p.id))
  if (fresh.length) pool = fresh
  if (!pool.length) return null
  const near = pool.filter((p) => Math.abs(p.rating - o.target) <= (o.spread ?? 120))
  if (near.length >= 4) return near[Math.floor(rand() * near.length)]
  return pool.sort((a, b) => Math.abs(a.rating - o.target) - Math.abs(b.rating - o.target))[Math.floor(rand() * Math.min(6, pool.length))]
}

/** Chooses a theme in proportion to its training priority: weak themes come up more often, mastered ones rarely. */
export function pickTheme(stats: Stat[], rand: () => number = Math.random, allowed = Object.keys(THEMES)): string {
  const m = new Map(stats.map((s) => [s.key, s]))
  const w = allowed.map((t) => priority(m.get(t)) ** 2)
  let r = rand() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < allowed.length; i++) { r -= w[i]; if (r <= 0) return allowed[i] }
  return allowed[0]
}
export const daily = (all: Puzzle[], day: string, rating: number): Puzzle[] => {
  const r = seeded(day), out: Puzzle[] = []
  for (const d of [-200, 0, 200]) { const p = pick(all, { target: rating + d, rand: r, seen: new Set(out.map((x) => x.id)) }); if (p) out.push(p) }
  return out
}
