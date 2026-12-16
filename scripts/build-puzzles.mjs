// Builds public/data/puzzles.json from (a slice of) the Lichess CC0 puzzle database.
// Usage: node scripts/build-puzzles.mjs <lichess_db_puzzle.csv.zst>   (a truncated slice works)
import { createReadStream, writeFileSync, mkdirSync } from 'node:fs'
import { Decompress } from 'fzstd'
import { Chess } from 'chess.js'

const THEMES = ['fork','pin','skewer','discoveredAttack','doubleCheck','deflection','attraction','overloading','interference','clearance','intermezzo','capturingDefender','quietMove','defensiveMove','mateIn1','mateIn2','mateIn3','mateIn4','mateIn5','veryLong','hangingPiece','trappedPiece','sacrifice','backRankMate','exposedKing','promotion','advancedPawn','zugzwang','kingsideAttack','pawnEndgame','rookEndgame','bishopEndgame','knightEndgame','queenEndgame','xRayAttack']
const OPENINGS = ['Italian_Game','Ruy_Lopez','Queens_Gambit','English_Opening','Reti_Opening','Catalan_Opening','Kings_Indian_Attack','Sicilian_Defense','French_Defense','Caro-Kann_Defense','Kings_Indian_Defense','Nimzo-Indian_Defense','Queens_Gambit_Declined','Slav_Defense','Grunfeld_Defense']
const PER_CELL = 34, PER_OPENING = 24
const band = (r) => Math.min(6, Math.max(0, Math.floor((r - 400) / 400)))
const count = new Map(), out = [], seen = new Set()
let rows = 0

function consider(line) {
  const [id, fen, moves, rating, rd, pop, plays, themes, , openings = ''] = line.split(',')
  if (!openings && !themes) return
  rows++
  const r = +rating
  if (+rd > 90 || +pop < 85 || +plays < 300 || seen.has(id)) return
  const ts = themes.split(' ').filter((t) => THEMES.includes(t))
  const tags = openings.trim().split(' ')
  const op = OPENINGS.find((o) => tags.includes(o)) ?? ''
  const cells = ts.map((t) => `${t}:${band(r)}`)
  const needTheme = cells.some((c) => (count.get(c) ?? 0) < PER_CELL)
  const needOpening = op && (count.get(op) ?? 0) < PER_OPENING
  if (!needTheme && !needOpening) return
  const g = new Chess(fen)
  try { for (const m of moves.split(' ')) g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }) } catch { return }
  seen.add(id)
  for (const c of cells) count.set(c, (count.get(c) ?? 0) + 1)
  if (op) count.set(op, (count.get(op) ?? 0) + 1)
  out.push([id, fen, moves, r, ts.join(' '), op])
}

let tail = ''
const dec = new TextDecoder()
const z = new Decompress((chunk) => {
  const lines = (tail + dec.decode(chunk, { stream: true })).split('\n')
  tail = lines.pop() ?? ''
  lines.forEach(consider)
})
for await (const c of createReadStream(process.argv[2])) z.push(new Uint8Array(c))
out.sort((a, b) => a[3] - b[3])
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/puzzles.json', JSON.stringify(out))
console.log({ rows, kept: out.length })
console.log(Object.fromEntries([...THEMES.map((t) => [t, [0,1,2,3,4,5,6].map((b) => count.get(`${t}:${b}`) ?? 0).join('/')]), ...OPENINGS.map((o) => [o, count.get(o) ?? 0])]))
