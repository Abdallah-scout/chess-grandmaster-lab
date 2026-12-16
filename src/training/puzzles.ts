import { tr } from '../i18n'
import type { Stat } from './skills'
import { priority } from './skills'

/** [id, fen, moves (first one is played by the opponent), rating, themes, opening] */
export type RawPuzzle = [string, string, string, number, string, string]
export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; opening: string }
export const toPuzzle = (r: RawPuzzle): Puzzle => ({ id: r[0], fen: r[1], moves: r[2].split(' '), rating: r[3], themes: r[4] ? r[4].split(' ') : [], opening: r[5] })

export const THEMES: Record<string, { label: string; tip: string; group: string }> = {
  fork: { label: tr`Forks and double attacks`, tip: tr`One move, two targets.`, group: tr`Attack` },
  pin: { label: tr`Pins`, tip: tr`A pinned piece does not protect anything.`, group: tr`Attack` },
  skewer: { label: tr`Skewers`, tip: tr`Attack the valuable piece in front, take the one behind.`, group: tr`Attack` },
  discoveredAttack: { label: tr`Discovered attacks`, tip: tr`Which piece opens a line by moving away?`, group: tr`Attack` },
  doubleCheck: { label: tr`Double check`, tip: tr`The king must move. Nothing else helps.`, group: tr`Attack` },
  xRayAttack: { label: tr`X-ray attacks`, tip: tr`Look through pieces along the line.`, group: tr`Attack` },
  hangingPiece: { label: tr`Loose pieces`, tip: tr`Count attackers and defenders.`, group: tr`Attack` },
  trappedPiece: { label: tr`Trapped pieces`, tip: tr`Which piece has no safe square?`, group: tr`Attack` },
  deflection: { label: tr`Deflection and overloading`, tip: tr`A defender with two duties cannot do both.`, group: tr`Removing defenders` },
  attraction: { label: tr`Decoy and attraction`, tip: tr`Force a piece onto a bad square.`, group: tr`Removing defenders` },
  capturingDefender: { label: tr`Removing the defender`, tip: tr`What holds the position together? Take it.`, group: tr`Removing defenders` },
  interference: { label: tr`Interference`, tip: tr`Cut the line between two defenders.`, group: tr`Removing defenders` },
  clearance: { label: tr`Clearance sacrifices`, tip: tr`Your own piece is in the way. Move it with tempo.`, group: tr`Removing defenders` },
  intermezzo: { label: tr`Zwischenzug`, tip: tr`Before you recapture, look for something stronger.`, group: tr`Subtle moves` },
  quietMove: { label: tr`Quiet moves`, tip: tr`No check, no capture, and still decisive.`, group: tr`Subtle moves` },
  defensiveMove: { label: tr`Defensive tactics`, tip: tr`Find the only move that holds.`, group: tr`Subtle moves` },
  zugzwang: { label: tr`Zugzwang`, tip: tr`Make the opponent move.`, group: tr`Subtle moves` },
  sacrifice: { label: tr`Sacrifices`, tip: tr`Material is only a means.`, group: tr`Combinations` },
  kingsideAttack: { label: tr`Attack on the king`, tip: tr`Bring one more attacker than there are defenders.`, group: tr`Combinations` },
  exposedKing: { label: tr`Exposed king`, tip: tr`Look at every check.`, group: tr`Combinations` },
  veryLong: { label: tr`Long combinations`, tip: tr`Four moves or more. Write the line in your head first.`, group: tr`Combinations` },
  mateIn1: { label: tr`Mate in 1`, tip: tr`Check every check.`, group: tr`Mates` }, mateIn2: { label: tr`Mate in 2`, tip: tr`Take away squares first.`, group: tr`Mates` }, mateIn3: { label: tr`Mate in 3`, tip: tr`Forcing moves only.`, group: tr`Mates` },
  mateIn4: { label: tr`Mate in 4`, tip: tr`Follow the king’s path.`, group: tr`Mates` }, mateIn5: { label: tr`Mate in 5 or more`, tip: tr`Follow the king’s path.`, group: tr`Mates` }, backRankMate: { label: tr`Back rank`, tip: tr`Does the king have an escape square?`, group: tr`Mates` },
  promotion: { label: tr`Promotion`, tip: tr`Count the steps of the pawn.`, group: tr`Endgame tactics` }, advancedPawn: { label: tr`Advanced pawns`, tip: tr`A pawn on the seventh ties pieces down.`, group: tr`Endgame tactics` },
  pawnEndgame: { label: tr`Pawn endings`, tip: tr`Opposition and tempo.`, group: tr`Endgame tactics` }, rookEndgame: { label: tr`Rook endings`, tip: tr`Activity comes first.`, group: tr`Endgame tactics` }, bishopEndgame: { label: tr`Bishop endings`, tip: tr`Colour decides.`, group: tr`Endgame tactics` },
  knightEndgame: { label: tr`Knight endings`, tip: tr`Look for forks.`, group: tr`Endgame tactics` }, queenEndgame: { label: tr`Queen endings`, tip: tr`Checks and centralisation.`, group: tr`Endgame tactics` },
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
