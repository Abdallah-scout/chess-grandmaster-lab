// Measures how strong the ten opponent levels really are: they play each other and Stockfish's rating-limited mode.
// Run: npm run measure:levels   Games are appended to the output file, so a stopped run continues where it was.
//   WORKERS=4 GAMES=40 OUT=scripts/results/levels.jsonl ONLY=chain|styles|anchors
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { it } from 'vitest'
import { Game } from '../src/core/game'
import { Engine } from '../src/engine/engine'
import { opponentMove, type StyleId } from '../src/engine/opponents'
import { nodeTransport } from '../tests/nodeEngine'

type Player = { level: number; style: StyleId } | { elo: number }
interface Task { key: string; a: Player; b: Player; n: number }
const env = process.env
const WORKERS = +(env.WORKERS ?? 4), GAMES = +(env.GAMES ?? 40), OUT = env.OUT ?? 'scripts/results/levels.jsonl'
const MAX_PLIES = 300, ANCHOR_MS = 200
const name = (p: Player) => ('elo' in p ? `SF${p.elo}` : p.style === 'balanced' ? `L${p.level}` : `L${p.level}-${p.style}`)
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const hash = (t: string) => [...t].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 2147483646 + 1

/** One engine process per player: a shared hash table would lend the weak side the strong side's analysis. */
function engineFor(p: Player) {
  return new Engine(() => {
    const t = nodeTransport()
    if ('elo' in p) { t.post('setoption name UCI_LimitStrength value true'); t.post(`setoption name UCI_Elo value ${p.elo}`) }
    return t
  })
}

async function play(white: Player, black: Player, seed: string) {
  const g = new Game(), rand = seeded(hash(seed)), engines = { w: engineFor(white), b: engineFor(black) }
  try {
    while (g.current.ply < MAX_PLIES) {
      const o = g.outcome()
      if (o.over) return { result: o.result, reason: o.reason as string, plies: g.current.ply }
      if (o.claimable) return { result: '1/2-1/2', reason: o.claimable as string, plies: g.current.ply }
      const p = g.turn === 'w' ? white : black, e = engines[g.turn]
      const uci = 'elo' in p ? (await e.analyse(g.fen, { movetime: ANCHOR_MS })).bestmove : (await opponentMove(e, g.fen, p, { rand })).uci
      if (!uci || !g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) throw new Error(`illegal move ${uci} in ${g.fen}`)
    }
    return { result: '1/2-1/2', reason: 'move limit', plies: g.current.ply }
  } finally { engines.w.dispose(); engines.b.dispose() }
}

function tasks(): Task[] {
  const level = (l: number): Player => ({ level: l, style: 'balanced' }), pairs: [Player, Player, string][] = []
  for (let l = 1; l < 10; l++) pairs.push([level(l), level(l + 1), 'chain'])
  for (let l = 1; l < 9; l++) pairs.push([level(l), level(l + 2), 'chain'])
  for (const s of ['attacker', 'defender', 'positional', 'tactical', 'endgame', 'opening'] as const) pairs.push([level(5), { level: 5, style: s }, 'styles'])
  // No anchors above 2200: at 200 ms per move they would play below their nominal rating and flatter the levels.
  for (const [elo, levels] of [[1320, [2, 3, 4]], [1600, [3, 4, 5]], [1900, [4, 5, 6]], [2200, [5, 6, 7]]] as const)
    for (const l of levels) pairs.push([level(l), { elo }, 'anchors'])
  const wanted = pairs.filter(([, , kind]) => !env.ONLY || env.ONLY === kind), out: Task[] = []
  for (let n = 0; n < GAMES; n++) for (const [a, b] of wanted) out.push({ key: `${name(a)}:${name(b)}:${n}`, a, b, n })
  return out
}

it('plays the tournament', async () => {
  mkdirSync(dirname(OUT), { recursive: true })
  const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).key as string) : [])
  const todo = tasks().filter((t) => !done.has(t.key)), total = todo.length
  console.log(`${total} games to play, ${done.size} already there`)
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let t = todo.shift(); t; t = todo.shift()) {
      const swap = t.n % 2 === 1, white = swap ? t.b : t.a, black = swap ? t.a : t.b, start = Date.now()
      const r = await play(white, black, t.key)
      appendFileSync(OUT, JSON.stringify({ key: t.key, white: name(white), black: name(black), ...r, seconds: Math.round((Date.now() - start) / 1000) }) + '\n')
    }
  }))
}, 48 * 3600_000)
