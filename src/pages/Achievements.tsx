import { locale, tr } from '../i18n'
import { db } from '../db/db'
import { ACHIEVEMENTS, GROUPS, snapshot, type Group } from '../training/achievements'
import { useLive } from '../state'
import { Medal } from '../ui/fx/Medal'
import { Skeleton } from '../ui/Skeleton'

/** The medals on a walnut shelf: gold with the date when earned, engraved and dark with the condition and progress when not. */
export default function Achievements() {
  const earned = useLive(() => db.achievements.toArray()), snap = useLive(() => snapshot())
  if (!earned || !snap) return <Skeleton shape="list" label={tr`Opening your training book.`} />
  const got = new Map(earned.map((r) => [r.id, r.ts]))
  return (
    <>
      <div className="head"><div><h1>{tr`Achievements`}</h1><p>{tr`${got.size} of ${ACHIEVEMENTS.length} earned. Each locked medal says what it needs.`}</p></div></div>
      {(Object.keys(GROUPS) as Group[]).map((g) => (
        <section key={g} className="shelf-sec">
          <h2>{GROUPS[g]}</h2>
          <ul className="shelf">
            {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
              const ts = got.get(a.id), c = a.check(snap), n = typeof c === 'object' ? c : null
              return (
                <li key={a.id} className={`medal-item${ts !== undefined ? ' got' : ''}`}>
                  <Medal icon={a.icon} earned={ts !== undefined} />
                  <div className="medal-text">
                    <b>{a.name}</b>
                    <span>{a.about}</span>
                    <small>{ts !== undefined ? tr`Earned ${new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}` : tr`Not earned yet`}</small>
                    {ts === undefined && n && <span className="num note">{tr`${n.n} of ${n.of}`} <span className="ach-meter" aria-hidden="true"><span style={{ transform: `scaleX(${n.n / n.of})` }} /></span></span>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}
