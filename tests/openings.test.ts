import { writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Game, lineToText } from '../src/core/game'
import { OPENINGS } from '../src/data/openings'
import { toCp } from '../src/engine/uci'
import { nodeEngine } from './nodeEngine'

it('every opening line and mistake is legal', () => {
  const bad: string[] = []
  for (const o of OPENINGS) for (const l of [...o.lines, ...o.mistakes]) {
    const g = new Game()
    for (const m of l.moves.split(' ')) if (!g.move(m)) { bad.push(`${o.id}: ${m} in ${l.moves}`); break }
  }
  expect(bad).toEqual([])
})

// AUDIT=1 npx vitest run tests/openings.test.ts : engine check of the knowledge base
it.runIf(process.env.AUDIT)('audit', async () => {
  const e = nodeEngine(), out: string[] = []
  for (const o of OPENINGS) {
    for (const l of o.lines) {
      const g = new Game()
      for (const m of l.moves.split(' ')) g.move(m)
      const s = (await e.analyse(g.fen, { depth: 14 })).lines[0]
      if (Math.abs(toCp(s)) > 90) out.push(`LINE ${o.id} ${l.name} ${g.turn} ${toCp(s)}`)
    }
    for (const l of o.mistakes) {
      const g = new Game(), ms = l.moves.split(' ')
      for (const m of ms.slice(0, -1)) g.move(m)
      const a = await e.analyse(g.fen, { depth: 16 })
      g.move(ms.at(-1)!)
      const b = await e.analyse(g.fen, { depth: 16 })
      out.push(`MIST ${o.id} ${ms.slice(-2).join(' ')} before ${toCp(a.lines[0])} after ${-toCp(b.lines[0])} | ${lineToText(g.fen, b.lines[0].pv, 6)} | better ${lineToText(a.fen, a.lines[0].pv, 2)}`)
    }
  }
  e.dispose()
  writeFileSync('node_modules/.tmp-audit.txt', out.join('\n'))
}, 300000)
