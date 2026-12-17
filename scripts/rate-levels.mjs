// Turns the games of measure-levels.test.ts into ratings with 95% ranges. Run: npm run rate:levels [file.jsonl]
// Bradley-Terry model: one strength per player, fitted to all games together. A draw counts as half a win.
import { readFileSync } from 'node:fs'

const games = readFileSync(process.argv[2] ?? 'scripts/results/levels.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const names = [...new Set(games.flatMap((g) => [g.white, g.black]))]
const at = new Map(names.map((n, i) => [n, i]))
const score = (g) => (g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5)
const ELO = 400 / Math.log(10)

/** Minorise-maximise steps (Hunter, 2004). One virtual draw per pair keeps an unbeaten player finite. */
function fit(list) {
  const pairs = new Map()
  for (const g of list) {
    const [a, b, s] = at.get(g.white) < at.get(g.black) ? [g.white, g.black, score(g)] : [g.black, g.white, 1 - score(g)]
    const p = pairs.get(a + b) ?? { i: at.get(a), j: at.get(b), n: 1, s: 0.5 }
    p.n++; p.s += s; pairs.set(a + b, p)
  }
  let w = names.map(() => 1)
  for (let step = 0; step < 5000; step++) {
    const wins = names.map(() => 0), den = names.map(() => 0)
    for (const { i, j, n, s } of pairs.values()) { wins[i] += s; wins[j] += n - s; const d = n / (w[i] + w[j]); den[i] += d; den[j] += d }
    const next = w.map((_, i) => wins[i] / den[i])
    const mean = Math.exp(next.reduce((t, x) => t + Math.log(x), 0) / next.length)
    const scaled = next.map((x) => x / mean), moved = Math.max(...scaled.map((x, i) => Math.abs(Math.log(x / w[i]))))
    w = scaled
    if (moved < 1e-7) break
  }
  const r = w.map((x) => ELO * Math.log(x))
  // Zero point: the average of Stockfish's own UCI_Elo settings, so they count as right on average, not one by one.
  const anchors = names.filter((n) => n.startsWith('SF'))
  const shift = anchors.length ? anchors.reduce((t, n) => t + (+n.slice(2) - r[at.get(n)]), 0) / anchors.length : -r[at.get('L1')]
  return r.map((x) => x + shift)
}

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647), rand = seeded(2026)
const byPair = Object.values(Object.groupBy(games, (g) => [g.white, g.black].sort().join(':')))
const best = fit(games), runs = []
for (let k = 0; k < 300; k++) runs.push(fit(byPair.flatMap((p) => p.map(() => p[Math.floor(rand() * p.length)]))))
const range = (f) => { const v = runs.map(f).sort((a, b) => a - b); return [v[Math.floor(v.length * 0.025)], v[Math.floor(v.length * 0.975)]].map(Math.round) }

const order = [...names].sort((a, b) => (a[0] + a.includes('-')).localeCompare(b[0] + b.includes('-')) || a.localeCompare(b, 'en', { numeric: true }))
console.log(`${games.length} games\n\n| Player | Rating | 95% range | Games |\n|---|---|---|---|`)
for (const n of order) { const i = at.get(n), [lo, hi] = range((r) => r[i]); console.log(`| ${n} | ${Math.round(best[i])} | ${lo} to ${hi} | ${games.filter((g) => g.white === n || g.black === n).length} |`) }
console.log('\n| Step | Difference | 95% range | Score of the higher level |\n|---|---|---|---|')
for (let l = 1; l < 10; l++) {
  const a = `L${l}`, b = `L${l + 1}`
  if (!at.has(a) || !at.has(b)) continue
  const d = (r) => r[at.get(b)] - r[at.get(a)], [lo, hi] = range(d), m = games.filter((g) => [g.white, g.black].sort().join() === [a, b].sort().join())
  console.log(`| ${l} to ${l + 1} | ${Math.round(d(best))} | ${lo} to ${hi} | ${m.reduce((t, g) => t + (g.white === b ? score(g) : 1 - score(g)), 0)} of ${m.length} |`)
}
const why = Object.groupBy(games, (g) => g.reason)
console.log('\nEndings: ' + Object.entries(why).map(([k, v]) => `${k} ${v.length}`).join(', '))
