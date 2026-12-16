import { locale, tr } from '../i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SKILLS, addDays, db, dayOf, type Skill } from '../db/db'
import { PROGRAMS, programById, programDay, type Program as P } from '../training/plan'
import { buildPlan, weeks } from '../training/today'
import { useApp, useLive } from '../state'
import { Choice, Meter } from '../ui/parts'

const date = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
const focus = (f: P['phases'][number]['focus']) => Object.entries(f).sort((a, b) => b[1] - a[1]).map(([k]) => SKILLS[k as Skill].toLowerCase()).join(', ')
export default function Program() {
  const s = useLive(async () => ({ prog: (await db.program.get('active')) ?? null, time: await db.time.toArray(), as: await db.attempts.toArray(), games: await db.games.toArray(), plan: await db.plans.get(dayOf()) }))
  const [change, setChange] = useState(false)
  if (!s) return <p className="note">{tr`Loading your program.`}</p>
  const p = s.prog && programById(s.prog.program)
  if (!p || change) return <Choose current={p?.id} back={p ? () => setChange(false) : undefined} done={() => setChange(false)} />
  const prog = s.prog!, d = programDay(p, prog.startDay, dayOf()), w = weeks(s.time, s.as, s.games, 4), cur = w[3], goal = prog.minutes * 6, month = w.reduce((n, x) => n + x.minutes, 0), reviewed = s.games.filter((g) => g.selfReview && Date.now() - g.selfReview.ts < 7 * 86_400_000).length
  // training load scales with the time available: a quarter of it on puzzles at two minutes each
  const puzzles = Math.round((goal * 0.25) / 2), gamesGoal = prog.minutes >= 75 ? 2 : 1
  const starts = p.phases.map((_, i) => addDays(prog.startDay, 7 * p.phases.slice(0, i).reduce((n, f) => n + f.weeks, 0))), end = addDays(prog.startDay, p.days - 1)
  return (
    <>
      <div className="head"><div><h1>{p.name}</h1><p>{d.finished ? tr`You finished this program. Repeat the assessment, then choose the next one.` : d.n < 0 ? tr`Starts on ${date(prog.startDay)}.` : tr`Day ${d.n + 1} of ${p.days}, week ${d.week}. ${d.rest ? tr`Today is a rest day.` : d.revision ? tr`This is a revision week: less volume, more repetition.` : ''}`}</p></div><div className="row"><Link className="btn main" to={d.finished ? '/assessment' : '/'}>{d.finished ? tr`Repeat the assessment` : tr`Today’s session`}</Link><button className="btn" onClick={() => setChange(true)}>{tr`Change program`}</button></div></div>
      <div className="cols wide">
        <section className="panel stack"><h2>{tr`This week`}</h2><Meter label={tr`Study time`} value={cur.minutes / goal} text={tr`${cur.minutes} of ${goal} min`} /><Meter label={tr`Puzzles`} value={cur.puzzles / puzzles} text={tr`${cur.puzzles} of ${puzzles}`} /><Meter label={tr`Serious games`} value={cur.games / gamesGoal} text={tr`${cur.games} of ${gamesGoal}`} /><Meter label={tr`Games you reviewed yourself first`} value={reviewed} text={tr`${reviewed} of 1`} /><p className="note">{tr`Six training days and one rest day. Today: ${s.plan ? tr`${s.plan.blocks.reduce((n, b) => n + b.minutes, 0)} minutes planned` : tr`no plan yet`}.`}</p></section>
        <section className="panel stack"><h2>{tr`Last four weeks`}</h2><Meter label={tr`Study time`} value={month / (goal * 4)} text={tr`${month} of ${goal * 4} min`} /><table><tbody>{w.map((x) => <tr key={x.start}><td>{tr`Week of ${date(x.start)}`}</td><td className="num">{tr`${x.minutes} min`}</td><td className="num">{tr`${x.puzzles} puzzles`}</td><td className="num">{x.rate === null ? '' : tr`${Math.round(x.rate * 100)}% solved`}</td></tr>)}</tbody></table><p className="note">{tr`Every fourth week is for revision, followed by a new assessment.`}{' '}<Link to="/progress">{tr`Compare in detail`}</Link></p></section>
      </div>
      <section style={{ marginTop: '1.4rem' }}><h2>{tr`Phases`}</h2><ol className="plan">{p.phases.map((f, i) => <li key={f.name} className={d.finished || i < d.phaseIndex ? 'done' : ''}><div><b>{f.name}</b> {!d.finished && d.n >= 0 && d.phaseIndex === i && <span className="tag">{tr`Now`}</span>}<p>{f.goal}</p><small>{tr`${date(starts[i])} to ${date(starts[i + 1] ? addDays(starts[i + 1], -1) : end)}. Focus: ${focus(f.focus)}`}</small></div></li>)}</ol></section>
      {prog.target && <p style={{ marginTop: '1rem' }}><b>{tr`Your target:`}</b> {prog.target}</p>}
    </>
  )
}
function Choose({ current, back, done }: { current?: string; back?: () => void; done: () => void }) {
  const { profile, say } = useApp(), std = [30, 60, 120].includes(profile.minutes)
  const [id, setId] = useState(current ?? 'd90'), [kind, setKind] = useState<number>(std ? profile.minutes : 0), [own, setOwn] = useState(profile.minutes), [target, setTarget] = useState(profile.ambition), [start, setStart] = useState(dayOf())
  const minutes = kind || own, p = programById(id)!
  const go = async () => { await db.program.put({ id: 'active', program: id, startDay: start, minutes, target: target.trim() }); if (start <= dayOf()) await db.plans.put(await buildPlan(minutes)); say(start <= dayOf() ? tr`Program started. Today’s plan is ready.` : tr`Program starts on ${date(start)}.`); done() }
  return (
    <>
      <div className="head"><div><h1>{tr`Choose a program`}</h1><p>{tr`The program sets the direction. The daily content still adapts to your results.`}</p></div>{back && <button className="btn" onClick={back}>{tr`Keep my program`}</button>}</div>
      <div className="cols wide"><ul className="list" role="radiogroup" aria-label={tr`Program`}>{PROGRAMS.map((x) => <li key={x.id} role="none"><button className="item" role="radio" aria-checked={x.id === id} onClick={() => setId(x.id)}><span>{x.name}<small>{x.about}</small></span>{x.id === id && <span className="tag">{tr`Chosen`}</span>}</button></li>)}</ul>
        <div className="panel stack"><h2>{tr`Daily time`}</h2><Choice label={tr`Daily time`} value={kind} onChange={setKind} options={[[30, tr`30 minutes`], [60, tr`1 hour`], [120, tr`2 hours`], [0, tr`Custom`]] as [number, string][]} />{!kind && <label className="field"><span>{tr`Minutes a day`}</span><input type="number" min={15} max={480} value={own} onChange={(e) => setOwn(Math.max(15, Math.min(480, +e.target.value || 15)))} /></label>}<label className="field"><span>{tr`First day`}</span><input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></label><label className="field"><span>{tr`What do you want to reach? (optional)`}</span><input value={target} onChange={(e) => setTarget(e.target.value)} placeholder={tr`Play my first open tournament in June`} /></label>
          <h3>{tr`What happens`}</h3><ol className="prose">{p.phases.map((f) => <li key={f.name}><b>{f.name}</b>{tr`, ${f.weeks} weeks. ${f.goal}`}</li>)}</ol><p className="note">{tr`Training raises your skill. How fast your rating follows depends on you and your games, so no number is promised.`}</p><button className="btn main" onClick={() => void go()}>{current ? tr`Start this program instead` : tr`Start program`}</button></div></div>
    </>
  )
}
