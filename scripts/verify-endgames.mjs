// Checks the stated result of every endgame position against the Lichess tablebase (sequential, 1 request per second).
import { ENDGAMES } from '../src/data/endgames.ts'
let bad = 0
for (const t of ENDGAMES) for (const p of t.positions) {
  const r = await fetch(`https://tablebase.lichess.ovh/standard?fen=${p.fen.replaceAll(' ', '_')}`)
  if (r.status === 429) { console.log('rate limited, waiting'); await new Promise((s) => setTimeout(s, 65000)) }
  const j = await r.json()
  const stm = p.fen.split(' ')[1]
  const cat = j.category // for the side to move
  const mine = stm === p.side ? cat : { win: 'loss', loss: 'win', draw: 'draw' }[cat] ?? cat
  const ok = mine === p.goal
  if (!ok) bad++
  const best = j.moves?.filter((m) => (cat === 'win' ? m.category === 'loss' : m.category === cat || cat === 'draw' && m.category === 'draw')).map((m) => m.san).join(',')
  console.log(ok ? 'ok ' : 'BAD', p.id, 'goal', p.goal, 'is', mine, 'good moves:', best, `(${j.moves?.length})`)
  await new Promise((s) => setTimeout(s, 1000))
}
console.log(bad ? `${bad} wrong` : 'all verified')
process.exit(bad ? 1 : 0)
