import { GRADE_INFO, type BadgeKind } from '../../engine/classify'

/** One shape per kind, so the badge reads without colour. Drawn on a 24 grid. */
const SHAPES: Record<BadgeKind, string> = {
  brilliant: 'M12 2.5 21 9.5 12 21.5 3 9.5Z M3 9.5h18 M8 9.5 12 2.5 16 9.5 12 21.5Z',
  great: 'M10.4 4h3.2l-.7 10h-1.8Z M12 16.6a1.9 1.9 0 1 0 .01 0Z',
  best: 'M12 2.8l2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.9l-5.8 3.2 1.5-6.4-4.9-4.3 6.5-.6Z',
  excellent: 'M5 12.5l4.4 4.3L19 7.2',
  good: 'M12 6.5a5.5 5.5 0 1 0 .01 0Z',
  book: 'M3 5.5q4.5-2.2 9 .8q4.5-3 9-.8v13.5q-4.5-2-9 .8q-4.5-2.8-9-.8Z M12 6.3v13.5',
  inaccuracy: 'M12 3.5 21.5 20h-19Z M12 9.5v5 M12 16.8v.2',
  mistake: 'M8.8 9.2a3.3 3.3 0 1 1 4.6 3c-.9.4-1.4 1-1.4 2v.6 M12.2 18.2v.2',
  blunder: 'M6.5 6.5l11 11 M17.5 6.5l-11 11',
}
const STROKE: Partial<Record<BadgeKind, true>> = { excellent: true, good: true, book: true, inaccuracy: true, mistake: true, blunder: true }

/** The drawing alone, for lists. */
export const BadgeGlyph = ({ kind }: { kind: BadgeKind }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={STROKE[kind] ? 'none' : undefined}><path d={SHAPES[kind]} /></svg>

/** Round gold-and-ivory badge at the top-right corner of a square. Keeps inside the board. */
export function BadgeMark({ square, kind, x, y }: { square: string; kind: BadgeKind; x: number; y: number }) {
  const label = GRADE_INFO[kind].label
  const style = { left: `min(calc(${(x + 1) * 12.5}% - .85rem), calc(100% - 1.7rem))`, top: `max(0px, calc(${y * 12.5}% - .85rem))` }
  return (
    <span className={`badge badge-${kind}`} style={style} title={label} data-square={square}>
      <BadgeGlyph kind={kind} />
      <span className="sr">{label}</span>
    </span>
  )
}
