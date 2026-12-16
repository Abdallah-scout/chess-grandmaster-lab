import { tr } from '../i18n'
import { lineToText, other, playLine } from '../core/game'
import type { Engine } from '../engine/engine'
import { flip, forWhite, scoreText, toCp, winPct } from '../engine/uci'
import { describeMove } from './describe'
import type { Brief, Threat } from './explain'
import { SIDE } from './features'

export interface Feedback { ok: boolean; partial?: boolean; text: string[]; arrows?: string[] }
export type StepId = 'threat' | 'candidates' | 'choose' | 'reply' | 'evaluate' | 'reveal'
export const STEPS: StepId[] = ['threat', 'candidates', 'choose', 'reply', 'evaluate', 'reveal']

export function question(step: StepId, b: Brief, chosen?: string): string {
  const me = SIDE(b.turn), opp = SIDE(other(b.turn))
  switch (step) {
    case 'threat': return tr`You are playing ${me}. Before choosing your move, find ${opp}’s most dangerous threat. Play it on the board as if it were ${opp}’s turn, or say that there is no serious threat.`
    case 'candidates': return tr`Name three candidate moves. Enter them on the board one by one. Start with checks, captures and threats.`
    case 'choose': return tr`Now decide. Which of your candidates do you play?`
    case 'reply': return tr`You chose ${chosen}. What is ${opp}’s strongest answer? Play it on the board.`
    case 'evaluate': return tr`Follow the line in your head. Who stands better at the end?`
    case 'reveal': return tr`Compare your thinking with the engine.`
  }
}

const threatCp = (t: Threat) => (t.mate ? 10000 - t.mate * 10 : t.swing)

/** `uci` is the threat the player entered, or null for "no serious threat". `threatFen` is the position with the opponent to move. */
export async function judgeThreat(engine: Engine, b: Brief, uci: string | null, threatFen: string | null): Promise<Feedback> {
  const t = b.threat, opp = SIDE(other(b.turn))
  const mv = uci && threatFen ? playLine(threatFen, [uci])[0] : undefined
  if (!t) {
    if (!mv) return { ok: true, text: [tr`Correct. There is no immediate threat, so you can follow your own plan.`] }
    return { ok: false, partial: true, text: [tr`${mv.san} is not a serious threat: your position holds even if you pass. Looking for it was still the right habit.`] }
  }
  if (!mv) return { ok: false, text: [tr`There is one: ${t.san} ${t.mate ? tr`leads to mate` : tr`wins material`}. ${t.line}`, tr`Habit to build: after every enemy move ask what it would do if you passed.`], arrows: [t.uci] }
  if (uci === t.uci) return { ok: true, text: [tr`Good. ${t.san} is the main threat${t.mate ? tr` (mate in ${t.mate})` : ''}. ${t.line}`], arrows: [t.uci] }
  const v = toCp(flip((await engine.analyse(mv.after, { depth: 12, movetime: 800 })).lines[0])) + b.cpWhite * (b.turn === 'w' ? 1 : -1)
  if (v >= threatCp(t) - 80) return { ok: true, text: [tr`Good. ${mv.san} is about as strong as ${t.san}, the engine’s choice.`], arrows: [uci!] }
  return { ok: false, partial: v > 100, text: [tr`${mv.san} is less dangerous than ${t.san}. ${opp} would play ${t.line}`], arrows: [t.uci] }
}

export interface CandidateJudgement extends Feedback { scores: { uci: string; san: string; loss: number; score: string }[]; hit: boolean }
/** Scores every candidate with the engine. `loss` is the drop in expected result, in points out of 100. */
export async function judgeCandidates(engine: Engine, b: Brief, ucis: string[]): Promise<CandidateJudgement> {
  const best = b.candidates[0]
  const a = await engine.analyse(b.fen, { depth: 14, movetime: 2500, multipv: ucis.length, searchmoves: ucis })
  const lines = a.lines.filter((l) => l.pv[0])
  const top = Math.max(Math.abs(best.cp) > 5000 ? (best.cp > 0 ? 100 : 0) : winPct({ cp: best.cp }), ...lines.map((l) => winPct(l)))
  const scores = lines.map((l) => ({ uci: l.pv[0], san: playLine(b.fen, [l.pv[0]])[0].san, loss: top - winPct(l), score: scoreText(forWhite(l, b.turn)) })).sort((x, y) => x.loss - y.loss)
  const hit = ucis.includes(best.uci) || (scores[0]?.loss ?? 99) < 2
  const good = scores.filter((x) => x.loss < 5).length
  return { ok: hit, partial: good > 0, hit, scores, text: [hit ? tr`Your list contains a top move.` : tr`The strongest move is missing from your list. It will be shown at the end.`, tr`${good} of ${scores.length} candidates are fully playable.`, ...(hit ? [] : [hint(b)])] }
}

/** A nudge that does not give the move away. */
export function hint(b: Brief): string {
  const t = b.candidates[0]
  if (t.san.includes('#') || t.motifs.includes('mate')) return tr`Hint: look at every check. There is a forced finish.`
  if (t.san.includes('+')) return tr`Hint: one of the checks deserves a closer look.`
  if (t.san.includes('x')) return tr`Hint: go through all captures, even those that look like they lose material.`
  if (b.threat) return tr`Hint: your move has to deal with the threat first.`
  if (t.motifs.length) return tr`Hint: there is a quiet-looking move with a double purpose.`
  const names: Record<string, string> = { N: tr`your knights`, B: tr`your bishops`, R: tr`your rooks`, Q: tr`your queen`, K: tr`your king`, O: tr`your king` }
  return tr`Hint: think about ${names[t.san[0]] ?? tr`your pawn moves`}.`
}

export async function judgeReply(engine: Engine, fenAfter: string, uci: string): Promise<Feedback & { best: string; pv: string[] }> {
  const l = (await engine.analyse(fenAfter, { depth: 14, movetime: 2000 })).lines[0], best = playLine(fenAfter, [l.pv[0]])[0]
  const line = lineToText(fenAfter, l.pv, 6), base = { arrows: [l.pv[0]], best: best.san, pv: l.pv }
  if (uci === l.pv[0]) return { ok: true, text: [tr`Yes, ${best.san} is the critical answer. ${line}`], ...base }
  const mv = playLine(fenAfter, [uci])[0]
  const r = (await engine.analyse(mv.after, { depth: 13, movetime: 1000 })).lines[0]
  const loss = winPct(l) - (r.mate === 0 ? 100 : winPct(flip(r)))
  if (loss < 4) return { ok: true, text: [tr`${mv.san} is about as strong as ${best.san}. ${line}`], ...base }
  return { ok: false, text: [tr`${mv.san} lets you off. The critical answer is ${best.san}. ${describeMove(best)[0]} ${line}`], ...base }
}

export type Verdict = 'white' | 'equal' | 'black'
export const trueVerdict = (cpWhite: number): Verdict => (cpWhite > 70 ? 'white' : cpWhite < -70 ? 'black' : 'equal')
export function judgeVerdict(cpWhite: number, v: Verdict): Feedback {
  const t = trueVerdict(cpWhite), name = { white: tr`White is better`, black: tr`Black is better`, equal: tr`it is about equal` }
  const close = Math.abs(Math.abs(cpWhite) - 70) < 40
  const score = Math.abs(cpWhite) > 5000 ? tr`forced mate` : scoreText({ cp: cpWhite })
  return t === v ? { ok: true, text: [tr`Right, ${name[t]} (${score}).`] } : { ok: false, partial: close, text: [tr`The engine says ${name[t]} (${score}).${close ? tr` It is a close call.` : ''}`] }
}
