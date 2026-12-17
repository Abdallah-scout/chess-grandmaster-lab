import type { Icon } from '../../training/achievements'

/** Line glyphs on a 24 grid, in the same hand as the menu icons. Each medal is a ring with one of these inside. */
const GLYPH: Record<Icon, string> = {
  pawn: 'M12 5.5a2.4 2.4 0 1 0 .01 0Z M9.3 10.6h5.400 M10.600 10.600c.1 2.600-.7 4-2.300 5.400h7.400c-1.600-1.400-2.400-2.800-2.300-5.400 M7.500 18.500h9',
  book: 'M6 7q3-1.5 6 .5q3-2 6-.5v10q-3-1.5-6 .5q-3-2-6-.5Z M12 7.5v10',
  eye: 'M5 12s2.5-4.5 7-4.5 7 4.5 7 4.5-2.5 4.5-7 4.5S5 12 5 12Z M12 10.3a1.7 1.7 0 1 0 .01 0Z',
  shield: 'M12 5.5l5.5 2v4.5c0 3-2.3 4.7-5.5 6.5-3.2-1.8-5.5-3.5-5.5-6.5V7.5Z',
  flag: 'M8 19V5h8l-2.5 3.5L16 12H8',
  star: 'M12 6.5l1.6 3.6 3.9.4-2.9 2.6.8 3.8L12 15.1l-3.4 1.8.8-3.8-2.9-2.6 3.9-.4Z',
  crown: 'M6 16h12l1-7-3.5 3L12 7.5 8.5 12 5 9Z',
  knight: 'M9.5 18.5V14l-2-3 3.5-5 1.5 1.5 3 .5v10.5Z M7.5 18.5h9',
  gem: 'M7 9.5L12 5l5 4.5-5 8.5Z M7 9.5h10',
  puzzle: 'M9 6.5h2.5a1.5 1.5 0 1 1 3 0H17v3a1.5 1.5 0 1 1 0 3v3H6.5v-3a1.5 1.5 0 1 0 0-3Z',
  calendar: 'M5.5 7.5h13v11h-13Z M5.5 10.5h13 M9 5.5v3 M15 5.5v3',
  flame: 'M12 19c-3 0-4.5-2-4.5-4.2 0-2.3 2-3.3 2.5-5.8 1.8 1.5 2.5 2.7 2.5 4.2.9-.8 1-1.7 1-2.7 1.5 1.4 2.5 3 2.5 4.5C16.5 17 14.5 19 12 19Z',
  clock: 'M12 6.5a5.5 5.5 0 1 0 .01 0Z M12 9v3.5l2.2 1.5',
  hourglass: 'M7.5 5.5h9 M7.5 18.5h9 M8.5 5.5c0 4 7 4 7 7s-7 3-7 6.5 M15.5 5.5c0 4-7 4-7 7s7 3 7 6.5',
  scroll: 'M7 6.5h10v11H7Z M9.5 9.5h5 M9.5 12.5h5 M9.5 15.5h3',
}

/** A medal: gold when earned, an engraved dark outline when not. Decorative: the text beside it says what it is. */
export function Medal({ icon, earned, size = 56 }: { icon: Icon; earned: boolean; size?: number }) {
  return (
    <svg className={`medal ${earned ? 'earned' : 'locked'}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <circle className="medal-ring" cx="12" cy="12" r="10.5" />
      <path d={GLYPH[icon]} />
    </svg>
  )
}
