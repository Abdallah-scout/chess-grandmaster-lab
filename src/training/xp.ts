/** XP is derived from the records, never stored: 10 per attempt, 5 per studied minute. Kept in twelfths so nothing rounds. */
export const XP_PER_ATTEMPT = 10
export const MAX_LEVEL = 20
/** 1500 XP is 18 000 twelfths. Level n+1 starts at n times 1500 XP, so the level equals `1 + floor(seconds / 18000 + n / 150)`. */
const PER_LEVEL = 18_000

/** Twelfths of XP: 120 for each attempt, 1 for each studied second (one XP per 12 s). */
export const xpUnits = (seconds: number, attempts: number) => 120 * attempts + seconds
export const levelOf = (units: number) => Math.min(MAX_LEVEL, 1 + Math.floor(units / PER_LEVEL))
/** Level, XP earned in total, XP inside the current level and the bar fill (0 to 1; full at level 20). */
export function xpState(seconds: number, attempts: number) {
  const units = xpUnits(seconds, attempts), level = levelOf(units)
  const inside = level === MAX_LEVEL ? PER_LEVEL : units - (level - 1) * PER_LEVEL
  return { level, xp: Math.floor(units / 12), inside: Math.floor(inside / 12), need: PER_LEVEL / 12, fill: level === MAX_LEVEL ? 1 : inside / PER_LEVEL, top: level === MAX_LEVEL }
}
