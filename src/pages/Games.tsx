import { tr } from '../i18n'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Game, fenError, parsePgn } from '../core/game'
import { db, type New, type SavedGame } from '../db/db'
import { chesscomGames, lichessGames } from '../online'
import { openingOf } from '../training/openingName'
import { useApp, useLive } from '../state'
import { download } from '../ui/parts'

const SOURCE: Record<SavedGame['source'], string> = { arena: tr`Training game`, import: tr`Imported`, manual: tr`Entered by hand`, lichess: 'Lichess', chesscom: 'Chess.com' }
export function outcomeFor(g: Pick<SavedGame, 'result' | 'userColor'>): 'win' | 'draw' | 'loss' | null {
  if (!g.userColor || g.result === '*') return null
  return g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === (g.userColor === 'w') ? 'win' : 'loss'
}
const idOf = (g: Game) => { const u = g.headers.Link || g.headers.GameId || g.headers.Site || ''; return /lichess\.org\/\w{8}|chess\.com\/game/.test(u) ? u : undefined }

/** Adds games, skipping exact duplicates. `me` decides which side counts as yours. */
export async function saveGames(gs: Game[], source: SavedGame['source'], me: string): Promise<{ added: number; skipped: number }> {
  const known = await db.games.toArray(), ids = new Set(known.map((g) => g.extId).filter(Boolean)), pgns = new Set(known.map((g) => g.pgn)), name = me.trim().toLowerCase()
  const out: New<SavedGame>[] = []
  for (const g of gs) {
    const extId = idOf(g), n = g.mainline().length, pgn = g.pgn()
    if (!n || (extId && ids.has(extId)) || pgns.has(pgn)) continue
    if (extId) ids.add(extId); pgns.add(pgn)
    const h = g.headers, date = (h.UTCDate ?? h.Date ?? '').replaceAll('.', '-'), ts = Date.parse(`${date}T${h.UTCTime ?? '12:00:00'}Z`)
    out.push({ ts: Number.isNaN(ts) ? Date.now() : ts, pgn, white: h.White ?? '?', black: h.Black ?? '?', result: h.Result ?? '*', date: /^\d{4}-\d\d-\d\d$/.test(date) ? date : '', source, extId, plies: n, opening: openingOf(g) ?? h.Opening, userColor: name && h.White?.toLowerCase() === name ? 'w' : name && h.Black?.toLowerCase() === name ? 'b' : null })
  }
  await db.games.bulkAdd(out as SavedGame[])
  return { added: out.length, skipped: gs.length - out.length }
}

export default function Games() {
  const { settings, setSettings, profile, say } = useApp()
  const nav = useNavigate()
  const games = useLive(() => db.games.orderBy('ts').reverse().toArray())
  const [find, setFind] = useState(''), [only, setOnly] = useState('all'), [limit, setLimit] = useState(30), [asking, setAsking] = useState<number | null>(null)
  const [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [me, setMe] = useState(profile.name), [user, setUser] = useState(settings.lichessUser), [max, setMax] = useState(20), [open, setOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const take = async (s: string, source: SavedGame['source'], name: string) => {
    setErr('')
    if (source === 'import' && !s.trim().startsWith('[') && s.trim().split('/').length === 8) { const e = fenError(s.trim()); if (e) return setErr(e); return nav(`/analysis?fen=${encodeURIComponent(s.trim())}`) }
    try {
      const gs = parsePgn(s), r = await saveGames(gs, source, name)
      if (!r.added && !r.skipped) throw new Error(tr`No games found in this text.`)
      say(tr`${r.added} game${r.added === 1 ? '' : 's'} added${r.skipped ? tr`, ${r.skipped} skipped because they were already here or empty` : ''}.`); setText('')
    } catch (e) { setErr((e as Error).message) }
  }
  const fetchFrom = async (site: 'lichess' | 'chesscom') => {
    if (!user.trim()) return setErr(tr`Enter the account name first.`)
    setBusy(site); setErr('')
    try { const t = await (site === 'lichess' ? lichessGames(user.trim(), max) : chesscomGames(user.trim(), max)); await take(t, site, user); if (site === 'lichess') await setSettings({ lichessUser: user.trim() }) } catch (e) { setErr((e as Error).message) }
    setBusy('')
  }
  const list = (games ?? []).filter((g) => (only === 'all' || (only === 'open' ? !g.review : only === 'done' ? !!g.review : g.source === only)) && `${g.white} ${g.black} ${g.opening ?? ''} ${g.date}`.toLowerCase().includes(find.toLowerCase()))
  const side = async (g: SavedGame, c: string) => { await db.games.update(g.id, { userColor: c === 'w' || c === 'b' ? c : null }) }
  const remove = async (id: number) => { await db.transaction('rw', db.games, db.mistakes, db.cards, async () => { const ms = await db.mistakes.where('gameId').equals(id).primaryKeys(); await db.cards.bulkDelete(ms.map((m) => `mistake:${m}`)); await db.mistakes.bulkDelete(ms); await db.games.delete(id) }); setAsking(null) }
  const empty = games && !games.length
  return (
    <>
      <div className="head"><div><h1>{tr`My games`}</h1><p>{tr`Review your own games first, then let the engine check you.`}</p></div><div className="row"><Link className="btn" to="/analysis">{tr`Enter a game by hand`}</Link>{!empty && <button className="btn" onClick={() => download('my-games.pgn', (games ?? []).map((g) => g.pgn).join('\n\n'), 'application/x-chess-pgn')}>{tr`Export all as PGN`}</button>}</div></div>
      <details className="panel" open={open || !!empty} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} style={{ marginBottom: '1.2rem' }}><summary>{tr`Add games`}</summary>
        <div className="cols" style={{ marginTop: '.8rem' }}>
          <div className="stack"><h2>{tr`From a file or text`}</h2><label className="field"><span>{tr`Your name in these games`}</span><input value={me} onChange={(e) => setMe(e.target.value)} placeholder={tr`As written in the PGN`} /></label>
            <textarea aria-label={tr`PGN or FEN`} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr`Paste one or more PGN games, or a FEN`} />
            <div className="row"><button className="btn main" disabled={!text.trim()} onClick={() => void take(text, 'import', me)}>{tr`Add games`}</button><button className="btn" onClick={() => file.current?.click()}>{tr`Open PGN file`}</button><input ref={file} type="file" accept=".pgn,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { if (f.size > 20_000_000) setErr(tr`This file is larger than 20 MB. Split it first.`); else await take(await f.text(), 'import', me) } e.target.value = '' }} /></div></div>
          <div className="stack"><h2>{tr`From your account`}</h2><p className="note">{tr`Downloads public games only. The account name is sent to the site you choose and nowhere else.`}</p>
            <label className="field"><span>{tr`Account name`}</span><input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" spellCheck={false} /></label>
            <label className="field"><span>{tr`Number of recent games`}</span><input type="number" min={1} max={200} value={max} onChange={(e) => setMax(Math.max(1, Math.min(200, +e.target.value || 1)))} /></label>
            <div className="row"><button className="btn" disabled={!!busy || !settings.online} onClick={() => void fetchFrom('lichess')}>{busy === 'lichess' ? tr`Downloading` : tr`Get from Lichess`}</button><button className="btn" disabled={!!busy || !settings.online} onClick={() => void fetchFrom('chesscom')}>{busy === 'chesscom' ? tr`Downloading` : tr`Get from Chess.com`}</button></div>{!settings.online && <p className="note">{tr`Online features are switched off in Settings.`}</p>}</div>
        </div>{err && <p className="feedback bad" role="alert" style={{ marginTop: '.8rem' }}>{err}</p>}</details>
      {!games ? <p className="note">{tr`Loading games.`}</p> : empty ? <p>{tr`No games yet.`}{' '}<Link to="/play">{tr`Play a training game`}</Link>{' '}{tr`or add some above.`}</p> : <>
        <div className="row" style={{ marginBottom: '.6rem' }}><input aria-label={tr`Search games`} placeholder={tr`Search players, openings, dates`} value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: '20rem' }} /><select aria-label={tr`Filter`} value={only} onChange={(e) => setOnly(e.target.value)} style={{ width: 'auto' }}><option value="all">{tr`All games`}</option><option value="open">{tr`Not reviewed`}</option><option value="done">{tr`Reviewed`}</option>{Object.entries(SOURCE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><span className="note num">{tr`${list.length} games`}</span></div>
        <ul className="list">{list.slice(0, limit).map((g) => { const o = outcomeFor(g), s = g.userColor && g.review?.[g.userColor]; return (
          <li key={g.id}><div className="row between" style={{ flexWrap: 'nowrap' }}>
            <Link className="item" to={`/games/${g.id}`}><span>{tr`${g.white} against ${g.black}, ${g.result}`}<small>{[g.opening, g.date, tr`${Math.ceil(g.plies / 2)} moves`, SOURCE[g.source]].filter(Boolean).join(', ')}</small></span><span className="row">{o && <span className={`tag ${o === 'win' ? 'good-t' : o === 'loss' ? 'bad-t' : ''}`}>{o === 'win' ? tr`Won` : o === 'loss' ? tr`Lost` : tr`Draw`}</span>}<span className="tag num">{s ? tr`${s.counts.mistake + s.counts.blunder} errors` : g.review ? tr`Reviewed` : tr`Not reviewed`}</span></span></Link>
            <select aria-label={tr`Your side in ${g.white} against ${g.black}`} value={g.userColor ?? ''} onChange={(e) => void side(g, e.target.value)} style={{ width: 'auto' }}><option value="">{tr`Not mine`}</option><option value="w">{tr`I was White`}</option><option value="b">{tr`I was Black`}</option></select>
            {asking === g.id ? <span className="row"><button className="btn danger" onClick={() => void remove(g.id)}>{tr`Delete game`}</button><button className="btn" onClick={() => setAsking(null)}>{tr`Keep`}</button></span> : <button className="btn icon" aria-label={tr`Delete ${g.white} against ${g.black}`} title={tr`Delete`} onClick={() => setAsking(g.id)}>×</button>}
          </div></li>) })}</ul>
        {list.length > limit && <button className="btn" onClick={() => setLimit(limit + 50)}>{tr`Show more`}</button>}
      </>}
    </>
  )
}
