import { locale, tr } from '../i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SKILLS, db, dayOf, type Attempt, type Skill } from '../db/db'
import { themeLabel, THEMES } from '../training/puzzles'
import { retention, skillStats, themeStats } from '../training/skills'
import { record, weeks } from '../training/today'
import { useLive } from '../state'
import { BarsOf, LineOf } from '../ui/charts'
import { Choice, Meter, fmtTime } from '../ui/parts'

const DAY = 86_400_000, date = (d: string | number) => new Date(typeof d === 'string' ? `${d}T12:00` : d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
const AREAS: Skill[] = ['tactics', 'calculation', 'strategy', 'endgame']
const rate = (as: Attempt[]) => (as.length ? as.reduce((n, a) => n + a.score, 0) / as.length : null)
export default function Progress() {
  const [n, setN] = useState(12)
  const d = useLive(async () => ({ as: await db.attempts.toArray(), time: await db.time.toArray(), games: await db.games.toArray(), ratings: await db.ratings.where('kind').equals('puzzle').toArray(), profile: await db.profile.get('me') }))
  if (!d) return <p className="note">{tr`Adding up your results.`}</p>
  const { as, time, games, ratings, profile } = d, now = Date.now()
  if (!as.length && !time.length) return <div className="stack"><h1>{tr`Progress`}</h1><p>{tr`Nothing recorded yet. Solve a few puzzles or play a game, and this page fills with your real numbers.`}</p><div className="row"><Link className="btn main" to="/tactics">{tr`Solve puzzles`}</Link></div></div>
  const sk = skillStats(as), ks = Object.keys(SKILLS) as Skill[], w = weeks(time, as, games, n), ret = retention(as)
  // one point per training day: the rating at the end of that day
  const byDay = [...ratings.reduce((m, r) => m.set(dayOf(r.ts), r.value), new Map<string, number>())].filter(([x]) => now - new Date(`${x}T12:00`).getTime() < n * 7 * DAY)
  const part = (a: number, b: number) => {
    const f = (t: number) => now - t < a * DAY && now - t >= b * DAY, x = as.filter((y) => f(y.ts)), g = games.filter((y) => f(y.ts)), own = g.filter((y) => y.review && y.userColor)
    return { time: time.filter((y) => f(y.ts)).reduce((s, y) => s + y.seconds, 0), n: x.length, tac: rate(x.filter((y) => y.kind === 'puzzle')), calc: rate(x.filter((y) => y.kind === 'calculation')), end: rate(x.filter((y) => y.kind === 'endgame')), games: g.length, loss: own.length ? own.reduce((s, y) => s + y.review![y.userColor!].avgDrop, 0) / own.length : null, rec: record(g) }
  }
  const a = part(28, 0), b = part(56, 28), show = (x: number | null) => (x === null ? tr`No data` : `${Math.round(x * 100)}%`)
  const rows: [string, string | number, string | number][] = [[tr`Study time`, fmtTime(a.time), fmtTime(b.time)], [tr`Exercises`, a.n, b.n], [tr`Puzzles solved first try`, show(a.tac), show(b.tac)], [tr`Calculation`, show(a.calc), show(b.calc)], [tr`Endgames`, show(a.end), show(b.end)], [tr`Games`, a.games, b.games], [tr`Won, drawn, lost`, `${a.rec.win}, ${a.rec.draw}, ${a.rec.loss}`, `${b.rec.win}, ${b.rec.draw}, ${b.rec.loss}`], [tr`Average loss per move in reviewed games`, a.loss?.toFixed(1) ?? tr`No data`, b.loss?.toFixed(1) ?? tr`No data`]]
  const themes = themeStats(as).filter((t) => THEMES[t.key] && t.n >= 3).sort((x, y) => x.value - y.value)
  return (
    <>
      <div className="head"><div><h1>{tr`Progress`}</h1><p>{tr`All numbers come from your stored results on this computer.`}</p></div><Choice label={tr`Period`} value={n} onChange={setN} options={[[12, tr`12 weeks`], [26, tr`6 months`], [52, tr`A year`]] as const} /></div>
      <section className="panel stack" style={{ marginBottom: '1rem' }}><h2>{tr`Nine separate skills`}</h2><p className="note">{tr`50 means as expected for your level, and recent results count more. Fewer than five results say very little.`}</p>
        <div className="cols">{ks.map((k) => <div key={k}><Meter label={SKILLS[k]} value={sk[k].n ? sk[k].value : 0} text={sk[k].n ? tr`${Math.round(sk[k].value * 100)}, ${sk[k].n} result${sk[k].n > 1 ? 's' : ''}` : tr`Not tested`} tone={sk[k].n < 5 ? undefined : sk[k].value < 0.42 ? 'bad' : sk[k].value > 0.58 ? 'good' : undefined} />{Math.abs(sk[k].trend) > 0.06 && <small className="note">{tr`${sk[k].trend > 0 ? tr`Rising` : tr`Falling`} over the last two weeks`}</small>}</div>)}</div></section>
      <div className="cols wide">
        <section className="panel"><h2>{tr`Study time per week`}</h2><BarsOf data={w.map((x) => ({ x: date(x.start), full: tr`Week of ${date(x.start)}`, y: x.minutes }))} label={tr`Minutes`} unit={tr` min`} goal={profile ? profile.minutes * 6 : undefined} /></section>
        <section className="panel"><h2>{tr`Puzzle rating`}</h2>{byDay.length >= 2 ? <LineOf data={byDay.map(([x, y]) => ({ x: date(x), y }))} label={tr`Rating`} /> : <p className="note">{tr`Two training days are needed for a line.`}</p>}</section>
        <section className="panel"><h2>{tr`Puzzles solved on the first try`}</h2>{w.filter((x) => x.rate !== null).length >= 2 ? <LineOf data={w.map((x) => ({ x: date(x.start), full: tr`Week of ${date(x.start)}`, y: x.rate === null ? null : Math.round(x.rate * 100) }))} label={tr`Solved`} unit="%" domain={[0, 100]} /> : <p className="note">{tr`Two training weeks are needed for a line.`}</p>}</section>
        <section className="panel stack"><h2>{tr`Memory`}</h2>{ret.n ? <><Meter label={tr`Reviews remembered`} value={ret.rate} text={tr`${Math.round(ret.rate * 100)}% of ${ret.n}`} /><p className="note">{tr`Between 80% and 90% is a healthy rate. Lower usually means too much new material at once.`}</p></> : <p className="note">{tr`Your first scheduled reviews appear after you miss something.`}</p>}</section>
      </div>
      <section className="panel" style={{ marginTop: '1rem' }}><h2>{tr`Last four weeks against the four before`}</h2><table><thead><tr><th scope="col">{tr`Measure`}</th><th scope="col" className="num">{tr`Last 4 weeks`}</th><th scope="col" className="num">{tr`Before`}</th></tr></thead><tbody>{rows.map(([k, x, y]) => <tr key={k}><td>{k}</td><td className="num">{x}</td><td className="num">{y}</td></tr>)}</tbody></table></section>
      {themes.length > 0 && <section className="panel" style={{ marginTop: '1rem' }}><h2>{tr`Tactical themes`}</h2><table><thead><tr><th scope="col">{tr`Theme`}</th><th scope="col" className="num">{tr`Tries`}</th><th scope="col" className="num">{tr`Solved`}</th><th scope="col" className="num">{tr`Against expectation`}</th></tr></thead><tbody>{themes.map((t) => <tr key={t.key}><td><Link to={`/tactics?theme=${t.key}`}>{themeLabel(t.key)}</Link></td><td className="num">{t.n}</td><td className="num">{Math.round(t.raw * 100)}%</td><td className="num">{Math.round(t.value * 100)}</td></tr>)}</tbody></table></section>}
      {(profile?.baseline?.length ?? 0) > 0 && <section className="panel" style={{ marginTop: '1rem' }}><h2>{tr`Assessments`}</h2><table><thead><tr><th scope="col">{tr`Date`}</th>{AREAS.map((k) => <th key={k} scope="col" className="num">{SKILLS[k]}</th>)}</tr></thead><tbody>{profile!.baseline!.map((x) => <tr key={x.ts}><td>{date(x.ts)}</td>{AREAS.map((k) => <td key={k} className="num">{x.results[k] ? `${Math.round(x.results[k]!.score * 100)}%` : tr`Skipped`}</td>)}</tr>)}</tbody></table></section>}
    </>
  )
}
