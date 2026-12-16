import { locale, tr } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Chess, type Color } from 'chess.js'
import { Game, START_FEN, lineToText } from '../core/game'
import { SIDE } from '../coach/features'
import { OPENINGS, openingById, type Opening } from '../data/openings'
import { db, logAttempt, type RepLine } from '../db/db'
import { explorer, type Explorer } from '../online'
import { sanToUci, type ModelGame, type ModelGames } from '../training/judge'
import { newCard } from '../training/srs'
import { recommend } from '../training/repertoire'
import { schedule, useApp, useLive, useStudy } from '../state'
import { Board } from '../ui/Board'
import { LineDrill } from '../ui/drills'
import { Choice, MoveInput, MoveList, NavButtons, useData, useGame, useKeys } from '../ui/parts'

const FAMILY: Record<Opening['family'], string> = { e4: tr`White, 1.e4`, d4: tr`White, 1.d4`, flank: tr`White, flank openings`, 'vs-e4': tr`Black against 1.e4`, 'vs-d4': tr`Black against 1.d4` }
const fenAfter = (moves: string) => { const c = new Chess(); for (const m of moves.split(/\s+/).filter(Boolean)) c.move(m); return c.fen() }
const text = (moves: string) => lineToText(START_FEN, sanToUci(START_FEN, moves.split(/\s+/).filter(Boolean)), 60)
type Drill = { line: Pick<RepLine, 'side' | 'name' | 'moves'> & { id?: number; openingId: string }; learn: boolean }

export default function Openings() {
  useStudy('opening')
  const [q, setQ] = useSearchParams(), o = openingById(q.get('id') ?? ''), tab = q.get('tab') ?? 'all'
  const [drill, setDrill] = useState<Drill | null>(null), [n, setN] = useState(0), [done, setDone] = useState(false)
  const rep = useLive(() => db.repertoire.toArray()) ?? []
  const start = (line: Drill['line'], learn = false) => { setDrill({ line, learn }); setDone(false); setN(n + 1); window.scrollTo(0, 0) }
  if (drill) return (
    <><div className="row between" style={{ marginBottom: '1rem' }}><button className="btn" onClick={() => setDrill(null)}>{tr`Back`}</button>{done && <div className="row"><button className="btn main" onClick={() => start(drill.line)}>{drill.learn ? tr`Now from memory` : tr`Once more`}</button></div>}</div>
      <LineDrill key={n} line={drill.line} learn={drill.learn} onDone={async (r) => { setDone(true); if (drill.learn) return; await logAttempt({ kind: 'opening', skill: 'opening', themes: [`op:${drill.line.openingId}`], score: 1 - r.errors / Math.max(1, r.total), ms: Math.round(r.ms), ref: String(drill.line.id ?? drill.line.name) }); if (drill.line.id) await schedule('opening', String(drill.line.id), r.errors === 0 ? 4 : r.errors === 1 ? 3 : 1) }} /></>
  )
  if (o) return <Detail key={o.id} o={o} rep={rep} back={() => setQ({})} start={start} />
  return (
    <>
      <div className="head"><div><h1>{tr`Openings`}</h1><p>{tr`Understand the plans first, then commit the lines to memory.`}</p></div></div>
      <div className="tabs" role="tablist">{[['all', tr`All openings`], ['rep', tr`My repertoire (${rep.length})`], ['advice', tr`What fits me`], ['explore', tr`Explorer`]].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setQ(k === 'all' ? {} : { tab: k })}>{t}</button>)}</div>
      {tab === 'all' && <div className="cols">{(Object.keys(FAMILY) as Opening['family'][]).map((f) => <section key={f} className="stack"><h2>{FAMILY[f]}</h2><ul className="list">{OPENINGS.filter((x) => x.family === f).map((x) => <li key={x.id}><button className="item" onClick={() => setQ({ id: x.id })}><span>{x.name}<small>{x.summary}</small></span>{rep.some((r) => r.openingId === x.id) && <span className="tag">{tr`In repertoire`}</span>}</button></li>)}</ul></section>)}</div>}
      {tab === 'rep' && <Repertoire rep={rep} start={start} />}
      {tab === 'advice' && <Advice open={(id) => setQ({ id })} />}
      {tab === 'explore' && <Explore />}
    </>
  )
}
export const addLine = async (l: Omit<RepLine, 'id' | 'enabled'>) => {
  if ((await db.repertoire.where('openingId').equals(l.openingId).toArray()).some((x) => x.moves === l.moves && x.side === l.side)) return false
  const id = await db.repertoire.add({ ...l, enabled: true } as RepLine)
  await db.cards.put(newCard('opening', String(id)))
  return true
}
function Detail({ o, rep, back, start }: { o: Opening; rep: RepLine[]; back: () => void; start: (l: Drill['line'], learn?: boolean) => void }) {
  const [tab, setTab] = useState('lines'), [moves, setMoves] = useState(o.lines[0].moves), say = useApp((s) => s.say)
  const has = (m: string) => rep.some((r) => r.moves === m && r.side === o.side)
  const add = async (l: Opening['lines'][number]) => { await addLine({ side: o.side, name: `${o.name}: ${l.name}`, openingId: o.id, moves: l.moves }); say(tr`Added. The line is ready under Reviews due.`) }
  return (
    <>
      <div className="head"><div><h1>{o.name}</h1><p>{o.summary}</p></div><button className="btn" onClick={back}>{tr`All openings`}</button></div>
      <div className="tabs" role="tablist">{[['lines', tr`Lines`], ['plans', tr`Plans and structures`], ['mistakes', tr`Typical mistakes`], ['games', tr`Model games`], ['explore', tr`Explorer`]].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
      {tab === 'games' ? <Models id={o.id} side={o.side} /> : tab === 'explore' ? <Explore moves={o.lines[0].moves} side={o.side} /> : tab === 'mistakes' ? <Mistakes o={o} /> : (
        <div className="work"><div className="left"><div className="boardrow plain"><Board fen={fenAfter(moves)} orientation={o.side} label={o.name} /></div><p className="pv">{text(moves)}</p></div>
          <div className="right">{tab === 'lines' ? <ul className="list">{o.lines.map((l) => <li key={l.name} style={{ padding: '.6rem 0' }} className="stack"><button className="item" aria-pressed={moves === l.moves} onClick={() => setMoves(l.moves)}><span>{l.name}{l.critical ? tr` (critical)` : ''}<small>{l.idea}</small></span></button><div className="row"><button className="btn" onClick={() => start({ side: o.side, name: l.name, moves: l.moves, openingId: o.id }, true)}>{tr`Learn`}</button><button className="btn" onClick={() => start({ side: o.side, name: l.name, moves: l.moves, openingId: o.id, id: rep.find((r) => r.moves === l.moves && r.side === o.side)?.id })}>{tr`Test me`}</button><button className="btn" disabled={has(l.moves)} onClick={() => void add(l)}>{has(l.moves) ? tr`In repertoire` : tr`Add to repertoire`}</button></div></li>)}</ul> : (
            <div className="stack prose"><h2>{tr`Plans`}</h2><ul>{o.plans.map((x) => <li key={x}>{x}</li>)}</ul><h2>{tr`Pawn structures`}</h2>{o.structures.map((x) => <p key={x.name}><b>{x.name}.</b> {x.text}</p>)}<h2>{tr`Middlegame ideas`}</h2><ul>{o.ideas.map((x) => <li key={x}>{x}</li>)}</ul><h2>{tr`Tactics to know`}</h2><ul>{o.tactics.map((x) => <li key={x}>{x}</li>)}</ul><p><Link to={`/tactics?opening=${o.puzzleTag}`}>{tr`Solve puzzles from this opening`}</Link></p><h2>{tr`Move orders and transpositions`}</h2><ul>{o.transpositions.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div></div>)}
    </>
  )
}
function Mistakes({ o }: { o: Opening }) {
  const [i, setI] = useState(0), [open, setOpen] = useState(false), m = o.mistakes[i]
  if (!m) return <p>{tr`No typical mistakes recorded for this opening.`}</p>
  const ms = m.moves.split(' '), u = sanToUci(START_FEN, ms).at(-1)!
  return <div className="work"><div className="left"><div className="boardrow plain"><Board fen={fenAfter(m.moves)} orientation={o.side} lastMove={{ from: u.slice(0, 2), to: u.slice(2, 4) }} /></div></div><div className="right stack"><p className="note num">{tr`${i + 1} of ${o.mistakes.length}`}</p><p className="pv">{text(m.moves)}</p><p className="task">{tr`${ms.at(-1)} was a mistake. Why?`}</p>{open ? <p className="feedback mid">{m.text}</p> : <button className="btn main" style={{ justifySelf: 'start' }} onClick={() => setOpen(true)}>{tr`Show the answer`}</button>}<div className="row">{o.mistakes.length > 1 && <button className="btn" onClick={() => { setI((i + 1) % o.mistakes.length); setOpen(false) }}>{tr`Next mistake`}</button>}<Link className="btn" to={`/analysis?fen=${encodeURIComponent(fenAfter(m.moves))}`}>{tr`Analyse`}</Link></div></div></div>
}
function Models({ id, side }: { id: string; side: Color }) {
  const { data, error } = useData<ModelGames>('model-games.json'), [g, setG] = useState<ModelGame | null>(null)
  if (error) return <p className="feedback bad" role="alert">{error}</p>
  if (g) return <ModelView key={g.id} g={g} side={side} back={() => setG(null)} />
  return <ul className="list">{(data?.[id] ?? []).map((x) => <li key={x.id}><button className="item" onClick={() => setG(x)}><span>{tr`${x.white} against ${x.black}, ${x.result}`}<small>{x.line}, {x.event.includes(String(x.year)) ? x.event : `${x.event}, ${x.year}`}</small></span><span className="tag num">{tr`${x.whiteElo} and ${x.blackElo}`}</span></button></li>)}</ul>
}
function ModelView({ g, side, back }: { g: ModelGame; side: Color; back: () => void }) {
  const { game, v, bump } = useGame(() => { const x = new Game(START_FEN, { White: g.white, Black: g.black, Event: g.event, Result: g.result }); for (const m of g.moves.split(' ')) x.move(m); x.toStart(); return x })
  const [guess, setGuess] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [pts, setPts] = useState({ ok: 0, all: 0 })
  useKeys(guess ? {} : { ArrowLeft: () => { game.undo(); bump() }, ArrowRight: () => { game.redo(); bump() } })
  const next = game.current.children[0], mine = guess && game.turn === side && !!next, last = game.current.move
  useEffect(() => { if (guess && next && game.turn !== side) { const t = setTimeout(() => { game.redo(); bump() }, 550); return () => clearTimeout(t) } }, [v, guess]) // eslint-disable-line
  const answer = (u: string) => { const ok = u === next!.uci; setPts({ ok: pts.ok + (ok ? 1 : 0), all: pts.all + 1 }); setMsg({ ok, t: ok ? tr`${next!.san}, as in the game.` : tr`The game went ${next!.san}.` }); game.redo(); bump() }
  return <div className="work"><div className="left"><div className="boardrow plain"><Board fen={game.fen} orientation={side} movable={mine ? side : null} onMove={(m) => answer(m.from + m.to + (m.promotion ?? ''))} lastMove={last ? { from: last.from, to: last.to } : null} /></div></div><div className="right"><h2>{tr`${g.white} against ${g.black}`}</h2><p className="note">{g.line}. {g.event}, {g.year}, {g.result}.</p><div className="row"><button className="btn" onClick={back}>{tr`All model games`}</button><button className="btn main" onClick={() => { if (!guess) { game.toStart(); setPts({ ok: 0, all: 0 }); setMsg(null); bump() } setGuess(!guess) }}>{guess ? tr`Stop guessing` : tr`Guess ${SIDE(side)}’s moves`}</button></div>{guess && <p role="status" className={msg ? `feedback ${msg.ok ? 'good' : 'mid'}` : ''}>{msg?.t ?? tr`Play the move you would choose.`} {pts.all > 0 && tr`${pts.ok} of ${pts.all} matched.`} {msg && !msg.ok && tr`Other moves can be just as good.`}</p>}{!guess && <div className="panel stack"><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} /><NavButtons game={game} bump={bump} /></div>}<Link to={`/analysis?fen=${encodeURIComponent(game.fen)}`}>{tr`Analyse this position`}</Link></div></div>
}
function Repertoire({ rep, start }: { rep: RepLine[]; start: (l: Drill['line'], learn?: boolean) => void }) {
  const [edit, setEdit] = useState<RepLine | 'new' | null>(null), [ask, setAsk] = useState<number | null>(null)
  if (edit) return <Editor line={edit === 'new' ? null : edit} close={() => setEdit(null)} />
  // a paused line leaves the review schedule; when it returns, it is tested afresh
  const pause = async (r: RepLine) => { await db.repertoire.update(r.id, { enabled: !r.enabled }); if (r.enabled) await db.cards.delete(`opening:${r.id}`); else await db.cards.put(newCard('opening', String(r.id))) }
  const del = async (id: number) => { await db.repertoire.delete(id); await db.cards.delete(`opening:${id}`); setAsk(null) }
  return <div className="stack"><div className="row"><button className="btn main" onClick={() => setEdit('new')}>{tr`Add my own line`}</button><Link className="btn" to="/review">{tr`Review due lines`}</Link></div>
    {!rep.length && <p>{tr`Your repertoire is empty. Add lines from an opening page, see “What fits me”, or enter your own.`}</p>}
    {(['w', 'b'] as Color[]).filter((c) => rep.some((r) => r.side === c)).map((c) => <section key={c}><h2>{tr`With ${SIDE(c)}`}</h2><ul className="list">{rep.filter((r) => r.side === c).map((r) => <li key={r.id} style={{ padding: '.6rem 0' }}><p><b>{r.name}</b>{!r.enabled && <span className="note">{' '}{tr`(paused)`}</span>}</p><p className="pv note">{text(r.moves)}</p><div className="row"><button className="btn" onClick={() => start(r)}>{tr`Test me`}</button><button className="btn" onClick={() => setEdit(r)}>{tr`Edit`}</button><button className="btn" onClick={() => void pause(r)}>{r.enabled ? tr`Pause reviews` : tr`Resume reviews`}</button>{ask === r.id ? <><button className="btn danger" onClick={() => void del(r.id)}>{tr`Delete line`}</button><button className="btn" onClick={() => setAsk(null)}>{tr`Keep`}</button></> : <button className="btn" onClick={() => setAsk(r.id)}>{tr`Delete`}</button>}</div></li>)}</ul></section>)}</div>
}
function Editor({ line, close }: { line: RepLine | null; close: () => void }) {
  const { game, v, bump } = useGame(() => { const g = new Game(); for (const m of (line?.moves ?? '').split(/\s+/).filter(Boolean)) g.move(m); return g })
  const [side, setSide] = useState<Color>(line?.side ?? 'w'), [name, setName] = useState(line?.name ?? '')
  const save = async () => { const moves = game.path().map((n) => n.san!).join(' '); if (line) { await db.repertoire.update(line.id, { side, name: name.trim(), moves }) } else await addLine({ side, name: name.trim(), openingId: 'own', moves }); close() }
  return <div className="work"><div className="left"><div className="boardrow plain"><Board fen={game.fen} orientation={side} movable="both" onMove={(m) => { game.move(m); bump() }} /></div></div><div className="right stack"><h2>{line ? tr`Edit line` : tr`New line`}</h2><Choice label={tr`Side`} value={side} onChange={setSide} options={[['w', tr`I play White`], ['b', tr`I play Black`]] as const} /><label className="field"><span>{tr`Name`}</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr`Caro-Kann, Advance with 4.h4`} /></label><MoveInput onSan={(s) => { const ok = !!game.move(s); bump(); return ok }} /><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} /><button className="btn" style={{ justifySelf: 'start' }} disabled={!game.canUndo} onClick={() => { const p = game.current.parent; if (p) { game.deleteFrom(game.current.id); bump() } }}>{tr`Remove last move`}</button><div className="row"><button className="btn main" disabled={!name.trim() || game.path().length < 2} onClick={() => void save()}>{tr`Save line`}</button><button className="btn" onClick={close}>{tr`Cancel`}</button></div><p className="note">{tr`The line ends at the position you see on the board.`}</p></div></div>
}
function Advice({ open }: { open: (id: string) => void }) {
  const { profile, setProfile } = useApp(), rec = useMemo(() => recommend(profile), [profile])
  return <div className="stack big"><div className="cols"><label className="field"><span>{tr`Positions I enjoy: quiet (0) to sharp (10). Now ${profile.styleSharp}.`}</span><input type="range" min={0} max={10} value={profile.styleSharp} onChange={(e) => void setProfile({ styleSharp: +e.target.value })} /></label><label className="field"><span>{tr`Theory I am willing to learn: little (0) to a lot (10). Now ${profile.styleTheory}.`}</span><input type="range" min={0} max={10} value={profile.styleTheory} onChange={(e) => void setProfile({ styleTheory: +e.target.value })} /></label></div>
    <div className="cols">{rec.map((r) => <section key={r.title} className="panel stack"><h2>{r.title}</h2><ul className="list">{r.picks.map((p, i) => <li key={p.o.id}><button className="item" onClick={() => open(p.o.id)}><span>{p.o.name}<small>{p.why}</small></span>{i === 0 && <span className="tag">{tr`Best match`}</span>}</button></li>)}</ul></section>)}</div><p className="note">{tr`The match compares the two sliders with how sharp and theory-heavy each opening is. It is a starting point. The opening you enjoy studying is the better choice.`}</p></div>
}
function Explore({ moves = '', side = 'w' as Color }: { moves?: string; side?: Color }) {
  const online = useApp((s) => s.settings.online), { game, v, bump } = useGame(() => { const g = new Game(); for (const m of moves.split(/\s+/).filter(Boolean).slice(0, 6)) g.move(m); return g })
  const [src, setSrc] = useState<'masters' | 'lichess'>('masters'), [d, setD] = useState<{ key: string; x: Explorer } | null>(null), [err, setErr] = useState(''), [again, setAgain] = useState(0), key = `${src}|${game.fen}`
  useEffect(() => { if (!online) return; let on = true; setErr(''); const t = setTimeout(() => explorer(game.fen, src).then((x) => on && setD({ key, x }), (e) => on && setErr((e as Error).message)), 350); return () => { on = false; clearTimeout(t) } }, [key, online, again]) // eslint-disable-line
  const x = d?.key === key ? d.x : null, total = x ? x.white + x.draws + x.black : 0, last = game.current.move
  return <div className="work"><div className="left"><div className="boardrow plain"><Board fen={game.fen} orientation={side} movable="both" onMove={(m) => { game.move(m); bump() }} lastMove={last ? { from: last.from, to: last.to } : null} /></div><NavButtons game={game} bump={bump} /></div>
    <div className="right stack"><Choice label={tr`Source`} value={src} onChange={setSrc} options={[['masters', tr`Master games`], ['lichess', tr`Lichess, 1600 and up`]] as const} /><MoveList game={game} v={v} onGo={(id) => { game.goTo(id); bump() }} />
      {!online ? <p>{tr`Online features are switched off. Turn them on in`}{' '}<Link to="/settings">{tr`Settings`}</Link>{' '}{tr`to use the explorer.`}</p> : err ? <div className="feedback bad" role="alert"><p>{err}</p><button className="btn" onClick={() => setAgain(again + 1)}>{tr`Try again`}</button></div> : !x ? <p className="note" role="status">{tr`Asking the Lichess explorer.`}</p> : <>
        <p>{x.opening ? `${x.opening.name} (${x.opening.eco}). ` : ''}<span className="num">{total.toLocaleString(locale())}</span>{' '}{tr`games.${total > 0 && total < 50 ? tr` That is a small sample, so the percentages say little.` : ''}`}</p>
        {x.moves.length > 0 && <table><thead><tr><th scope="col">{tr`Move`}</th><th scope="col" className="num">{tr`Games`}</th><th scope="col">{tr`White, draw, Black`}</th></tr></thead><tbody>{x.moves.map((m) => { const n = m.white + m.draws + m.black, p = (k: number) => Math.round((k / n) * 100); return <tr key={m.uci}><td><button className="pvm" onClick={() => { game.move(m.san); bump() }}>{m.san}</button></td><td className="num">{n.toLocaleString(locale())}</td><td><div className="splitbar" role="img" aria-label={tr`White ${p(m.white)}%, draws ${p(m.draws)}%, Black ${p(m.black)}%`}><span className="w" style={{ width: `${p(m.white)}%` }}>{p(m.white) >= 12 ? `${p(m.white)}%` : ''}</span><span className="d" style={{ width: `${p(m.draws)}%` }}>{p(m.draws) >= 12 ? `${p(m.draws)}%` : ''}</span><span className="b" style={{ width: `${p(m.black)}%` }}>{p(m.black) >= 12 ? `${p(m.black)}%` : ''}</span></div></td></tr> })}</tbody></table>}
        <p className="note">{tr`Results show what players achieved, not which move is best. ${src === 'masters' ? tr`Master games: over-the-board games of players rated 2200 and up.` : tr`Lichess: rated blitz, rapid and classical games in the groups 1600 to 2200 and above.`} Data from Lichess. The position on the board is sent to lichess.ovh.`}</p></>}</div></div>
}
