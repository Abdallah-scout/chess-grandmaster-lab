import { tr } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chess, type Color } from 'chess.js'
import { Game } from '../core/game'
import { db, getSettings } from '../db/db'
import { getEngine } from '../engine/engine'
import { GRADE_INFO, type BadgeKind } from '../engine/classify'
import { accuracyOf, badgeCounts, keyMoments } from '../training/afterGame'
import { reviewGame, type GameReview, type MoveReview } from '../training/review'
import { saveReview } from '../training/saveReview'
import { Board } from './Board'
import { fxLevel, springTo } from './fx'
import { BadgeGlyph } from './fx/Badge'

/** Quick review: the same budget as the "Quick" choice of the review page, so it finishes in seconds. */
const QUICK = { depth: 12, movetime: 400 }
const after = (m: MoveReview) => { const c = new Chess(m.fen); c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] }); return c.fen() }
const at = (m: MoveReview) => ({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4) })

/**
 * The panel after a finished game. The result is read out at once; the review of an engine game runs in the background
 * and fills in the numbers. Leaving the page or starting a rematch stops it. A short game or a failed review shows only the result.
 */
export function AfterGame({ savedId, plies, engine, me, result, onRematch, onNew }: { savedId: number | null; plies: number; engine: boolean; me: Color; result: string; onRematch: () => void; onNew: () => void }) {
  const [review, setReview] = useState<GameReview | null>(null), [prog, setProg] = useState<[number, number] | null>(null), [failed, setFailed] = useState(false)
  const eligible = engine && plies >= 6 && savedId !== null

  useEffect(() => {
    if (!eligible || savedId === null) return
    const ctl = new AbortController(); let alive = true
    void (async () => {
      const g = await db.games.get(savedId)
      if (!g || ctl.signal.aborted) return
      if (g.review) return setReview(g.review)
      try {
        const s = await getSettings()
        const r = await reviewGame(getEngine('batch'), Game.fromPgn(g.pgn), { ...QUICK, thresholds: s.thresholds, signal: ctl.signal, onProgress: (a, t) => alive && setProg([a, t]) })
        if (ctl.signal.aborted) return
        await saveReview(g, { ...r, auto: true })
        if (alive) setReview(r)
      } catch (e) { if (alive && !ctl.signal.aborted) setFailed(true); if (!(e instanceof DOMException)) console.error(e) }
    })()
    return () => { alive = false; ctl.abort() }
  }, [savedId]) // eslint-disable-line react-hooks/exhaustive-deps

  const opp: Color = me === 'w' ? 'b' : 'w'
  return (
    <div className="panel stack after">
      <div role="status"><h2>{result}</h2></div>
      <div className="row">{savedId && <Link className="btn main" to={`/games/${savedId}`}>{tr`Review this game`}</Link>}<button className="btn" onClick={onRematch}>{tr`Rematch`}</button><button className="btn" onClick={onNew}>{tr`New opponent`}</button></div>
      {eligible && !review && !failed && <p className="note">{prog ? tr`Quick review: ${prog[0]} of ${prog[1]} positions.` : tr`Starting a quick review.`}</p>}
      <span className="sr" role="status">{review ? tr`Your accuracy ${accuracyOf(review[me])}%` : ''}</span>
      {review && <Numbers review={review} me={me} opp={opp} />}
    </div>
  )
}

function Numbers({ review, me, opp }: { review: GameReview; me: Color; opp: Color }) {
  const acc = accuracyOf(review[me]), counts = badgeCounts(review.moves, me), keys = keyMoments(review.moves, me, review.start)
  return (
    <div className="stack after-numbers">
      <div className="row after-top">
        <Ring value={acc} />
        <div className="stack"><p><b>{tr`Your accuracy`}</b></p><p className="note">{tr`How much of your chances your moves kept.`}</p><p className="note num">{tr`Opponent: ${accuracyOf(review[opp])}%`}</p></div>
      </div>
      {counts.length > 0 && <ul className="badges">{counts.map((c, i) => <Badge key={c.kind} i={i} kind={c.kind} n={c.n} />)}</ul>}
      {(keys.best || keys.worst) && <KeyMoment best={keys.best} worst={keys.worst} me={me} />}
    </div>
  )
}

/** The accuracy ring: two half discs turn under the panel-coloured centre (transform only). Static when effects are off. */
function Ring({ value }: { value: number }) {
  const right = useRef<HTMLSpanElement>(null), left = useRef<HTMLSpanElement>(null)
  const a = `rotate(${Math.min(value, 50) * 3.6 - 180}deg)`, b = `rotate(${Math.max(value - 50, 0) * 3.6 - 180}deg)`, zero = 'rotate(-180deg)'
  useEffect(() => {
    if (fxLevel() === 'off') return
    const half = value > 50 ? 50 / value : 1, t = { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' }
    right.current?.animate([{ transform: zero }, { transform: a, offset: half }, { transform: a }], t)
    left.current?.animate([{ transform: zero }, { transform: zero, offset: half === 1 ? 0 : half }, { transform: b }], t)
  }, [value, a, b])
  return (
    <div className="acc-ring" role="img" aria-label={tr`Your accuracy ${value}%`}>
      <span className="acc-half"><span ref={right} style={{ transform: a }} /></span>
      <span className="acc-half left"><span ref={left} style={{ transform: b }} /></span>
      <span className="acc-hole"><b className="num">{value}%</b></span>
    </div>
  )
}

function Badge({ i, kind, n }: { i: number; kind: BadgeKind; n: number }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => { if (ref.current) springTo(ref.current, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { delay: 150 + i * 140, duration: 380, fill: 'backwards' }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <li ref={ref} className="badge-pop"><span className={`badge badge-${kind}`}><BadgeGlyph kind={kind} /></span>{GRADE_INFO[kind].label} <b className="num">{n}</b></li>
}

/** Plays the best move, then the worst one, on a small silent board. Captions are text, so the board is only a picture. */
function KeyMoment({ best, worst, me }: { best?: MoveReview; worst?: MoveReview; me: Color }) {
  const steps = useMemo(() => {
    const s: { fen: string; last?: { from: string; to: string }; text: string }[] = []
    if (best) { s.push({ fen: best.fen, text: tr`Your best move: ${best.san}. ${GRADE_INFO[best.badge ?? 'best'].label}.` }, { fen: after(best), last: at(best), text: tr`Your best move: ${best.san}. ${GRADE_INFO[best.badge ?? 'best'].label}.` }) }
    if (worst) { s.push({ fen: worst.fen, text: tr`Your move to think about: ${worst.san}. ${worst.bestSan} was better.` }, { fen: after(worst), last: at(worst), text: tr`Your move to think about: ${worst.san}. ${worst.bestSan} was better.` }) }
    return s
  }, [best, worst])
  const [step, setStep] = useState(0), [run, setRun] = useState(0)
  useEffect(() => {
    if (fxLevel() === 'off') return setStep(steps.length - 1)
    setStep(0)
    const ts = steps.slice(1).map((_, i) => setTimeout(() => setStep(i + 1), (i + 1) * 900))
    return () => ts.forEach(clearTimeout)
  }, [steps, run]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = steps[Math.min(step, steps.length - 1)]
  return (
    <figure className="key-moment stack">
      <figcaption className="note" aria-live="polite">{cur.text}</figcaption>
      <div className="key-board"><Board fen={cur.fen} lastMove={cur.last ?? null} orientation={me} movable={null} quiet label={tr`Key moment`} /></div>
      <button className="btn" onClick={() => setRun((x) => x + 1)}>{tr`Show again`}</button>
    </figure>
  )
}
