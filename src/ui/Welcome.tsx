import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../state'
import { asset } from '../site'
import { sfx } from './audio'
import { Board } from './Board'
import { LanguagePicker } from './Language'
import { fxLevel } from './fx'

const INTERACTIVE = ['BUTTON', 'A', 'SELECT', 'INPUT', 'TEXTAREA', 'OPTION']
const LAST = 3
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** The first-visit welcome: the logo, then the pieces slide into the starting position rank by rank, one line per step. Lazy-loaded; skippable at any time. */
export default function Welcome({ onDone }: { onDone: () => void }) {
  const sound = useApp((s) => s.settings.sound), setSettings = useApp((s) => s.setSettings)
  const still = fxLevel() === 'off', box = useRef<HTMLDialogElement>(null), skip = useRef<HTMLButtonElement>(null), start = useRef<HTMLButtonElement>(null)
  const [stage, setStage] = useState(still ? LAST + 1 : 0)
  const done = stage > LAST

  // a real modal dialog: the page behind cannot be reached, and Escape works everywhere
  useEffect(() => { const d = box.current; if (d && !d.open) { d.showModal(); skip.current?.focus() } }, [])
  // Start takes the focus only from Skip, so an open language list stays open
  useEffect(() => { if (done && [skip.current, document.body, box.current].includes(document.activeElement as never)) start.current?.focus() }, [done])
  useEffect(() => {
    if (still || done) return
    const t = setTimeout(() => setStage((s) => s + 1), stage === 0 ? 1100 : 1500)
    // the pieces click into place one after another; browsers allow this only after a first click or key on the page
    const ticks = stage === 1 || stage === 2 ? Array.from({ length: 8 }, (_, i) => setTimeout(() => sfx('move', { square: `${'abcdefgh'[i]}1` }), 260 + i * 70)) : []
    return () => { clearTimeout(t); ticks.forEach(clearTimeout) }
  }, [stage, still, done])
  // Enter outside a control (the language list keeps its own Enter)
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !INTERACTIVE.includes((e.target as HTMLElement).tagName)) onDone() }

  const lines = [
    tr`Free to use. No account, no sign-up.`,
    tr`Works offline once the page has loaded.`,
    tr`Train a little every day.`,
    tr`Everything stays on this device.`,
  ]
  return (
    <dialog ref={box} className="welcome" aria-labelledby="welcome-title" data-stage={stage} onCancel={(e) => { e.preventDefault(); onDone() }} onKeyDown={enter}>
      <div className="welcome-top">
        <LanguagePicker />
        <button type="button" className="btn" aria-pressed={sound} onClick={() => { const on = !sound; void setSettings({ sound: on }); if (on) sfx('uiTap') }}>{sound ? tr`Sound on` : tr`Sound off`}</button>
        <button type="button" className="btn" ref={skip} onClick={onDone}>{tr`Skip`}</button>
      </div>
      <div className="welcome-body stack">
        <img className="welcome-logo" src={asset('favicon.svg')} alt="" />
        <h1 id="welcome-title">{tr`Welcome to Grandmaster Lab`}</h1>
        <div className="welcome-board"><Board fen={START} orientation="w" movable={null} quiet label={tr`Starting position`} /></div>
        <ul className="welcome-lines plain-list" aria-live="polite">{lines.slice(0, Math.min(stage, LAST) + 1).map((l, i) => <li key={i}>{l}</li>)}</ul>
        {done && <button type="button" className="btn main" ref={start} onClick={onDone}>{tr`Start`}</button>}
      </div>
    </dialog>
  )
}
