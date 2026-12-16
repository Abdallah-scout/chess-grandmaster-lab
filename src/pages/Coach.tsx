import { getLang, tr, trText } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Chess, type Color } from 'chess.js'
import { fenError, lineToText, other, turnOf } from '../core/game'
import { SIDE, passTurn } from '../coach/features'
import { LEVEL_NAMES, buildBrief, explain, type Brief, type Level } from '../coach/explain'
import { askModel, llmStatus, unverifiedMoves, type LlmStatus, type Turn } from '../coach/llm'
import { STEPS, hint, judgeCandidates, judgeReply, judgeThreat, judgeVerdict, question, type Feedback, type StepId, type Verdict } from '../coach/socratic'
import { db, logAttempt, SKILLS, type Skill } from '../db/db'
import { getEngine } from '../engine/engine'
import { masterPosition, tryMove, type ModelGames } from '../training/judge'
import { themeLabel } from '../training/puzzles'
import { skillStats, themeStats } from '../training/skills'
import { weakestThemes } from '../training/plan'
import { CATEGORY, type Category } from '../training/review'
import { budget, useApp, useLive, useStudy } from '../state'
import { Board, type Arrow, type Mark } from '../ui/Board'
import { Choice, FeedbackBox, MoveInput, PvText, useData } from '../ui/parts'

const TEST = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9'
export default function Coach() {
  useStudy('coach')
  const [q, setQ] = useSearchParams()
  const [mode, setMode] = useState<'think' | 'explain'>(q.get('mode') === 'explain' ? 'explain' : 'think')
  const fen = q.get('fen') && !fenError(q.get('fen')!) ? q.get('fen')! : TEST
  const { settings } = useApp()
  const { data: games } = useData<ModelGames>('model-games.json')
  const [s, set] = useState<{ fen: string; brief: Brief } | null>(null), [err, setErr] = useState(''), [text, setText] = useState(''), [bad, setBad] = useState(''), [n, setN] = useState(0)
  useEffect(() => {
    const c = new AbortController(); setErr('')
    const b = budget(settings, 'standard')
    buildBrief(getEngine('analysis'), fen, { ...b, movetime: Math.min(b.movetime, 4000), multipv: 4, signal: c.signal }).then((brief) => { if (!c.signal.aborted) set({ fen, brief }) }, (e) => { if (!c.signal.aborted) setErr((e as Error).message) })
    return () => c.abort()
  }, [fen, n]) // eslint-disable-line
  const open = (f: string) => { const e = fenError(f); if (e) return setBad(e); setBad(''); setText(''); setQ({ fen: f, mode }) }
  const mistake = async () => { const m = await db.mistakes.toArray(); if (!m.length) return setBad(tr`No mistakes stored yet. Review one of your games first.`); open(m[Math.floor(Math.random() * m.length)].fen) }
  const brief = s?.fen === fen ? s.brief : null
  return (
    <>
      <div className="head"><div><h1>{tr`Coach`}</h1><p>{tr`Moves and scores come from the engine and the rules of chess. The wording is built from what is really on the board.`}</p></div><Choice label={tr`Coaching mode`} value={mode} onChange={setMode} options={[['think', tr`Ask me questions`], ['explain', tr`Explain the position`]] as const} /></div>
      {err ? <div className="feedback bad" role="alert"><p>{err}</p><button className="btn" onClick={() => setN(n + 1)}>{tr`Try again`}</button></div>
        : !brief ? <div className="work"><div className="left"><div className="boardrow plain"><Board fen={fen} orientation={turnOf(fen)} /></div></div><p className="note" role="status">{tr`The coach is studying the position.`}</p></div>
          : !brief.candidates.length ? <p className="panel">{tr`The game is over in this position. Choose another one below.`}</p>
            : mode === 'think' ? <Socratic key={fen} b={brief} onExplain={() => setMode('explain')} onNext={() => games && open(masterPosition(games).fen)} /> : <Explain key={fen} b={brief} />}
      <details style={{ marginTop: '1.4rem' }} open={!!bad}><summary>{tr`Choose another position`}</summary><div className="row" style={{ marginTop: '.6rem' }}><button className="btn" disabled={!games} onClick={() => games && open(masterPosition(games).fen)}>{tr`From a master game`}</button><button className="btn" onClick={() => void mistake()}>{tr`From my mistakes`}</button><input aria-label="FEN" placeholder={tr`Paste a FEN`} value={text} onChange={(e) => setText(e.target.value)} style={{ maxWidth: '26rem' }} /><button className="btn" disabled={!text.trim()} onClick={() => open(text.trim())}>{tr`Open`}</button></div>{bad && <p className="note bad" role="alert">{bad}</p>}</details>
      <Memory />
    </>
  )
}

function Explain({ b }: { b: Brief }) {
  const { settings, setSettings } = useApp(), level = settings.coachLevel as Level
  const secs = useMemo(() => explain(b, level), [b, level]), [focus, setFocus] = useState<number | null>(null), [over, setOver] = useState<string | null>(null)
  const f = focus === null ? null : secs[focus], me: Color = b.turn
  const marks = Object.fromEntries((f?.squares ?? []).map((x) => [x, 'hint' as Mark]))
  const arrows: Arrow[] = over ? [] : f?.arrows?.length ? f.arrows.map((uci) => ({ uci, kind: f.kind === 'threat' ? 'threat' as const : 'best' as const })) : focus === null ? [{ uci: b.candidates[0].uci }] : []
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={over ?? b.fen} orientation={me} arrows={arrows} marks={over ? {} : marks} /></div><p>{tr`${SIDE(b.turn)} to move. ${b.verdict} (${b.score}, depth ${b.depth}).`}</p></div>
      <div className="right"><Choice label={tr`Depth of explanation`} value={level} onChange={(coachLevel) => void setSettings({ coachLevel })} options={([1, 2, 3, 4] as Level[]).map((l) => [l, LEVEL_NAMES[l]] as const)} />
        <div className="panel">{secs.map((x, i) => (
          <section className="coach-sec" key={x.title} onMouseEnter={() => setFocus(i)} onMouseLeave={() => { setFocus(null); setOver(null) }} onFocus={() => setFocus(i)} tabIndex={x.squares?.length || x.arrows?.length ? 0 : undefined}><h3>{x.title}</h3>{x.body.map((t) => <p key={t}>{t}</p>)}{x.lines?.map((l) => <p key={l.text}>{l.score && <b className="num">{l.score} </b>}<PvText fen={b.fen} pv={l.pv} onHover={setOver} /></p>)}</section>))}</div>
        <p className="note">{tr`Point at a section to see it on the board, and at a move to see the position after it.`}</p>
        <Ask b={b} level={level} /></div>
    </div>
  )
}

/** Optional language model. It gets the verified brief and its answer is checked for moves that do not exist. */
function Ask({ b, level }: { b: Brief; level: number }) {
  const { settings, profile } = useApp(), [st, setSt] = useState<LlmStatus | null>(null), [t, setT] = useState(''), [log, setLog] = useState<(Turn & { bad?: string[] })[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { if (settings.llm) void llmStatus().then(setSt) }, [settings.llm])
  if (!settings.llm) return <p className="note">{tr`You can connect a language model for free questions in`}{' '}<Link to="/settings">{tr`Settings`}</Link>{tr`. It is optional.`}</p>
  if (!st) return null
  if (!st.configured) return <p className="note">{tr`The language coach is switched on, but the server has no model configured. The README explains the setup.`}</p>
  const ask = async () => {
    const text = t.trim(); if (!text) return
    setBusy(true); setErr(''); setT(''); setLog((l) => [...l, { role: 'user', text }])
    try { const r = await askModel({ brief: b, level, question: text, language: getLang(), profile: { rating: profile.rating, experience: profile.experience }, history: log.slice(-6).map(({ role, text }) => ({ role, text })) }); setLog((l) => [...l, { role: 'assistant', text: r.text, bad: unverifiedMoves(b, r.text) }]) } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  return <div className="panel stack"><h2>{tr`Ask a question`}</h2>{log.map((x, i) => <div key={i} className={x.role === 'user' ? 'note' : ''}><p style={{ whiteSpace: 'pre-wrap' }}>{x.text}</p>{!!x.bad?.length && <p className="feedback mid">{tr`Not verified by the engine: ${x.bad.join(', ')}. Check these moves on the board before you trust them.`}</p>}</div>)}{err && <p className="feedback bad" role="alert">{err}</p>}<form className="row" onSubmit={(e) => { e.preventDefault(); void ask() }}><input aria-label={tr`Your question`} value={t} onChange={(e) => setT(e.target.value)} placeholder={tr`Why not trade queens?`} /><button className="btn main" disabled={busy || !t.trim()}>{busy ? tr`Thinking` : tr`Ask`}</button></form><p className="note">{tr`Uses ${st.model}. The position and your question are sent to that provider.`}</p></div>
}

function Socratic({ b, onExplain, onNext }: { b: Brief; onExplain: () => void; onNext: () => void }) {
  const [step, setStep] = useState<StepId>('threat'), [fb, setFb] = useState<Partial<Record<StepId, Feedback>>>({}), [cands, setCands] = useState<string[]>([]), [chosen, setChosen] = useState<string | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [tip, setTip] = useState(''), [saved, setSaved] = useState(false)
  const t0 = useRef(performance.now()), me = b.turn, eng = getEngine('analysis'), tf = passTurn(b.fen)
  const [extra, setExtra] = useState<{ scores: { uci: string; san: string; loss: number; score: string }[] } | null>(null)
  const after = chosen ? tryMove(b.fen, chosen)!.after : b.fen, got = fb[step], idx = STEPS.indexOf(step)
  const run = async (f: () => Promise<Feedback>) => { setBusy(true); setErr(''); try { const r = await f(); setFb((x) => ({ ...x, [step]: r })) } catch (e) { setErr((e as Error).message) } setBusy(false) }
  // "choose" is graded together with the candidates, from the same engine scores
  const choose = (u: string) => { setChosen(u); const s = extra?.scores.find((x) => x.uci === u), loss = s?.loss ?? 99; setFb((x) => ({ ...x, choose: { ok: loss < 3, partial: loss < 10, text: [loss < 3 ? tr`A strong choice.` : loss < 10 ? tr`Playable, but there was something better among the options.` : tr`This choice gives away a lot. Compare it with your other candidates.`] } })) }
  const next = async () => {
    const n = STEPS[idx + 1]; setTip('')
    if (n === 'reply' && chosen && fenOver(after)) return setStep('evaluate')
    setStep(n)
    if (n === 'reveal' && !saved) {
      setSaved(true)
      const v = (f?: Feedback) => (f ? (f.ok ? 1 : f.partial ? 0.5 : 0) : 0), all = (['threat', 'candidates', 'choose', 'reply', 'evaluate'] as StepId[]).filter((k) => fb[k])
      await logAttempt({ kind: 'socratic', skill: 'calculation', themes: [], score: all.reduce((a, k) => a + v(fb[k]), 0) / Math.max(1, all.length), ms: Math.round(performance.now() - t0.current), ref: b.fen, meta: Object.fromEntries(all.map((k) => [k, v(fb[k])])) })
    }
  }
  const board = step === 'threat' ? tf ?? b.fen : step === 'candidates' || step === 'choose' || step === 'reveal' ? b.fen : after
  const movable: Color | null = busy || got ? null : step === 'threat' ? (tf ? other(me) : null) : step === 'candidates' ? me : step === 'reply' ? other(me) : null
  const onMove = (u: string) => { if (step === 'threat') void run(() => judgeThreat(eng, b, u, tf)); else if (step === 'candidates') setCands((c) => (c.includes(u) || c.length >= 4 ? c : [...c, u])); else if (step === 'reply') void run(() => judgeReply(eng, after, u)) }
  const arrows: Arrow[] = step === 'candidates' || step === 'choose' ? cands.map((uci) => ({ uci, kind: uci === chosen ? 'best' : 'alt' })) : step === 'reveal' ? b.candidates.slice(0, 3).map((c, i) => ({ uci: c.uci, kind: i ? 'alt' : 'best' })) : (got?.arrows ?? []).map((uci) => ({ uci, kind: 'threat' }))
  const lm = chosen && (step === 'reply' || step === 'evaluate') ? { from: chosen.slice(0, 2), to: chosen.slice(2, 4) } : null
  const LABEL: Record<StepId, string> = { threat: tr`Threat`, candidates: tr`Candidates`, choose: tr`Decision`, reply: tr`Reply`, evaluate: tr`Evaluation`, reveal: tr`Answer` }
  return (
    <div className="work">
      <div className="left"><div className="boardrow plain"><Board fen={board} orientation={me} movable={movable} onMove={(m) => onMove(m.from + m.to + (m.promotion ?? ''))} arrows={arrows} lastMove={lm} /></div></div>
      <div className="right">
        <ol className="steps" aria-label={tr`Steps`}>{STEPS.map((x) => <li key={x} aria-current={x === step ? 'step' : undefined} className={fb[x] ? (fb[x]!.ok ? 'ok' : fb[x]!.partial ? '' : 'no') : ''}>{LABEL[x]}</li>)}</ol>
        <div className="stack">
          {step !== 'reveal' && <p className="task">{question(step, b, chosen ? tryMove(b.fen, chosen)!.san : undefined)}</p>}
          {step === 'threat' && !got && <div className="row"><button className="btn" disabled={busy} onClick={() => void run(() => judgeThreat(eng, b, null, tf))}>{tr`No serious threat`}</button></div>}
          {step === 'candidates' && !got && <><MoveInput onSan={(s) => { const m = sanMove(b.fen, s); if (m) onMove(m); return !!m }} /><div className="row">{cands.map((u) => <button key={u} className="btn" title={tr`Remove`} onClick={() => setCands(cands.filter((x) => x !== u))}>{tryMove(b.fen, u)!.san} ×</button>)}</div><div className="row"><button className="btn main" disabled={!cands.length || busy} onClick={() => void run(async () => { const r = await judgeCandidates(eng, b, cands); setExtra(r); return r })}>{cands.length < 3 ? tr`Check ${cands.length || ''} candidate${cands.length === 1 ? '' : 's'}` : tr`Check candidates`}</button><button className="btn" onClick={() => setTip(hint(b))}>{tr`Give me a hint`}</button></div></>}
          {step === 'choose' && !got && <div className="row">{cands.map((u) => <button key={u} className="btn" onClick={() => choose(u)}>{tryMove(b.fen, u)!.san}</button>)}</div>}
          {step === 'evaluate' && !got && <Choice label={tr`Evaluation`} value={'' as Verdict} onChange={(v) => { void run(async () => { const a = await eng.analyse(after, { depth: 15, movetime: 1500 }); const l = a.lines[0], s = l ? (l.mate !== undefined ? (l.mate > 0 ? 9999 : -9999) : l.cp ?? 0) : 0; return judgeVerdict(turnOf(after) === 'w' ? s : -s, v) }) }} options={[['white', tr`White is better`], ['equal', tr`About equal`], ['black', tr`Black is better`]] as const} />}
          {tip && !got && <p className="feedback mid">{tip}</p>}
          {busy && <p className="note" role="status">{tr`Checking your answer.`}</p>}
          {err && <p className="feedback bad" role="alert">{err}</p>}
          {got && step !== 'reveal' && <><FeedbackBox ok={got.ok} partial={got.partial} text={got.text} /><button className="btn main" style={{ justifySelf: 'start' }} onClick={() => void next()}>{step === 'evaluate' ? tr`See the full answer` : tr`Next question`}</button></>}
          {step === 'reveal' && <><h2>{tr`What the engine would consider`}</h2>{b.candidates.slice(0, 3).map((c) => <div key={c.uci}><p><b>{c.san}</b> <span className="num">{c.score}</span>. {c.why[0]}</p><p className="note">{lineToText(b.fen, c.pv, 8)}</p></div>)}{b.avoid.length > 0 && <p><b>{tr`Avoid.`}</b> {b.avoid.join(' ')}</p>}
            <div className="row"><button className="btn main" onClick={onNext}>{tr`Next position`}</button><button className="btn" onClick={onExplain}>{tr`Full explanation`}</button></div></>}
        </div>
      </div>
    </div>
  )
}
const fenOver = (fen: string) => new Chess(fen).isGameOver()
const sanMove = (fen: string, s: string) => { try { return new Chess(fen).move(s).lan } catch { return null } }

/** Everything the coach "remembers" is computed from stored results, with the counts shown. */
function Memory() {
  const as = useLive(() => db.attempts.toArray()), ms = useLive(() => db.mistakes.toArray()), profile = useApp((s) => s.profile)
  if (!as || !ms) return null
  const sk = skillStats(as), known = (Object.keys(SKILLS) as Skill[]).filter((k) => sk[k].n >= 5).sort((a, b) => sk[a].value - sk[b].value), weak = weakestThemes(themeStats(as).filter((t) => !t.key.includes(':'))).slice(0, 3)
  const cats = [...ms.reduce((m, x) => m.set(x.category, (m.get(x.category) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])
  return (
    <details style={{ marginTop: '1rem' }}><summary>{tr`What the coach knows about you`}</summary><div className="prose stack" style={{ marginTop: '.6rem' }}>
      <p>{tr`${profile.rating ? tr`You entered a rating of ${profile.rating} (${trText(profile.platform)}, ${trText(profile.timeControl).toLowerCase()}).` : tr`You have not entered a rating.`} ${as.length} training results and ${ms.length} mistakes from your games are stored on this computer.`}</p>
      {known.length > 0 && <p>{tr`Lowest against expectation: ${SKILLS[known[0]].toLowerCase()} (${Math.round(sk[known[0]].value * 100)} of 100 from ${sk[known[0]].n} results). Highest: ${SKILLS[known.at(-1)!].toLowerCase()} (${Math.round(sk[known.at(-1)!].value * 100)} from ${sk[known.at(-1)!].n}).`}</p>}
      {weak.length > 0 && <p>{tr`Tactical themes that need work:`}{' '}{weak.map((t) => tr`${themeLabel(t.key).toLowerCase()} (${t.n} tries)`).join(', ')}.</p>}
      {cats.length > 0 && <p>{tr`Most frequent errors in your games:`}{' '}{cats.slice(0, 3).map(([k, n]) => `${(CATEGORY[k as Category] ?? k).toLowerCase()} (${n})`).join(', ')}.</p>}
      {!known.length && !cats.length && <p>{tr`There is not enough data yet for any judgement about your play.`}</p>}
    </div></details>
  )
}
