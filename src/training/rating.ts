export interface Rating { r: number; rd: number }
const Q = Math.log(10) / 400
const g = (rd: number) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI))
export const expected = (p: Rating, oppR: number, oppRd = 60) => 1 / (1 + 10 ** ((-g(oppRd) * (p.r - oppR)) / 400))
/** Glicko-1 update after one result (score 0..1). */
export function update(p: Rating, oppR: number, score: number, oppRd = 60): Rating {
  const gr = g(oppRd), E = expected(p, oppR, oppRd)
  const d2 = 1 / (Q * Q * gr * gr * E * (1 - E))
  const denom = 1 / (p.rd * p.rd) + 1 / d2
  return { r: Math.max(300, Math.min(3300, p.r + (Q / denom) * gr * (score - E))), rd: Math.max(45, Math.sqrt(1 / denom)) }
}
/** Uncertainty grows again after a break. */
export const decay = (p: Rating, days: number): Rating => ({ r: p.r, rd: Math.min(300, Math.sqrt(p.rd ** 2 + 8 ** 2 * Math.max(0, days))) })
