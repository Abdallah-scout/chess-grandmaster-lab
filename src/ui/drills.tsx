import { tr, trText } from '../i18n'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Chess, type Color } from 'chess.js'
import { START_FEN, lineToText, turnOf } from '../core/game'
import { SIDE } from '../coach/features'
import { describeMove } from '../coach/describe'
import type { RepLine } from '../db/db'
import { getEngine } from '../engine/engine'
import { judgeMove, tryMove, type MoveVerdict } from '../training/judge'
import { useApp } from '../state'
import { Board, type Mark } from './Board'
import { Choice, FeedbackBox, MoveInput } from './parts'
import { play } from './sound'

const beep = (ok: boolean) => { if (useApp.getState().settings.sound) play(ok ? 'good' : 'bad') }
const uciFrom = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

/** Opening recall: you play your side, the line answers for the other. */
export function LineDrill({ line, learn, onDone, children }: { line: Pick<RepLine, 'side' | 'name' | 'moves'>; learn?: boolean; onDone: (r: { errors: number; total: number; ms: number }) => void; children?: ReactNode }) {
  const sans = useMemo(() => line.moves.split(/\s+/).filter(Boolean), [line.moves])
  const hist = useMemo(() => { const c = new Chess(); return [{ fen: START_FEN, uci: '', san: '' }, ...sans.map((s) => { const m = c.move(s); return { fen: c.fen(), uci: m.lan, san: m.san } })] }, [sans])
  const [i, setI] = useState(0), [miss, setMiss] = useState(0), [errors, setErrors] = useState(0), [done, setDone] = useState(false), [flash, setFlash] = useState<string | null>(null)
  const t0 = useRef(performance.now()), total = sans.filter((_, k) => (k % 2 === 0) === (line.side === 'w')).length
  const mine = turnOf(hist[i].fen) === line.side
  useEffect(() => {
    if (i >= sans.length) { if (!done) { setDone(true); beep(errors === 0); onDone({ errors, total, ms: performance.now() - t0.current }) } return }
    if (!mine) { const t = setTimeout(() => setI(i + 1), 420); return () => clearTimeout(t) }
  }, [i, mine]) // eslint-disable-line
  const enter = (u: string) => {
    if (!mine || done) return
    if (u === hist[i + 1].uci) { setI(i + 1); setMiss(0) } else {
      const m = tryMove(hist[i].fen, u); beep(false)
      if (!miss) setErrors(errors + 1)
      setMiss(miss + 1); setFlash(m?.after ?? null); setTimeout(() => setFlash(null), 500)
    }
  }
  const show = mine && !done && (learn || miss >= 2)
  const cur = hist[i]
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={flash ?? cur.fen} orientation={line.side} movable={mine && !done ? line.side : null} onMove={(m) => enter(uciFrom(m))} lastMove={cur.uci ? { from: cur.uci.slice(0, 2), to: cur.uci.slice(2, 4) } : null} arrows={show && !flash ? [{ uci: hist[i + 1].uci }] : []} label={tr`Opening line`} /></div></div>
      <div className="right">
        <div className="stack">
          <p className="task">{line.name}</p>
          {!done && <p>{learn ? tr`Follow the arrow and say to yourself why the move is played.` : mine ? tr`Play your repertoire move.` : tr`Your opponent moves.`}</p>}
          {!done && mine && <MoveInput onSan={(s) => { try { enter(new Chess(cur.fen).move(s).lan); return true } catch { return false } }} />}
          {miss === 1 && !learn && <p className="feedback bad" role="status">{tr`That is not your line. Try once more.`}</p>}
          {miss >= 2 && !learn && <p className="feedback mid" role="status">{tr`The move is ${hist[i + 1].san}. ${describeMove(new Chess(cur.fen).move(hist[i + 1].san))[0]}`}</p>}
          {done && <FeedbackBox ok={errors === 0} partial={errors <= 1} text={[learn ? tr`Line complete. Now try it without arrows.` : errors ? tr`You needed help on ${errors} of ${total} moves.` : tr`All ${total} moves from memory.`]} />}
          <p className="pv">{lineToText(START_FEN, hist.slice(1, i + 1).map((h) => h.uci), 60)}</p>
          <p className="note num">{tr`Move ${Math.min(i, sans.length)} of ${sans.length}`}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Find a good move in a position. Every move is judged by the engine, so more than one answer can be right. */
export function FindMove({ fen, prompt, played, accept, why, onDone, children, limit }: { fen: string; prompt: string; played?: string; accept?: string[]; why?: string; limit?: number; onDone: (r: { ok: boolean; ms: number; uci: string; verdict?: MoveVerdict }) => void; children?: ReactNode }) {
  const [u, setU] = useState<string | null>(null), [v, setV] = useState<MoveVerdict | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const t0 = useRef(performance.now()), good = useApp((s) => s.settings.thresholds.good), max = limit ?? good
  const enter = async (uci: string) => {
    const ms = performance.now() - t0.current
    setU(uci); setBusy(true); setErr('')
    try { const r = await judgeMove(getEngine('analysis'), fen, uci); const ok = r.loss <= max || !!accept?.includes(uci); setV(r); beep(ok); onDone({ ok, ms, uci, verdict: r }) }
    catch (e) { if (accept) { const ok = accept.includes(uci); onDone({ ok, ms, uci }); setErr(tr`The engine could not check this move. The stored answer is ${tryMove(fen, accept[0])?.san}.`) } else { setErr((e as Error).message); setU(null) } }
    setBusy(false)
  }
  const m = u ? tryMove(fen, u) : null, me = turnOf(fen), ok = !!v && (v.loss <= max || !!accept?.includes(u!))
  const bestMove = v ? tryMove(fen, v.best) : null
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={m ? m.after : fen} orientation={me} movable={u ? null : me} onMove={(x) => void enter(uciFrom(x))} lastMove={m ? { from: m.from, to: m.to } : null} label={tr`Exercise`} /></div></div>
      <div className="right"><div className="stack">
        <p className="task">{prompt}</p>
        {played && !u && <p className="note">{tr`In the game, ${tryMove(fen, played)?.san} was played here. Find something better.`}</p>}
        {!u && <MoveInput onSan={(s) => { try { void enter(new Chess(fen).move(s).lan); return true } catch { return false } }} />}
        {busy && <p className="note" role="status">{tr`Checking your move.`}</p>}
        {err && <p className="feedback mid" role="alert">{err}</p>}
        {v && m && <FeedbackBox ok={ok} partial={v.loss <= max * 2} text={[
          v.best === u ? tr`${m.san} is the engine’s first choice.` : ok ? tr`${m.san} is good. The engine slightly prefers ${v.bestSan}.` : tr`${m.san} costs about ${Math.round(v.loss)} points of expected result. ${v.bestSan} is stronger.`,
          ...(why ? [why] : bestMove ? [describeMove(bestMove)[0]] : []), tr`Best line: ${lineToText(fen, v.pv, 8)}`]} />}
      </div>{children}</div>
    </div>
  )
}

export interface StrategyItem { id: string; topic: string; fen: string; type: 'move' | 'squares' | 'choice'; prompt: string; answer: string[]; options?: string[]; why: string; source: string }
export function StrategyExercise({ item, onDone, children }: { item: StrategyItem; onDone: (r: { ok: boolean; score: number; ms: number }) => void; children?: ReactNode }) {
  const [picked, setPicked] = useState<string[]>([]), [res, setRes] = useState<{ ok: boolean; score: number } | null>(null)
  const t0 = useRef(performance.now())
  const orientation: Color = item.prompt.startsWith('Black') || item.prompt.includes('Black’s least') ? 'b' : 'w'
  if (item.type === 'move') return <FindMove fen={item.fen} prompt={trText(item.prompt)} accept={item.answer} why={trText(item.why)} onDone={(r) => onDone({ ok: r.ok, score: r.ok ? 1 : Math.max(0, 0.6 - (r.verdict?.loss ?? 20) / 30), ms: r.ms })}>{<p className="note">{tr`From ${item.source}.`}</p>}{children}</FindMove>
  const finish = (p: string[]) => {
    const hit = p.filter((x) => item.answer.includes(x)).length, wrong = p.length - hit
    const score = Math.max(0, (hit - wrong) / item.answer.length), ok = hit === item.answer.length && !wrong
    setPicked(p); setRes({ ok, score }); beep(ok); onDone({ ok, score, ms: performance.now() - t0.current })
  }
  const marks: Partial<Record<string, Mark>> = {}
  if (item.type === 'squares') { for (const s of picked) marks[s] = res ? (item.answer.includes(s) ? 'good' : 'bad') : 'pick'; if (res) for (const s of item.answer) if (!picked.includes(s)) marks[s] = 'hint' }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={item.fen} orientation={orientation} marks={marks} onSquare={item.type === 'squares' && !res ? (s) => setPicked(picked.includes(s) ? picked.filter((x) => x !== s) : [...picked, s]) : undefined} label={tr`Positional exercise`} /></div></div>
      <div className="right"><div className="stack">
        <p className="task">{trText(item.prompt)}</p>
        <p className="note">{tr`${SIDE(turnOf(item.fen))} to move. From ${item.source}.`}</p>
        {item.type === 'squares' && !res && <><p>{tr`Select the squares on the board, then check.${picked.length > 0 && tr` Selected: ${[...picked].sort().join(', ')}.`}`}</p><div className="row"><button className="btn main" disabled={!picked.length} onClick={() => finish(picked)}>{tr`Check`}</button></div></>}
        {item.type === 'choice' && !res && <Choice label={tr`Answer`} value="" onChange={(x) => finish([x])} options={(item.options ?? []).map((o) => [o, trText(o)] as const)} />}
        {res && <FeedbackBox ok={res.ok} partial={res.score > 0.3} text={[...(res.ok ? [] : [tr`Answer: ${item.answer.map(trText).join(', ')}.`]), trText(item.why)]} />}
      </div>{children}</div>
    </div>
  )
}
