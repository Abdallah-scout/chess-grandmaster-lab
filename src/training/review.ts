import { tr } from '../i18n'
import { Chess, type Color } from 'chess.js'
import { Game, lineToText, playLine, type Node } from '../core/game'
import { describeMove, lineGain, lineMotifs, MOTIF_TEXT, list, type Motif } from '../coach/describe'
import { PIECE, activity, hanging, kingSafety, pawnStructure, VAL } from '../coach/features'
import { afterMove, badgeOf, grade, isError, whiteScore, DEFAULT_THRESHOLDS, GRADES, type BadgeKind, type Grade, type Thresholds } from '../engine/classify'
import type { Engine } from '../engine/engine'
import { bookMoves, phaseOf } from '../engine/opponents'
import { scoreText, toCp, winPct, type Analysis, type Score } from '../engine/uci'

export type Category = 'tactical' | 'missed' | 'opening' | 'positional' | 'exchange' | 'endgame' | 'time'
export const CATEGORY: Record<Category, string> = { tactical: tr`Tactical oversight`, missed: tr`Missed opportunity`, opening: tr`Opening error`, positional: tr`Positional misjudgement`, exchange: tr`Poor exchange`, endgame: tr`Endgame inaccuracy`, time: tr`Time trouble` }

export interface MoveReview {
  ply: number; color: Color; san: string; uci: string; fen: string; grade: Grade; drop: number; cpLoss: number; book?: boolean; badge?: BadgeKind
  score: Score /* after the move, White's view */; best: string; bestSan: string; pv: string[]; reply: string[]
  category?: Category; timeTrouble?: boolean; themes: string[]; clock?: number; spent?: number
}
export interface SideSummary { counts: Record<Grade, number>; avgDrop: number; avgCpLoss: number; moves: number; categories: Partial<Record<Category, number>>; timeErrors: number }
/** `auto`: made quietly after the game. The review page still asks for your own opinion first. */
export interface GameReview { auto?: boolean; ts: number; depth: number; engine: string; thresholds: Thresholds; start: Score; moves: MoveReview[]; w: SideSummary; b: SideSummary }

/** Analyses every position once; a move is judged by comparing the position before with the position after it. */
export async function reviewGame(engine: Engine, game: Game, o: { depth?: number; movetime?: number; thresholds?: Thresholds; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {}): Promise<GameReview> {
  const nodes = game.mainline(), thresholds = o.thresholds ?? DEFAULT_THRESHOLDS
  if (!nodes.length) throw new Error(tr`This game has no moves to review.`)
  const an: Analysis[] = []
  // the second line matters only where the played move is the first choice (for "great"): search the other moves once, which costs far less than MultiPV 2
  const withSecond = async (b: Analysis, i: number): Promise<Analysis> => {
    const n = nodes[i], best = b.lines[0]
    if (!n || !best || best.pv[0] !== n.uci || b.lines[1] || bookMoves(n.parent!.fen).some((x) => x.uci === n.uci)) return b // book moves are book, whatever the second line
    const others = new Chess(n.parent!.fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')).filter((u) => u !== n.uci)
    if (!others.length) return b
    const a2 = await engine.analyse(n.parent!.fen, { depth: Math.min(o.depth ?? 14, 10), movetime: Math.min(o.movetime ?? 1500, 700), searchmoves: others, signal: o.signal })
    if (o.signal?.aborted || a2.aborted) throw new DOMException(tr`Review stopped.`, 'AbortError')
    return a2.lines[0] ? { ...b, lines: [...b.lines, { ...a2.lines[0], multipv: 2 }] } : b
  }
  for (const [i, fen] of [game.root.fen, ...nodes.map((n) => n.fen)].entries()) {
    const a = await engine.analyse(fen, { depth: o.depth ?? 14, movetime: o.movetime ?? 1500, signal: o.signal })
    if (o.signal?.aborted || a.aborted) throw new DOMException(tr`Review stopped.`, 'AbortError')
    an.push(await withSecond(a, i))
    o.onProgress?.(i + 1, nodes.length + 1)
  }
  const clocks = { w: undefined, b: undefined } as Record<Color, number | undefined>
  const firstClock = Math.max(...nodes.slice(0, 2).map((n) => n.clock ?? 0))
  const moves = nodes.map((n, i): MoveReview => {
    const color = n.move!.color, before = an[i], after = an[i + 1], prev = clocks[color]
    if (n.clock !== undefined) clocks[color] = n.clock
    const r = judge(n, before, after, thresholds)
    const timeTrouble = n.clock !== undefined && firstClock > 0 && n.clock < Math.max(20, firstClock * 0.1)
    return { ...r, ply: i + 1, color, score: whiteScore(after, color === 'w' ? 'b' : 'w'), clock: n.clock, spent: prev !== undefined && n.clock !== undefined ? Math.max(0, prev - n.clock) : undefined, timeTrouble: timeTrouble || undefined }
  })
  return { ts: Date.now(), depth: o.depth ?? 14, engine: engine.info.name, thresholds, start: whiteScore(an[0], game.root.fen.includes(' w ') ? 'w' : 'b'), moves, w: summary(moves, 'w'), b: summary(moves, 'b') }
}

/** The move and what followed it in the game, up to five half-moves. */
const ahead = (n: Node) => { const out: string[] = []; for (let x: Node | undefined = n; x && out.length < 5; x = x.children[0]) out.push(x.uci!); return out }

type Judged = Omit<MoveReview, 'ply' | 'color' | 'score' | 'clock' | 'spent' | 'timeTrouble'>
export function judge(n: Node, before: Analysis, after: Analysis, t: Thresholds): Judged {
  const fen = n.parent!.fen, m = n.move!, best = before.lines[0], bestUci = best.pv[0] ?? n.uci!
  const g = grade(best, afterMove(after), bestUci === n.uci, t)
  const book = bookMoves(fen).some((b) => b.uci === n.uci)
  const out: Judged = { san: n.san!, uci: n.uci!, fen, ...g, best: bestUci, bestSan: playLine(fen, [bestUci])[0]?.san ?? '', pv: best.pv.slice(0, 12), reply: after.lines[0]?.pv.slice(0, 12) ?? [], themes: [], book: book || undefined }
  if (book && isError(g.grade) && g.drop < t.mistake) out.grade = 'good' // shallow search versus established theory
  out.badge = badgeOf(fen, n.uci!, before, after, out.grade, book, { recapture: !!m.captured && n.parent!.move?.to === m.to && !!n.parent!.move.captured, played: ahead(n) })
  if (!isError(out.grade)) return out
  const phase = phaseOf(fen)
  const replyWins = out.reply.length > 0 && (after.lines[0].mate! > 0 || lineGain(n.fen, out.reply, 6) >= 0.9)
  const bestWins = best.mate! > 0 || lineGain(fen, out.pv, 6) >= 0.9
  if (replyWins && toCp(afterMove(after)) < toCp(best) - 80) { out.category = 'tactical'; out.themes = ['defensiveMove', ...lineMotifs(n.fen, out.reply)] }
  else if (bestWins) { out.category = 'missed'; out.themes = lineMotifs(fen, out.pv) }
  else if (phase === 'opening') out.category = 'opening'
  else if (phase === 'end') out.category = 'endgame'
  else if (m.captured && VAL[m.captured] >= VAL[m.piece] - 0.5 && m.captured !== 'p') out.category = 'exchange'
  else out.category = 'positional'
  return out
}

function summary(ms: MoveReview[], c: Color): SideSummary {
  const mine = ms.filter((m) => m.color === c), own = mine.filter((m) => !m.book), errs = mine.filter((m) => isError(m.grade))
  const categories: SideSummary['categories'] = {}
  for (const e of errs) if (e.category) categories[e.category] = (categories[e.category] ?? 0) + 1
  const avg = (f: (m: MoveReview) => number) => (own.length ? own.reduce((n, m) => n + f(m), 0) / own.length : 0)
  return { counts: Object.fromEntries(GRADES.map((g) => [g, mine.filter((m) => m.grade === g).length])) as Record<Grade, number>, avgDrop: avg((m) => m.drop), avgCpLoss: avg((m) => m.cpLoss), moves: mine.length, categories, timeErrors: errs.filter((m) => m.timeTrouble).length }
}

// ---- learning report ----
export interface Lesson { heading: string; played: string; preferred: string; why: string[]; opponent: string; continuation: { text: string; pv: string[] }; principle: string; exercise: { text: string; to: string } }

const THEME_PRINCIPLE: Partial<Record<Motif, string>> = {
  fork: tr`Before moving, look for squares from which one enemy piece could hit two of yours.`, pin: tr`Pieces on the same line as your king or queen are targets. Step out of pins early.`,
  discoveredAttack: tr`When two enemy pieces stand on one line with yours, the front one can move with tempo.`, hangingPiece: tr`Count attackers and defenders of every piece after each move.`,
  backRankMate: tr`Give the king an escape square before the heavy pieces leave the back rank.`, mate: tr`King safety outranks everything. Check every enemy check before you commit.`, promotion: tr`A far advanced pawn is worth a piece. Stop it early.`,
}
const CAT_PRINCIPLE: Record<Category, string> = {
  tactical: tr`Ask what the opponent’s best reply is before you play your move.`, missed: tr`Go through checks, captures and threats on every move, also when the position looks quiet.`,
  opening: tr`Develop, fight for the centre and castle before you start anything else.`, positional: tr`When nothing is forced, improve your worst piece and do not create weaknesses.`,
  exchange: tr`Trade only if what remains on the board favours you.`, endgame: tr`In endgames activate the king and calculate pawn races exactly.`, time: tr`Spend time on critical moments and decide quickly when several moves are equal.`,
}
export function exerciseFor(category: Category | undefined, themes: string[]): { text: string; to: string } {
  const th = themes.find((t) => t !== 'defensiveMove' && t !== 'mate')
  if (category === 'tactical') return { text: th ? tr`Defensive puzzles and ${th === 'hangingPiece' ? 'loose-piece' : MOTIF_LABEL[th] ?? th} puzzles` : tr`Defensive puzzles`, to: `/tactics?theme=${th === 'backRankMate' ? th : 'defensiveMove'}` }
  if (category === 'missed') return { text: tr`Puzzles on the pattern you missed${th ? `: ${MOTIF_LABEL[th] ?? th}` : ''}`, to: `/tactics?theme=${th ?? (themes.includes('mate') ? 'mateIn2' : 'fork')}` }
  if (category === 'opening') return { text: tr`Opening recall in your repertoire`, to: '/openings' }
  if (category === 'endgame') return { text: tr`Endgame positions against the engine`, to: '/endgames' }
  return { text: tr`Positional exercises`, to: '/strategy' }
}
const MOTIF_LABEL: Record<string, string> = { fork: 'fork', pin: 'pin', discoveredAttack: tr`discovered attack`, backRankMate: tr`back rank`, promotion: 'promotion', hangingPiece: tr`loose piece` }

/** Explains an error with facts that are checked on the board before and after the move. */
export function lessonFor(r: MoveReview): Lesson {
  const m = playLine(r.fen, [r.uci])[0], me = m.color, why: string[] = []
  const drop = tr`Your expected result fell by ${Math.round(r.drop)} points out of 100 (evaluation now ${scoreText(r.score)}).`
  const reply = playLine(m.after, r.reply.slice(0, 1))[0]
  const hung = hanging(m.after, me), hungBefore = new Set(hanging(r.fen, me).map((h) => h.square))
  const fresh = hung.find((h) => !hungBefore.has(h.square)) ?? hung[0]
  if (reply?.san.endsWith('#')) why.push(tr`It allows ${reply.san}.`)
  else if (fresh) why.push(tr`${hungBefore.has(fresh.square) ? tr`It leaves` : tr`After it`} the ${PIECE[fresh.type]} on ${fresh.square} ${hungBefore.has(fresh.square) ? tr`without enough protection` : tr`is not sufficiently protected`}.`)
  const rm = lineMotifs(m.after, r.reply).filter((x) => x !== 'hangingPiece')
  if (rm.length && r.category === 'tactical') why.push(tr`The reply ${list(rm.map((x) => MOTIF_TEXT[x]))}.`)
  if (r.category === 'missed') { const bm = lineMotifs(r.fen, r.pv); why.push(tr`You had ${r.bestSan}, which ${bm.length ? list(bm.map((x) => MOTIF_TEXT[x])) : tr`wins material by force`}.`) }
  const s0 = pawnStructure(r.fen, me), s1 = pawnStructure(m.after, me)
  if (s1.isolated.length > s0.isolated.length) why.push(tr`It leaves you with an isolated pawn.`)
  else if (s1.doubled.length > s0.doubled.length) why.push(tr`It doubles your pawns.`)
  else if (s1.backward.length > s0.backward.length) why.push(tr`It leaves a backward pawn behind.`)
  if (kingSafety(m.after, me).danger - kingSafety(r.fen, me).danger > 1.2) why.push(tr`It weakens the cover of your king.`)
  const best = playLine(r.fen, [r.best])[0]
  if (best && r.category !== 'missed' && r.category !== 'tactical') {
    const score = (f: string, sq: string) => activity(f, me).find((a) => a.square === sq)?.score
    const a = score(m.after, m.to), b = score(best.after, best.to)
    if (a !== undefined && b !== undefined && b - a > 0.25) why.push(tr`On ${best.to} your piece would have been much more active than on ${m.to}.`)
    if (r.category === 'exchange') why.push(tr`The trade helped your opponent more than you.`)
  }
  why.push(drop)
  const th = r.themes.find((t) => THEME_PRINCIPLE[t as Motif])
  return {
    heading: r.category ? CATEGORY[r.category] : tr`Better move available`,
    played: r.san, preferred: best ? `${r.bestSan}. ${describeMove(best).slice(0, 2).join(' ')}` : r.bestSan, why,
    opponent: reply ? `${reply.san}. ${describeMove(reply)[0]} ${lineToText(m.after, r.reply, 6)}` : tr`The game ended here.`,
    continuation: { text: lineToText(r.fen, r.pv, 10), pv: r.pv },
    principle: r.timeTrouble ? CAT_PRINCIPLE.time : (th && THEME_PRINCIPLE[th as Motif]) || CAT_PRINCIPLE[r.category ?? 'positional'],
    exercise: exerciseFor(r.category, r.themes),
  }
}

/** The moments worth finding yourself: your real errors plus large swings you could have used. */
export const criticalMoments = (r: GameReview, c: Color | null, max = 8): MoveReview[] =>
  r.moves.filter((m) => (!c || m.color === c) && (m.grade === 'mistake' || m.grade === 'blunder' || (m.grade === 'inaccuracy' && m.drop >= r.thresholds.good + 2))).sort((a, b) => b.drop - a.drop).slice(0, max).sort((a, b) => a.ply - b.ply)

/** Compares the moves a player marked as critical with the engine's list. One move of tolerance. */
export function compareSelfReview(r: GameReview, c: Color | null, marks: number[]) {
  const crit = criticalMoments(r, c), used = new Set<number>()
  const hits = crit.filter((m) => { const k = marks.find((p) => !used.has(p) && Math.abs(p - m.ply) <= (p === m.ply ? 0 : 1)); if (k === undefined) return false; used.add(k); return true })
  const extra = marks.filter((p) => !used.has(p))
  const precision = marks.length ? hits.length / marks.length : crit.length ? 0 : 1, recall = crit.length ? hits.length / crit.length : marks.length ? 0.5 : 1
  return { crit, hits, missed: crit.filter((m) => !hits.includes(m)), extra, score: precision + recall ? (2 * precision * recall) / (precision + recall) : 0 }
}
export const winOf = (s: Score) => winPct(s)
