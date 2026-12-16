import { expect, it } from 'vitest'
import { allowed, buildMessages, config } from '../server/coach.mjs'
import { unverifiedMoves } from '../src/coach/llm'
import type { Brief } from '../src/coach/explain'
import { START_FEN } from '../src/core/game'
it('only serves this computer and its own pages', () => {
  const h = (host: string, origin?: string, site?: string) => allowed({ headers: { host, origin, 'sec-fetch-site': site } })
  expect(h('localhost:4173', 'http://localhost:4173', 'same-origin')).toBe(true); expect(h('evil.com')).toBe(false)
  expect(h('localhost:4173', 'https://evil.com', 'cross-site')).toBe(false); expect(h('localhost:4173', undefined, 'cross-site')).toBe(false)
})
it('never exposes the key and stays off by default', () => {
  expect(config({})).toEqual({ configured: false, provider: null, model: null })
  expect(JSON.stringify(config({ ANTHROPIC_API_KEY: 'secret-x' }))).not.toContain('secret-x')
})
it('starts with a user turn and limits the history', () => {
  const m = buildMessages({ brief: null, question: 'Why?', history: [{ role: 'assistant', text: 'a' }, ...Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: String(i) }))] })
  expect(m[0].role).toBe('user'); expect(m.length).toBeLessThanOrEqual(9); expect(m.at(-1)!.content).toContain('Why?')
})
it('flags moves that were never verified', () => {
  const b = { fen: START_FEN, candidates: [{ pv: ['e2e4', 'e7e5', 'g1f3'] }], threat: null } as unknown as Brief
  expect(unverifiedMoves(b, 'Play e4, then Nf3 and after Nc6 the plan Qh5xf7 or Rxd9, Bb5 hits c6')).toEqual(['Qh5xf7', 'Bb5'])
})
