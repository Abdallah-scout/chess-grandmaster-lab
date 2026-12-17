import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { START_FEN } from '../core/game'
import { asset, WEB } from '../site'
import { LanguagePicker } from '../ui/Language'
import { install, useInstall } from '../install'
import { llmStatus, type LlmStatus } from '../coach/llm'
import { CLEARABLE, TABLES, checkIntegrity, clearTables, exportAll, importAll, repair, type Issue } from '../db/backup'
import { dayOf } from '../db/db'
import { forgetLevels, quietNext } from '../training/rewards'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../engine/classify'
import { PRESETS, resources } from '../engine/engine'
import { askPermission, reminderState } from '../reminder'
import { useApp } from '../state'
import { Board } from '../ui/Board'
import { Choice, download, useEngineInfo } from '../ui/parts'
import { PACKS, demo, sfx, type Pack } from '../ui/audio'
import { reducedMotion, useFx } from '../ui/fx'

const THEMES = [['gold', tr`Gold`], ['boxwood', tr`Boxwood`], ['walnut', tr`Walnut`], ['felt', tr`Felt`], ['slate', tr`Slate`], ['ivory', tr`Ivory`], ['marble', tr`Marble & Gold`]] as [string, string][]
const SETS = [['chessnut', tr`Chessnut`], ['fantasy', tr`Fantasy`], ['celtic', tr`Celtic`], ['spatial', tr`Spatial`]] as [string, string][]
const PACK_NAMES: Record<Pack, string> = { walnut: tr`Walnut`, crystal: tr`Crystal`, arcade: tr`Arcade`, minimal: tr`Minimal` }
export default function Settings() {
  const { settings: s, setSettings: set, say } = useApp(), info = useEngineInfo(), r = useRef(resources()).current
  useFx()
  const reduced = reducedMotion()
  const tick = (k: 'sound' | 'music' | 'coordinates' | 'animation' | 'showLegal' | 'online' | 'llm', t: string) => <label className="check"><input type="checkbox" checked={s[k]} onChange={(e) => { void set({ [k]: e.target.checked }); if (k === 'sound' && e.target.checked) sfx('move') }} />{t}</label>
  const slider = (k: 'volume' | 'sfxVolume' | 'uiVolume' | 'musicVolume', t: string) => <label className="field"><span>{t}</span><input type="range" min={0} max={1} step={0.05} value={s[k]} aria-valuetext={`${Math.round(s[k] * 100)}%`} onChange={(e) => void set({ [k]: +e.target.value })} onPointerUp={() => sfx(k === 'uiVolume' ? 'notify' : 'move')} /></label>
  const num = (label: string, v: number, min: number, max: number, f: (n: number) => void) => <NumField label={label} value={v} min={min} max={max} onSave={f} />
  const th = (k: keyof Thresholds, v: number) => {
    const t = { ...s.thresholds, [k]: v }
    if (!(t.excellent < t.good && t.good < t.inaccuracy && t.inaccuracy < t.mistake)) return say(tr`Each limit must be larger than the one before it.`)
    void set({ thresholds: t })
  }
  return (
    <>
      <div className="head"><div><h1>{tr`Settings`}</h1><p>{tr`Changes are saved at once.`}{' '}<Link to="/assessment">{tr`Your rating, goals and daily time`}</Link>{' '}{tr`are on the assessment page.`}{' '}<a href={asset('licenses.txt')} target="_blank" rel="noreferrer">{tr`Licenses`}</a></p></div></div>
      <div className="cols wide">
        <section className="panel stack"><h2>{tr`Board`}</h2><div style={{ maxWidth: '15rem' }}><Board fen={START_FEN} label={tr`Preview`} /></div><p className="note">{tr`Colours`}</p><Choice label={tr`Board colours`} value={s.boardTheme} onChange={(boardTheme) => void set({ boardTheme })} options={THEMES} /><p className="note">{tr`Pieces`}</p><Choice label={tr`Pieces`} value={s.pieceSet} onChange={(pieceSet) => void set({ pieceSet })} options={SETS} />{tick('coordinates', tr`Show coordinates`)}{tick('showLegal', tr`Show legal moves`)}<Choice label={tr`Effects`} value={s.effects} onChange={(effects) => void set({ effects })} options={[['off', tr`Off`], ['subtle', tr`Subtle`], ['full', tr`Full`]]} />{reduced ? <p className="note">{tr`Your device asks for less motion, so effects are off.`}</p> : <p className="note">{tr`Page changes, button presses, toasts and board effects.`}</p>}{tick('animation', tr`Animate moves`)}</section>
        <section className="panel stack"><h2>{tr`Sound`}</h2>{tick('sound', tr`Play sounds`)}
          {s.sound && <>
            <div className="row"><Choice label={tr`Sound pack`} value={s.soundPack} onChange={(soundPack) => { void set({ soundPack }); demo(soundPack) }} options={PACKS.map((p) => [p, PACK_NAMES[p]] as const)} /><button className="btn" onClick={() => demo(s.soundPack)}>{tr`Listen`}</button></div>
            {slider('volume', tr`Volume`)}{slider('sfxVolume', tr`Board and results`)}{slider('uiVolume', tr`Buttons and messages`)}
            {tick('music', tr`Calm background music`)}{s.music && slider('musicVolume', tr`Music`)}</>}
          <p className="note">{tr`All sounds are made by the app itself. Pieces sound from the side of the board where they land.`}</p></section>
        <section className="panel stack"><h2>{tr`Engine`}</h2><p className="note">{tr`${info.name}, ${info.threads} thread${info.threads > 1 ? 's' : ''}, ${info.hash} MB. ${r.multi ? tr`${r.cores} logical cores found; at most ${Math.max(1, r.cores - 2)} should be used so the interface stays smooth.` : tr`This browser session allows one thread only.`}`}</p>
          <Choice label={tr`Default budget`} value={s.preset} onChange={(preset) => void set({ preset })} options={[...Object.entries(PRESETS).map(([k, p]) => [k, p.label] as [string, string]), ['custom', tr`Custom`]]} />
          {s.preset === 'custom' && <div className="row">{num(tr`Depth`, s.customDepth, 1, 60, (customDepth) => void set({ customDepth }))}{num(tr`Seconds`, s.customTime, 1, 600, (customTime) => void set({ customTime }))}{num(tr`Lines`, s.customLines, 1, 8, (customLines) => void set({ customLines }))}</div>}
          <div className="row">{num(tr`Threads (0 is automatic)`, s.threads, 0, Math.max(1, r.cores), (threads) => void set({ threads }))}{num(tr`Memory in MB (0 is automatic)`, s.hash, 0, 512, (hash) => void set({ hash }))}</div>
          <h3>{tr`When is a move a mistake?`}</h3><p className="note">{tr`Limits are points of expected result out of 100. A loss from 60 to 45 is 15 points. This is fairer than pawns, because a pawn matters less when the game is already decided.`}</p>
          <div className="row">{num(tr`Excellent up to`, s.thresholds.excellent, 0, 99, (v) => th('excellent', v))}{num(tr`Good up to`, s.thresholds.good, 1, 99, (v) => th('good', v))}{num(tr`Inaccuracy up to`, s.thresholds.inaccuracy, 2, 99, (v) => th('inaccuracy', v))}{num(tr`Mistake up to`, s.thresholds.mistake, 3, 100, (v) => th('mistake', v))}</div><button className="btn" style={{ justifySelf: 'start' }} onClick={() => void set({ thresholds: DEFAULT_THRESHOLDS })}>{tr`Use the standard limits`}</button></section>
        <section className="panel stack"><h2>{WEB ? tr`Online` : tr`Online and language coach`}</h2>{tick('online', tr`Use Lichess and Chess.com for the explorer, tablebase and game import`)}<p className="note">{tr`Only the position on the board or the account name you type is sent, and only when you open those features. Everything else works offline.`}</p>{!WEB && <>{tick('llm', tr`Use a language model for free questions to the coach`)}{s.llm && <Llm />}</>}</section>
        <section className="panel stack"><h2>{tr`Language`}</h2><LanguagePicker /><p className="note">{tr`The page reloads. Plans and lessons saved earlier stay in the language they were written in.`}</p></section>
        <Install />
        <Reminder />
        <Data />
      </div>
    </>
  )
}
/** Saves when you leave the field, so a half-typed number never reaches the engine. */
function NumField({ label, value, min, max, onSave }: { label: string; value: number; min: number; max: number; onSave: (n: number) => void }) {
  const [t, setT] = useState(String(value))
  useEffect(() => setT(String(value)), [value])
  const save = () => { const n = Math.max(min, Math.min(max, Math.round(+t) || min)); setT(String(value)); if (n !== value) onSave(n) }
  return <label className="field"><span>{label}</span><input type="number" min={min} max={max} value={t} onChange={(e) => setT(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && save()} style={{ width: '7rem' }} /></label>
}
function Llm() {
  const [st, setSt] = useState<LlmStatus | null>(null)
  useEffect(() => { void llmStatus().then(setSt) }, [])
  return <p className={st?.configured ? 'feedback good' : 'feedback mid'}>{!st ? tr`Checking the local server.` : st.configured ? tr`Connected: ${st.provider}, ${st.model}. The key stays in the server’s .env file and never reaches this page.` : tr`No model is configured. Copy .env.example to .env, fill in one provider, and restart the app. The README has the steps.`}</p>
}
function Install() {
  const { offer, installed } = useInstall()
  return <section className="panel stack"><h2>{tr`Install the app`}</h2><p>{installed ? tr`The app is installed on this device. It also opens without internet.` : tr`For Windows, Linux, Mac, Android, iPhone and iPad.`}</p><div className="row">{offer && !installed && <button className="btn main" onClick={() => void install()}>{tr`Install on this device`}</button>}<Link className="btn" to="/install">{tr`Get the app`}</Link></div></section>
}
function Reminder() {
  const { settings: s, setSettings, say } = useApp(), [state, setState] = useState(reminderState())
  const on = async (time: string) => { if (time && state !== 'granted') { const p = await askPermission(); setState(p); if (p !== 'granted') return say(tr`The browser did not allow notifications.`) } await setSettings({ reminder: time }) }
  return <section className="panel stack"><h2>{tr`Training reminder`}</h2>{state === 'unsupported' ? <p>{tr`This browser has no notifications.`}</p> : <><label className="field"><span>{tr`Remind me at`}</span><input type="time" value={s.reminder} onChange={(e) => void on(e.target.value)} style={{ width: '9rem' }} /></label>{s.reminder && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => void setSettings({ reminder: '' })}>{tr`Switch off`}</button>}{state === 'denied' && <p className="feedback mid">{tr`Notifications are blocked for this page. Allow them in the browser’s site settings.`}</p>}<p className="note">{tr`The reminder appears once a day while the app is open in a tab or window, and only if you have not trained yet. Without a server, a closed app cannot remind you.`}</p></>}</section>
}
function Data() {
  const { say, load } = useApp(), file = useRef<HTMLInputElement>(null), [err, setErr] = useState(''), [pending, setPending] = useState<string | null>(null), [ticked, setTicked] = useState<string[]>([]), [ask, setAsk] = useState<'some' | 'all' | null>(null), [word, setWord] = useState(''), [check, setCheck] = useState<{ checked: number; issues: Issue[] } | null>(null)
  const save = async () => { download(`grandmaster-lab-${dayOf()}.json`, JSON.stringify(await exportAll()), 'application/json'); say(tr`Backup saved to your downloads.`) }
  const restore = async () => { try { quietNext(); const n = await importAll(pending!); await load(); say(tr`Restored ${Object.values(n).reduce((a, b) => a + b, 0)} records.`); setErr('') } catch (e) { quietNext(false); setErr((e as Error).message) } setPending(null) }
  const wipe = async () => { if (ask === 'all') { await clearTables(TABLES); for (const k of Object.keys(localStorage)) if (k.startsWith('gml-')) localStorage.removeItem(k); location.href = import.meta.env.BASE_URL; return } if (ticked.includes('training')) forgetLevels(); for (const k of ticked) await clearTables(CLEARABLE[k].tables); setTicked([]); setAsk(null); say(tr`Deleted.`) }
  return (
    <section className="panel stack"><h2>{tr`Your data`}</h2><p>{tr`Everything is stored in this browser on this computer. Clearing the browser’s site data deletes it, so save a backup now and then.`}</p>
      <div className="row"><button className="btn main" onClick={() => void save()}>{tr`Save backup`}</button><button className="btn" onClick={() => file.current?.click()}>{tr`Restore backup`}</button><input ref={file} type="file" accept=".json,application/json" aria-label={tr`Backup file`} hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setErr(''); setPending(await f.text()) } e.target.value = '' }} /><button className="btn" onClick={async () => setCheck(await checkIntegrity())}>{tr`Check the data`}</button></div>
      {pending && <div className="feedback mid"><p>{tr`Restoring replaces everything stored now.`}</p><div className="row"><button className="btn danger" onClick={() => void restore()}>{tr`Replace my data`}</button><button className="btn" onClick={() => setPending(null)}>{tr`Cancel`}</button></div></div>}
      {err && <p className="feedback bad" role="alert">{err}</p>}
      {check && <div className={`feedback ${check.issues.length ? 'mid' : 'good'}`} role="status"><p>{tr`${check.checked} records checked. ${check.issues.length ? tr`${check.issues.length} with problems:` : tr`All are fine.`}`}</p>{check.issues.length > 0 && <><ul>{check.issues.slice(0, 8).map((i, k) => <li key={k}>{i.table}, {String(i.id)}: {i.problem}</li>)}</ul><button className="btn danger" onClick={async () => { await repair(check.issues); setCheck(await checkIntegrity()) }}>{tr`Remove the damaged records`}</button></>}</div>}
      <h3>{tr`Delete selected data`}</h3>{Object.entries(CLEARABLE).map(([k, c]) => <label className="check" key={k}><input type="checkbox" checked={ticked.includes(k)} onChange={() => setTicked(ticked.includes(k) ? ticked.filter((x) => x !== k) : [...ticked, k])} />{c.label}</label>)}
      {ask === 'some' ? <div className="row"><button className="btn danger" onClick={() => void wipe()}>{tr`Delete ${ticked.length} selected`}</button><button className="btn" onClick={() => setAsk(null)}>{tr`Keep everything`}</button></div> : <button className="btn" style={{ justifySelf: 'start' }} disabled={!ticked.length} onClick={() => setAsk('some')}>{tr`Delete selected`}</button>}
      <h3>{tr`Start from zero`}</h3>{ask === 'all' ? <div className="stack"><label className="field"><span>{tr`Type DELETE to erase your profile, games and all results`}</span><input value={word} onChange={(e) => setWord(e.target.value)} /></label><div className="row"><button className="btn danger" disabled={word !== 'DELETE'} onClick={() => void wipe()}>{tr`Erase everything`}</button><button className="btn" onClick={() => { setAsk(null); setWord('') }}>{tr`Cancel`}</button></div></div> : <button className="btn danger" style={{ justifySelf: 'start' }} onClick={() => setAsk('all')}>{tr`Reset the app`}</button>}</section>
  )
}
