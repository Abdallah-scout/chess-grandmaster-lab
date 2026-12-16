// All network access of the app. Nothing here runs without a user action or the "online" setting.
import { tr } from './i18n'
import { useApp } from './state'

let chain: Promise<unknown> = Promise.resolve()
let pausedUntil = 0
const cache = new Map<string, unknown>()
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
export class OnlineError extends Error {}

/** One request at a time, as Lichess asks. After HTTP 429 everything pauses for a full minute. */
function get(url: string, as: 'json' | 'text', headers: Record<string, string> = {}): Promise<unknown> {
  if (!useApp.getState().settings.online) return Promise.reject(new OnlineError(tr`Online features are switched off in Settings.`))
  if (cache.has(url)) return Promise.resolve(cache.get(url))
  const run = chain.then(async () => {
    if (Date.now() < pausedUntil) throw new OnlineError(tr`Request limit reached. Try again in ${Math.ceil((pausedUntil - Date.now()) / 1000)} seconds.`)
    let r: Response
    try { r = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) }) } catch { throw new OnlineError(tr`No connection. Offline features keep working.`) }
    if (r.status === 429) { pausedUntil = Date.now() + 60_000; throw new OnlineError(tr`Request limit reached. The app waits one minute before asking again.`) }
    if (r.status === 404) throw new OnlineError(tr`Nothing found under this name.`)
    if (r.status === 401) throw new OnlineError(tr`This service currently asks for a login. The built-in lines keep working.`)
    if (!r.ok) throw new OnlineError(tr`The service answered with status ${r.status}.`)
    const v = as === 'json' ? await r.json() : await r.text()
    cache.set(url, v)
    if (cache.size > 300) cache.delete(cache.keys().next().value!)
    await wait(250)
    return v
  })
  chain = run.catch(() => {})
  return run
}

export interface ExplorerMove { uci: string; san: string; white: number; draws: number; black: number; averageRating: number }
export interface Explorer { white: number; draws: number; black: number; moves: ExplorerMove[]; opening: { eco: string; name: string } | null }
export const explorer = (fen: string, source: 'masters' | 'lichess', ratings = '1600,1800,2000,2200') =>
  get(`https://explorer.lichess.ovh/${source}?fen=${encodeURIComponent(fen)}&moves=8&topGames=0${source === 'lichess' ? `&recentGames=0&speeds=blitz,rapid,classical&ratings=${ratings}` : ''}`, 'json') as Promise<Explorer>

export interface Tablebase { category: string; dtz: number | null; dtm: number | null; moves: { uci: string; san: string; category: string; dtz: number | null }[] }
export const tablebase = (fen: string) => get(`https://tablebase.lichess.ovh/standard?fen=${fen.replaceAll(' ', '_')}`, 'json') as Promise<Tablebase>
/** Result for the side to move. "cursed" and "blessed" results are draws under the fifty-move rule. */
export const tbResult = (category: string): 'win' | 'draw' | 'loss' | null => ({ win: 'win', 'maybe-win': 'win', 'syzygy-win': 'win', loss: 'loss', 'maybe-loss': 'loss', 'syzygy-loss': 'loss', draw: 'draw', 'cursed-win': 'draw', 'blessed-loss': 'draw' } as const)[category] ?? null

export const lichessGames = (user: string, max: number) =>
  get(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&clocks=true&opening=true&evals=false`, 'text', { Accept: 'application/x-chess-pgn' }) as Promise<string>
export async function chesscomGames(user: string, max: number): Promise<string> {
  const u = encodeURIComponent(user.toLowerCase())
  const { archives } = (await get(`https://api.chess.com/pub/player/${u}/games/archives`, 'json')) as { archives: string[] }
  const out: string[] = []
  for (const a of archives.reverse().slice(0, 6)) {
    if (out.length >= max || !a.startsWith('https://api.chess.com/pub/')) break
    const { games } = (await get(a, 'json')) as { games: { pgn?: string; rules: string }[] }
    out.push(...games.filter((g) => g.rules === 'chess' && g.pgn).reverse().map((g) => g.pgn!))
  }
  return out.slice(0, max).join('\n\n')
}
