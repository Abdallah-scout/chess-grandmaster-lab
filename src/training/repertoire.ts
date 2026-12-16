import { OPENINGS, type Opening } from '../data/openings'
import type { Profile } from '../db/db'

export interface Pick { o: Opening; why: string; distance: number }
const word = (v: number, lo: string, mid: string, hi: string) => (v <= 3 ? lo : v >= 7 ? hi : mid)
/** Ranks openings by distance to the player's two preferences. Transparent on purpose: no hidden "best opening". */
export function recommend(p: Pick1): { title: string; picks: Pick[] }[] {
  const rank = (fam: Opening['family'][]) => OPENINGS.filter((o) => fam.includes(o.family)).map((o) => {
    const distance = Math.abs(o.sharp - p.styleSharp) + 0.8 * Math.max(0, o.theory - p.styleTheory) + 0.2 * Math.max(0, p.styleTheory - o.theory)
    const fits = Math.abs(o.sharp - p.styleSharp) <= 2, heavy = o.theory > p.styleTheory + 2
    return { o, distance, why: `${word(o.sharp, 'Quiet', 'Balanced', 'Sharp')} play with ${word(o.theory, 'little', 'a moderate amount of', 'a lot of')} theory. ${fits ? 'Fits your taste.' : o.sharp > p.styleSharp ? 'Sharper than you asked for.' : 'Calmer than you asked for.'}${heavy ? ' Needs more study than you planned.' : ''}` }
  }).sort((a, b) => a.distance - b.distance).slice(0, 3)
  return [{ title: 'With White', picks: rank(['e4', 'd4', 'flank']) }, { title: 'Black against 1.e4', picks: rank(['vs-e4']) }, { title: 'Black against 1.d4', picks: rank(['vs-d4']) }]
}
type Pick1 = { [K in 'styleSharp' | 'styleTheory']: Profile[K] }
