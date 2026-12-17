import { tr } from '../i18n'
import { asset } from '../site'
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Game, lineToText, playLine, turnOf, type Node } from '../core/game'
import { GRADE_INFO, type BadgeKind } from '../engine/classify'
import { getEngine } from '../engine/engine'
import { forWhite, scoreText, toCp, verdict, winPct, type Analysis, type Score } from '../engine/uci'
import { fxLevel } from './fx'
import { budget, useApp } from '../state'
import type { Arrow } from './Board'

/** A Game held in React state. The object is the only copy of the truth; `bump` re-renders after a change. */
export function useGame(init: () => Game) {
  const [game, setGame] = useState(init)
  const [v, bump] = useReducer((x: number) => x + 1, 0)
  return { game, v, bump, reset: (g: Game) => { setGame(g); bump() } }
}

/** Live analysis of one position. A new position cancels the previous search. */
export function useAnalysis(fen: string | null, preset?: string) {
  const settings = useApp((s) => s.settings)
  const b = budget(settings, preset)
  const [a, setA] = useState<Analysis | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!fen) { setA(null); setBusy(false); return }
    let on = true, frame = 0, latest: Analysis | null = null // the lines are drawn ten times a second at most: faster cannot be read, and it costs frames
    const ctl = new AbortController()
    setA((p) => (p?.fen === fen ? p : null)); setError(null); setBusy(true)
    const t = setTimeout(() => {
      getEngine('analysis').analyse(fen, { ...b, replace: true, signal: ctl.signal, onUpdate: (x) => { latest = x; frame ||= window.setTimeout(() => { frame = 0; if (on) setA(latest) }, 100) } })
        .then((x) => { if (on && !x.aborted) { clearTimeout(frame); frame = -1; setA(x); setBusy(false) } })
        .catch((e) => { if (on) { setError((e as Error).message); setBusy(false) } })
    }, 80) // lets fast navigation pass without starting a search for every position
    return () => { on = false; clearTimeout(t); clearTimeout(frame); ctl.abort() }
  }, [fen, b.depth, b.movetime, b.multipv]) // eslint-disable-line
  return { analysis: a?.fen === fen ? a : null, error, busy }
}
export const useEngineInfo = (role: 'analysis' | 'play' | 'batch' = 'analysis') => { const e = getEngine(role); return useSyncExternalStore((cb) => e.subscribe(cb), () => e.info) }
export const whiteOf = (a: Analysis | null): Score | null => {
  const l = a?.lines[0]
  if (!a || !l) return null
  const t = turnOf(a.fen)
  return l.mate === 0 ? { mate: t === 'w' ? -1 : 1 } : forWhite(l, t)
}
export const arrowsOf = (a: Analysis | null, n = 3): Arrow[] => (a?.lines ?? []).slice(0, n).filter((l) => l.pv[0]).map((l, i) => ({ uci: l.pv[0], kind: i ? 'alt' as const : 'best' as const }))

export function EvalBar({ score, flip }: { score: Score | null; flip?: boolean }) {
  const p = score ? winPct(score) : 50
  // a swing of more than two pawns lights the bar once
  const prev = useRef(score), [swing, setSwing] = useState(0)
  useEffect(() => { const a = prev.current; prev.current = score; if (a && score && Math.abs(toCp(score) - toCp(a)) > 200 && fxLevel() !== 'off') setSwing((n) => n + 1) }, [score])
  return (
    <div className={`evalbar${flip ? ' flip' : ''}`} role="img" aria-label={score ? tr`Evaluation ${scoreText(score)}. ${verdict(score)}.` : tr`No evaluation yet`}>
      <div className="evalbar-white" style={{ transform: `scaleY(${p / 100})` }} />{swing > 0 && <div key={swing} className="evalbar-glow" />}
      <span className={p >= 50 ? 'on-white' : 'on-black'}>{score ? scoreText(score).replace(/^[+−-]/, '').replace(/(\.\d)\d$/, '$1') : ''}</span>
    </div>
  )
}

/** Engine lines. Clicking a move plays the line up to that move. */
export function EngineLines({ analysis, busy, error, onLine, max = 10 }: { analysis: Analysis | null; busy?: boolean; error?: string | null; onLine?: (ucis: string[]) => void; max?: number }) {
  if (error) return <p className="note bad" role="alert">{tr`${error} The next position starts it again.`}</p>
  if (!analysis) return <p className="note">{busy ? tr`The engine is starting.` : tr`No analysis.`}</p>
  const t = turnOf(analysis.fen)
  return (
    <ol className="lines">
      {analysis.lines.filter((l) => l.pv.length).map((l) => (
        <li key={l.multipv}>
          <span className="score">{scoreText(forWhite(l, t))}</span>
          <PvText fen={analysis.fen} pv={l.pv.slice(0, max)} onLine={onLine} />
        </li>
      ))}
    </ol>
  )
}
export function PvText({ fen, pv, onLine, onHover }: { fen: string; pv: string[]; onLine?: (ucis: string[]) => void; onHover?: (fen: string | null) => void }) {
  const ms = useMemo(() => playLine(fen, pv), [fen, pv])
  const [, turn, , , , full] = fen.split(' ')
  return (
    <span className="pv">
      {ms.map((m, i) => {
        const ply = i + (turn === 'b' ? 1 : 0), n = +full + Math.floor(ply / 2)
        const num = ply % 2 === 0 ? `${n}.` : i === 0 ? `${n}…` : ''
        return <button key={i} type="button" className="pvm" onMouseEnter={onHover && (() => onHover(m.after))} onMouseLeave={onHover && (() => onHover(null))} onClick={() => onLine?.(pv.slice(0, i + 1))}>{num && <i>{num}</i>}{m.san}</button>
      })}
    </span>
  )
}

/** Move list with variations. Keyboard: the page binds the arrow keys. */
export function MoveList({ game, onGo, grades }: { game: Game; v: number; onGo: (id: number) => void; grades?: Record<number, BadgeKind> }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current?.querySelector<HTMLElement>('[aria-current]'), box = ref.current; if (el && box) { const t = el.offsetTop - box.offsetTop; if (t < box.scrollTop + 8 || t > box.scrollTop + box.clientHeight - 40) box.scrollTop = t - box.clientHeight / 2 } })
  const [, turn, , , , full] = game.root.fen.split(' ')
  const off = (+full - 1) * 2 + (turn === 'b' ? 1 : 0)
  const btn = (n: Node, num: boolean) => {
    const abs = off + n.ply - 1, g = grades?.[n.ply]
    return (
      <button key={n.id} type="button" className={`mv${g ? ` g-${g}` : ''}`} aria-current={game.current === n ? 'true' : undefined} onClick={() => onGo(n.id)} title={g ? GRADE_INFO[g].label : undefined}>
        {(num || abs % 2 === 0) && <i>{Math.floor(abs / 2) + 1}{abs % 2 === 0 ? '.' : '…'}</i>}{n.san}{g && ['inaccuracy', 'mistake', 'blunder', 'brilliant', 'great'].includes(g) ? <b>{GRADE_INFO[g].mark}</b> : n.nag ? <b>{({ 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' } as Record<number, string>)[n.nag] ?? ''}</b> : null}
      </button>
    )
  }
  const walk = (from: Node, depth: number): ReactNode[] => {
    const out: ReactNode[] = []
    let need = true
    for (let p = from, c: Node | undefined = from.children[0]; c; p = c, c = c.children[0]) {
      out.push(btn(c, need)); need = false
      if (c.comment) { out.push(<span key={`c${c.id}`} className="comment">{c.comment}</span>); need = true }
      for (const alt of p.children.slice(1)) { out.push(<span key={`v${alt.id}`} className="variation">{btn(alt, true)}{depth < 6 ? walk(alt, depth + 1) : '…'}</span>); need = true }
    }
    return out
  }
  return <div className="moves" ref={ref} aria-label={tr`Moves`}>{game.root.children.length ? walk(game.root, 0) : <p className="note">{tr`No moves yet.`}</p>}</div>
}

export function NavButtons({ game, bump, onFlip }: { game: Game; bump: () => void; onFlip?: () => void }) {
  const b = (label: string, icon: string, f: () => void, off: boolean) => <button type="button" className="btn icon" aria-label={label} title={label} disabled={off} onClick={() => { f(); bump() }}>{icon}</button>
  return (
    <div className="row navs">
      {b(tr`First move`, '⏮', () => game.toStart(), !game.canUndo)}{b(tr`Back`, '◀', () => game.undo(), !game.canUndo)}{b(tr`Forward`, '▶', () => game.redo(), !game.canRedo)}{b(tr`Last move`, '⏭', () => game.toEnd(), !game.canRedo)}
      {onFlip && <button type="button" className="btn icon" aria-label={tr`Flip board`} title={tr`Flip board (F)`} onClick={onFlip}>⇅</button>}
    </div>
  )
}
/** Page-wide keys. Ignored while typing or while the board itself handles the arrows. */
export function useKeys(map: Record<string, () => void>) {
  const r = useRef(map); r.current = map
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || (t.closest?.('.board') && e.key.startsWith('Arrow'))) return; const h = r.current[e.key]; if (h) { e.preventDefault(); h() } }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
}
/** Typing a move is the quickest way to play without a pointer. */
export function MoveInput({ onSan, disabled }: { onSan: (san: string) => boolean; disabled?: boolean }) {
  const [t, setT] = useState(''), [bad, setBad] = useState(false)
  return (
    <form className="moveinput" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; if (onSan(t.trim())) { setT(''); setBad(false) } else setBad(true) }}>
      <input value={t} disabled={disabled} onChange={(e) => { setT(e.target.value); setBad(false) }} placeholder={tr`Type a move, e.g. Nf3`} aria-label={tr`Type a move in algebraic notation`} aria-invalid={bad} autoComplete="off" spellCheck={false} />
      {bad && <span className="note bad" role="alert">{tr`Not a legal move here.`}</span>}
    </form>
  )
}

export function Meter({ value, label, text, tone }: { value: number; label: string; text?: string; tone?: 'good' | 'bad' }) {
  return <div className="meter"><div className="meter-head"><span>{label}</span><span className="num">{text ?? `${Math.round(value * 100)}%`}</span></div><div className="meter-track" role="img" aria-label={`${label}: ${text ?? tr`${Math.round(value * 100)} percent`}`}><div className={tone} style={{ width: `${value > 0 ? Math.max(2, Math.min(100, value * 100)) : 0}%` }} /></div></div>
}
export const Choice = <T extends string | number>({ options, value, onChange, label }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) => (
  <div className="choice" role="radiogroup" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
)
export const FeedbackBox = ({ ok, partial, text }: { ok: boolean; partial?: boolean; text: string[] }) => <div className={`feedback ${ok ? 'good' : partial ? 'mid' : 'bad'}`} role="status"><b>{ok ? tr`Correct` : partial ? tr`Partly right` : tr`Not quite`}</b>{text.map((t, i) => <p key={i}>{t}</p>)}</div>
interface Native { isNativePlatform?: () => boolean; nativePromise: (plugin: string, method: string, o: object) => Promise<{ uri: string }> }
/** Text, or a picture (Blob). A picture goes to the share sheet where a finger is used and the phone can share files; otherwise it downloads. */
export function download(name: string, data: string | Blob, type = 'text/plain') {
  const n = (window as { Capacitor?: Native }).Capacitor
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  // The Android app has no download folder of its own: it hands the file to the share menu (Files, Drive, e-mail).
  if (n?.isNativePlatform?.()) {
    const body = typeof data === 'string' ? Promise.resolve({ data, encoding: 'utf8' }) : blobBase64(blob).then((d) => ({ data: d, encoding: undefined }))
    void body.then((b) => n.nativePromise('Filesystem', 'writeFile', { path: name, directory: 'CACHE', ...b })).then((f) => n.nativePromise('Share', 'share', { title: name, files: [f.uri] })).catch(() => undefined)
    return
  }
  const file = new File([blob], name, { type: blob.type || type })
  if (data instanceof Blob && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { void navigator.share({ files: [file], title: name }).catch((e: Error) => { if (e.name !== 'AbortError') save(name, blob) }); return } // closed by the user: nothing more; refused: an ordinary download
  save(name, blob)
}
const save = (name: string, blob: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
const blobBase64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b) })
export async function copy(text: string) { try { await navigator.clipboard.writeText(text); useApp.getState().say(tr`Copied.`) } catch { useApp.getState().say(tr`The browser blocked copying. Select the text and copy it by hand.`) } }
export const fmtTime = (s: number) => (s >= 3600 ? tr`${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? tr`${Math.floor(s / 60)} min` : `${Math.round(s)} s`)
export const lineText = lineToText

let jsonCache: Record<string, Promise<unknown>> = {}
export function useData<T>(file: string): { data?: T; error?: string } {
  const [s, set] = useState<{ data?: T; error?: string }>({})
  useEffect(() => {
    let on = true
    ;(jsonCache[file] ??= fetch(asset(`data/${file}`)).then((r) => { if (!r.ok) throw new Error(tr`Could not load ${file}.`); return r.json() })).then((data) => on && set({ data: data as T }), (e) => { delete jsonCache[file]; if (on) set({ error: (e as Error).message }) })
    return () => { on = false }
  }, [file])
  return s
}
