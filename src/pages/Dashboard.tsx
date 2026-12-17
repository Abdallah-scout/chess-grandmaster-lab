import { locale, tr } from '../i18n'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Skeleton } from '../ui/Skeleton'
import { Chess } from 'chess.js'
import { SIDE } from '../coach/features'
import { parseUci, turnOf } from '../core/game'
import { SKILLS, addDays, db, dayOf, type DayPlan, type Skill, type StudyTime } from '../db/db'
import { ACTIVITIES, programById, programDay, type ActivityId, type PlanBlock } from '../training/plan'
import { daily, themeLabel, toPuzzle, type RawPuzzle } from '../training/puzzles'
import { CATEGORY, type Category } from '../training/review'
import { skillStats, streak, strengthRange, themeStats } from '../training/skills'
import { accuracy, buildPlan, days, progressOf, record, todayPlan, weeks } from '../training/today'
import { useApp, useLive } from '../state'
import { Board } from '../ui/Board'
import { BarsOf } from '../ui/charts'
import { Choice, fmtTime, useData } from '../ui/parts'
import { XpBar } from '../ui/Rewards'
import { CountUp } from '../ui/fx/CountUp'
import { Flame } from '../ui/fx/Flame'
import { sfx } from '../ui/audio'

const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { weekday: 'short' }), date = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

export default function Dashboard() {
  const { profile } = useApp(), today = dayOf()
  const d = useLive(async () => ({ as: await db.attempts.toArray(), time: await db.time.toArray(), games: await db.games.toArray(), ms: await db.mistakes.toArray(), due: await db.cards.where('due').belowOrEqual(Date.now()).count(), prog: await db.program.get('active') }))
  const plan = useLive(() => db.plans.get(today)), [range, setRange] = useState<'week' | 'month'>('week')
  useEffect(() => { void todayPlan(useApp.getState().profile.minutes) }, [])
  if (!d) return <Skeleton shape="list" label={tr`Opening your training book.`} />
  const { as, time, games, ms, prog } = d
  const puzzles = as.filter((a) => a.kind === 'puzzle'), sk = skillStats(as), range2 = strengthRange(profile.rating, profile.puzzle, puzzles.length), rec = record(games)
  const active = new Set([...time.filter((t) => t.seconds >= 30).map((t) => t.day), ...as.map((a) => dayOf(a.ts))]), st = streak(active, today, (x) => addDays(x, -1)), total = time.reduce((n, t) => n + t.seconds, 0)
  const known = (Object.keys(SKILLS) as Skill[]).filter((k) => sk[k].n >= 5).sort((a, b) => sk[b].value - sk[a].value)
  const cats = [...ms.reduce((m, x) => m.set(x.category, (m.get(x.category) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const tac = accuracy(puzzles.slice(-50)), op = accuracy(as.filter((a) => a.kind === 'opening').slice(-40)), eg = accuracy(as.filter((a) => a.kind === 'endgame').slice(-40))
  const p = prog && programById(prog.program), pd = p && programDay(p, prog.startDay, today)
  const chart = days(time, range === 'week' ? 7 : 30).map((x) => ({ x: range === 'week' ? short(x.day) : date(x.day), full: date(x.day), y: x.minutes }))
  const wk = weeks(time, as, games, 2), weak = themeStats(puzzles).filter((t) => t.n >= 3).sort((a, b) => a.value - b.value).slice(0, 3)
  const pct = (a: { n: number; rate: number }) => (a.n ? `${Math.round(a.rate * 100)}%` : tr`No data`)
  return (
    <>
      <div className="head"><div><h1>{profile.name ? tr`Welcome back, ${profile.name}` : tr`Today`}</h1><p>{pd && !pd.finished && pd.n >= 0 ? tr`${p!.name}, day ${pd.n + 1} of ${p!.days}. ${pd.phase.name}: ${pd.phase.goal}` : st ? tr`${st} day${st > 1 ? 's' : ''} in a row. ${d.due ? tr`${d.due} position${d.due > 1 ? 's are' : ' is'} waiting for review.` : tr`No reviews are due.`}` : tr`One good session today starts a new streak.`}</p></div></div>
      <div className="work today enter" style={{ '--i': 0 } as CSSProperties}><div className="left"><DailyBoard /></div>
        <div className="right">{plan ? <Plan plan={plan} time={time.filter((t) => t.day === today)} /> : <Skeleton shape="list" label={tr`Making today’s plan.`} />}</div></div>
      <section className="enter" style={{ margin: '2rem 0', '--i': 1 } as CSSProperties}><h2 style={{ marginBottom: '.8rem' }}>{tr`Where you stand`}</h2><dl className="stats">
        <div><dt>{tr`Estimated strength`}</dt><dd>{range2 ? tr`${range2.low} to ${range2.high}` : tr`Not enough data`}</dd><small>{range2 ? tr`An estimate from ${range2.basis}. Not an official rating.` : tr`Enter your rating or solve 15 puzzles.`}</small></div>
        <div><dt>{tr`Puzzle rating`}</dt><dd><CountUp to={Math.round(profile.puzzle.r)} /></dd><small>{tr`${puzzles.length} puzzles, give or take ${Math.round(profile.puzzle.rd * 1.5)}`}</small></div>
        <div className="xpcell"><dt>{tr`Training level`}</dt><dd><XpBar float={false} /></dd><small>{tr`From hours and exercises, not from strength`}</small></div>
        <div><dt>{tr`Streak`}</dt><dd className="streakdd"><Flame days={st} lit={active.has(today)} /><span>{tr`${st} day${st === 1 ? '' : 's'}`}</span></dd></div><div><dt>{tr`Time studied`}</dt><dd>{fmtTime(total)}</dd><small>{tr`${wk[1].minutes} min this week, ${wk[0].minutes} last week`}</small></div>
        <div><dt>{tr`Games played`}</dt><dd><CountUp to={games.filter((g) => g.userColor).length} /></dd><small>{tr`${rec.win} won, ${rec.draw} drawn, ${rec.loss} lost`}</small></div>
        <div><dt>{tr`Tactics, first try`}</dt><dd>{pct(tac)}</dd><small>{tr`Last ${tac.n} puzzles`}</small></div><div><dt>{tr`Opening recall`}</dt><dd>{pct(op)}</dd><small>{tr`Last ${op.n} lines`}</small></div><div><dt>{tr`Endgames solved`}</dt><dd>{pct(eg)}</dd><small>{tr`Last ${eg.n} tasks`}</small></div></dl></section>
      {!active.has(today) && st >= 2 && <section className="panel nudge enter" style={{ '--i': 1 } as CSSProperties}><p>{tr`Your streak is ${st} days. One puzzle keeps it.`}</p><Link className="btn main" to="/tactics">{tr`Solve a puzzle`}</Link></section>}
      <div className="cols wide enter" style={{ '--i': 2 } as CSSProperties}>
        <section className="panel"><div className="row between" style={{ marginBottom: '.6rem' }}><h2>{tr`Study time in minutes`}</h2><Choice label={tr`Period`} value={range} onChange={setRange} options={[['week', tr`7 days`], ['month', tr`30 days`]] as const} /></div><BarsOf data={chart} label={tr`Minutes`} unit={tr` min`} goal={profile.minutes} /></section>
        <section className="panel stack"><h2>{tr`Strengths and weaknesses`}</h2>{known.length >= 2 ? <><p><b>{tr`Strongest:`}</b>{' '}{tr`${SKILLS[known[0]]} (${Math.round(sk[known[0]].value * 100)} of 100)`}</p><p><b>{tr`Needs most work:`}</b>{' '}{tr`${SKILLS[known.at(-1)!]} (${Math.round(sk[known.at(-1)!].value * 100)} of 100)`}</p><p className="note">{tr`50 means as expected for your level.`}{' '}<Link to="/progress">{tr`See all nine skills`}</Link></p></> : <p>{tr`Five results in at least two areas are needed before a comparison means anything.`}{' '}<Link to="/assessment">{tr`The assessment`}</Link>{' '}{tr`is the fastest way.`}</p>}
          {weak.length > 0 && <p><b>{tr`Weakest themes:`}</b> {weak.map((t, i) => <span key={t.key}>{i > 0 && ', '}<Link to={`/tactics?theme=${t.key}`}>{themeLabel(t.key).toLowerCase()}</Link></span>)}</p>}
          <h3>{tr`Common mistakes in your games`}</h3>{cats.length ? <ul className="prose">{cats.map(([k, n]) => <li key={k}>{CATEGORY[k as Category] ?? k}: {n}</li>)}</ul> : <p className="note">{tr`Review a game to see your typical errors here.`}</p>}</section>
      </div>
    </>
  )
}

function DailyBoard() {
  const { data, error } = useData<RawPuzzle[]>('puzzles.json'), r = useApp((s) => s.profile.puzzle.r), nav = useNavigate()
  const p = useMemo(() => (data ? daily(data.map(toPuzzle), dayOf(), r)[1] : null), [data]) // eslint-disable-line
  if (error) return <p className="feedback bad" role="alert">{error}</p>
  if (!p) return <div className="boardrow plain"><Board fen={new Chess().fen()} label={tr`Daily puzzle`} /></div>
  const c = new Chess(p.fen), m = c.move(parseUci(p.moves[0])), fen = c.fen()
  return <><div className="boardrow plain"><Board fen={fen} orientation={turnOf(fen)} lastMove={{ from: m.from, to: m.to }} label={tr`Daily puzzle`} /></div><div className="row between"><p className="task">{tr`${SIDE(turnOf(fen))} to move. Do you see it?`}</p><button className="btn main" onClick={() => nav('/tactics?mode=daily')}>{tr`Solve the daily three`}</button></div></>
}

function Plan({ plan, time }: { plan: DayPlan; time: StudyTime[] }) {
  const [edit, setEdit] = useState(false), [add, setAdd] = useState<ActivityId>('tactics'), [mins, setMins] = useState(plan.minutes), say = useApp((s) => s.say)
  const set = (blocks: PlanBlock[]) => db.plans.put({ ...plan, blocks })
  const prog = plan.blocks.map((b) => progressOf(b, time)), doneN = prog.filter((x) => x.done).length, first = prog.findIndex((x) => !x.done)
  // A block that becomes finished while the page is visible (or by hand) gets a sound. The first render stays quiet.
  const doneKey = plan.blocks.filter((_, i) => prog[i].done).map((b) => b.id).join(), seenDone = useRef<string | null>(null)
  useEffect(() => { const before = seenDone.current; seenDone.current = doneKey; if (before === null || document.visibilityState !== 'visible') return; if (doneKey.split(',').some((id) => id && !before.split(',').includes(id))) sfx('best') }, [doneKey])
  const change = (id: string, p: Partial<PlanBlock>) => void set(plan.blocks.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const move = (i: number, k: number) => { const b = [...plan.blocks]; const [x] = b.splice(i, 1); b.splice(i + k, 0, x); void set(b) }
  const rebuild = async () => { await db.plans.put(await buildPlan(mins)); setEdit(false); say(tr`New plan made.`) }
  const insert = () => { const a = ACTIVITIES[add as Exclude<ActivityId, 'rest'>]; void set([...plan.blocks, { id: `${plan.day}-${a.id}-${Date.now()}`, activity: a.id, minutes: Math.max(10, a.min), title: a.title, objective: tr`Added by you.`, why: tr`Your choice.`, to: a.to, measure: a.measure, next: a.next, done: false }]) }
  return (
    <section className="panel"><div className="row between"><h2>{tr`Today’s plan`}</h2><button className="btn ghost" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? tr`Done` : tr`Change`}</button></div>
      <p className="note num" style={{ marginBottom: '.5rem' }}>{tr`${plan.blocks.reduce((n, b) => n + b.minutes, 0)} minutes, ${doneN} of ${plan.blocks.length} finished`}</p>
      <ol className="plan">{plan.blocks.map((b, i) => <li key={b.id} className={prog[i].done ? 'done' : ''}>
        <div className="stack" style={{ gap: '.15rem' }}><b>{b.title}{b.minutes ? tr`, ${b.minutes} min` : ''}</b><span>{b.objective}</span><small>{b.why}</small>
          {edit && <div className="row"><label className="row"><span className="note">{tr`Minutes`}</span><input type="number" min={5} max={180} step={5} value={b.minutes} style={{ width: '5rem' }} onChange={(e) => change(b.id, { minutes: Math.max(0, Math.min(180, +e.target.value || 0)) })} /></label><button className="btn icon" aria-label={tr`Move ${b.title} up`} disabled={!i} onClick={() => move(i, -1)}>↑</button><button className="btn icon" aria-label={tr`Move ${b.title} down`} disabled={i === plan.blocks.length - 1} onClick={() => move(i, 1)}>↓</button><button className="btn" onClick={() => void set(plan.blocks.filter((x) => x.id !== b.id))}>{tr`Remove`}</button></div>}
          <details><summary>{tr`How it is measured`}</summary><p className="note">{tr`${b.measure}. Next step: ${b.next}`}</p></details></div>
        <div className="stack" style={{ gap: '.3rem', justifyItems: 'end' }}>{prog[i].done ? <span className="good-t tickrow"><svg className="tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.4 4.3L19 7.2" /></svg>{tr`Finished`}</span> : <Link className={`btn${first === i ? ' main' : ''}`} to={b.to}>{tr`Start`}</Link>}<label className="check note"><input type="checkbox" checked={prog[i].done} disabled={!b.done && prog[i].done} onChange={(e) => change(b.id, { done: e.target.checked })} aria-label={tr`${b.title} finished`} /></label></div></li>)}</ol>
      {!plan.blocks.length && <p>{tr`The plan is empty. Add a block or make a new plan.`}</p>}
      {edit && <div className="stack" style={{ marginTop: '.8rem' }}><div className="row"><select aria-label={tr`Activity to add`} value={add} onChange={(e) => setAdd(e.target.value as ActivityId)} style={{ width: 'auto' }}>{Object.values(ACTIVITIES).map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select><button className="btn" onClick={insert}>{tr`Add block`}</button></div><div className="row"><label className="row"><span>{tr`Minutes today`}</span><input type="number" min={10} max={480} step={5} value={mins} onChange={(e) => setMins(Math.max(10, Math.min(480, +e.target.value || 10)))} style={{ width: '5.5rem' }} /></label><button className="btn" onClick={() => void rebuild()}>{tr`Make a new plan`}</button></div></div>}
    </section>
  )
}
