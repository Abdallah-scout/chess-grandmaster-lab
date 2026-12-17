import { tr, isRtl, locale } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../db/db'
import { ratePuzzle, schedule } from '../state'
import { SITE } from '../site'
import { grant, useHold } from '../training/rewards'
import { accuracy, expire, miss, newRun, nextPuzzle, readBest, remainingMs, saveBest, solve, type Rush as Run, type Variant } from '../training/rush'
import { themeLabel, type Puzzle } from '../training/puzzles'
import { fxLevel } from './fx'
import { sfx } from './audio'
import { download, Choice } from './parts'
import { PuzzleBoard, resetCombo, type PuzzleResult } from './PuzzleBoard'
import { renderRushCard } from './rushCard'

type Phase = 'start' | 'count' | 'run' | 'end'
const LENGTH = (v: Variant) => (v === '3' ? tr`3 minutes` : v === '5' ? tr`5 minutes` : tr`3 strikes, no clock`)
const fmt = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const hostText = SITE.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** Puzzle Rush: start screen, a short countdown, the run, and the end screen with the picture. Closing the page mid-run ends it without a score. */
export function Rush({ all, onMistakes }: { all: Puzzle[]; onMistakes: () => void }) {
  const [phase, setPhase] = useState<Phase>('start'), [variant, setVariant] = useState<Variant>('3')
  const [count, setCount] = useState(3), [run, setRun] = useState<Run | null>(null), [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [now, setNow] = useState(0), [best, setBest] = useState<{ prev: number; isNew: boolean } | null>(null), [bests, setBests] = useState(0)
  const [shown, setShown] = useState(0) // a new board only for a new puzzle: after a miss the same board shows the right move
  useHold(phase === 'count' || phase === 'run') // no achievement card or level-up over the board
  const runRef = useRef<Run | null>(null), puzzleRef = useRef<Puzzle | null>(null), ended = useRef(false), seen = useRef(new Set<string>()), starting = useRef(false), beat = useRef(-1)
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])

  useEffect(() => { setBests(readBest(variant, localStorage)) }, [variant, phase])

  const loadNext = (r: Run) => {
    if (ended.current || runRef.current !== r) return
    const p = nextPuzzle(all, r, seen.current)
    puzzleRef.current = p; setPuzzle(p); setShown((n) => n + 1)
  }
  /** The history is read before the clock starts, so no puzzle waits for the database. */
  const go = async () => {
    if (starting.current) return
    starting.current = true
    try { seen.current = new Set((await db.attempts.orderBy('ts').reverse().filter((a) => a.kind === 'puzzle').limit(1500).toArray()).map((a) => a.ref)) } catch (e) { console.error(e) } finally { starting.current = false }
    ended.current = false; beat.current = -1; resetCombo()
    const t = Date.now(), r = newRun(variant, t)
    runRef.current = r; setRun(r); setNow(t); setPhase('run'); loadNext(r)
  }
  const begin = () => (fxLevel() === 'off' ? void go() : (setCount(3), setPhase('count')))
  // the countdown: 3, 2, 1 in about 1.9 seconds, then the clock starts
  useEffect(() => {
    if (phase !== 'count') return
    if (count === 0) { void go(); return }
    const t = setTimeout(() => setCount((c) => c - 1), 630)
    return () => clearTimeout(t)
  }, [phase, count]) // eslint-disable-line react-hooks/exhaustive-deps

  const endRun = (r: Run) => {
    if (ended.current) return
    ended.current = true; runRef.current = r; setRun(r); puzzleRef.current = null; setPuzzle(null)
    const prev = readBest(r.variant, localStorage), isNew = saveBest(r.variant, r.solved, localStorage)
    setBest({ prev, isNew }); setBests(Math.max(prev, r.solved))
    if (r.solved >= 10) void grant('rush-10')
    if (r.solved >= 20) void grant('rush-20')
    if (r.solved >= 30) void grant('rush-30')
    if (r.bestCombo >= 10) void grant('rush-combo-10')
    setPhase('end')
  }
  // the clock: checked five times a second; warning sounds as in the game clock
  useEffect(() => {
    if (phase !== 'run') return
    const t = setInterval(() => {
      const n = Date.now(), r = runRef.current
      if (!r || r.over || ended.current) return
      setNow(n)
      const left = remainingMs(r, n)
      if (left === null) return
      if (left <= 0) return endRun(expire(r, n))
      if (left < 10_000) { const urgent = left < 5000, b = Math.floor(left / (urgent ? 500 : 1000)); if (b !== beat.current) { beat.current = b; sfx('lowTime', { urgent }) } }
    }, 200)
    return () => clearInterval(t)
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const log = (r: Run, p: Puzzle, res: PuzzleResult) => {
    void (async () => {
      await ratePuzzle(p.rating, res.ok ? 1 : 0, { themes: p.themes, ms: Math.round(res.ms), ref: p.id, meta: { mode: 'rush', variant: r.variant, rating: p.rating } }, false)
      if (!res.ok || (await db.cards.get(`puzzle:${p.id}`))) await schedule('puzzle', p.id, res.ok ? (res.ms < 20000 ? 5 : 4) : 1)
    })()
  }
  const onResult = (res: PuzzleResult) => {
    const r0 = runRef.current, p = puzzleRef.current
    if (!r0 || !p || r0.over || ended.current) return
    const t = Date.now(), r1 = res.ok ? solve(r0, p, t) : miss(r0, p, t)
    runRef.current = r1; setRun(r1); setNow(t)
    if (r1.over && r1.solved === r0.solved && r1.missed === r0.missed) return endRun(r1) // the time was up before this answer
    log(r1, p, res)
    if (r1.over) return setTimeout(() => { if (runRef.current === r1) endRun(r1) }, res.ok ? 0 : 700)
    // after a solve the next puzzle comes at once; after a miss the right move is shown for a moment first
    if (res.ok) loadNext(r1); else setTimeout(() => loadNext(r1), 700)
  }

  const saveCard = async () => {
    const r = runRef.current ?? run
    if (!r) return
    const blob = await renderRushCard({ score: r.solved, variant: LENGTH(r.variant), title: tr`Puzzle Rush`, solved: tr`puzzles solved`, app: tr`Grandmaster Lab`, site: hostText, locale: locale(), rtl: isRtl() })
    download(`puzzle-rush-${r.variant}-${r.solved}.png`, blob, 'image/png')
  }

  if (phase === 'start') return (
    <div className="panel stack rush-start">
      <h2>{tr`Puzzle Rush`}</h2>
      <p>{tr`Solve puzzles as they come, one after another. The harder ones come as you go. Three misses end the run.`}</p>
      <Choice label={tr`Length`} value={variant} onChange={setVariant} options={[['3', tr`3 minutes`], ['5', tr`5 minutes`], ['strikes', tr`3 strikes, no clock`]] as const} />
      <p className="num">{tr`Your best for this length: ${bests}.`}</p>
      <div className="row"><button className="btn main" onClick={begin}>{tr`Start`}</button></div>
      <p className="note">{tr`The clock starts when you press Start, not before.`}</p>
    </div>
  )
  if (phase === 'count') return (
    <div className="panel stack rush-count">
      <p className="rush-big num" role="status" aria-live="assertive">{tr`Starting in ${count}`}</p>
      <div className="row"><button className="btn" onClick={() => void go()}>{tr`Skip`}</button></div>
    </div>
  )
  if (phase === 'end' && run) {
    const reason = run.over === 'time' ? tr`Time is up.` : tr`Three misses ended the run.`
    const byRating = run.misses.map((id) => byId.get(id)).filter(Boolean) as Puzzle[]
    return (
      <div className="panel stack rush-end">
        <p className="rush-score num" role="status" aria-label={tr`${run.solved} solved`}>{run.solved}</p>
        <p className="task">{tr`Puzzles solved in ${LENGTH(run.variant)}. ${reason}`}</p>
        <p>{best?.isNew ? tr`A new personal best.` : tr`Your best for this length is ${Math.max(best?.prev ?? 0, run.solved)}.`}</p>
        <dl className="stats">
          <div><dt>{tr`Accuracy`}</dt><dd className="num">{accuracy(run)}%</dd></div>
          <div><dt>{tr`Best combo`}</dt><dd className="num">{run.bestCombo}</dd></div>
          <div><dt>{tr`Hardest solved`}</dt><dd className="num">{run.hardest ? run.hardest : '–'}</dd></div>
        </dl>
        {byRating.length > 0 && <div className="stack"><h3>{tr`Missed puzzles`}</h3><ul className="plain-list">{byRating.map((p) => <li key={p.id}><span className="num">{tr`Puzzle rating ${p.rating}`}</span>{p.themes[0] ? <span className="note">{' '}{themeLabel(p.themes[0])}</span> : null}</li>)}</ul><div className="row"><button className="btn" onClick={onMistakes}>{tr`Replay misses`}</button></div></div>}
        <div className="row"><button className="btn main" onClick={begin}>{tr`Again`}</button><button className="btn" onClick={() => setPhase('start')}>{tr`Change mode`}</button><button className="btn" onClick={() => void saveCard()}>{tr`Save as picture`}</button></div>
      </div>
    )
  }
  // the run
  if (!run) return <p className="panel">{tr`Choosing a puzzle.`}</p>
  const left = remainingMs(run, now || run.startedAt)
  const low = left !== null && left < 20_000, urgent = left !== null && left < 10_000
  return (
    <div className="stack rush-run">
      <div className="row between">
        {left !== null ? <span className={`clock${low ? ' warn' : ''}${urgent ? ' low urgent' : ''}`} role="timer" aria-label={tr`Time left`}>{fmt(left)}</span> : <span className="note">{tr`No clock`}</span>}
        <span className="rush-score num" aria-label={tr`${run.solved} solved`}>{run.solved}</span>
        <button className="btn" onClick={() => { ended.current = true; setPhase('start') }}>{tr`End run`}</button>
        <span className="strikes num">{[0, 1, 2].map((i) => <span key={i} className={i < run.missed ? "strike on" : "strike"} aria-hidden="true">{i < run.missed ? "✕" : "○"}</span>)}<span className="note">{" "}{tr`${run.missed} of 3 misses`}</span></span>
      </div>
      <div className="combo"><span className="note num">{tr`Combo ${run.combo}`}</span><div className="combo-track" aria-hidden="true"><span style={{ transform: `scaleX(${Math.min(run.combo, 10) / 10})` }} /></div></div>
      {puzzle ? <PuzzleBoard key={shown} puzzle={puzzle} onResult={onResult} strict /> : <p className="panel">{tr`Choosing a puzzle.`}</p>}
    </div>
  )
}
