import { tr } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Color } from 'chess.js'
import { Game, lineToText } from '../core/game'
import { SIDE } from '../coach/features'
import { db, logAttempt, type SavedGame } from '../db/db'
import { GRADES, GRADE_INFO, isError, type BadgeKind } from '../engine/classify'
import { getEngine } from '../engine/engine'
import { scoreText, winPct } from '../engine/uci'
import { CATEGORY, compareSelfReview, criticalMoments, lessonFor, reviewGame, type Category, type MoveReview } from '../training/review'
import { saveReview } from '../training/saveReview'
import { useApp, useStudy } from '../state'
import { sfx, type SoundEvent } from '../ui/audio'
import { Board, type Arrow } from '../ui/Board'
import { AreaOf } from '../ui/charts'
import { EvalBar, MoveList, NavButtons, PvText, download, fmtTime, useGame, useKeys } from '../ui/parts'

const BUDGETS = { fast: { label: tr`Quick`, depth: 12, movetime: 400 }, normal: { label: tr`Standard`, depth: 15, movetime: 1200 }, deep: { label: tr`Deep`, depth: 19, movetime: 5000 } }
export default function GameReviewPage() {
  const { id } = useParams()
  const [g, setG] = useState<SavedGame | null | undefined>(undefined)
  useEffect(() => { void db.games.get(Number(id) || 0).then((x) => setG(x ?? null)) }, [id])
  if (g === undefined) return <p className="note">{tr`Opening the game.`}</p>
  if (!g) return <div className="stack"><h1>{tr`Game not found`}</h1><p>{tr`It may have been deleted.`}{' '}<Link to="/games">{tr`See all games`}</Link></p></div>
  return <Review key={g.id} g={g} reload={async () => setG((await db.games.get(g.id)) ?? null)} />
}
function Review({ g, reload }: { g: SavedGame; reload: () => Promise<void> }) {
  useStudy('analyse')
  const { settings, say } = useApp()
  const { game, v, bump } = useGame(() => Game.fromPgn(g.pgn))
  const [flip, setFlip] = useState(g.userColor === 'b'), [marks, setMarks] = useState<number[]>(g.selfReview?.marks ?? []), [stage, setStage] = useState<'choose' | 'self' | 'done'>(g.review && (!g.review.auto || g.selfReview) ? 'done' : 'choose')
  const [speed, setSpeed] = useState<keyof typeof BUDGETS>(g.review?.auto ? 'fast' : 'normal'), [prog, setProg] = useState<[number, number] | null>(null), [err, setErr] = useState(''), [open, setOpen] = useState<number | null>(null)
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => () => ctl.current?.abort(), [])
  useKeys({ ArrowLeft: () => { game.undo(); bump() }, ArrowRight: () => { game.redo(); bump() }, ArrowUp: () => { game.toStart(); bump() }, ArrowDown: () => { game.toEnd(); bump() }, f: () => setFlip((x) => !x), m: () => stage === 'self' && toggle() })
  const ply = game.current.ply, me = g.userColor
  const toggle = () => { if (ply) setMarks((x) => (x.includes(ply) ? x.filter((p) => p !== ply) : [...x, ply].sort((a, b) => a - b))) }
  const r = stage === 'done' ? g.review : undefined, ready = g.review?.auto && speed === 'fast' ? g.review : undefined // the quick review from the end of the game opens at once

  const run = async (withSelf: boolean) => {
    ctl.current = new AbortController(); setErr(''); setProg([0, g.plies + 1])
    try {
      const b = BUDGETS[speed], review = ready ? { ...ready, auto: false } : await reviewGame(getEngine('batch'), Game.fromPgn(g.pgn), { depth: b.depth, movetime: b.movetime, thresholds: settings.thresholds, signal: ctl.current.signal, onProgress: (a, t) => setProg([a, t]) })
      if (ctl.current.signal.aborted) return
      const n = await saveReview(g, review)
      if (withSelf && !g.selfReview) {
        const c = compareSelfReview(review, me, marks)
        await db.games.update(g.id, { selfReview: { ts: Date.now(), marks, score: c.score, hits: c.hits.length, missed: c.missed.length, extra: c.extra.length } })
        await logAttempt({ kind: 'selfreview', skill: 'analysis', themes: [], score: c.score, ms: 0, ref: String(g.id) })
      }
      setStage('done'); await reload()
      if (n) say(tr`${n} position${n > 1 ? 's' : ''} from this game joined your review schedule.`)
    } catch (e) { if (!ctl.current?.signal.aborted) setErr((e as Error).message) }
    setProg(null)
  }
  const grades = useMemo(() => Object.fromEntries((stage === 'done' && r ? r.moves : []).map((m) => [m.ply, m.badge ?? m.grade])) as Record<number, BadgeKind>, [r, stage])
  const onLine = game.mainline().includes(game.current) || game.current === game.root
  const cur = stage === 'done' && onLine ? r?.moves[ply - 1] : undefined, next = stage === 'done' && onLine ? r?.moves[ply] : undefined
  const score = stage === 'done' && r && onLine ? (ply ? r.moves[ply - 1]?.score : r.start) : null
  const last = game.current.move
  const kind = cur ? cur.badge ?? cur.grade : null
  const seen = useRef(ply)
  // stepping through a finished review plays the move's badge sound; the first load stays quiet
  useEffect(() => {
    const was = seen.current; seen.current = ply
    if (was === ply || !kind) return
    const t = setTimeout(() => sfx((kind === 'excellent' ? 'good' : kind) as SoundEvent), 250)
    return () => clearTimeout(t)
  }, [ply]) // eslint-disable-line react-hooks/exhaustive-deps
  const arrows: Arrow[] = open === next?.ply && next ? [{ uci: next.best }, { uci: next.uci, kind: 'threat' }] : []
  const go = (p: number) => { game.toStart(); for (let i = 0; i < p; i++) game.redo(); bump() }
  const crit = r ? criticalMoments(r, me, 10) : []
  const cmp = r && g.selfReview ? compareSelfReview(r, me, g.selfReview.marks) : null
  return (
    <div className="work">
      <div className="left">
        <div className={`boardrow${stage === 'done' ? '' : ' plain'}`}>{stage === 'done' && <EvalBar score={score} flip={flip} />}<Board fen={game.fen} orientation={flip ? 'b' : 'w'} movable="both" onMove={(m) => { game.move(m); bump() }} lastMove={last ? { from: last.from, to: last.to } : null} arrows={arrows} badge={kind && kind !== 'good' && kind !== 'excellent' && cur ? { square: cur.uci.slice(2, 4), grade: kind } : null} /></div>
        <div className="row between"><NavButtons game={game} bump={bump} onFlip={() => setFlip(!flip)} />{cur && <span>{cur.san}: <b>{GRADE_INFO[kind ?? cur.grade].label}</b>{cur.book ? tr`, known theory` : cur.best !== cur.uci && cur.drop > 1 ? tr`, ${cur.bestSan} was better` : ''}</span>}</div>
        {stage === 'done' && r && <AreaOf data={[{ x: 0, y: Math.round(winPct(r.start)) }, ...r.moves.map((m) => ({ x: m.ply, y: Math.round(winPct(m.score)), name: lineToText(m.fen, [m.uci]), s: scoreText(m.score) }))]} onPick={go} at={ply} />}
      </div>
      <div className="right">
        <div className="head" style={{ margin: 0 }}><div><h1>{tr`${g.white} against ${g.black}`}</h1><p>{[g.result, g.opening, g.date].filter(Boolean).join(', ')}</p></div></div>
        {err && <p className="feedback bad" role="alert">{err}</p>}
        {prog ? <div className="panel stack" role="status"><h2>{tr`The engine is reading your game`}</h2><progress value={prog[0]} max={prog[1]} style={{ width: '100%' }} aria-label={tr`Review progress`} /><p className="note num">{tr`Position ${prog[0]} of ${prog[1]}`}</p><button className="btn" onClick={() => { ctl.current?.abort(); setProg(null) }}>{tr`Stop`}</button></div> : <>
          {stage === 'choose' && <div className="panel stack"><h2>{tr`Your opinion first`}</h2><p>{tr`Go through the game and mark the moves where it turned. Then compare your list with the engine’s. This trains judgement far better than reading the answer.`}</p><div className="row"><button className="btn main" onClick={() => setStage('self')}>{tr`Review it myself`}</button><button className="btn" onClick={() => void run(false)}>{tr`Go straight to the engine`}</button></div><Speed v={speed} set={setSpeed} /></div>}
          {stage === 'self' && <div className="panel stack"><h2>{tr`Mark the turning points`}</h2><p>{tr`Step through ${me ? tr`your moves as ${SIDE(me)}` : tr`the game`} and mark each move you think was a real mistake.`}</p><div className="row"><button className="btn main" disabled={!ply} onClick={toggle}>{marks.includes(ply) ? tr`Remove mark` : tr`Mark this move`} (M)</button><span>{marks.length ? tr`Marked: ${marks.map((p) => { const n = game.mainline()[p - 1]; return n ? lineToText(n.parent!.fen, [n.uci!]) : p }).join(', ')}` : tr`Nothing marked yet.`}</span></div><Speed v={speed} set={setSpeed} /><button className="btn" onClick={() => void run(true)}>{tr`Compare with the engine`}</button></div>}
        </>}
        {stage === 'done' && r && <>
          {cmp && <div className="panel stack"><h2>{tr`Your review against the engine`}</h2><p>{tr`You found ${cmp.hits.length} of ${cmp.crit.length} critical moments${cmp.extra.length ? tr` and marked ${cmp.extra.length} move${cmp.extra.length > 1 ? 's' : ''} the engine considers fine` : ''}.`}</p>{cmp.missed.length > 0 && <p>{tr`You passed over`}{' '}{cmp.missed.map((m) => <button key={m.ply} className="pvm" onClick={() => { go(m.ply - 1); setOpen(m.ply) }}>{lineToText(m.fen, [m.uci])}</button>)}.</p>}</div>}
          <div className="panel stack"><h2>{crit.length ? tr`${crit.length} moment${crit.length > 1 ? 's' : ''} to learn from` : tr`No serious mistakes found`}</h2>
            {!me && <p className="note">{tr`Choose your side in the games list to add your mistakes to your training.`}</p>}
            <ul className="list">{crit.map((m) => <li key={m.ply}><button className="item" aria-expanded={open === m.ply} onClick={() => { if (open === m.ply) setOpen(null); else { setOpen(m.ply); go(m.ply - 1) } }}><span>{lineToText(m.fen, [m.uci])}<small>{m.category ? CATEGORY[m.category] : GRADE_INFO[m.grade].label}{m.timeTrouble ? tr`, short of time` : ''}</small></span><span className="tag">{GRADE_INFO[m.grade].label}</span></button>{open === m.ply && <LessonView m={m} g={g} onLine={(l) => { go(m.ply - 1); for (const u of l) game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); bump() }} />}</li>)}</ul></div>
          <Summary r={r} me={me} />
        </>}
        <div className="panel stack"><MoveList game={game} v={v} onGo={(x) => { game.goTo(x); bump() }} grades={grades} /></div>
        {stage === 'done' && r && !prog && <div className="stack"><div className="row"><Link className="btn" to={`/coach?fen=${encodeURIComponent(game.fen)}`}>{tr`Ask the coach here`}</Link><Link className="btn" to={`/play?fen=${encodeURIComponent(game.fen)}`}>{tr`Play from here`}</Link><button className="btn" onClick={() => download(`game-${g.id}-annotated.pgn`, annotate(g), 'application/x-chess-pgn')}>{tr`Save annotated PGN`}</button><button className="btn" onClick={() => void run(false)}>{tr`Review again`}</button></div><Speed v={speed} set={setSpeed} /><p className="note">{tr`Last review: ${r.engine}, depth ${r.depth}. Change the limits for mistakes and blunders in Settings, then review again.`}</p></div>}
      </div>
    </div>
  )
}
const Speed = ({ v, set }: { v: keyof typeof BUDGETS; set: (v: keyof typeof BUDGETS) => void }) => <label className="row"><span className="note">{tr`Review depth`}</span><select value={v} onChange={(e) => set(e.target.value as keyof typeof BUDGETS)} style={{ width: 'auto' }}>{Object.entries(BUDGETS).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}</select></label>

function annotate(g: SavedGame) {
  const x = Game.fromPgn(g.pgn), ns = x.mainline()
  for (const m of g.review?.moves ?? []) { const n = ns[m.ply - 1], k = m.badge ?? m.grade, nag = GRADE_INFO[k].nag; if (!n) continue; if (nag) n.nag = nag; if (nag && isError(m.grade)) { n.comment = tr`${GRADE_INFO[k].label}. Better: ${lineToText(m.fen, m.pv, 6)} (${scoreText(m.score)})` } }
  return x.pgn()
}
function LessonView({ m, g, onLine }: { m: MoveReview; g: SavedGame; onLine: (l: string[]) => void }) {
  const l = useMemo(() => lessonFor(m), [m]), say = useApp((s) => s.say), [saved, setSaved] = useState(false)
  const save = async () => { await db.notes.add({ ts: Date.now(), kind: 'lesson', title: tr`${l.heading} (${g.white} against ${g.black})`, body: [l.played, l.preferred, ...l.why, l.opponent, l.continuation.text, l.principle].join('\n'), fen: m.fen }); setSaved(true); say(tr`Saved to Lessons.`) }
  return (
    <div className="stack" style={{ padding: '.2rem .3rem 1rem' }}>
      <p><b>{l.heading}</b></p>
      <dl className="lesson"><dt>{tr`You played`}</dt><dd>{l.played}</dd><dt>{tr`Better was`}</dt><dd>{l.preferred}</dd><dt>{tr`Why`}</dt><dd>{l.why.map((w) => <p key={w}>{w}</p>)}</dd><dt>{tr`What the opponent could do`}</dt><dd>{l.opponent}</dd><dt>{tr`Best continuation`}</dt><dd><PvText fen={m.fen} pv={l.continuation.pv} onLine={onLine} /></dd><dt>{tr`Principle`}</dt><dd>{l.principle}</dd><dt>{tr`Practice`}</dt><dd><Link to={l.exercise.to}>{l.exercise.text}</Link></dd></dl>
      <div className="row"><button className="btn" disabled={saved} onClick={save}>{saved ? tr`Saved` : tr`Save lesson`}</button></div>
    </div>
  )
}
function Summary({ r, me }: { r: NonNullable<SavedGame['review']>; me: Color | null }) {
  const cs: Color[] = me === 'b' ? ['b', 'w'] : ['w', 'b'], own = me ? r[me] : null, cats = own ? (Object.entries(own.categories) as [Category, number][]).sort((a, b) => b[1] - a[1]) : []
  const spent = me ? r.moves.filter((m) => m.color === me && m.spent !== undefined) : [], slow = [...spent].sort((a, b) => b.spent! - a.spent!)[0]
  return (
    <div className="panel stack"><h2>{tr`Move quality`}</h2>
      <table><thead><tr><th scope="col">{tr`Grade`}</th>{cs.map((c) => <th key={c} scope="col" className="num">{c === me ? tr`You` : SIDE(c)}</th>)}</tr></thead><tbody>{GRADES.map((k) => <tr key={k}><td>{GRADE_INFO[k].label}</td>{cs.map((c) => <td key={c} className="num">{r[c].counts[k]}</td>)}</tr>)}<tr><td>{tr`Average loss per move, points of 100`}</td>{cs.map((c) => <td key={c} className="num">{r[c].avgDrop.toFixed(1)}</td>)}</tr></tbody></table>
      {cats.length > 0 && <p>{tr`Your errors:`}{' '}{cats.map(([k, n]) => `${CATEGORY[k].toLowerCase()} ${n}`).join(', ')}.</p>}
      {slow && <p>{tr`Longest think: ${lineToText(slow.fen, [slow.uci])}, ${fmtTime(slow.spent!)}. ${slow.drop < r.thresholds.good ? tr`The time was well used.` : tr`It did not lead to a good move.`}${own!.timeErrors ? tr` ${own!.timeErrors} error${own!.timeErrors > 1 ? 's' : ''} came in time trouble.` : ''}`}</p>}
    </div>
  )
}
