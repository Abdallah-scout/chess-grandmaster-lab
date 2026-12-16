import { tr, trText } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Color } from 'chess.js'
import { Game, START_FEN, fenError, other, turnOf } from '../core/game'
import { hint } from '../coach/socratic'
import { briefFrom } from '../coach/explain'
import { db, dayOf } from '../db/db'
import { getEngine } from '../engine/engine'
import { LEVELS, STYLES, adaptLevel, opponentMove, styleById, type StyleId } from '../engine/opponents'
import { openingOf } from '../training/openingName'
import { useApp, useStudy } from '../state'
import { sfx } from '../ui/audio'
import { Board, type Arrow } from '../ui/Board'
import { Choice, MoveInput, MoveList, NavButtons, copy, useData, useGame, useKeys } from '../ui/parts'

const TIMES = [['none', tr`Untimed`, 0, 0], ['1+0', tr`Bullet 1+0`, 1, 0], ['2+1', tr`Bullet 2+1`, 2, 1], ['3+2', tr`Blitz 3+2`, 3, 2], ['5+0', tr`Blitz 5+0`, 5, 0], ['10+5', tr`Rapid 10+5`, 10, 5], ['15+10', tr`Rapid 15+10`, 15, 10], ['30+20', tr`Classical 30+20`, 30, 20], ['custom', tr`Custom`, 0, 0]] as const
interface Cfg { mode: 'engine' | 'local'; style: StyleId; level: number; adaptive: boolean; color: 'w' | 'b' | 'r'; time: string; min: number; inc: number; help: boolean; fen: string }
const DEFAULT: Cfg = { mode: 'engine', style: 'balanced', level: 4, adaptive: true, color: 'w', time: '10+5', min: 20, inc: 10, help: true, fen: '' }
interface Live { cfg: Cfg; me: Color; pgn: string; clock: Record<Color, number> | null; inc: number }
const KEY = 'gml-live-game'
const readLive = (): Live | null => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Live | null; if (l) Game.fromPgn(l.pgn); return l } catch { localStorage.removeItem(KEY); return null } }
const fmt = (ms: number) => { const s = Math.max(0, ms) / 1000; return s < 20 ? s.toFixed(1) : `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` }
/** Can this side still give mate? Needed when the other side runs out of time. */
const canMate = (fen: string, c: Color) => { const ps = [...fen.split(' ')[0]].filter((x) => (c === 'w' ? /[QRBNP]/ : /[qrbnp]/).test(x)).map((x) => x.toLowerCase()); return ps.some((p) => 'qrp'.includes(p)) || ps.length >= 2 }

export default function Play() {
  const [q] = useSearchParams()
  const [cfg, setCfg] = useState<Cfg>(() => ({ ...DEFAULT, level: useApp.getState().profile.opponentLevel, fen: q.get('fen') ?? '' }))
  const [live, setLive] = useState<Live | null>(() => (q.get('fen') ? null : readLive()))
  const { data: games } = useData<Record<string, { moves: string }[]>>('model-games.json')
  const say = useApp((s) => s.say)

  const begin = (c: Cfg) => {
    const fen = c.fen.trim() || START_FEN, err = fenError(fen)
    if (err) return say(err)
    const me: Color = c.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : c.color
    const t = TIMES.find((x) => x[0] === c.time)!, min = c.time === 'custom' ? c.min : t[2], inc = c.time === 'custom' ? c.inc : t[3]
    const opp = c.mode === 'local' ? tr`Player 2` : tr`${styleById(c.style).name}, level ${c.level}`, name = useApp.getState().profile.name || tr`You`
    const g = new Game(fen, { Event: c.mode === 'local' ? 'Local game' : 'Training game', Date: dayOf().replaceAll('-', '.'), White: me === 'w' ? name : opp, Black: me === 'b' ? name : opp, ...(min ? { TimeControl: `${min * 60}+${inc}` } : {}) })
    sfx('gameStart')
    setLive({ cfg: c, me, pgn: g.pgn(), clock: min ? { w: min * 60_000, b: min * 60_000 } : null, inc: inc * 1000 })
  }
  const pressure = () => {
    if (!games) return
    const all = Object.values(games).flat(), gm = all[Math.floor(Math.random() * all.length)], g = new Game()
    for (const m of gm.moves.split(' ').slice(0, 28 + Math.floor(Math.random() * 10))) g.move(m)
    begin({ ...cfg, mode: 'engine', fen: g.fen, time: 'custom', min: 1, inc: 1, color: g.turn, help: false })
  }
  if (live) return <Table key={live.pgn} live={live} onNew={() => { localStorage.removeItem(KEY); setLive(null) }} onRematch={() => begin(live.cfg)} />

  const set = (p: Partial<Cfg>) => setCfg({ ...cfg, ...p })
  return (
    <>
      <div className="head"><div><h1>{tr`Play`}</h1><p>{tr`Choose an opponent and a clock. Levels are search settings, not human ratings.`}</p></div></div>
      <div className="work">
        <div className="left"><div className="boardrow plain"><Board fen={cfg.fen.trim() && !fenError(cfg.fen) ? cfg.fen.trim() : START_FEN} orientation={cfg.color === 'b' ? 'b' : 'w'} label={tr`Start position`} /></div></div>
        <div className="right stack big">
          <Choice label={tr`Opponent`} value={cfg.mode} onChange={(mode) => set({ mode })} options={[['engine', tr`Against the computer`], ['local', tr`Two players, one board`]] as const} />
          {cfg.mode === 'engine' && <>
            <div className="stack"><h2>{tr`Playing style`}</h2><Choice label={tr`Style`} value={cfg.style} onChange={(style) => set({ style })} options={STYLES.map((s) => [s.id, s.name] as const)} /><p className="note">{styleById(cfg.style).about}</p></div>
            <div className="stack"><h2>{tr`Level ${cfg.level}`}</h2><input type="range" min={1} max={10} value={cfg.level} aria-label={tr`Level`} onChange={(e) => set({ level: +e.target.value, adaptive: false })} />
              <p className="note">{tr`Searches ${LEVELS[cfg.level - 1].depth} moves deep${LEVELS[cfg.level - 1].slip ? tr`, with a chance of an inferior choice in about ${Math.round(LEVELS[cfg.level - 1].slip * 100)}% of moves` : ''}.`}</p>
              <label className="check"><input type="checkbox" checked={cfg.adaptive} onChange={(e) => set({ adaptive: e.target.checked, level: e.target.checked ? useApp.getState().profile.opponentLevel : cfg.level })} />{tr`Adapt the level to my results`}</label></div>
          </>}
          <div className="stack"><h2>{tr`Your colour`}</h2><Choice label={tr`Colour`} value={cfg.color} onChange={(color) => set({ color })} options={[['w', tr`White`], ['b', tr`Black`], ['r', tr`Random`]] as const} /></div>
          <div className="stack"><h2>{tr`Clock`}</h2><Choice label={tr`Time control`} value={cfg.time} onChange={(time) => set({ time })} options={TIMES.map((t) => [t[0] as string, t[1]] as const)} />
            {cfg.time === 'custom' && <div className="row"><label className="field"><span>{tr`Minutes`}</span><input type="number" min={1} max={180} value={cfg.min} onChange={(e) => set({ min: Math.max(1, Math.min(180, +e.target.value || 1)) })} /></label><label className="field"><span>{tr`Seconds per move`}</span><input type="number" min={0} max={60} value={cfg.inc} onChange={(e) => set({ inc: Math.max(0, Math.min(60, +e.target.value || 0)) })} /></label></div>}</div>
          <label className="check"><input type="checkbox" checked={cfg.help} onChange={(e) => set({ help: e.target.checked })} />{tr`Allow hints and takebacks`}</label>
          <details><summary>{tr`Start from another position`}</summary><label className="field"><span>{tr`FEN`}</span><input value={cfg.fen} placeholder={START_FEN} onChange={(e) => set({ fen: e.target.value })} aria-invalid={!!cfg.fen.trim() && !!fenError(cfg.fen)} /></label>{cfg.fen.trim() && fenError(cfg.fen) && <p className="note bad">{fenError(cfg.fen)}</p>}</details>
          <div className="row"><button className="btn main" onClick={() => begin(cfg)}>{tr`Start game`}</button><button className="btn" disabled={!games} onClick={pressure}>{tr`Time-pressure exercise`}</button></div>
          <p className="note">{tr`The exercise drops you into a position from a master game with one minute on the clock.`}</p>
        </div>
      </div>
    </>
  )
}

function Table({ live, onNew, onRematch }: { live: Live; onNew: () => void; onRematch: () => void }) {
  const { cfg, me } = live
  useStudy('play')
  const { game, v, bump } = useGame(() => { const g = Game.fromPgn(live.pgn); delete g.headers.Result; g.toEnd(); return g })
  const [flip, setFlip] = useState(cfg.mode === 'engine' && me === 'b')
  const [thinking, setThinking] = useState(false)
  const [tip, setTip] = useState<{ text: string; arrows: Arrow[]; step: number } | null>(null)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const clock = useRef(live.clock ? { ...live.clock } : null)
  const [, tick] = useState(0)
  const undone = useRef<string[]>([])
  const lastTick = useRef(performance.now()), beatRef = useRef(-1)
  const ctl = useRef<AbortController | null>(null)
  const { say, setProfile } = useApp.getState()

  const tip0 = game.mainline().at(-1) ?? game.root // the live position; `current` may be browsing
  const atLive = game.current === tip0
  const outcome = game.outcome(tip0), liveFen = tip0.fen
  const over = outcome.over
  const turn = turnOf(liveFen)
  const started = game.mainline().length > 0

  const persist = useCallback(() => {
    const keep = game.current; game.toEnd()
    localStorage.setItem(KEY, JSON.stringify({ ...live, pgn: game.pgn(), clock: clock.current }))
    game.current = keep
  }, [game, live])

  const apply = (m: string | { from: string; to: string; promotion?: string }): boolean => {
    game.toEnd()
    if (game.outcome().over) return false
    const side = game.turn, n = game.move(m)
    if (!n) return false
    if (clock.current) { if (started) clock.current[side] += live.inc; n.clock = clock.current[side] / 1000; lastTick.current = performance.now() }
    setTip(null); persist(); bump()
    return true
  }
  const mine = (m: string | { from: string; to: string; promotion?: string }) => { if (apply(m)) { undone.current = []; return true } return false }

  // opponent
  useEffect(() => {
    if (cfg.mode !== 'engine' || over || turn === me) return
    const c = new AbortController(); ctl.current = c
    setThinking(true); setErr(null)
    const t0 = performance.now()
    opponentMove(getEngine('play'), liveFen, { style: cfg.style, level: cfg.level }, { clockMs: clock.current?.[turn], incMs: live.inc, signal: c.signal })
      .then(async (r) => { const pause = Math.min(450, clock.current ? clock.current[turn] / 60 : 450) - (performance.now() - t0); if (pause > 0) await new Promise((x) => setTimeout(x, pause)); if (c.signal.aborted || !r.uci) return; setThinking(false); apply({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] }) })
      .catch((e) => { if (!c.signal.aborted) { setThinking(false); setErr((e as Error).message) } })
    return () => { c.abort(); setThinking(false) }
  }, [liveFen, over, err === null]) // eslint-disable-line

  // clock
  useEffect(() => {
    if (!clock.current || over || !started) { lastTick.current = performance.now(); return }
    const t = setInterval(() => {
      const now = performance.now(), c = clock.current!
      c[turn] -= now - lastTick.current; lastTick.current = now
      if (c[turn] <= 0) { c[turn] = 0; ctl.current?.abort(); const opp = other(turn); game.ended = canMate(liveFen, opp) ? { result: opp === 'w' ? '1-0' : '0-1', reason: 'time' } : { result: '1/2-1/2', reason: 'time, but there is not enough material to mate' }; persist(); bump() }
      // Under ten seconds your own clock ticks, under five twice as fast.
      if (c[turn] > 0 && c[turn] < 10_000 && (cfg.mode === 'local' || turn === me)) { const urgent = c[turn] < 5000, beat = Math.floor(c[turn] / (urgent ? 500 : 1000)); if (beat !== beatRef.current) { beatRef.current = beat; sfx('lowTime', { urgent }) } }
      tick((x) => x + 1)
    }, 100)
    return () => clearInterval(t)
  }, [turn, over, started, liveFen]) // eslint-disable-line

  // the end of the game, just after the last move
  useEffect(() => {
    if (!over) return
    const t = setTimeout(() => sfx(outcome.result === '1/2-1/2' ? 'draw' : cfg.mode === 'local' || (outcome.result === '1-0') === (me === 'w') ? 'win' : 'loss'), 350)
    return () => clearTimeout(t)
  }, [over]) // eslint-disable-line

  // store the finished game once
  const storing = useRef(false)
  useEffect(() => {
    if (!outcome.over || storing.current || game.mainline().length < 2) { if (outcome.over) localStorage.removeItem(KEY); return }
    storing.current = true
    game.headers.Result = outcome.result; game.headers.Termination = outcome.reason
    const user = cfg.mode === 'engine' ? me : null
    void (async () => {
      const id = await db.games.add({ ts: Date.now(), pgn: game.pgn(), white: game.headers.White, black: game.headers.Black, result: outcome.result, date: dayOf(), source: 'arena', userColor: user, plies: game.mainline().length, opening: openingOf(game), vsLevel: cfg.mode === 'engine' ? cfg.level : undefined, style: cfg.mode === 'engine' ? cfg.style : undefined })
      localStorage.removeItem(KEY)
      setSavedId(id as number)
      if (user && cfg.adaptive) {
        const last = (await db.games.orderBy('ts').reverse().filter((g) => g.source === 'arena' && g.vsLevel === cfg.level).limit(3).toArray()).reverse()
        const next = adaptLevel(cfg.level, last.map((g) => (g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === (g.userColor === 'w') ? 'win' : 'loss')))
        if (next !== cfg.level) { await setProfile({ opponentLevel: next }); say(tr`Your next opponent plays at level ${next}.`) }
      }
    })()
  }, [over]) // eslint-disable-line

  const end = (e: NonNullable<Game['ended']>) => { ctl.current?.abort(); game.ended = e; bump() }
  const resign = () => { const loser = cfg.mode === 'engine' ? me : turn; end({ result: loser === 'w' ? '0-1' : '1-0', reason: 'resignation' }) }
  const offerDraw = async () => {
    if (cfg.mode === 'local') return end({ result: '1/2-1/2', reason: 'agreement' })
    if (game.mainline().length < 30) return say(tr`Your opponent wants to play on. It is too early for a draw.`)
    const a = await getEngine('analysis').analyse(liveFen, { depth: 12, movetime: 1000, replace: true })
    const s = a.lines[0], cp = (s?.cp ?? (s?.mate ? Math.sign(s.mate) * 999 : 0)) * (turn === me ? -1 : 1)
    if (cp < 25) end({ result: '1/2-1/2', reason: 'agreement' }); else say(tr`Draw declined. Your opponent likes the position.`)
  }
  const takeback = () => {
    ctl.current?.abort(); game.toEnd()
    const n = cfg.mode === 'local' || turn !== me ? 1 : 2
    for (let i = 0; i < n && game.canUndo; i++) { undone.current.push(game.current.uci!); game.takeback(1) }
    setTip(null); persist(); bump()
  }
  const redo = () => { const n = cfg.mode === 'local' ? 1 : 2; for (let i = 0; i < n && undone.current.length; i++) { const u = undone.current.pop()!; apply({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) } }
  const askHint = async () => {
    if (tip?.step === 2) return
    const a = await getEngine('analysis').analyse(liveFen, { depth: 14, movetime: 1500, multipv: 3, replace: true })
    if (a.aborted) return
    const b = await briefFrom(getEngine('analysis'), a)
    setTip(tip ? { text: `${b.candidates[0].san}. ${b.candidates[0].why[0]}`, arrows: [{ uci: b.candidates[0].uci }], step: 2 } : { text: hint(b), arrows: [], step: 1 })
  }
  useKeys({ ArrowLeft: () => { game.undo(); bump() }, ArrowRight: () => { game.redo(); bump() }, ArrowUp: () => { game.toStart(); bump() }, ArrowDown: () => { game.toEnd(); bump() }, f: () => setFlip((x) => !x) })

  const bottom: Color = flip ? 'b' : 'w', top = other(bottom)
  const row = (c: Color) => (
    <div className="player"><span>{game.headers[c === 'w' ? 'White' : 'Black']}{thinking && c === turn ? <span className="note">{' '}{tr`is thinking`}</span> : null}</span>
      {clock.current && <span className={`clock${!over && started && turn === c ? ' on' : ''}${clock.current[c] < 20_000 ? ' warn' : ''}${clock.current[c] < 10_000 ? ' low urgent' : ''}`} role="timer">{fmt(clock.current[c])}</span>}</div>
  )
  const movable = over || !atLive ? null : cfg.mode === 'local' ? 'both' : me
  const claim = !outcome.over ? outcome.claimable : undefined
  const last = game.current.move
  const result = useMemo(() => (!outcome.over ? '' : outcome.result === '1/2-1/2' ? tr`Draw by ${trText(outcome.reason)}.` : cfg.mode === 'engine' ? tr`${(outcome.result === '1-0') === (me === 'w') ? tr`You won` : tr`You lost`} by ${trText(outcome.reason)}.` : tr`${outcome.result === '1-0' ? tr`White` : tr`Black`} won by ${trText(outcome.reason)}.`), [over, v]) // eslint-disable-line
  return (
    <div className="work">
      <div className="left">
        <h1 className="sr">{tr`Game in progress`}</h1>
        {row(top)}
        <div className="boardrow plain"><Board fen={game.fen} orientation={bottom} movable={movable} onMove={mine} lastMove={last ? { from: last.from, to: last.to } : null} arrows={atLive ? tip?.arrows : []} finale={over && atLive ? (outcome.result === '1/2-1/2' ? 'draw' : cfg.mode === 'local' || (outcome.result === '1-0') === (me === 'w') ? 'win' : 'loss') : null} /></div>
        {row(bottom)}
      </div>
      <div className="right">
        {over && <div className="panel stack" role="status"><h2>{result}</h2><div className="row">{savedId && <Link className="btn main" to={`/games/${savedId}`}>{tr`Review this game`}</Link>}<button className="btn" onClick={onRematch}>{tr`Play again`}</button><button className="btn" onClick={onNew}>{tr`New opponent`}</button></div></div>}
        <div className="panel stack"><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} /><NavButtons game={game} bump={bump} onFlip={() => setFlip(!flip)} />{!atLive && !over && <p className="note">{tr`You are looking at an earlier position. Go to the last move to continue.`}</p>}</div>
        {!over && <div className="panel stack">
          <MoveInput onSan={mine} disabled={!movable || (cfg.mode === 'engine' && turn !== me)} />
          <div className="row">
            {cfg.help && <><button className="btn" onClick={takeback} disabled={!started}>{tr`Undo move`}</button><button className="btn" onClick={redo} disabled={!undone.current.length}>{tr`Redo move`}</button>{cfg.mode === 'engine' && <button className="btn" onClick={askHint} disabled={turn !== me || tip?.step === 2}>{tip ? tr`Show the move` : tr`Hint`}</button>}</>}
            {claim && <button className="btn main" onClick={() => end({ result: '1/2-1/2', reason: claim })}>{tr`Claim draw (${trText(claim)})`}</button>}
            <button className="btn" onClick={offerDraw}>{tr`Offer draw`}</button><button className="btn danger" onClick={resign}>{tr`Resign`}</button>
          </div>
          {tip && <p className="feedback mid">{tip.text}</p>}
          {err && <div className="feedback bad" role="alert"><p>{err}</p><button className="btn" onClick={() => setErr(null)}>{tr`Restart the opponent`}</button></div>}
        </div>}
        <div className="row"><button className="btn" onClick={() => copy(game.pgn())}>{tr`Copy PGN`}</button><button className="btn" onClick={() => copy(game.fen)}>{tr`Copy FEN`}</button>{over && <Link className="btn" to={`/analysis?fen=${encodeURIComponent(game.fen)}`}>{tr`Analyse this position`}</Link>}</div>
      </div>
    </div>
  )
}
