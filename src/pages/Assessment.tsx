import { LanguagePicker } from '../ui/Language'
import { locale, tr, trText } from '../i18n'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ENDGAMES } from '../data/endgames'
import { SKILLS, db, logAttempt, type Profile, type Skill } from '../db/db'
import { pick, seeded, toPuzzle, type Puzzle, type RawPuzzle } from '../training/puzzles'
import { expected } from '../training/rating'
import { buildPlan } from '../training/today'
import { ratePuzzle, useApp, useLive } from '../state'
import { StrategyExercise, type StrategyItem } from '../ui/drills'
import { Choice, Meter, useData } from '../ui/parts'
import { PuzzleBoard, type PuzzleResult } from '../ui/PuzzleBoard'
import { Check } from './Endgames'

/** If its file cannot be loaded, the welcome is simply left out. */
const Welcome = lazy(() => import('../ui/Welcome').catch(() => ({ default: (_: { onDone: () => void }) => <></> })))
export default function Assessment() {
  const { profile } = useApp(), [stage, setStage] = useState<'form' | 'ask' | 'test'>(profile.onboarded ? 'ask' : 'form')
  // the first-visit welcome, once: a new visitor sees it before the questions; returning visitors never do
  const [welcomed, setWelcomed] = useState(() => { try { return profile.onboarded || localStorage.getItem('gml-welcome') !== null } catch { return false } })
  const finishWelcome = () => { try { localStorage.setItem('gml-welcome', '1') } catch { /* storage blocked: shown again next visit */ } setWelcomed(true) }
  const page = stage === 'form' ? <Form next={() => setStage('ask')} /> : stage === 'test' ? <Test done={() => setStage('ask')} /> : <Intro edit={() => setStage('form')} start={() => setStage('test')} />
  return <>{page}{!welcomed && <Suspense fallback={<div className="welcome" />}><Welcome onDone={finishWelcome} /></Suspense>}</>
}
function Intro({ edit, start }: { edit: () => void; start: () => void }) {
  const base = useApp((s) => s.profile.baseline) ?? [], last = base.at(-1), prev = base.at(-2)
  return (
    <><div className="head"><div><h1>{tr`Assessment`}</h1><p>{tr`Sixteen tasks in four areas, about twenty minutes. The result sets your training priorities. It does not claim a rating.`}</p></div></div>
      <div className="cols wide">{last && <section className="panel stack"><h2>{tr`Last result, ${new Date(last.ts).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}`}</h2>{Object.entries(last.results).map(([k, r]) => <Meter key={k} label={SKILLS[k as Skill]} value={r.score} text={`${Math.round(r.score * 100)}%${prev?.results[k as Skill] ? tr`, before ${Math.round(prev.results[k as Skill]!.score * 100)}%` : ''}`} />)}<p className="note">{tr`Difficulty follows your level, so a stable percentage with a higher puzzle rating is also progress.`}</p></section>}
        <section className="stack"><h2>{last ? tr`Do it again` : tr`Ready when you are`}</h2><p>{tr`Six puzzles, two long calculations, four positional questions and four endgame questions. Take your time. You can stop at any point and keep what you have done.`}</p><div className="row"><button className="btn main" onClick={start}>{last ? tr`Repeat the assessment` : tr`Start the assessment`}</button><Link className="btn" to="/">{last ? tr`To the dashboard` : tr`Skip for now`}</Link><button className="btn" onClick={edit}>{tr`Edit my details`}</button></div></section></div></>
  )
}
function Form({ next }: { next: () => void }) {
  const { profile, setProfile } = useApp(), [f, setF] = useState(profile), [err, setErr] = useState('')
  const rated = useLive(() => db.ratings.where('kind').equals('puzzle').count()) ?? 0, set = (p: Partial<Profile>) => setF({ ...f, ...p })
  const save = async () => {
    if (f.rating !== null && (f.rating < 100 || f.rating > 3300)) return setErr(tr`Enter a rating between 100 and 3300, or leave it empty.`)
    // the first puzzle rating starts near the entered strength; later it moves only with results
    const p: Partial<Profile> = rated ? {} : { puzzle: { r: Math.max(600, Math.min(2600, (f.rating ?? 1350) + 150)), rd: f.rating ? 200 : 300 }, opponentLevel: f.rating ? Math.max(1, Math.min(10, Math.round((f.rating - 600) / 220) + 1)) : 3 }
    if (f.rating && f.rating !== profile.rating) await db.ratings.add({ ts: Date.now(), kind: 'declared', value: f.rating, rd: 0 })
    const first = !profile.onboarded
    const { name, rating, platform, timeControl, years, experience, minutes, ambition, repertoireText, styleSharp, styleTheory } = f
    await setProfile({ name: name.trim(), rating, platform, timeControl, years, experience, minutes, ambition, repertoireText, styleSharp, styleTheory, ...p, onboarded: true })
    if (first) await db.plans.put(await buildPlan(minutes))
    next()
  }
  const num = (v: string) => (v === '' ? null : Math.max(0, +v || 0)), sel = (label: string, v: string, o: string[], k: keyof Profile) => <label className="field"><span>{label}</span><select value={v} onChange={(e) => set({ [k]: e.target.value })}>{o.map((x) => <option key={x} value={x}>{trText(x)}</option>)}</select></label>
  return (
    <><div className="head"><div><h1>{profile.onboarded ? tr`Your details` : tr`Welcome to your training book`}</h1><p>{tr`A few questions so the first plan fits. Everything stays on this computer, and you can change it later.`}</p></div>{!profile.onboarded && <LanguagePicker />}</div>
      <form className="panel stack big" style={{ maxWidth: '52rem' }} noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="cols"><label className="field"><span>{tr`Name (optional)`}</span><input value={f.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></label><label className="field"><span>{tr`Current rating (optional)`}</span><input type="number" inputMode="numeric" value={f.rating ?? ''} onChange={(e) => { setErr(''); set({ rating: num(e.target.value) }) }} aria-invalid={!!err} /></label>{sel(tr`Rating from`, f.platform, ['Lichess', 'Chess.com', 'FIDE', 'National federation', 'My own guess'], 'platform')}{sel(tr`Usual time control`, f.timeControl, ['Bullet', 'Blitz', 'Rapid', 'Classical'], 'timeControl')}<label className="field"><span>{tr`Years of playing (optional)`}</span><input type="number" min={0} max={90} value={f.years ?? ''} onChange={(e) => set({ years: num(e.target.value) })} /></label>{sel(tr`Experience`, f.experience, ['New to chess', 'Casual player', 'Club player', 'Tournament player', 'Titled player'], 'experience')}</div>
        {err && <p className="note bad" role="alert">{err}</p>}
        <div className="stack"><h2>{tr`Time per training day`}</h2><Choice label={tr`Minutes`} value={f.minutes} onChange={(minutes) => set({ minutes })} options={[[30, tr`30 minutes`], [60, tr`1 hour`], [90, tr`1½ hours`], [120, tr`2 hours`]] as [number, string][]} /><label className="row"><span className="note">{tr`Or minutes`}</span><input type="number" min={10} max={480} value={f.minutes} onChange={(e) => set({ minutes: Math.max(10, Math.min(480, +e.target.value || 10)) })} style={{ width: '6rem' }} /></label></div>
        <label className="field"><span>{tr`Your ambition (optional)`}</span><input value={f.ambition} onChange={(e) => set({ ambition: e.target.value })} placeholder={tr`Reach 2000 in rapid, or play without blunders`} /></label>
        <label className="field"><span>{tr`Openings you play now (optional)`}</span><textarea value={f.repertoireText} onChange={(e) => set({ repertoireText: e.target.value })} placeholder={tr`White: Italian. Black: Caro-Kann and King’s Indian`} style={{ minHeight: '4rem' }} /></label>
        <div className="cols"><label className="field"><span>{tr`Positions I enjoy: quiet to sharp (${f.styleSharp} of 10)`}</span><input type="range" min={0} max={10} value={f.styleSharp} onChange={(e) => set({ styleSharp: +e.target.value })} /></label><label className="field"><span>{tr`Opening theory I will study: little to a lot (${f.styleTheory} of 10)`}</span><input type="range" min={0} max={10} value={f.styleTheory} onChange={(e) => set({ styleTheory: +e.target.value })} /></label></div>
        <button className="btn main" style={{ justifySelf: 'start' }}>{profile.onboarded ? tr`Save changes` : tr`Save and continue`}</button></form></>
  )
}
type Item = { skill: Skill } & ({ t: 'puzzle'; p: Puzzle; full: boolean } | { t: 'strategy'; s: StrategyItem } | { t: 'check'; c: (typeof ENDGAMES)[number]['check'][number]; topic: string })
const TOPICS = ['weak-squares', 'outposts', 'king-safety', 'planning', 'pawn-structure', 'good-bad-bishops', 'space', 'worst-piece']
function Test({ done }: { done: () => void }) {
  const pz = useData<RawPuzzle[]>('puzzles.json'), st = useData<StrategyItem[]>('strategy.json'), nav = useNavigate()
  // fixed at the start: the rating moves during the test, the chosen tasks must not
  const [{ n, base }] = useState(() => { const p = useApp.getState().profile; return { n: p.baseline?.length ?? 0, base: p.puzzle } })
  const items = useMemo((): Item[] | null => {
    if (!pz.data || !st.data) return null
    const all = pz.data.map(toPuzzle), r = seeded(`assessment-${n}`), seen = new Set<string>(), out: Item[] = []
    for (const [i, d] of [-300, -150, 0, 0, 150, 300].entries()) { const p = pick(all.filter((x) => x.moves.length <= 6), { target: base.r + d, theme: ['fork', 'pin', 'mateIn2', 'deflection', 'defensiveMove', 'discoveredAttack'][i], seen, rand: r, spread: 150 }); if (p) { seen.add(p.id); out.push({ t: 'puzzle', skill: 'tactics', p, full: false }) } }
    for (const d of [-200, 0]) { const p = pick(all.filter((x) => x.moves.length >= 6), { target: base.r + d, seen, rand: r, spread: 200 }); if (p) { seen.add(p.id); out.push({ t: 'puzzle', skill: 'calculation', p, full: true }) } }
    for (const t of TOPICS.slice((n % 2) * 4, (n % 2) * 4 + 4)) { const pool = st.data.filter((x) => x.topic === t); if (pool.length) out.push({ t: 'strategy', skill: 'strategy', s: pool[Math.floor(r() * pool.length)] }) }
    const qs = ENDGAMES.flatMap((t) => t.check.map((c) => ({ c, topic: t.id }))); for (let i = 0; i < 4 && qs.length; i++) out.push({ t: 'check', skill: 'endgame', ...qs.splice(Math.floor(r() * qs.length), 1)[0] })
    return out
  }, [pz.data, st.data, n, base])
  const [i, setI] = useState(0), [got, setGot] = useState<Partial<Record<Skill, number[]>>>({}), [answered, setAnswered] = useState(false)
  if (pz.error || st.error) return <p className="feedback bad" role="alert">{pz.error ?? st.error}</p>
  if (!items) return <p className="note">{tr`Choosing your tasks.`}</p>
  const it = items[i], add = (s: Skill, v: number) => { setAnswered(true); setGot((g) => ({ ...g, [s]: [...(g[s] ?? []), v] })) }
  const puzzle = async (p: Puzzle, skill: Skill, r: PuzzleResult) => {
    add(skill, r.ok ? 1 : 0)
    if (skill === 'tactics') await ratePuzzle(p.rating, r.ok ? 1 : 0, { themes: p.themes, ms: Math.round(r.ms), ref: p.id, baseline: true, meta: { mode: 'assessment' } })
    else await logAttempt({ kind: 'calculation', skill, themes: p.themes, score: r.ok ? 1 : 0, expected: expected(base, p.rating), ms: Math.round(r.ms), ref: p.id, baseline: true })
  }
  const finish = async () => {
    const results = Object.fromEntries(Object.entries(got).map(([k, v]) => [k, { score: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }]))
    if (Object.keys(results).length) { const { profile: p, setProfile } = useApp.getState(); await setProfile({ baseline: [...(p.baseline ?? []), { ts: Date.now(), results }] }); await db.plans.put(await buildPlan(p.minutes)) }
    if (n === 0) nav('/'); else done()
  }
  const end = i === items.length - 1
  const bar = answered ? <button className="btn main" style={{ justifySelf: 'start' }} onClick={() => { if (end) void finish(); else { setI(i + 1); setAnswered(false) } }}>{end ? tr`See my plan` : tr`Next task`}</button> : null
  return (
    <><div className="row between" style={{ marginBottom: '1rem' }}><div><h1 style={{ fontSize: '1.4rem' }}>{SKILLS[it.skill]}</h1><p className="note num">{tr`Task ${i + 1} of ${items.length}`}</p></div><button className="btn" onClick={() => void finish()}>{tr`Stop and keep results`}</button></div>
      {it.t === 'puzzle' ? <PuzzleBoard key={i} puzzle={it.p} fullLine={it.full} onResult={(r) => void puzzle(it.p, it.skill, r)}>{bar}</PuzzleBoard>
        : it.t === 'strategy' ? <StrategyExercise key={i} item={it.s} onDone={(r) => { add('strategy', r.score); void logAttempt({ kind: 'strategy', skill: 'strategy', themes: [`st:${it.s.topic}`], score: r.score, ms: Math.round(r.ms), ref: it.s.id, baseline: true }) }}>{bar}</StrategyExercise>
          : <div className="stack" style={{ maxWidth: '40rem' }}><Check key={i} c={it.c} topic={it.topic} onAnswer={(ok) => { add('endgame', ok ? 1 : 0); void logAttempt({ kind: 'endgame', skill: 'endgame', themes: [`eg:${it.topic}`], score: ok ? 1 : 0, ms: 0, ref: `check:${it.topic}`, baseline: true }) }} />{bar}</div>}</>
  )
}
