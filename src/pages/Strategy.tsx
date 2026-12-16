import { tr } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { STRATEGY, type StrategyTopic } from '../data/strategy'
import { SIDE, passTurn } from '../coach/features'
import { buildBrief, type Brief } from '../coach/explain'
import { judgeThreat, question, type Feedback } from '../coach/socratic'
import { db, logAttempt } from '../db/db'
import { getEngine } from '../engine/engine'
import { masterPosition, type ModelGames } from '../training/judge'
import { schedule, useLive, useStudy } from '../state'
import { Board } from '../ui/Board'
import { StrategyExercise, type StrategyItem } from '../ui/drills'
import { FeedbackBox, useData } from '../ui/parts'
import { lineToText } from '../core/game'

export const saveStrategy = async (item: StrategyItem, r: { ok: boolean; score: number; ms: number }, review = false) => {
  await logAttempt({ kind: 'strategy', skill: 'strategy', themes: [`st:${item.topic}`], score: r.score, ms: Math.round(r.ms), ref: item.id, review })
  if (!r.ok || review) await schedule('strategy', item.id, r.ok ? 4 : 1)
}
export default function Strategy() {
  useStudy('strategy')
  const [q, setQ] = useSearchParams()
  const { data, error } = useData<StrategyItem[]>('strategy.json')
  const as = useLive(() => db.attempts.where('kind').equals('strategy').toArray()) ?? []
  const t = STRATEGY.find((x) => x.id === q.get('topic'))
  if (t) return <Topic key={t.id} t={t} items={data?.filter((x) => x.topic === t.id) ?? []} loading={!data && !error} seen={new Map(as.map((a) => [a.ref, a.score]))} back={() => setQ({})} />
  return (
    <>
      <div className="head"><div><h1>{tr`Positional play`}</h1><p>{tr`Eighteen topics with positions from master games. Mark squares, judge structures and find the move that fits.`}</p></div></div>
      {error && <p className="feedback bad" role="alert">{tr`${error} The explanations and plan exercises still work.`}</p>}
      <div className="cols">{[STRATEGY.slice(0, 9), STRATEGY.slice(9)].map((part, i) => <ul className="list" key={i}>{part.map((x) => {
        const own = as.filter((a) => a.themes.includes(`st:${x.id}`)), avg = own.length ? own.reduce((n, a) => n + a.score, 0) / own.length : null
        return <li key={x.id}><button className="item" onClick={() => setQ({ topic: x.id })}><span>{x.name}<small>{x.idea}</small></span>{avg !== null && <span className="tag num">{Math.round(avg * 100)}%</span>}</button></li>
      })}</ul>)}</div>
    </>
  )
}
function Topic({ t, items, loading, seen, back }: { t: StrategyTopic; items: StrategyItem[]; loading: boolean; seen: Map<string, number>; back: () => void }) {
  const [mode, setMode] = useState<'read' | 'train' | 'plan' | 'threat'>('read'), [item, setItem] = useState<StrategyItem | null>(null), [done, setDone] = useState(false)
  const next = () => { const open = items.filter((x) => x.id !== item?.id), fresh = open.filter((x) => !seen.has(x.id)), weak = open.filter((x) => (seen.get(x.id) ?? 1) < 0.6), pool = fresh.length ? fresh : weak.length ? weak : open; setItem(pool[Math.floor(Math.random() * pool.length)] ?? items[0]); setDone(false); setMode('train') }
  return (
    <>
      <div className="head"><div><h1>{t.name}</h1><p>{t.idea}</p></div><button className="btn" onClick={mode === 'read' ? back : () => setMode('read')}>{mode === 'read' ? tr`All topics` : tr`Back to the explanation`}</button></div>
      {mode === 'read' && <div className="cols">
        <section className="stack"><h2>{tr`How to use it`}</h2><ol className="prose">{t.how.map((h) => <li key={h}>{h}</li>)}</ol><p><b>{tr`Common trap.`}</b> {t.trap}</p></section>
        <section className="panel stack"><h2>{tr`Ask yourself`}</h2><p className="task">{t.ask}</p>
          {loading && <p className="note">{tr`Loading positions.`}</p>}
          <div className="row">{items.length > 0 && <button className="btn main" onClick={next}>{tr`Train on ${items.length} positions`}</button>}{t.id === 'prophylaxis' && <button className="btn main" onClick={() => setMode('threat')}>{tr`Find the opponent’s idea`}</button>}<button className={`btn${items.length || t.id === 'prophylaxis' ? '' : ' main'}`} onClick={() => setMode('plan')}>{tr`Explain the plan`}</button></div>
          {!items.length && !loading && t.id !== 'prophylaxis' && <p className="note">{tr`This topic cannot be marked right or wrong by a program in a fair way. You write the plan, then compare it with the coach.`}</p>}</section>
      </div>}
      {mode === 'train' && item && <StrategyExercise key={item.id} item={item} onDone={(r) => { setDone(true); void saveStrategy(item, r) }}>{done && <div className="row"><button className="btn main" onClick={next}>{tr`Next position`}</button></div>}</StrategyExercise>}
      {mode === 'plan' && <PlanExercise topic={t} />}
      {mode === 'threat' && <ThreatExercise topic={t} />}
    </>
  )
}
/** Looks for a suitable position from master games and builds the coach's view of it. */
function useBrief(games: ModelGames | undefined, want: (b: Brief) => boolean) {
  const [s, set] = useState<{ brief: Brief; source: string } | null>(null), [err, setErr] = useState(''), run = useRef(0)
  const next = useCallback(async () => {
    if (!games) return
    const id = ++run.current; set(null); setErr('')
    try {
      for (let k = 0; k < 12; k++) { const p = masterPosition(games), brief = await buildBrief(getEngine('analysis'), p.fen, { depth: 13, movetime: 900, multipv: 3 }); if (id !== run.current) return; if (want(brief) || k === 11) { set({ brief, source: p.source }); return } }
    } catch (e) { if (id === run.current) setErr((e as Error).message) }
  }, [games]) // eslint-disable-line
  useEffect(() => { void next(); return () => { run.current++ } }, [next])
  return { s, err, next }
}
function PlanExercise({ topic }: { topic: StrategyTopic }) {
  const { data } = useData<ModelGames>('model-games.json')
  const { s, err, next } = useBrief(data, (b) => Math.abs(b.cpWhite) < 250 && b.plans[b.turn].length >= 2)
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [hit, setHit] = useState<string[]>([]), [saved, setSaved] = useState(false)
  const t0 = useRef(performance.now())
  useEffect(() => { setText(''); setOpen(false); setHit([]); setSaved(false); t0.current = performance.now() }, [s])
  const points = useMemo(() => (s ? [...s.brief.plans[s.brief.turn], ...s.brief.weak[s.brief.turn === 'w' ? 'b' : 'w'].slice(0, 2).map((w) => tr`Target: ${w}`)] : []), [s])
  if (err) return <p className="feedback bad" role="alert">{err}</p>
  if (!s) return <p className="note">{tr`Choosing a position from a master game.`}</p>
  const b = s.brief, save = async () => { await logAttempt({ kind: 'strategy', skill: 'strategy', themes: [`st:${topic.id}`], score: points.length ? hit.length / points.length : 0.5, ms: Math.round(performance.now() - t0.current), ref: `plan:${b.fen}`, meta: { self: 1 } }); await db.notes.add({ ts: Date.now(), kind: 'lesson', title: tr`Plan exercise: ${topic.name}`, body: tr`My plan: ${text}
Coach: ${points.join(' ')}`, fen: b.fen }); setSaved(true) }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={b.fen} orientation={b.turn} arrows={open && b.candidates[0] ? [{ uci: b.candidates[0].uci }] : []} /></div></div>
      <div className="right stack">
        <p className="task">{tr`${SIDE(b.turn)} to move. ${topic.ask}`}</p><p className="note">{tr`From ${s.source}.`}</p>
        <label className="field"><span>{tr`Your plan for the next five to ten moves`}</span><textarea value={text} disabled={open} onChange={(e) => setText(e.target.value)} placeholder={tr`Target, pieces to improve, pawn break, and what the opponent wants`} /></label>
        {!open ? <div className="row"><button className="btn main" disabled={text.trim().length < 15} onClick={() => setOpen(true)}>{tr`Compare with the coach`}</button><button className="btn" onClick={() => void next()}>{tr`Other position`}</button></div> : <>
          <div className="panel stack"><h2>{tr`The coach’s view`}</h2><p>{tr`${b.verdict}. Best line: ${lineToText(b.fen, b.candidates[0]?.pv ?? [], 8)}`}</p><p>{tr`Tick every point your plan already contained.`}</p>{points.map((p) => <label className="check" key={p}><input type="checkbox" disabled={saved} checked={hit.includes(p)} onChange={() => setHit(hit.includes(p) ? hit.filter((x) => x !== p) : [...hit, p])} />{p}</label>)}</div>
          <div className="row">{!saved ? <button className="btn main" onClick={save}>{tr`Save result`}</button> : <button className="btn main" onClick={() => void next()}>{tr`Next position`}</button>}</div><p className="note">{tr`You grade yourself here. The plan and your text are stored under Lessons.`}</p></>}
      </div>
    </div>
  )
}
function ThreatExercise({ topic }: { topic: StrategyTopic }) {
  const { data } = useData<ModelGames>('model-games.json')
  const { s, err, next } = useBrief(data, (b) => !!b.threat)
  const [fb, setFb] = useState<Feedback | null>(null), t0 = useRef(performance.now())
  useEffect(() => { setFb(null); t0.current = performance.now() }, [s])
  if (err) return <p className="feedback bad" role="alert">{err}</p>
  if (!s) return <p className="note">{tr`Looking for a position with a real idea to stop.`}</p>
  const b = s.brief, tf = passTurn(b.fen)
  const answer = async (u: string | null) => { const f = await judgeThreat(getEngine('analysis'), b, u, tf); setFb(f); await logAttempt({ kind: 'strategy', skill: 'strategy', themes: [`st:${topic.id}`], score: f.ok ? 1 : f.partial ? 0.5 : 0, ms: Math.round(performance.now() - t0.current), ref: `threat:${b.fen}` }) }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={tf ?? b.fen} orientation={b.turn} movable={fb || !tf ? null : b.turn === 'w' ? 'b' : 'w'} onMove={(m) => void answer(m.from + m.to + (m.promotion ?? ''))} arrows={(fb?.arrows ?? []).map((uci) => ({ uci, kind: 'threat' as const }))} /></div></div>
      <div className="right stack"><p className="task">{question('threat', b)}</p><p className="note">{tr`From ${s.source}.`}</p>
        {!fb ? <div className="row"><button className="btn" onClick={() => void answer(null)}>{tr`No serious threat`}</button></div> : <><FeedbackBox ok={fb.ok} partial={fb.partial} text={fb.text} />{b.candidates[0] && <p>{tr`A good answer: ${b.candidates[0].line}`}</p>}<div className="row"><button className="btn main" onClick={() => void next()}>{tr`Next position`}</button></div></>}</div>
    </div>
  )
}
