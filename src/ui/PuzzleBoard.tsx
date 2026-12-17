import { tr } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chess, type Color } from 'chess.js'
import { lineToText, parseUci, turnOf, other } from '../core/game'
import { SIDE } from '../coach/features'
import { describeMove } from '../coach/describe'
import type { Puzzle } from '../training/puzzles'
import { themeLabel } from '../training/puzzles'
import { Board, type Arrow } from './Board'
import { MoveInput } from './parts'
import { sfx } from './audio'

export interface PuzzleResult { ok: boolean; ms: number; wrong?: string }
/** Checks a whole line: the solver's moves must match, except that any checkmate is accepted. */
export function checkLine(p: Puzzle, line: string[]): { ok: boolean; at: number } {
  const c = new Chess(p.fen); c.move(parseUci(p.moves[0]))
  for (let i = 1; i < p.moves.length; i++) {
    const u = line[i - 1]
    if (!u) return { ok: false, at: i }
    let m
    try { m = c.move(parseUci(u)) } catch { return { ok: false, at: i } }
    if (i % 2 === 1) { if (m.san.endsWith('#')) return { ok: true, at: i }; if (u !== p.moves[i]) return { ok: false, at: i } }
    else if (u !== p.moves[i]) return { ok: false, at: i } // a different defence: the line must answer the best one
  }
  return { ok: true, at: p.moves.length }
}

/** Puzzles solved in a row in this session: each one sounds a step higher. */
let combo = 0
/** A new run starts its streak from the beginning. */
export const resetCombo = () => { combo = 0 }
/** One puzzle. `onResult` fires once, after the first wrong move or the full solution. */
export function PuzzleBoard({ puzzle, onResult, fullLine, quiet, strict, children }: { puzzle: Puzzle; onResult: (r: PuzzleResult) => void; fullLine?: boolean; quiet?: boolean; strict?: boolean; children?: React.ReactNode }) {
  const start = useMemo(() => { const c = new Chess(puzzle.fen); c.move(parseUci(puzzle.moves[0])); return c.fen() }, [puzzle])
  const me: Color = other(turnOf(puzzle.fen))
  const [line, setLine] = useState<string[]>([]), [intro, setIntro] = useState(true)
  const [state, setState] = useState<'play' | 'ok' | 'fail' | 'shown'>('play')
  const [view, setView] = useState<number | null>(null)
  const t0 = useRef(performance.now()), reported = useRef(false)
  useEffect(() => { const t = setTimeout(() => { setIntro(false); t0.current = performance.now() }, 450); return () => clearTimeout(t) }, [puzzle])

  const pos = useMemo(() => { const c = new Chess(start); const ms = (view === null ? line : puzzle.moves.slice(1, 1 + view)).map((u) => c.move(parseUci(u))); return { fen: c.fen(), last: ms.at(-1) } }, [start, line, view, puzzle])
  const report = (ok: boolean, wrong?: string) => { if (reported.current) return; reported.current = true; combo = ok ? combo + 1 : 0; if (combo > 1) sfx('streak', { n: combo }); else sfx(ok ? 'puzzleRight' : 'puzzleWrong'); onResult({ ok, ms: performance.now() - t0.current, wrong }) }
  const finish = (ok: boolean, wrong?: string) => { setState(ok ? 'ok' : 'fail'); report(ok, wrong) }

  const enter = (u: string) => {
    if (state !== 'play' && state !== 'fail') return
    const next = [...line, u]
    if (fullLine) { setLine(next); return }
    const i = next.length // index into puzzle.moves
    const c = new Chess(pos.fen), m = c.move(parseUci(u))
    if (u === puzzle.moves[i] || m.san.endsWith('#')) {
      if (i >= puzzle.moves.length - 1 || m.san.endsWith('#')) { setLine(next); if (state === 'fail') setState('shown'); else finish(true) }
      else { setLine(next); setTimeout(() => setLine([...next, puzzle.moves[i + 1]]), 260) }
    } else if (strict) { report(false, u); setLine(next); setView(0); setState('shown') } // Puzzle Rush: the right move is shown at once, no second try
    else { report(false, u); setState('fail'); setLine(next); setTimeout(() => setLine(line), 550) }
  }
  const submit = () => { const r = checkLine(puzzle, line); if (r.ok) finish(true); else { report(false, line[r.at - 1]); setState('shown'); setView(puzzle.moves.length - 1) } }
  const myTurn = turnOf(pos.fen) === me
  const open = (state === 'play' || state === 'fail') && view === null && !intro
  const first = new Chess(puzzle.fen).move(parseUci(puzzle.moves[0]))
  const key = useMemo(() => new Chess(start).move(parseUci(puzzle.moves[1])), [start, puzzle])
  const arrows: Arrow[] = state === 'shown' && view === 0 ? [{ uci: puzzle.moves[1] }] : []
  return (
    <div className="work">
      <div className="left">
        <div className="boardrow plain"><Board fen={intro ? puzzle.fen : pos.fen} orientation={me} movable={open ? (fullLine ? 'both' : myTurn ? me : null) : null} onMove={(m) => enter(m.from + m.to + (m.promotion ?? ''))} lastMove={intro ? null : pos.last ?? { from: first.from, to: first.to }} arrows={arrows} label={tr`Puzzle`} /></div>
      </div>
      <div className="right">
        <div className="stack">
          <p className="task">{tr`${SIDE(me)} to move. ${fullLine ? tr`Enter the whole line, with your opponent’s best replies, then check it.` : tr`Calculate to the end before you touch a piece.`}`}</p>
          {open && <MoveInput onSan={(s) => { try { const m = new Chess(pos.fen).move(s); enter(m.lan); return true } catch { return false } }} />}
          {fullLine && state === 'play' && <div className="row"><button className="btn main" disabled={!line.length} onClick={submit}>{tr`Check my line`}</button><button className="btn" disabled={!line.length} onClick={() => setLine(line.slice(0, -1))}>{tr`Take back`}</button><span className="note">{lineToText(start, line)}</span></div>}
          {state === 'ok' && <div className="feedback good" role="status"><b>{tr`Solved`}</b><p>{lineToText(start, puzzle.moves.slice(1))}</p>{!quiet && <p>{describeMove(key)[0]}</p>}</div>}
          {state === 'fail' && !fullLine && <div className="feedback bad" role="status"><b>{tr`Not the move`}</b><p>{tr`Look again and try once more, or see the solution.`}</p></div>}
          {state === 'shown' && <div className="feedback mid" role="status"><b>{tr`Solution`}</b><p>{lineToText(start, puzzle.moves.slice(1))}</p><p>{describeMove(key).slice(0, 2).join(' ')}</p></div>}
          {state === 'fail' && <button className="btn" onClick={() => { setState('shown'); setView(0) }}>{tr`Show the solution`}</button>}
          {(state === 'shown' || state === 'ok') && !strict && <div className="row"><button className="btn icon" aria-label={tr`Step back`} disabled={(view ?? puzzle.moves.length - 1) <= 0} onClick={() => setView((view ?? puzzle.moves.length - 1) - 1)}>◀</button><button className="btn icon" aria-label={tr`Step forward`} disabled={(view ?? puzzle.moves.length - 1) >= puzzle.moves.length - 1} onClick={() => setView((view ?? puzzle.moves.length - 1) + 1)}>▶</button><Link className="btn" to={`/analysis?fen=${encodeURIComponent(start)}`}>{tr`Analyse`}</Link></div>}
          {state !== 'play' && <p className="note num">{tr`Puzzle rating ${puzzle.rating}.`}{' '}{puzzle.themes.map(themeLabel).join(', ')}.</p>}
        </div>
        {children}
      </div>
    </div>
  )
}
