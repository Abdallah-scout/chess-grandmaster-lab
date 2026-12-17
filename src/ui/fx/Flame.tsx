/** Streak flame: four sizes and brightness steps (1, 3, 7 and 30 days). Grey and still when today has no study yet. */
const OUTER = 'M12 3c.8 3 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.3-4.5 2.8-5.8.2 1.8 1 2.8 2.2 3.3C11 8.5 11.2 5.8 12 3Z'
const INNER = 'M12 12.5c1.1 1.4 2.5 2.6 2.5 4.5a2.5 2.5 0 0 1-5 0c0-1.7 1-2.9 2.5-4.5Z'

export function flameStep(days: number): 0 | 1 | 2 | 3 {
  return days >= 30 ? 3 : days >= 7 ? 2 : days >= 3 ? 1 : 0
}
export function Flame({ days, lit }: { days: number; lit: boolean }) {
  return (
    <svg className={`flame s${flameStep(days)}${lit ? ' lit' : ' cold'}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path className="flame-out" d={OUTER} />
      <path className="flame-in" d={INNER} />
    </svg>
  )
}
