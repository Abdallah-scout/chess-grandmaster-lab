import { tr } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { lineToText, turnOf } from '../core/game'
import { SIDE, SQUARES, isLight, pieces } from '../coach/features'
import { db, logAttempt } from '../db/db'
import type { ModelGames } from '../training/judge'
import { pick, toPuzzle, type Puzzle, type RawPuzzle } from '../training/puzzles'
import { expected } from '../training/rating'
import { makeFollow, type Follow } from '../training/visual'
import { useApp, useLive, useStudy } from '../state'
import { Board } from '../ui/Board'
import { Choice, FeedbackBox, Meter, MoveInput, useData } from '../ui/parts'
import { checkLine } from '../ui/PuzzleBoard'
import { parseUci } from '../core/game'

const MODES = [['follow', tr`Follow the line`], ['blind', tr`Blindfold tactics`], ['colour', tr`Square colours`]] as const
export default function Visualization() {
  useStudy('visualization')
  const [mode, setMode] = useState<'follow' | 'blind' | 'colour'>('follow')
  const as = useLive(() => db.attempts.where('kind').equals('visualization').toArray()) ?? [], last = as.slice(-30)
  return (
    <>
      <div className="head"><div><h1>{tr`Visualization`}</h1><p>{tr`Hold the position in your head while the pieces move. Short sessions, often.`}</p></div>{last.length >= 5 && <div style={{ minWidth: '14rem' }}><Meter label={tr`Correct, last ${last.length}`} value={last.reduce((n, a) => n + a.score, 0) / last.length} /></div>}</div>
      <div style={{ marginBottom: '1rem' }}><Choice label={tr`Exercise`} value={mode} onChange={setMode} options={MODES} /></div>
      {mode === 'follow' ? <FollowLine /> : mode === 'blind' ? <Blind /> : <Colours />}
    </>
  )
}
const save = (ref: string, theme: string, ok: boolean, ms: number, meta?: Record<string, number>, exp?: number) => logAttempt({ kind: 'visualization', skill: 'visualization', themes: [`vz:${theme}`], score: ok ? 1 : 0, ms: Math.round(ms), ref, meta, expected: exp })

function FollowLine() {
  const { data, error } = useData<ModelGames>('model-games.json')
  const [plies, setPlies] = useState(+(localStorage.getItem('gml-viz-plies') ?? 2)), [t, setT] = useState<Follow | null>(null), [ans, setAns] = useState<string | null>(null), [row, setRow] = useState(0), [hide, setHide] = useState(false)
  const t0 = useRef(0)
  const next = useCallback((n: number) => { if (!data) return; const all = Object.values(data).flat(); let x: Follow | null = null; for (let k = 0; k < 30 && !x; k++) x = makeFollow(all[Math.floor(Math.random() * all.length)].moves.split(' '), n); setT(x); setAns(null); t0.current = performance.now() }, [data])
  useEffect(() => next(plies), [data]) // eslint-disable-line
  if (error) return <p className="feedback bad" role="alert">{error}</p>
  if (!t) return <p className="note">{tr`Setting up a position.`}</p>
  const answer = (a: string) => {
    const ok = a === t.answer; setAns(a); void save(t.start, 'follow', ok, performance.now() - t0.current, { plies })
    // two right in a row: one ply more; a miss: one less
    const r = ok ? Math.max(1, row + 1) : 0, n = ok && r >= 2 ? Math.min(12, plies + 1) : ok ? plies : Math.max(1, plies - 1)
    setRow(ok && r >= 2 ? 0 : r); setPlies(n); localStorage.setItem('gml-viz-plies', String(n))
  }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={ans ? t.end : t.start} orientation={turnOf(t.start)} hidden={hide && !ans} onSquare={t.kind === 'where' && !ans ? (s) => answer(s) : undefined} marks={ans && t.kind === 'where' ? { [t.answer]: 'good', ...(ans !== t.answer ? { [ans]: 'bad' as const } : {}) } : t.kind === 'what' && ans ? { [t.square]: 'hint' } : {}} /></div></div>
      <div className="right stack"><p>{tr`Play these moves in your head. The board does not change.`}</p><p className="task">{lineToText(t.start, t.line, 14)}</p><p><b>{t.question}</b></p>
        {!ans && t.kind === 'where' && <p className="note">{tr`Select the square on the board.`}</p>}
        {!ans && t.kind !== 'where' && <Choice label={tr`Answer`} value="" onChange={answer} options={t.options.map((o) => [o, o] as const)} />}
        {ans && <><FeedbackBox ok={ans === t.answer} text={[ans === t.answer ? tr`Right: ${t.answer}.` : tr`The answer is ${t.answer}.`, tr`The board now shows the final position.`]} /><button className="btn main" style={{ justifySelf: 'start' }} onClick={() => next(plies)}>{tr`Next line (${plies} ${plies === 1 ? tr`ply` : tr`plies`})`}</button></>}
        <label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />{tr`Hide the pieces (study the board first, then tick this)`}</label></div>
    </div>
  )
}
const listPieces = (fen: string, c: 'w' | 'b') => { const ps = pieces(new Chess(fen)).filter((p) => p.color === c), order = 'kqrbnp'; return ps.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)).map((p) => `${p.type === 'p' ? '' : p.type.toUpperCase()}${p.square}`).join(', ') }
function Blind() {
  const { data, error } = useData<RawPuzzle[]>('puzzles.json')
  const all = useMemo(() => data?.map(toPuzzle).filter((p) => p.moves.length <= 4 && p.fen.split(' ')[0].replace(/[^a-z]/gi, '').length <= 14), [data])
  const [p, setP] = useState<Puzzle | null>(null), [line, setLine] = useState<string[]>([]), [res, setRes] = useState<boolean | null>(null), t0 = useRef(0), profile = useApp((s) => s.profile)
  const next = useCallback(() => { if (!all) return; setP(pick(all, { target: useApp.getState().profile.puzzle.r - 500, spread: 250 })); setLine([]); setRes(null); t0.current = performance.now() }, [all])
  useEffect(next, [next])
  if (error) return <p className="feedback bad" role="alert">{error}</p>
  if (!p) return <p className="note">{tr`Choosing a position.`}</p>
  const c = new Chess(p.fen); c.move(parseUci(p.moves[0])); const start = c.fen(), me = turnOf(start)
  const now = new Chess(start); line.forEach((u) => now.move(parseUci(u)))
  const end = (ok: boolean) => { setRes(ok); void save(p.id, 'blindfold', ok, performance.now() - t0.current, undefined, expected({ r: profile.puzzle.r - 350, rd: 120 }, p.rating)) }
  const enter = (s: string) => {
    let u: string, san: string
    try { const m = new Chess(now.fen()).move(s); u = m.lan; san = m.san } catch { return false }
    const l = [...line, u], i = l.length
    if (u !== p.moves[i] && !san.endsWith('#')) { end(false); return true }
    if (san.endsWith('#') || i >= p.moves.length - 1) { setLine(l); end(checkLine(p, l).ok) } else setLine([...l, p.moves[i + 1]])
    return true
  }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={start} orientation={me} hidden={res === null} arrows={res === null ? [] : [{ uci: p.moves[1] }]} label={tr`Empty board`} /></div></div>
      <div className="right stack"><p className="task">{tr`${SIDE(me)} to move and win. The board is empty on purpose.`}</p><p><b>{tr`White:`}</b> {listPieces(start, 'w')}</p><p><b>{tr`Black:`}</b> {listPieces(start, 'b')}</p>{line.length > 0 && <p className="pv">{lineToText(start, line)}</p>}
        {res === null ? <><MoveInput onSan={enter} /><button className="btn" style={{ justifySelf: 'start' }} onClick={() => end(false)}>{tr`Show the position`}</button></> : <><FeedbackBox ok={res} text={[tr`Solution: ${lineToText(start, p.moves.slice(1))}`]} /><button className="btn main" style={{ justifySelf: 'start' }} onClick={next}>{tr`Next position`}</button></>}</div>
    </div>
  )
}
function Colours() {
  const rnd = () => SQUARES[Math.floor(Math.random() * 64)], [sq, setSq] = useState<Square>(rnd), [left, setLeft] = useState(0), [n, setN] = useState({ ok: 0, all: 0 }), [miss, setMiss] = useState('')
  useEffect(() => { if (!left) return; const t = setTimeout(() => { if (left === 1 && n.all) void logAttempt({ kind: 'visualization', skill: 'visualization', themes: ['vz:colour'], score: Math.min(1, (n.ok / n.all) * Math.min(1, n.ok / 20)), ms: 30000, ref: 'colours', meta: { ok: n.ok, all: n.all } }); setLeft(left - 1) }, 1000); return () => clearTimeout(t) }, [left]) // eslint-disable-line
  const go = (light: boolean) => { const ok = isLight(sq) === light; setN({ ok: n.ok + (ok ? 1 : 0), all: n.all + 1 }); setMiss(ok ? '' : tr`${sq} is a ${isLight(sq) ? tr`light` : tr`dark`} square.`); setSq(rnd()) }
  return <div className="panel stack" style={{ maxWidth: '30rem' }}>{left ? <><p className="num">{tr`${left} seconds left, ${n.ok} right`}</p><p style={{ font: '700 4rem/1 var(--serif)', textAlign: 'center' }} aria-live="polite">{sq}</p><div className="row" style={{ justifyContent: 'center' }}><button className="btn main" onClick={() => go(true)}>{tr`Light`}</button><button className="btn main" onClick={() => go(false)}>{tr`Dark`}</button></div><p className="note" role="status">{miss || ' '}</p></> : <><h2>{n.all ? tr`${n.ok} of ${n.all} right in 30 seconds` : tr`Light or dark?`}</h2><p>{tr`Know the colour of every square without looking. Twenty in 30 seconds is a good target.`}</p><button className="btn main" style={{ justifySelf: 'start' }} onClick={() => { setN({ ok: 0, all: 0 }); setLeft(30); setMiss('') }}>{n.all ? tr`Again` : tr`Start`}</button></>}</div>
}
