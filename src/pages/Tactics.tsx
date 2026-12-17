import { tr } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { db, dayOf } from '../db/db'
import { THEMES, daily, pick, pickTheme, themeLabel, toPuzzle, type Puzzle, type RawPuzzle } from '../training/puzzles'
import { themeStats } from '../training/skills'
import { ratePuzzle, schedule, useApp, useLive, useStudy } from '../state'
import { Choice, Meter, useData } from '../ui/parts'
import { Skeleton } from '../ui/Skeleton'
import { PuzzleBoard, type PuzzleResult } from '../ui/PuzzleBoard'
import { Rush } from '../ui/Rush'

type Mode = 'adaptive' | 'daily' | 'rush' | 'streak' | 'mistakes'
const MODES = [['adaptive', tr`Training`], ['daily', tr`Daily three`], ['rush', tr`Puzzle Rush`], ['streak', tr`Streak`], ['mistakes', tr`My misses`]] as const
const ABOUT: Record<Mode, string> = {
  adaptive: tr`Difficulty follows your puzzle rating. Themes you miss come up more often.`, daily: tr`The same three puzzles all day: one easier, one at your level, one harder.`, rush: tr`Solve as many puzzles as you can against the clock, or until three misses.`,
  streak: tr`Each puzzle is harder than the last. One miss ends the streak.`, mistakes: tr`Puzzles you missed, until you solve them. They also return on your review schedule.`,
}

export default function Tactics() {
  useStudy('tactics')
  const { data, error } = useData<RawPuzzle[]>('puzzles.json')
  const all = useMemo(() => data?.map(toPuzzle), [data])
  if (error) return <p className="feedback bad" role="alert">{tr`${error} Reload the page to try again.`}</p>
  if (!all) return <Skeleton shape="board" label={tr`Loading puzzles.`} />
  return <Trainer all={all} />
}

function Trainer({ all }: { all: Puzzle[] }) {
  const [q, setQ] = useSearchParams()
  const theme = q.get('theme') && THEMES[q.get('theme')!] ? q.get('theme')! : ''
  const opening = q.get('opening') ?? ''
  // the old "timed" mode is Puzzle Rush now; old links still land there
  const urlMode = q.get('mode') === 'timed' ? 'rush' : q.get('mode')
  const [mode, setMode] = useState<Mode>(MODES.some((m) => m[0] === urlMode) ? (urlMode as Mode) : 'adaptive'), [full, setFull] = useState(false)
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null), [result, setResult] = useState<PuzzleResult | null>(null), [delta, setDelta] = useState<number | null>(null)
  const [run, setRun] = useState({ n: 0, ok: 0, miss: 0, on: false, best: 0 }), [note, setNote] = useState('')
  const profile = useApp((s) => s.profile)
  const attempts = useLive(() => db.attempts.where('kind').equals('puzzle').toArray())
  const stats = useMemo(() => themeStats(attempts ?? []), [attempts])
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])
  const runRef = useRef(run); runRef.current = run

  const next = useCallback(async (m: Mode, th: string, level = 0) => {
    setResult(null); setDelta(null); setNote('')
    const as = await db.attempts.where('kind').equals('puzzle').toArray()
    const seen = new Set(as.slice(-1500).map((a) => a.ref)), r = useApp.getState().profile.puzzle.r
    let p: Puzzle | null = null
    if (m === 'adaptive') p = pick(all, { target: r - 40, theme: th || (opening ? undefined : pickTheme(themeStats(as))), opening: opening || undefined, seen })
    else if (m === 'daily') { const done = new Set(as.filter((a) => a.meta?.daily === dayOf()).map((a) => a.ref)); const key = `gml-daily-${dayOf()}`; let ids = JSON.parse(localStorage.getItem(key) ?? 'null') as string[] | null; if (!ids) { ids = daily(all, dayOf(), r).map((x) => x.id); for (const k of Object.keys(localStorage)) if (k.startsWith('gml-daily-')) localStorage.removeItem(k); localStorage.setItem(key, JSON.stringify(ids)) } p = ids.map((i) => byId.get(i)!).find((x) => x && !done.has(x.id)) ?? null; if (!p) setNote(tr`Today’s three are done. New ones arrive tomorrow.`) }
    else if (m === 'rush') return
    else if (m === 'streak') p = pick(all, { target: 700 + level * 70, theme: th || undefined, seen })
    else { const last = new Map(as.map((a) => [a.ref, a.score])); const miss = [...last].filter(([, s]) => s < 0.5).map(([i]) => i); p = byId.get(miss[Math.floor(Math.random() * miss.length)] ?? '') ?? null; if (!p) setNote(tr`No open misses. Solve some puzzles first, or enjoy the clean sheet.`) }
    setPuzzle(p)
  }, [all, byId, opening])

  useEffect(() => { if (mode === 'rush') return; setRun({ n: 0, ok: 0, miss: 0, on: mode === 'streak', best: +(localStorage.getItem(`gml-best-${mode}`) ?? 0) }); void next(mode, theme) }, [mode, theme, next])
  useEffect(() => { if (mode === 'streak' && !run.on && run.ok > run.best) localStorage.setItem(`gml-best-${mode}`, String(run.ok)) }, [run.on]) // eslint-disable-line

  const done = async (res: PuzzleResult) => {
    const p = puzzle!
    setResult(res)
    const before = profile.puzzle.r
    const rated = mode === 'adaptive' || mode === 'daily'
    const after = await ratePuzzle(p.rating, res.ok ? 1 : 0, { themes: p.themes, ms: Math.round(res.ms), ref: p.id, meta: { mode, rating: p.rating, ...(mode === 'daily' ? { daily: dayOf() } : {}) } }, rated)
    const card = await db.cards.get(`puzzle:${p.id}`)
    if (!res.ok || card) await schedule('puzzle', p.id, res.ok ? (res.ms < 20000 ? 5 : 4) : 1)
    if (rated) setDelta(Math.round(after.r - before))
    if (mode === 'streak') {
      const r = { ...runRef.current, n: runRef.current.n + 1, ok: runRef.current.ok + (res.ok ? 1 : 0), miss: runRef.current.miss + (res.ok ? 0 : 1) }
      if (!res.ok) r.on = false
      setRun(r)
    }
  }
  const running = mode === 'streak'
  const finished = running && !run.on && run.n > 0
  const restart = () => { setRun({ n: 0, ok: 0, miss: 0, on: true, best: +(localStorage.getItem(`gml-best-${mode}`) ?? 0) }); void next(mode, theme) }
  const groups = [...new Set(Object.values(THEMES).map((t) => t.group))]
  return (
    <>
      <div className="head"><div><h1>{tr`Tactics`}</h1><p>{opening && mode === 'adaptive' ? tr`Puzzles from games with the ${opening.replaceAll('_', ' ')}.` : ABOUT[mode]}</p></div><p className="num"><b>{Math.round(profile.puzzle.r)}</b>{' '}{tr`puzzle rating${profile.puzzle.rd > 110 ? tr` (still settling)` : ''}`}</p></div>
      <div className="row between modes" style={{ marginBottom: '1rem' }}>
        <Choice label={tr`Mode`} value={mode} onChange={(m) => { setMode(m); if (m === 'rush' || mode === 'rush') setQ(m === 'rush' ? { mode: 'rush' } : {}) }} options={MODES} />
        <div className="row"><select aria-label={tr`Theme`} value={theme} disabled={mode === 'daily' || mode === 'mistakes' || mode === 'rush'} onChange={(e) => setQ(e.target.value ? { theme: e.target.value } : {})} style={{ width: 'auto' }}><option value="">{tr`All themes`}</option>{groups.map((g) => <optgroup key={g} label={g}>{Object.entries(THEMES).filter(([, t]) => t.group === g).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</optgroup>)}</select>
          {!running && mode !== 'rush' && <label className="check"><input type="checkbox" checked={full} disabled={!!result} onChange={(e) => setFull(e.target.checked)} />{tr`Enter the full line`}</label>}</div>
      </div>
      {running && <p className="task num" role="status">{tr`${run.ok} solved. Best ${Math.max(run.best, run.ok)}.`}</p>}
      {mode === 'rush' ? <Rush all={all} onMistakes={() => setMode('mistakes')} /> : finished ? <div className="panel stack"><h2>{tr`Streak of ${run.ok}`}</h2><p>{run.ok > run.best ? tr`A new personal best.` : tr`Replay your misses before you start again. That is where the learning is.`}</p><div className="row"><button className="btn main" onClick={restart}>{tr`Start again`}</button><button className="btn" onClick={() => setMode('mistakes')}>{tr`Replay misses`}</button></div></div>
        : puzzle ? (
          <PuzzleBoard key={puzzle.id + mode + full} puzzle={puzzle} onResult={done} fullLine={full && !running}>
            {result && <div className="row"><button className="btn main" onClick={() => void next(mode, theme, run.ok)}>{tr`Next puzzle`}</button>{delta !== null && <span className={`num ${delta >= 0 ? 'good-t' : 'bad-t'}`}>{tr`${delta >= 0 ? `+${delta}` : `−${-delta}`} rating`}</span>}</div>}
            {theme && !result && <p className="note">{THEMES[theme].tip}</p>}
            <details open={!!result}><summary>{tr`Your themes`}</summary><ThemeTable stats={stats} /></details>
          </PuzzleBoard>
        ) : <p className="panel">{note || tr`Choosing a puzzle.`}</p>}
    </>
  )
}
function ThemeTable({ stats }: { stats: ReturnType<typeof themeStats> }) {
  const s = stats.filter((x) => THEMES[x.key]).sort((a, b) => a.value - b.value).slice(0, 10)
  if (!s.length) return <p className="note">{tr`Your weakest themes appear here after the first puzzles.`}</p>
  return <div className="stack"><p className="note">{tr`50 means as expected for your level. The weakest come first.`}</p>{s.map((x) => <Meter key={x.key} label={themeLabel(x.key)} value={x.value} text={tr`${Math.round(x.value * 100)}, ${x.n} tries`} tone={x.value < 0.42 ? 'bad' : x.value > 0.58 ? 'good' : undefined} />)}</div>
}
