import { tr } from '../i18n'
import { Chess } from 'chess.js'
import { passTurn } from './features'
import { WEB } from '../site'
import type { Brief } from './explain'

export interface LlmStatus { configured: boolean; provider: string | null; model: string | null }
export interface Turn { role: 'user' | 'assistant'; text: string }
let cached: Promise<LlmStatus> | null = null
export const llmStatus = (): Promise<LlmStatus> => WEB ? Promise.resolve({ configured: false, provider: null, model: null }) : (cached ??= fetch('/api/coach/status').then((r) => (r.ok ? r.json() : Promise.reject())).catch(() => { cached = null; return { configured: false, provider: null, model: null } }))

export async function askModel(body: { brief: Brief | null; level: number; question: string; language?: string; profile?: unknown; history?: Turn[]; task?: string }, signal?: AbortSignal): Promise<{ text: string; model: string }> {
  const r = await fetch('/api/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  const j = await r.json().catch(() => ({ error: tr`The coach server did not answer.` }))
  if (!r.ok) throw new Error(j.error)
  return j
}

const SAN = /\b(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?/g
const bare = (s: string) => s.replace(/[+#]/g, '')
/** Moves in a model's answer that are neither in the verified lines nor legal in the position. Square names are not treated as moves. */
export function unverifiedMoves(b: Brief, text: string): string[] {
  const ok = new Set<string>()
  const add = (fen: string | null) => { if (fen) new Chess(fen).moves().forEach((m) => ok.add(bare(m))) }
  add(b.fen); add(passTurn(b.fen))
  const lines: [string, string[]][] = b.candidates.map((c) => [b.fen, c.pv])
  const p = passTurn(b.fen)
  if (b.threat && p) lines.push([p, b.threat.pv])
  for (const [fen, pv] of lines) { const c = new Chess(fen); for (const u of pv) { try { ok.add(bare(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san)) } catch { break } } }
  const placed = new Set(new Chess(b.fen).board().flat().filter(Boolean).map((x) => `${x!.type === 'p' ? '' : x!.type.toUpperCase()}${x!.square}`))
  return [...new Set((text.match(SAN) ?? []).map(bare))].filter((m) => !/^[a-h][1-8]$/.test(m) && !ok.has(m) && !placed.has(m))
}
