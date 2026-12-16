import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Game, fenError, parsePgn } from '../core/game'
import { db, dayOf } from '../db/db'
import { PRESETS, resources } from '../engine/engine'
import { verdict } from '../engine/uci'
import { openingOf } from '../training/openingName'
import { useApp, useStudy } from '../state'
import { Board } from '../ui/Board'
import { Choice, EngineLines, EvalBar, MoveInput, MoveList, NavButtons, arrowsOf, copy, download, useAnalysis, useEngineInfo, useGame, useKeys, whiteOf } from '../ui/parts'

export default function Analysis() {
  useStudy('analysis')
  const [q] = useSearchParams()
  const { settings, setSettings, say } = useApp()
  const { game, v, bump, reset } = useGame(() => { try { return new Game(q.get('fen') ?? undefined) } catch { return new Game() } })
  const [flip, setFlip] = useState(false), [on, setOn] = useState(true), [text, setText] = useState(''), [err, setErr] = useState('')
  const { analysis, error, busy } = useAnalysis(on ? game.fen : null)
  const info = useEngineInfo()
  const score = whiteOf(analysis), o = game.outcome()
  useEffect(() => { const id = q.get('game'); if (id) void db.games.get(+id).then((g) => { if (g) { const x = Game.fromPgn(g.pgn); const ply = +(q.get('ply') ?? 0); for (let i = 0; i < ply; i++) x.redo(); reset(x); setFlip(g.userColor === 'b') } }) }, []) // eslint-disable-line
  useKeys({ ArrowLeft: () => { game.undo(); bump() }, ArrowRight: () => { game.redo(); bump() }, ArrowUp: () => { game.toStart(); bump() }, ArrowDown: () => { game.toEnd(); bump() }, f: () => setFlip((x) => !x), ' ': () => { const u = analysis?.lines[0]?.pv[0]; if (u) { game.move(uci(u)); bump() } } })
  const uci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
  const load = (s: string) => {
    setErr('')
    try { if (/^\s*[\w/]+\s+[wb]\s/.test(s) && s.split('/').length === 8) { const e = fenError(s); if (e) throw new Error(e); reset(new Game(s)) } else { const g = parsePgn(s)[0]; if (!g) throw new Error('Paste a FEN or a PGN.'); reset(g) } setText('') } catch (e) { setErr((e as Error).message) }
  }
  const save = async () => {
    if (!game.mainline().length) return say('Enter some moves first.')
    const id = await db.games.add({ ts: Date.now(), pgn: game.pgn(), white: game.headers.White ?? 'White', black: game.headers.Black ?? 'Black', result: o.over ? o.result : game.headers.Result ?? '*', date: dayOf(), source: 'manual', userColor: null, plies: game.mainline().length, opening: openingOf(game) })
    say(`Saved to your games as number ${id}.`)
  }
  const r = useRef(resources()).current
  const last = game.current.move
  return (
    <div className="work">
      <div className="left">
        <div className="boardrow"><EvalBar score={score} flip={flip} /><Board fen={game.fen} orientation={flip ? 'b' : 'w'} movable="both" onMove={(m) => { game.move(m); bump() }} lastMove={last ? { from: last.from, to: last.to } : null} arrows={on ? arrowsOf(analysis) : []} /></div>
        <div className="row between"><NavButtons game={game} bump={bump} onFlip={() => setFlip(!flip)} /><MoveInput onSan={(s) => { const n = game.move(s); if (n) bump(); return !!n }} /></div>
      </div>
      <div className="right">
        <div className="head" style={{ margin: 0 }}><h1>Analysis</h1><label className="check"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />Engine on</label></div>
        <div className="panel stack">
          <Choice label="Analysis budget" value={settings.preset} onChange={(preset) => setSettings({ preset })} options={[...Object.entries(PRESETS).map(([k, p]) => [k, p.label] as const), ['custom', 'Custom'] as const]} />
          <p className="note">{settings.preset === 'custom' ? `Depth ${settings.customDepth}, up to ${settings.customTime} seconds, ${settings.customLines} lines. Change this in Settings.` : PRESETS[settings.preset as keyof typeof PRESETS].about}</p>
          {o.over ? <p>{`Game over: ${o.reason}, ${o.result}.`}</p> : on && <>
            {score && <p><b>{verdict(score)}.</b> <span className="note num">Depth {analysis!.lines[0].depth}{busy ? ', still searching' : ''}</span></p>}
            <EngineLines analysis={analysis} busy={busy} error={error} onLine={(l) => { for (const u of l) game.move(uci(u)); bump() }} />
          </>}
          <details><summary>Engine details</summary><p className="note num">{info.name}. {info.threads} thread{info.threads > 1 ? 's' : ''}, {info.hash} MB memory, {Math.round(info.nps / 1000).toLocaleString('en')} thousand positions per second. {r.multi ? `This computer has ${r.cores} logical cores; the rest stay free for the interface.` : 'Single-threaded, because this browser or server does not allow shared memory.'}{info.restarts ? ` Restarted ${info.restarts} time(s).` : ''}</p></details>
        </div>
        <div className="panel stack"><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} />
          {game.current.parent && <div className="row"><button className="btn" onClick={() => { game.promote(game.current.id); bump() }}>Make main line</button><button className="btn danger" onClick={() => { game.deleteFrom(game.current.id); bump() }}>Delete from here</button></div>}
          <label className="field"><span>Comment on this move</span><input value={game.current.comment ?? ''} disabled={!game.current.parent} onChange={(e) => { game.current.comment = e.target.value || undefined; bump() }} /></label></div>
        <div className="row"><Link className="btn main" to={`/coach?fen=${encodeURIComponent(game.fen)}`}>Ask the coach</Link><Link className="btn" to={`/play?fen=${encodeURIComponent(game.fen)}`}>Play from here</Link><button className="btn" onClick={save}>Save game</button><button className="btn" onClick={() => copy(game.fen)}>Copy FEN</button><button className="btn" onClick={() => download('analysis.pgn', game.pgn())}>Download PGN</button><button className="btn" onClick={() => reset(new Game())}>New board</button></div>
        <details open={!!err}><summary>Load a PGN or FEN</summary><div className="stack"><textarea aria-label="PGN or FEN" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a game or a position" />{err && <p className="note bad" role="alert">{err}</p>}<div className="row"><button className="btn main" disabled={!text.trim()} onClick={() => load(text)}>Load</button><label className="btn">Open file<input type="file" accept=".pgn,.txt,.fen" className="sr" onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text()); e.target.value = '' }} /></label></div></div></details>
        <p className="note">Keys: arrows move through the game, F flips the board, space plays the engine’s move. Draw arrows with the right mouse button.</p>
      </div>
    </div>
  )
}
