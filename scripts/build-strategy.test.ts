// Builds public/data/strategy.json: positional exercises taken from the bundled master games.
// Every answer comes from a board check (features.ts) or from Stockfish; nothing is written by hand.
// Run: npm run data:strategy   (a vitest file, so it shares the app's TypeScript modules)
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess, type Color } from 'chess.js'
import { it } from 'vitest'
import { Game, other, playLine, turnOf } from '../src/core/game'
import { PIECE, SIDE, VAL, activity, bishops, exchangeGain, files, hanging, holes, kingSafety, material, outposts, pawnStructure, pieces, relRank, space } from '../src/coach/features'
import { describeMove } from '../src/coach/describe'
import { phaseOf } from '../src/engine/opponents'
import { toCp, winPct } from '../src/engine/uci'
import { nodeEngine } from '../tests/nodeEngine'

interface Item { id: string; topic: string; fen: string; type: 'move' | 'squares' | 'choice'; prompt: string; answer: string[]; options?: string[]; why: string; source: string }
const MAX = 14

it('builds the bank', async () => {
  const data = JSON.parse(readFileSync('public/data/model-games.json', 'utf8')) as Record<string, { id: string; white: string; black: string; year: number; moves: string }[]>
  const e = nodeEngine(), out: Item[] = [], count: Record<string, number> = {}, perGame: Record<string, number> = {}
  const seen = new Set<string>()
  const add = (i: Omit<Item, 'id'>, gid: string) => {
    const k = `${i.topic}:${gid}`
    if ((count[i.topic] ?? 0) >= MAX || (perGame[k] ?? 0) >= 2 || seen.has(i.topic + i.fen)) return
    count[i.topic] = (count[i.topic] ?? 0) + 1; perGame[k] = (perGame[k] ?? 0) + 1; seen.add(i.topic + i.fen)
    out.push({ id: `${i.topic}-${count[i.topic]}`, ...i })
  }
  const games = Object.values(data).flat().filter((g, i, a) => a.findIndex((x) => x.id === g.id) === i)
  for (const gm of games) {
    const g = new Game(); for (const m of gm.moves.split(' ')) g.move(m)
    const src = `${gm.white} vs ${gm.black}, ${gm.year}`
    const nodes = g.mainline()
    for (let i = 18; i < nodes.length - 4; i += 2 + (i % 3)) {
      const fen = nodes[i].fen, turn = turnOf(fen), foe = other(turn), c = new Chess(fen)
      if (c.inCheck() || hanging(fen, 'w').length || hanging(fen, 'b').length) continue // quiet positions only
      const phase = phaseOf(fen)
      squares(fen, turn, phase, (t, prompt, answer, why) => add({ topic: t, fen, type: 'squares', prompt, answer, why, source: src }, gm.id))
      choices(fen, (t, prompt, options, answer, why) => add({ topic: t, fen, type: 'choice', prompt, options, answer: [answer], why, source: src }, gm.id))
      const a = await e.analyse(fen, { depth: 12, multipv: 3 })
      const [l1, l2] = a.lines
      if (!l2 || Math.abs(toCp(l1)) > 250) continue
      const gap = winPct(l1) - winPct(l2)
      const m = playLine(fen, [l1.pv[0]])[0]
      if (gap < 3.5) continue
      const d = await e.analyse(fen, { depth: 16, multipv: 3 }) // confirm at greater depth
      if (d.lines[0].pv[0] !== l1.pv[0] || winPct(d.lines[0]) - winPct(d.lines[1]) < 3) continue
      const ok = d.lines.filter((l) => winPct(d.lines[0]) - winPct(l) < 1.5).map((l) => l.pv[0])
      const why = describeMove(m).join(' ')
      const mv = (topic: string, prompt: string) => add({ topic, fen, type: 'move', prompt, answer: ok, why: `${m.san}. ${why}`, source: src }, gm.id)
      const who = SIDE(turn)
      const trade = !!m.captured && exchangeGain(m.after, m.to).gain > 0 && Math.abs(VAL[m.captured] - VAL[m.piece]) < 0.5 && m.captured !== 'p'
      const worst = activity(fen, turn)[0]
      const sac = !m.captured || VAL[m.captured] < VAL[m.piece] ? exchangeGain(m.after, m.to).gain - (m.captured ? VAL[m.captured] : 0) : 0
      if (sac >= 1.5) { if (toCp(d.lines[0]) < 250) mv('positional-sacrifice', `${who} gives material for lasting play. Find the move.`) }
      else if (trade) mv('exchanges', `${who} to move. Find the exchange that improves the position.`)
      else if (m.captured || m.san.includes('+')) { /* tactical, not for this academy */ }
      else if ((m.piece === 'n' || m.piece === 'b') && outposts(m.after, turn).some((o) => o.square === m.to)) mv('outposts', `${who} to move. Use an outpost.`)
      else if (m.isKingsideCastle() || m.isQueensideCastle() || (m.piece === 'k' && phase !== 'end')) mv('king-safety', `${who} to move. King safety is the issue.`)
      else if (m.piece === 'r' && m.from[0] !== m.to[0] && files(m.after).open.includes(m.to[0])) mv('open-files', `${who} to move. Use the rooks.`)
      else if (m.piece === 'r' && m.from[0] !== m.to[0] && files(m.after).half[turn].includes(m.to[0])) mv('half-open-files', `${who} to move. Use the rooks.`)
      else if (worst && worst.square === m.from) mv('worst-piece', `${who} to move. Improve the piece that does the least.`)
      else if (m.piece === 'p') {
        const mob = (f: string) => { const p = f.split(' '); p[1] = foe; p[3] = '-'; try { return new Chess(p.join(' ')).moves().length } catch { return NaN } }
        if (mob(m.after) < mob(fen) - 3) mv('restriction', `${who} to move. Take useful moves away from the opponent.`)
        else if (relRank(m.to, turn) >= 4) mv('space', `${who} to move. Find the right pawn advance.`)
        else mv('prophylaxis', `${who} to move. A quiet pawn move solves a problem. Which one?`)
      } else if ((activity(m.after, turn).find((x) => x.square === m.to)?.score ?? 0) > (activity(fen, turn).find((x) => x.square === m.from)?.score ?? 0) + 0.15) mv('piece-activity', `${who} to move. Make a piece more active.`)
      else mv('planning', `${who} to move. Find the move that fits the position best.`)
    }
  }
  e.dispose()
  writeFileSync('public/data/strategy.json', JSON.stringify(out))
  writeFileSync('node_modules/.tmp-strategy.txt', JSON.stringify(count, null, 1) + `\ntotal ${out.length}\n` + out.filter((_, i) => i % 12 === 0).map((i) => `${i.topic} ${i.type} ${i.fen} | ${i.prompt} | ${i.answer} | ${i.why}`).join('\n'))
}, 1_200_000)

function squares(fen: string, turn: Color, phase: string, add: (t: string, p: string, a: string[], why: string) => void) {
  for (const c of ['w', 'b'] as const) {
    const st = pawnStructure(fen, c), weak = [...new Set([...st.isolated, ...st.backward])]
    if (weak.length && weak.length <= 3) add('pawn-structure', `Mark every pawn of ${SIDE(c)} that is isolated or backward.`, weak, `${st.isolated.length ? `Isolated: ${st.isolated.join(', ')}. ` : ''}${st.backward.length ? `Backward: ${st.backward.join(', ')}. ` : ''}These pawns cannot count on pawn protection, so pieces must guard them.`)
    const h = holes(fen, c)
    if (phase !== 'end' && h.length >= 1 && h.length <= 2 && material(fen)[other(c)].n) add('weak-squares', `Mark the central squares on ${SIDE(c)}’s third and fourth rank (c to f files) that its pawns can never guard again.`, h, `No ${SIDE(c)} pawn can ever protect ${h.join(' or ')}. A knight of the other side would like it there.`)
    const o = outposts(fen, c).filter((x) => !x.occupied && 'cdef'.includes(x.square[0]))
    if (o.length === 1 && material(fen)[c].n) add('outposts', `Mark the central outpost for ${SIDE(c)}: guarded by a pawn and safe from enemy pawns.`, [o[0].square], `${o[0].square} is protected by a pawn, and no enemy pawn can attack it.`)
    const bad = bishops(fen, c).filter((b) => b.bad)
    if (bad.length === 1 && phase !== 'opening') add('good-bad-bishops', 'Mark the bad bishop: the one locked in by its own pawns.', [bad[0].square], `${bad[0].sameColour} of its own pawns stand on its colour. Trade it or bring it outside the chain.`)
  }
  const act = activity(fen, turn)
  if (phase === 'middle' && act.length >= 4 && act[0].score < 0.2 && act[1].score - act[0].score > 0.2) add('worst-piece', `Mark ${SIDE(turn)}’s least active piece.`, [act[0].square], `The ${PIECE[act[0].type]} on ${act[0].square} has ${act[0].moves} safe move${act[0].moves === 1 ? '' : 's'}. Give it a job.`)
}

function choices(fen: string, add: (t: string, p: string, o: string[], a: string, why: string) => void) {
  const sp = space(fen, 'w') - space(fen, 'b'), m = material(fen), phase = phaseOf(fen)
  if (Math.abs(sp) >= 4 && phase !== 'end') { const s = sp > 0 ? 'White' : 'Black', t = sp > 0 ? 'Black' : 'White'; add('space', 'Who wants to trade pieces, judging by space?', ['White', 'Black'], t, `${s} has more space in the centre. ${t} is cramped, so trades help ${t}.`) }
  const bp = m.w.b === 2 && m.b.b < 2 ? 'w' : m.b.b === 2 && m.w.b < 2 ? 'b' : null
  if (bp && phase !== 'opening') { const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p'); const blocked = ps.filter((p) => p.color === 'w' && ps.some((q) => q.color === 'b' && q.square[0] === p.square[0] && +q.square[1] === +p.square[1] + 1)).length; if (blocked <= 2) add('bishop-pair', `${SIDE(bp)} has the two bishops. What should ${SIDE(bp)} aim for?`, ['Open lines and play on both wings', 'Blocked pawn chains', 'Trading both bishops quickly'], 'Open lines and play on both wings', 'Bishops need open diagonals. The knights want fixed pawns and stable squares.') }
  if (m.w.n + m.w.b === 1 && m.b.n + m.b.b === 1 && m.w.n !== m.b.n && m.w.q === 0 && m.b.q === 0) {
    const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p'), wings = new Set(ps.map((p) => (p.square[0] <= 'c' ? 'q' : p.square[0] >= 'f' ? 'k' : 'c')))
    const fixed = ps.filter((p) => p.color === 'w' && ps.some((q) => q.color === 'b' && q.square[0] === p.square[0] && +q.square[1] === +p.square[1] + 1)).length
    if (wings.has('q') && wings.has('k') && fixed <= 1) add('knight-vs-bishop', 'Pawns on both wings, few of them fixed. Which minor piece does this structure favour?', ['The knight', 'The bishop'], 'The bishop', 'The bishop reaches both wings in one move. The knight needs fixed targets close together.')
    else if (fixed >= 3) add('knight-vs-bishop', 'Many pawns are blocked. Which minor piece does this structure favour?', ['The knight', 'The bishop'], 'The knight', 'Fixed pawns give the knight stable squares and targets and shut the bishop out.')
  }
  const kw = kingSafety(fen, 'w').danger, kb = kingSafety(fen, 'b').danger
  if (phase === 'middle' && Math.abs(kw - kb) > 3) { const w = kw > kb ? 'White' : 'Black'; add('king-safety', 'Whose king is in more danger?', ['White', 'Black'], w, `More enemy pieces and open lines point at ${w}’s king.`) }
  for (const c of ['w', 'b'] as const) {
    const ps = pieces(new Chess(fen)).filter((p) => p.type === 'p' && p.color === c), bs = bishops(fen, c)
    const dark = ps.filter((p) => (p.square.charCodeAt(0) - 96 + +p.square[1]) % 2 === 0).length, light = ps.length - dark
    if (phase !== 'end' && bs.length === 1 && ps.length >= 6) {
      const pawnsOn = dark >= 5 ? 'dark' : light >= 5 ? 'light' : null
      if (pawnsOn && bs[0].light === (pawnsOn === 'light') ) { const weak = pawnsOn === 'dark' ? 'Light squares' : 'Dark squares'; add('weak-colours', `${SIDE(c)} has one bishop left. On which colour is ${SIDE(c)}’s camp weak?`, ['Light squares', 'Dark squares'], weak, `Most pawns and the remaining bishop stand on the other colour, so nothing guards the ${weak.toLowerCase()}.`) }
    }
  }
}
