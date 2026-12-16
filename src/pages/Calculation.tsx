import { tr } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { lineToText, parseUci, turnOf } from '../core/game'
import { SIDE, materialText } from '../coach/features'
import { describeMove } from '../coach/describe'
import { buildBrief, type Brief } from '../coach/explain'
import { trueVerdict, type Verdict } from '../coach/socratic'
import { db, logAttempt } from '../db/db'
import { getEngine } from '../engine/engine'
import { tryMove } from '../training/judge'
import { gradeLine, type LineGrade } from '../training/calc'
import { pick, toPuzzle, type Puzzle, type RawPuzzle } from '../training/puzzles'
import { expected } from '../training/rating'
import { useApp, useLive, useStudy } from '../state'
import { Board } from '../ui/Board'
import { Choice, FeedbackBox, Meter, MoveInput, useData } from '../ui/parts'

const DEPTHS = [[3, tr`Short (3 plies)`], [5, tr`Medium (5 plies)`], [7, tr`Long (7 or more)`]] as const
export default function Calculation() {
  useStudy('calculation')
  const { data, error } = useData<RawPuzzle[]>('puzzles.json')
  const all = useMemo(() => data?.map(toPuzzle), [data])
  const [depth, setDepth] = useState<number>(+(localStorage.getItem('gml-calc-depth') ?? 3)), [still, setStill] = useState(false), [p, setP] = useState<Puzzle | null>(null)
  const as = useLive(() => db.attempts.where('kind').equals('calculation').toArray()) ?? []
  const next = useCallback(async () => {
    if (!all) return
    const seen = new Set((await db.attempts.toArray()).slice(-2000).map((a) => a.ref)), r = useApp.getState().profile.puzzle.r
    // "plies" counts from your first move to the end of the solution
    setP(pick(all.filter((x) => { const n = x.moves.length - 1; return depth === 7 ? n >= 7 : n === depth }), { target: r, seen, spread: 180 }))
  }, [all, depth])
  useEffect(() => { void next() }, [next])
  const last = as.slice(-20), m = (k: string) => { const v = last.map((a) => a.meta?.[k]).filter((x): x is number => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  const acc = m('accuracy')
  return (
    <>
      <div className="head"><div><h1>{tr`Calculation lab`}</h1><p>{tr`Name your candidates, enter the whole line for both sides, judge the final position. Only then comes the answer.`}</p></div></div>
      <div className="row between" style={{ marginBottom: '1rem' }}><Choice label={tr`Depth`} value={depth} onChange={(d) => { setDepth(d); localStorage.setItem('gml-calc-depth', String(d)) }} options={DEPTHS} /><label className="check"><input type="checkbox" checked={still} onChange={(e) => setStill(e.target.checked)} />{tr`Keep the board still while I calculate`}</label></div>
      {error ? <p className="feedback bad" role="alert">{error}</p> : !p ? <p className="note">{tr`Choosing a position.`}</p> : <Task key={p.id} p={p} still={still} onNext={() => void next()} />}
      {last.length >= 3 && <section className="panel stack" style={{ marginTop: '1.4rem' }}><h2>{tr`Last ${last.length} exercises`}</h2><div className="cols"><Meter label={tr`Candidate moves found`} value={m('candidate') ?? 0} /><Meter label={tr`Line accuracy`} value={acc ?? 0} /><Meter label={tr`Opponent’s best replies found`} value={m('defence') ?? 0} /><Meter label={tr`Final position judged correctly`} value={m('verdict') ?? 0} /></div><p>{tr`Average correct depth: ${(m('depth') ?? 0).toFixed(1)} plies. ${acc !== null && last.length >= 8 ? (acc > 0.75 && depth < 7 ? tr`You are ready for longer lines.` : acc < 0.4 && depth > 3 ? tr`Shorter lines first will help more right now.` : tr`This depth suits you.`) : ''}`}</p></section>}
    </>
  )
}
function Task({ p, still, onNext }: { p: Puzzle; still: boolean; onNext: () => void }) {
  const start = useMemo(() => { const c = new Chess(p.fen); c.move(parseUci(p.moves[0])); return c.fen() }, [p]), sol = p.moves.slice(1), me = turnOf(start)
  const [step, setStep] = useState<'cand' | 'line' | 'eval' | 'done'>('cand'), [cands, setCands] = useState<string[]>([]), [line, setLine] = useState<string[]>([]), [why, setWhy] = useState(''), [g, setG] = useState<LineGrade | null>(null), [ev, setEv] = useState<{ pick: Verdict; truth: Verdict; brief: Brief | null } | null>(null), [busy, setBusy] = useState(false), [view, setView] = useState(0)
  const t0 = useRef(performance.now()), profile = useApp((s) => s.profile)
  const at = (l: string[]) => { const c = new Chess(start); l.forEach((u) => c.move(parseUci(u))); return c.fen() }
  const fen = step === 'line' ? at(line) : step === 'eval' ? at(line) : step === 'done' ? at(sol.slice(0, view)) : start
  const shown = still && (step === 'line' || step === 'eval') ? start : fen, over = new Chess(fen).isGameOver()
  const add = (u: string) => { if (step === 'cand') setCands((c) => (c.includes(u) || c.length >= 4 ? c : [...c, u])); else if (step === 'line') setLine((l) => [...l, u]) }
  const judge = async (v: Verdict) => {
    setBusy(true)
    const grade = gradeLine(start, sol, line, cands), end = at(sol)
    let brief: Brief | null = null, truth: Verdict = 'equal'
    const c = new Chess(end)
    if (c.isGameOver()) truth = c.isCheckmate() ? (c.turn() === 'w' ? 'black' : 'white') : 'equal'
    else { try { brief = await buildBrief(getEngine('analysis'), end, { depth: 14, movetime: 1500, multipv: 2 }); truth = trueVerdict(brief.cpWhite) } catch { truth = me === 'w' ? 'white' : 'black' } }
    const verdict = v === truth ? 1 : 0, score = 0.2 * grade.candidate + 0.7 * grade.accuracy + 0.1 * verdict
    setG(grade); setEv({ pick: v, truth, brief }); setStep('done'); setView(sol.length); setBusy(false)
    await logAttempt({ kind: 'calculation', skill: 'calculation', themes: p.themes.filter((t) => t !== 'sacrifice'), score, expected: expected(profile.puzzle, p.rating), ms: Math.round(performance.now() - t0.current), ref: p.id, meta: { candidate: grade.candidate, accuracy: grade.accuracy, depth: grade.depth, defence: grade.defence, verdict, plies: sol.length } })
  }
  const mate = new Chess(at(sol)).isCheckmate()
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={shown} orientation={me} movable={step === 'cand' ? me : step === 'line' && !still && !over ? 'both' : null} onMove={(m) => add(m.from + m.to + (m.promotion ?? ''))} arrows={step === 'cand' ? cands.map((uci) => ({ uci, kind: 'user' as const })) : []} /></div>
        {step === 'done' && <div className="row"><button className="btn icon" aria-label={tr`Step back`} disabled={!view} onClick={() => setView(view - 1)}>◀</button><button className="btn icon" aria-label={tr`Step forward`} disabled={view >= sol.length} onClick={() => setView(view + 1)}>▶</button><span className="note">{lineToText(start, sol.slice(0, view)) || tr`Start position`}</span></div>}</div>
      <div className="right stack">
        <ol className="steps">{(['cand', 'line', 'eval', 'done'] as const).map((s, i) => <li key={s} aria-current={s === step ? 'step' : undefined}>{[tr`Candidates`, tr`Line`, tr`Judgement`, tr`Answer`][i]}</li>)}</ol>
        {step === 'cand' && <><p className="task">{tr`${SIDE(me)} to move. Enter two to four candidate moves.`}</p><p className="note">{tr`Checks, captures and threats first. The board goes back after each entry.`}</p><MoveInput onSan={(s) => san(start, s, add)} /><div className="row">{cands.map((u) => <button className="btn" key={u} title={tr`Remove`} onClick={() => setCands(cands.filter((x) => x !== u))}>{tryMove(start, u)!.san} ×</button>)}</div><button className="btn main" style={{ justifySelf: 'start' }} disabled={!cands.length} onClick={() => setStep('line')}>{tr`Continue to the line`}</button></>}
        {step === 'line' && <><p className="task">{tr`Enter your main line, with the best replies for ${SIDE(me === 'w' ? 'b' : 'w')}.`}</p><p className="note">{still ? tr`The board stays still. Type the moves and follow them in your head.` : tr`Play both sides on the board, as far as you can see.`}</p>{!over && <MoveInput onSan={(s) => san(at(line), s, add)} />}<p className="pv">{lineToText(start, line, 30) || tr`No moves yet.`}</p><label className="field"><span>{tr`Your reasoning (optional)`}</span><textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder={tr`Why does it work? What did you reject?`} /></label><div className="row"><button className="btn main" disabled={!line.length} onClick={() => setStep('eval')}>{tr`My line is complete`}</button><button className="btn" disabled={!line.length} onClick={() => setLine(line.slice(0, -1))}>{tr`Take back`}</button></div></>}
        {step === 'eval' && <><p className="task">{tr`How do you judge the position at the end of your line?`}</p>{busy ? <p className="note" role="status">{tr`Checking your line.`}</p> : <Choice label={tr`Judgement`} value={'' as Verdict} onChange={(v) => void judge(v)} options={[['white', tr`White is better`], ['equal', tr`About equal`], ['black', tr`Black is better`]] as const} />}</>}
        {step === 'done' && g && ev && <>
          <FeedbackBox ok={g.accuracy === 1} partial={g.accuracy >= 0.4} text={[tr`You saw ${g.depth} of ${sol.length} plies correctly.`, g.candidate ? tr`The key move was among your candidates.` : tr`The key move ${tryMove(start, sol[0])!.san} was not among your candidates.`, ...(g.missed ? [g.missed] : []), ev.pick === ev.truth ? tr`Your judgement of the final position is right.` : tr`The final position is ${ev.truth === 'equal' ? tr`about equal` : tr`better for ${ev.truth === 'white' ? tr`White` : tr`Black`}`}.`]} />
          <div className="panel stack"><h2>{tr`Solution`}</h2><p className="pv">{lineToText(start, sol, 30)}</p><p>{describeMove(tryMove(start, sol[0])!)[0]}</p>{line.length > 0 && <p className="note">{tr`Your line: ${lineToText(start, line, 30)}`}</p>}{why && <p className="note">{tr`Your reasoning: ${why}`}</p>}</div>
          <div className="panel stack"><h2>{tr`The resulting position`}</h2><p>{mate ? tr`Checkmate. Nothing is left to evaluate.` : ev.brief ? `${ev.brief.verdict} (${ev.brief.score}). ${ev.brief.material} ${ev.brief.strong[me].slice(0, 2).join(' ')}` : materialText(at(sol))}</p></div>
          <button className="btn main" style={{ justifySelf: 'start' }} onClick={onNext}>{tr`Next exercise`}</button></>}
      </div>
    </div>
  )
}
const san = (fen: string, s: string, f: (u: string) => void) => { try { f(new Chess(fen).move(s).lan); return true } catch { return false } }
