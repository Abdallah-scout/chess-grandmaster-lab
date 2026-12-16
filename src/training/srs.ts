export interface Card { id: string; kind: 'puzzle' | 'opening' | 'mistake' | 'endgame' | 'strategy'; ref: string; due: number; interval: number /* days */; ease: number; reps: number; lapses: number; last: number }
export const DAY = 86_400_000
export const newCard = (kind: Card['kind'], ref: string, now = Date.now()): Card => ({ id: `${kind}:${ref}`, kind, ref, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, last: 0 })
/** SM-2. quality: 0 = forgotten, 3 = correct with effort, 4 = correct, 5 = instant. */
export function review(c: Card, quality: number, now = Date.now()): Card {
  const ease = Math.max(1.3, c.ease + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  if (quality < 3) return { ...c, ease, reps: 0, lapses: c.lapses + 1, interval: 0, due: now + 10 * 60_000, last: now }
  // a card answered before it is due keeps its schedule instead of racing ahead
  const early = c.reps > 0 && c.interval > 0 && now < c.due - 0.25 * DAY
  const interval = early ? c.interval : c.reps === 0 ? 1 : c.reps === 1 ? 4 : Math.min(365, Math.round(c.interval * ease))
  return { ...c, ease, reps: early ? c.reps : c.reps + 1, interval, due: early ? c.due : now + interval * DAY, last: now }
}
