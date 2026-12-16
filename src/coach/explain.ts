import type { Color, Square } from 'chess.js'
import { lineToText, other, playLine, turnOf } from '../core/game'
import type { AnalyseOptions, Engine } from '../engine/engine'
import { phaseOf } from '../engine/opponents'
import { flip, forWhite, scoreText, toCp, verdict, type Analysis } from '../engine/uci'
import { MOTIF_TEXT, describeMove, lineGain, lineMotifs, list, type Motif } from './describe'
import { PIECE, SIDE, activity, bishops, developed, files, hanging, holes, kingSafety, material, materialText, outposts, passTurn, pawnStructure, pins, space } from './features'

export interface Threat { uci: string; san: string; line: string; pv: string[]; gain: number; mate?: number; motifs: Motif[]; swing: number }
export interface Candidate { uci: string; san: string; score: string; cp: number; line: string; pv: string[]; why: string[]; motifs: Motif[] }
/** Everything the coach knows about a position. Moves are checked by the rules library, scores come from the engine. */
export interface Brief {
  fen: string; turn: Color; phase: 'opening' | 'middle' | 'end'
  verdict: string; score: string; cpWhite: number; depth: number
  material: string; threat: Threat | null; candidates: Candidate[]
  hanging: Record<Color, { square: Square; type: string; gain: number }[]>
  weak: Record<Color, string[]>; strong: Record<Color, string[]>; worst: Record<Color, { square: Square; type: string } | null>
  plans: Record<Color, string[]>; avoid: string[]
}

/** The opponent's threat: what they would play if it were their move, when it really gains something. */
export async function findThreat(engine: Engine, fen: string, main: Analysis, o: AnalyseOptions = {}): Promise<Threat | null> {
  const p = passTurn(fen)
  if (!p) return null
  const l = (await engine.analyse(p, { depth: 12, movetime: 1200, signal: o.signal })).lines[0]
  if (!l?.pv.length) return null
  const swing = toCp(l) - toCp(flip(main.lines[0]))
  const gain = lineGain(p, l.pv, 6)
  const mate = l.mate !== undefined && l.mate > 0 ? l.mate : undefined
  if (!mate && (swing < 120 || gain < 0.9)) return null
  return { uci: l.pv[0], san: playLine(p, [l.pv[0]])[0].san, line: lineToText(p, l.pv, 6), pv: l.pv, gain, mate, motifs: lineMotifs(p, l.pv), swing }
}

const s = (a: unknown[]) => (a.length > 1 ? 's' : '')

function sideNotes(fen: string, c: Color, phase: string) {
  const weak: string[] = [], strong: string[] = [], plans: string[] = []
  const foe = other(c), st = pawnStructure(fen, c), fst = pawnStructure(fen, foe)
  const ks = kingSafety(fen, c), fks = kingSafety(fen, foe), f = files(fen), m = material(fen)
  if (st.isolated.length) weak.push(`Isolated pawn${s(st.isolated)} on ${list(st.isolated)}: no pawn can protect ${st.isolated.length > 1 ? 'them' : 'it'}.`)
  if (st.doubled.length) weak.push(`Doubled pawns, with the rear one on ${list(st.doubled)}.`)
  if (st.backward.length) weak.push(`Backward pawn${s(st.backward)} on ${list(st.backward)}: the enemy controls the square in front.`)
  if (phase !== 'end' && ks.danger >= 4) weak.push(`The king on ${ks.square} is exposed${ks.openFiles.length ? `, with open lines on the ${list(ks.openFiles)} file${s(ks.openFiles)}` : ''}${ks.attackers ? `, and ${ks.attackers} enemy piece${ks.attackers > 1 ? 's' : ''} aim${ks.attackers > 1 ? '' : 's'} at it` : ''}.`)
  if (phase === 'opening' && developed(fen, c) + 1 < developed(fen, foe)) weak.push('Behind in development.')
  const h = phase === 'end' ? [] : holes(fen, c).slice(0, 3)
  if (h.length) weak.push(`Pawns no longer guard ${list(h)}; an enemy knight would like to settle there.`)
  for (const b of bishops(fen, c)) if (b.bad) weak.push(`The bishop on ${b.square} is restricted by ${b.sameColour} own pawns on its colour.`)
  if (st.passed.length) { strong.push(`Passed pawn${s(st.passed)} on ${list(st.passed)}.`); plans.push(`Support the passed pawn on ${st.passed[0]}${m[c].r ? ' and put a rook behind it' : ''}.`) }
  const op = outposts(fen, c), occ = op.find((o) => o.occupied === 'n' || o.occupied === 'b')
  if (occ) strong.push(`The ${PIECE[occ.occupied!]} on ${occ.square} stands on an outpost.`)
  else if (op.length && m[c].n) { strong.push(`${op[0].square} is available as an outpost.`); plans.push(`Bring a knight to ${op[0].square}.`) }
  if (m[c].b === 2 && m[foe].b < 2) { strong.push('The bishop pair.'); plans.push('Open the position for the two bishops; avoid blocked pawn chains.') }
  if (m[foe].b === 2 && m[c].b < 2) plans.push('Keep the position closed or trade one of the enemy bishops.')
  const sp = space(fen, c) - space(fen, foe)
  if (sp >= 3) { strong.push('More space in the centre.'); plans.push('Avoid trades: the cramped side suffers more with all pieces on.') }
  else if (sp <= -3) plans.push('Trade a pair of minor pieces to ease the lack of space.')
  if (fks.danger >= 4 && phase !== 'end') plans.push(`Attack the king on ${fks.square}: bring the pieces that are not taking part yet.`)
  if (m[c].r && f.open.length) plans.push(`Contest the open ${f.open[0]}-file with a rook.`)
  else if (m[c].r && f.half[c].length) plans.push(`Put a rook on the half-open ${f.half[c][0]}-file.`)
  const tgt = [...fst.isolated, ...fst.backward]
  if (tgt.length) plans.push(`Attack the weak pawn on ${tgt[0]} after blockading the square in front of it.`)
  if (phase === 'opening' && !ks.castled && 'de'.includes(ks.square[0])) plans.unshift('Finish development and castle before starting an operation.')
  if (phase === 'end') plans.push('Activate the king.')
  const worst = activity(fen, c).find((a) => a.score < 0.35) ?? null
  if (worst && phase !== 'opening') plans.push(`Improve the ${PIECE[worst.type]} on ${worst.square}, the least active piece.`)
  return { weak, strong, plans: plans.slice(0, 4), worst: worst ? { square: worst.square, type: PIECE[worst.type] } : null }
}

export async function buildBrief(engine: Engine, fen: string, o: AnalyseOptions = {}): Promise<Brief> {
  const a = await engine.analyse(fen, { depth: 16, movetime: 3000, ...o, multipv: Math.max(3, o.multipv ?? 4) })
  if (a.aborted) throw new DOMException('Stopped', 'AbortError')
  return briefFrom(engine, a, o)
}

export async function briefFrom(engine: Engine, a: Analysis, o: AnalyseOptions = {}): Promise<Brief> {
  const fen = a.fen, turn = turnOf(fen), phase = phaseOf(fen), top = a.lines[0]
  const threat = top.pv.length ? await findThreat(engine, fen, a, { signal: o.signal }) : null
  const white = top.mate === 0 ? { mate: turn === 'w' ? -1 : 1 } : forWhite(top, turn)
  const candidates = a.lines.filter((l) => l.pv.length).map((l): Candidate => {
    const m = playLine(fen, [l.pv[0]])[0]
    return { uci: l.pv[0], san: m.san, score: scoreText(forWhite(l, turn)), cp: toCp(l), line: lineToText(fen, l.pv, 10), pv: l.pv, why: describeMove(m), motifs: lineMotifs(fen, l.pv) }
  })
  const n = { w: sideNotes(fen, 'w', phase), b: sideNotes(fen, 'b', phase) }
  const avoid: string[] = []
  if (threat) avoid.push(`Any move that ignores ${threat.san}${threat.mate ? ', which leads to mate' : ''}.`)
  if (candidates.length > 1 && candidates[0].cp - candidates[1].cp > 150) avoid.push(`Playing on general grounds: even the second-best move, ${candidates[1].san}, is much worse. This moment asks for exact calculation.`)
  pins(fen).filter((p) => p.color === turn).slice(0, 2).forEach((p) => avoid.push(`Relying on the piece on ${p.pinned}: it is pinned from ${p.by}.`))
  if (phase !== 'end' && kingSafety(fen, turn).danger >= 3) avoid.push('Pawn moves in front of your own king without a concrete reason.')
  if (!avoid.length) avoid.push('Rushing. Nothing is forced, so improve a piece and keep your structure intact.')
  const hg = (c: Color) => hanging(fen, c).map((x) => ({ square: x.square, type: PIECE[x.type], gain: x.gain }))
  return {
    fen, turn, phase, verdict: verdict(white), score: scoreText(white), cpWhite: toCp(white), depth: top.depth,
    material: materialText(fen), threat, candidates, hanging: { w: hg('w'), b: hg('b') },
    weak: { w: n.w.weak, b: n.b.weak }, strong: { w: n.w.strong, b: n.b.strong }, worst: { w: n.w.worst, b: n.b.worst }, plans: { w: n.w.plans, b: n.b.plans }, avoid,
  }
}

export interface Section { title: string; body: string[]; squares?: Square[]; arrows?: string[]; lines?: { text: string; pv: string[]; score?: string }[] }
export type Level = 1 | 2 | 3 | 4
export const LEVEL_NAMES: Record<Level, string> = { 1: 'Simple', 2: 'Intermediate', 3: 'Advanced', 4: 'Deep' }
const PHASE_TEXT = { opening: 'This is still the opening: development, centre and king safety come first.', middle: 'This is a middlegame: look at king safety first, then at loose pieces, then at plans.', end: 'This is an endgame: king activity and passed pawns decide.' }

export function explain(b: Brief, level: Level): Section[] {
  const me = b.turn, foe = other(me), opp = SIDE(foe), out: Section[] = []
  const top = b.candidates[0]
  if (!top) return [{ title: 'The game is over', body: [`${b.verdict}.`] }]
  out.push({ title: 'What is happening', body: [`${SIDE(me)} to move. ${b.verdict}. ${b.material}`, ...(level >= 2 ? [PHASE_TEXT[b.phase]] : [])] })
  const t = b.threat
  out.push(t
    ? { title: `What ${opp} threatens`, body: [`${t.san}${t.mate ? `, with mate in ${t.mate}` : `, winning material worth about ${Math.round(t.gain)} pawn${t.gain >= 1.5 ? 's' : ''}`}.${level >= 2 && t.motifs.length ? ` The idea ${list(t.motifs.slice(0, 2).map((m) => MOTIF_TEXT[m]))}.` : ''}`], arrows: [t.uci], lines: level >= 2 ? [{ text: t.line, pv: t.pv }] : undefined }
    : { title: `What ${opp} threatens`, body: ['Nothing immediate. Your position would hold even if you passed, so you have time to improve it.'] })
  const loose = (c: Color) => list(b.hanging[c].map((h) => `the ${h.type} on ${h.square}`))
  if (b.hanging[me].length) out.push({ title: 'Your loose pieces', body: [`Not sufficiently protected: ${loose(me)}.`], squares: b.hanging[me].map((h) => h.square) })
  if (b.hanging[foe].length) out.push({ title: 'Targets', body: [`${opp} has loose material: ${loose(foe)}. Check whether you can simply take it.`], squares: b.hanging[foe].map((h) => h.square) })
  if (level === 1) {
    out.push({ title: 'Main idea', body: [`The engine prefers ${top.san}. ${top.why[0]}`], arrows: [top.uci] })
    out.push({ title: 'What to avoid', body: [b.avoid[0]] })
    return out
  }
  out.push({ title: 'Candidate moves', body: b.candidates.slice(0, level === 2 ? 3 : 5).map((c) => `${c.san} (${c.score}). ${c.why.slice(0, level === 2 ? 1 : 2).join(' ')}`), arrows: b.candidates.slice(0, 3).map((c) => c.uci) })
  out.push({ title: 'Tactics', body: [top.motifs.length ? `There is a tactical point in the main line: it ${list(top.motifs.map((m) => MOTIF_TEXT[m]))}.` : 'No forced tactical win. Still go through every check, capture and threat before you move.'] })
  const imb = (c: Color) => [...b.strong[c], ...b.weak[c]].map((x) => `${SIDE(c)}: ${x}`)
  const pos = [...imb(me), ...imb(foe)]
  out.push({ title: 'Strengths and weaknesses', body: pos.length ? pos.slice(0, level === 2 ? 4 : 12) : ['The structure is healthy on both sides.'] })
  const w = b.worst[me]
  if (w) out.push({ title: 'Piece to improve', body: [`Your ${w.type} on ${w.square} does the least. Ask where it would like to stand and how many moves that takes.`], squares: [w.square] })
  out.push({ title: 'Plan', body: b.plans[me].length ? b.plans[me].slice(0, level === 2 ? 2 : 4) : ['Improve your least active piece and keep the tension.'] })
  if (level >= 3) {
    out.push({ title: `${opp}’s plan`, body: b.plans[foe].length ? b.plans[foe].slice(0, 3) : ['Waiting. Look for a second weakness to attack.'] })
    out.push({ title: 'What to calculate', body: [forcing(b)], lines: b.candidates.slice(0, level === 3 ? 2 : 5).map((c) => ({ text: c.line, pv: c.pv, score: c.score })) })
  }
  if (level === 4) {
    out.push({ title: 'Reading the main line', body: narrate(b.fen, top.pv) })
    const d = b.candidates.length > 1 ? top.cp - b.candidates[1].cp : 999
    out.push({ title: 'How critical is this moment', body: [d > 150 ? `Only ${top.san} keeps the result. Spend your time here.` : d > 50 ? `${top.san} is clearly the best, but other moves stay playable.` : 'Several moves are about equal. Choose the one whose plan you understand.', `Engine depth ${b.depth}. The number assumes perfect play; it is not a plan. The plan above is read from the structure on the board.`] })
  }
  out.push({ title: 'What to avoid', body: b.avoid })
  return out
}

function forcing(b: Brief): string {
  const ms = b.candidates.filter((c) => /[+x#]/.test(c.san)).map((c) => c.san)
  return ms.length ? `Start with the forcing moves: ${list(ms.slice(0, 3))}. Follow each line until no captures or checks remain, then judge.` : 'The best moves are quiet, so compare the resulting positions. For each one, look for the strongest reply.'
}
/** Step-by-step commentary of an engine line. */
export const narrate = (fen: string, pv: string[], plies = 8): string[] => playLine(fen, pv.slice(0, plies)).map((m, i, all) => `${lineToText(m.before, [m.lan])}: ${m.captured && all[i - 1]?.captured && all[i - 1].to === m.to ? `It recaptures on ${m.to}.` : describeMove(m)[0]}`)
