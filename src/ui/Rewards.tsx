import { tr } from '../i18n'
import { useEffect } from 'react'
import { useRewards, dismissLevel, dismissUnlock } from '../training/rewards'
import { xpState } from '../training/xp'
import { Medal } from './fx/Medal'

/** Level and XP bar. Compact under the brand in the sidebar (and so in the phone menu). The float sits beside it. */
export function XpBar({ float = true }: { float?: boolean }) {
  const { seconds, attempts } = useRewards(), x = xpState(seconds, attempts)
  const text = x.top ? tr`Top level. The bar stays full.` : tr`${x.inside} of ${x.need} XP`
  return (
    <div className="xp">
      <div className="xp-top"><b>{tr`Level ${x.level}`}</b><span className="note num">{text}</span>{float && <XpFloat place="side" />}</div>
      <div className="xp-track" role="progressbar" aria-label={tr`Training level`} aria-valuemin={1} aria-valuemax={20} aria-valuenow={x.level} aria-valuetext={text}><span style={{ transform: `scaleX(${x.fill})` }} /></div>
    </div>
  )
}

/** "+10 XP": one at a time, hidden from screen readers. Shown beside the bar on desktop and above the bottom nav on phones. */
export function XpFloat({ place }: { place: 'side' | 'bottom' }) {
  const f = useRewards((s) => s.float)
  if (!f) return null
  return <span key={f.key} className={`xp-float at-${place}`} aria-hidden="true">{tr`+${f.amount} XP`}</span>
}

/** Full-screen gold moment for a new level. Closes by click, Escape or any key, on its own after 2 s, and never takes focus. */
export function LevelUp() {
  const l = useRewards((s) => s.level)
  useEffect(() => {
    if (!l) return
    const t = setTimeout(dismissLevel, 2000), key = () => dismissLevel()
    window.addEventListener('keydown', key)
    return () => { clearTimeout(t); window.removeEventListener('keydown', key) }
  }, [l?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!l) return null
  return (
    <div className="levelup" role="status" onClick={dismissLevel}>
      <div className="levelup-n"><span className="num">{l.n}</span></div>
      <p>{tr`Training level ${l.n}. Keep going.`}</p>
      <small>{tr`Click or press any key to continue.`}</small>
    </div>
  )
}

/** Achievement cards, one after another; each stays 4.5 s, a click closes it. */
export function Unlocks() {
  const first = useRewards((s) => s.unlocks[0])
  useEffect(() => {
    if (!first) return
    const t = setTimeout(() => dismissUnlock(first.key), 4500)
    return () => clearTimeout(t)
  }, [first?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!first) return null
  return (
    <div className="unlock-wrap" role="status">
      <button type="button" key={first.key} className="unlock" onClick={() => dismissUnlock(first.key)}>
        <Medal icon={first.a.icon} earned size={44} />
        <span><small>{tr`Achievement unlocked`}</small><b>{first.a.name}</b></span>
      </button>
    </div>
  )
}
