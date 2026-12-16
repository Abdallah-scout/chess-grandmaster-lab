import type { Game } from '../core/game'
import { OPENINGS } from '../data/openings'
/** Name of the built-in line that follows the game longest (at least three plies), or the name from the PGN. */
export function openingOf(g: Game): string | undefined {
  const sans = g.mainline().map((n) => n.san!.replace(/[+#]/g, ''))
  let best = 2, name = g.headers.Opening && g.headers.Opening !== '?' ? g.headers.Opening : undefined
  if (name) return name
  for (const o of OPENINGS) for (const l of o.lines) {
    const ms = l.moves.split(' ')
    let i = 0
    while (i < ms.length && ms[i].replace(/[+#]/g, '') === sans[i]) i++
    if (i > best) { best = i; name = i >= 7 ? `${o.name}: ${l.name}` : o.name }
  }
  return name
}
