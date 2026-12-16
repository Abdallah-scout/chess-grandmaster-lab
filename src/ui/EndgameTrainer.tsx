import { tr, trText } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Color } from 'chess.js'
import { Game, other, turnOf } from '../core/game'
import { SIDE } from '../coach/features'
import type { EndgamePosition } from '../data/endgames'
import { getEngine } from '../engine/engine'
import { toCp } from '../engine/uci'
import { tablebase, tbResult } from '../online'
import { useApp } from '../state'
import { sfx } from './audio'
import { Board } from './Board'
import { FeedbackBox, MoveInput, MoveList, NavButtons, useGame } from './parts'

export interface EndResult { ok: boolean; slips: number; ms: number; rated: boolean }
type Res = 'win' | 'draw' | 'loss'
const pieceCount = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length

/** Result for the side to move: the tablebase when it applies and is reachable, otherwise the engine's opinion. */
async function verdictOf(fen: string, online: boolean): Promise<{ r: Res; exact: boolean; reply: string | null; cp: number }> {
  const a = await getEngine('play').analyse(fen, { depth: 22, movetime: 900 })
  const l = a.lines[0], cp = l ? toCp(l) : 0
  if (online && pieceCount(fen) <= 7) {
    try { const t = await tablebase(fen), r = tbResult(t.category); if (r) return { r, exact: true, reply: t.moves[0]?.uci ?? a.bestmove, cp } } catch { /* offline: the engine decides */ }
  }
  return { r: cp > 160 ? 'win' : cp < -160 ? 'loss' : 'draw', exact: false, reply: a.bestmove, cp }
}

/** Play an ending against best defence. Every move that changes the theoretical result is reported at once. */
export function EndgameTrainer({ pos, swap, onResult }: { pos: EndgamePosition; swap?: boolean; onResult: (r: EndResult) => void }) {
  const me: Color = swap ? other(pos.side) : pos.side
  const { game, v, bump } = useGame(() => new Game(pos.fen))
  const online = useApp((s) => s.settings.online)
  const [busy, setBusy] = useState(false), [slip, setSlip] = useState<string | null>(null), [slips, setSlips] = useState(0), [res, setRes] = useState<{ ok: boolean; text: string } | null>(null), [exact, setExact] = useState<boolean | null>(null), [hint, setHint] = useState(false), [err, setErr] = useState('')
  const t0 = useRef(performance.now()), moves = useRef(0), alive = useRef(true), reported = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const goal: Res = swap ? (pos.goal === 'win' ? 'loss' : 'draw') : pos.goal

  const finish = (ok: boolean, text: string, extra = 0) => { setRes({ ok, text }); sfx(ok ? 'puzzleRight' : 'puzzleWrong'); if (!reported.current) { reported.current = true; onResult({ ok: ok && slips + extra === 0, slips: slips + extra, ms: performance.now() - t0.current, rated: !swap }) } }
  const over = (): boolean => {
    const o = game.outcome()
    if (!o.over) {
      if (o.claimable) { finish(goal !== 'win', tr`Draw by ${o.claimable}.`); return true }
      return false
    }
    const won = o.result !== '1/2-1/2' && (o.result === '1-0') === (me === 'w')
    finish(goal === 'win' ? won : goal === 'draw' ? o.result === '1/2-1/2' || won : o.result === '1/2-1/2' || won, o.result === '1/2-1/2' ? tr`Draw by ${trText(o.reason)}.` : tr`${won ? tr`You won` : tr`You lost`} by ${trText(o.reason)} after ${moves.current} moves.`)
    return true
  }
  const reply = async () => {
    setBusy(true); setErr('')
    try {
      const x = await verdictOf(game.fen, online)
      if (!alive.current) return
      setExact(x.exact)
      const mine: Res = x.r === 'win' ? 'loss' : x.r === 'loss' ? 'win' : 'draw'
      const worse = (goal === 'win' && mine !== 'win') || (goal === 'draw' && mine === 'loss')
      if (worse && moves.current > 0) { setSlips((n) => n + 1); sfx('mistake'); setSlip(goal === 'win' ? tr`${game.current.san} lets the win slip. Take it back and find the right method.` : tr`${game.current.san} loses. Take it back and find the move that holds.`); setBusy(false); return }
      // the point is made: no need to play sixty more moves
      const basic = pos.id.startsWith('mate')
      if (goal === 'win' && !basic && moves.current >= 5 && x.cp < -900) { finish(true, tr`The position is now completely winning. Technique shown.`); setBusy(false); return }
      if (goal === 'draw' && moves.current >= 15 && mine === 'draw') { finish(true, tr`You held the draw for ${moves.current} moves against best play.`); setBusy(false); return }
      if (x.reply) game.move({ from: x.reply.slice(0, 2), to: x.reply.slice(2, 4), promotion: x.reply[4] })
      bump(); over()
    } catch (e) { if (alive.current) setErr((e as Error).message) }
    if (alive.current) setBusy(false)
  }
  useEffect(() => { if (turnOf(pos.fen) !== me) void reply() }, []) // eslint-disable-line
  const atEnd = !game.canRedo
  const mine = (m: string | { from: string; to: string; promotion?: string }) => {
    if (busy || res || slip || !atEnd || game.turn !== me || !game.move(m)) return false
    moves.current++; bump(); setHint(false)
    if (!over()) void reply()
    return true
  }
  const back = () => { game.takeback(1); moves.current--; setSlip(null); bump() }
  const give = () => finish(false, tr`Stopped. Read the method and try the position again.`, 1)
  const last = game.current.move
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={game.fen} orientation={me} movable={!busy && !res && !slip && atEnd ? me : null} onMove={mine} lastMove={last ? { from: last.from, to: last.to } : null} label={tr`Endgame`} /></div></div>
      <div className="right">
        <div className="stack">
          <p className="task">{pos.title}. {goal === 'win' ? tr`Win with ${SIDE(me)}.` : goal === 'draw' ? tr`Hold the draw with ${SIDE(me)}.` : tr`You are ${SIDE(me)}, the losing side. Resist as long as you can and watch the winning method.`}</p>
          {!res && !slip && <MoveInput onSan={mine} disabled={busy || game.turn !== me} />}
          <p className="note" role="status">{busy ? tr`Your opponent is looking for the best defence.` : exact === null ? '' : exact ? tr`Checked with the endgame tablebase.` : tr`Checked with the engine. With a connection and seven pieces or fewer, the exact tablebase is used.`}</p>
          {err && <div className="feedback bad" role="alert"><p>{err}</p><button className="btn" onClick={() => void reply()}>{tr`Try again`}</button></div>}
          {slip && <div className="feedback bad" role="status"><b>{tr`The result changed`}</b><p>{slip}</p><button className="btn main" onClick={back}>{tr`Take back`}</button></div>}
          {hint && <p className="feedback mid">{pos.hint}</p>}
          {res && <><FeedbackBox ok={res.ok} text={[res.text, ...(slips ? [tr`${slips} move${slips > 1 ? 's' : ''} changed the result on the way, so this position comes back soon.`] : [])]} /><p><b>{tr`Method.`}</b> {pos.technique}</p></>}
          {!res && <div className="row"><button className="btn" onClick={() => setHint(true)} disabled={hint}>{tr`Hint`}</button><button className="btn" onClick={give}>{tr`Stop here`}</button></div>}
        </div>
        <div className="panel stack"><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} /><NavButtons game={game} bump={bump} /></div>
        <p><Link to={`/analysis?fen=${encodeURIComponent(game.fen)}`}>{tr`Open this position in Analysis`}</Link></p>
      </div>
    </div>
  )
}
