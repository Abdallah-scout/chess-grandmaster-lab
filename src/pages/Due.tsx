import { tr } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ENDGAMES } from '../data/endgames'
import { SIDE } from '../coach/features'
import { turnOf } from '../core/game'
import { db, logAttempt, type MistakeItem, type RepLine } from '../db/db'
import { toPuzzle, type Puzzle, type RawPuzzle } from '../training/puzzles'
import { CATEGORY, type Category } from '../training/review'
import type { Card } from '../training/srs'
import { ratePuzzle, schedule, useLive, useStudy } from '../state'
import { EndgameTrainer } from '../ui/EndgameTrainer'
import { FindMove, LineDrill, StrategyExercise, type StrategyItem } from '../ui/drills'
import { useData } from '../ui/parts'
import { PuzzleBoard } from '../ui/PuzzleBoard'
import { saveEndgame } from './Endgames'
import { saveStrategy } from './Strategy'

const KIND: Record<Card['kind'], string> = { puzzle: tr`Missed puzzles`, mistake: tr`Your own mistakes`, opening: tr`Opening lines`, endgame: tr`Endgames`, strategy: tr`Positional exercises` }
type Task = { card: Card } & ({ kind: 'puzzle'; p: Puzzle } | { kind: 'mistake'; m: MistakeItem } | { kind: 'opening'; l: RepLine } | { kind: 'endgame'; id: string } | { kind: 'strategy'; s: StrategyItem })

export default function Due() {
  useStudy('review')
  const puzzles = useData<RawPuzzle[]>('puzzles.json'), strat = useData<StrategyItem[]>('strategy.json')
  const cards = useLive(() => db.cards.toArray())
  const [task, setTask] = useState<Task | null>(null), [answered, setAnswered] = useState(false), [on, setOn] = useState(false), [n, setN] = useState({ ok: 0, all: 0 })
  const now = Date.now(), due = (cards ?? []).filter((c) => c.due <= now), later = (cards ?? []).filter((c) => c.due > now).sort((a, b) => a.due - b.due)
  const ready = !!(puzzles.data || puzzles.error) && !!(strat.data || strat.error)

  const next = useCallback(async () => {
    setAnswered(false)
    const list = (await db.cards.where('due').belowOrEqual(Date.now()).toArray()).sort((a, b) => a.due - b.due)
    for (const card of list) {
      if (card.kind === 'puzzle') { const r = puzzles.data?.find((x) => x[0] === card.ref); if (r) return setTask({ kind: 'puzzle', card, p: toPuzzle(r) }); if (!puzzles.data) continue }
      if (card.kind === 'mistake') { const m = await db.mistakes.get(+card.ref); if (m) return setTask({ kind: 'mistake', card, m }) }
      if (card.kind === 'opening') { const l = await db.repertoire.get(+card.ref); if (l?.enabled) return setTask({ kind: 'opening', card, l }) }
      if (card.kind === 'endgame' && ENDGAMES.some((t) => t.positions.some((p) => p.id === card.ref))) return setTask({ kind: 'endgame', card, id: card.ref })
      if (card.kind === 'strategy') { const s = strat.data?.find((x) => x.id === card.ref); if (s) return setTask({ kind: 'strategy', card, s }); if (!strat.data) continue }
      await db.cards.delete(card.id) // its source is gone or paused
    }
    setTask(null); setOn(false)
  }, [puzzles.data, strat.data])
  useEffect(() => { if (on && ready && !task) void next() }, [on, ready]) // eslint-disable-line

  const done = (ok: boolean) => { setAnswered(true); setN((x) => ({ ok: x.ok + (ok ? 1 : 0), all: x.all + 1 })) }
  const bar = answered ? <div className="row"><button className="btn main" onClick={() => void next()}>{tr`Next position`}</button></div> : null

  if (on && task) {
    const k = task.card.id + task.card.last
    return (
      <>
        <div className="head"><div><h1>{tr`Reviews due`}</h1><p>{tr`${KIND[task.kind]}. ${due.length} left, ${n.ok} of ${n.all} remembered so far.`}</p></div><button className="btn" onClick={() => { setOn(false); setTask(null) }}>{tr`Stop`}</button></div>
        {task.kind === 'puzzle' && <PuzzleBoard key={task.p.id} puzzle={task.p} onResult={async (r) => { done(r.ok); await ratePuzzle(task.p.rating, r.ok ? 1 : 0, { themes: task.p.themes, ms: Math.round(r.ms), ref: task.p.id, review: true, meta: { mode: 'review' } }, false); await schedule('puzzle', task.p.id, r.ok ? (r.ms < 15000 ? 5 : 4) : 1) }}>{bar}</PuzzleBoard>}
        {task.kind === 'mistake' && <FindMove key={`m${task.m.id}`} fen={task.m.fen} prompt={tr`${SIDE(turnOf(task.m.fen))} to move. Find a better move than in your game.`} played={task.m.played} accept={[task.m.best]} onDone={async (r) => { done(r.ok); await logAttempt({ kind: 'mistake', skill: ({ opening: 'opening', endgame: 'endgame', positional: 'strategy', exchange: 'strategy' } as const)[task.m.category as 'opening'] ?? 'tactics', themes: task.m.themes, score: r.ok ? 1 : 0, ms: Math.round(r.ms), ref: String(task.m.id), review: true }); await schedule('mistake', String(task.m.id), r.ok ? 4 : 1) }}><p className="note">{CATEGORY[task.m.category as Category] ?? ''}. <Link to={`/games/${task.m.gameId}`}>{tr`See the game`}</Link></p>{bar}</FindMove>}
        {task.kind === 'opening' && <LineDrill key={k} line={task.l} onDone={async (r) => { done(r.errors === 0); await logAttempt({ kind: 'opening', skill: 'opening', themes: [`op:${task.l.openingId}`], score: 1 - r.errors / Math.max(1, r.total), ms: Math.round(r.ms), ref: String(task.l.id), review: true }); await schedule('opening', String(task.l.id), r.errors === 0 ? 4 : r.errors === 1 ? 3 : 1) }}>{bar}</LineDrill>}
        {task.kind === 'endgame' && (() => { const t = ENDGAMES.find((x) => x.positions.some((p) => p.id === task.id))!; return <><EndgameTrainer key={k} pos={t.positions.find((p) => p.id === task.id)!} onResult={(r) => { done(r.ok); void saveEndgame(task.id, t.id, r, true) }} />{bar}</> })()}
        {task.kind === 'strategy' && <StrategyExercise key={task.s.id} item={task.s} onDone={(r) => { done(r.ok); void saveStrategy(task.s, r, true) }}>{bar}</StrategyExercise>}
      </>
    )
  }
  const when = (t: number) => { const d = Math.ceil((t - now) / 86_400_000); return d <= 1 ? tr`within a day` : tr`in ${d} days` }
  return (
    <>
      <div className="head"><div><h1>{tr`Reviews due`}</h1><p>{tr`Positions come back just before you would forget them. Missed ones return within minutes.`}</p></div></div>
      {(puzzles.error || strat.error) && <p className="feedback bad" role="alert">{puzzles.error ?? strat.error}</p>}
      {!cards ? <p className="note">{tr`Loading your schedule.`}</p> : due.length ? (
        <div className="panel stack"><h2>{tr`${due.length} position${due.length > 1 ? 's are' : ' is'} due`}</h2>
          <table><tbody>{(Object.keys(KIND) as Card['kind'][]).map((k) => [k, due.filter((c) => c.kind === k).length] as const).filter((x) => x[1]).map(([k, c]) => <tr key={k}><td>{KIND[k]}</td><td className="num">{c}</td></tr>)}</tbody></table>
          <div className="row"><button className="btn main" disabled={!ready} onClick={() => setOn(true)}>{tr`Start reviewing`}</button></div></div>
      ) : (
        <div className="panel stack"><h2>{n.all ? tr`Done: ${n.ok} of ${n.all} remembered` : tr`Nothing is due`}</h2><p>{later.length ? tr`The next of ${later.length} scheduled positions returns ${when(later[0].due)}.` : tr`Missed puzzles, mistakes from reviewed games, repertoire lines and endgames join this list on their own.`}</p><div className="row"><Link className="btn main" to="/tactics">{tr`Train tactics`}</Link><Link className="btn" to="/games">{tr`Review a game`}</Link></div></div>
      )}
    </>
  )
}
