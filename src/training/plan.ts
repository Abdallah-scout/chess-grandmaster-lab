import { tr } from '../i18n'
import type { Skill } from '../db/db'
import { priority, type Stat } from './skills'

export type ActivityId = 'tactics' | 'review' | 'calculation' | 'opening' | 'endgame' | 'strategy' | 'visualization' | 'analyse' | 'play' | 'coach' | 'rest'
export interface PlanBlock { id: string; activity: ActivityId; minutes: number; title: string; objective: string; why: string; to: string; measure: string; next: string; done: boolean }
export interface Activity { id: ActivityId; title: string; skills: Skill[]; to: string; min: number; share: number; measure: string; next: string }
export const ACTIVITIES: Record<Exclude<ActivityId, 'rest'>, Activity> = {
  review: { id: 'review', title: tr`Review due positions`, skills: [], to: '/review', min: 5, share: 0, measure: tr`Share of positions remembered`, next: tr`Forgotten positions return today; the others move further out.` },
  tactics: { id: 'tactics', title: tr`Tactics`, skills: ['tactics'], to: '/tactics', min: 10, share: 1.1, measure: tr`Solved on the first try, against the difficulty`, next: tr`Replay every miss once before you stop.` },
  calculation: { id: 'calculation', title: tr`Calculation`, skills: ['calculation'], to: '/calculation', min: 10, share: 1, measure: tr`Candidate quality, line accuracy and depth`, next: tr`Raise the depth only when accuracy stays above 70%.` },
  opening: { id: 'opening', title: tr`Opening repertoire`, skills: ['opening'], to: '/openings', min: 10, share: 0.7, measure: tr`Moves recalled without help`, next: tr`Read the plan of the line you missed most.` },
  endgame: { id: 'endgame', title: tr`Endgame technique`, skills: ['endgame'], to: '/endgames', min: 10, share: 0.9, measure: tr`Result kept in every position`, next: tr`Play the same ending from the other side.` },
  strategy: { id: 'strategy', title: tr`Positional play`, skills: ['strategy'], to: '/strategy', min: 10, share: 0.8, measure: tr`Plans and features identified`, next: tr`Look for the same feature in your last game.` },
  visualization: { id: 'visualization', title: tr`Visualization`, skills: ['visualization'], to: '/visualization', min: 5, share: 0.5, measure: tr`Correct answers without the board`, next: tr`Add one ply when you reach 80%.` },
  analyse: { id: 'analyse', title: tr`Review one of your games`, skills: ['analysis', 'practical'], to: '/games', min: 15, share: 0.9, measure: tr`Critical moments you found yourself`, next: tr`Train the exercises created from your mistakes.` },
  play: { id: 'play', title: tr`Serious training game`, skills: ['practical', 'time'], to: '/play', min: 15, share: 0.9, measure: tr`Average loss per move and time use`, next: tr`Review the game before you play the next one.` },
  coach: { id: 'coach', title: tr`Think with the coach`, skills: ['calculation', 'strategy'], to: '/coach', min: 10, share: 0.4, measure: tr`Threats, candidates and replies found`, next: tr`Write one sentence about what you overlooked.` },
}

export interface PlanInput {
  minutes: number; day: string; skills: Record<Skill, Stat>; themes: Stat[]; due: number; unreviewedGames: number; recent: ActivityId[] /* yesterday's activities */
  focus?: Partial<Record<Skill, number>> /* program phase emphasis */; rest?: boolean; motifLabel?: (t: string) => string
}

/** Deterministic noise per day so equal priorities rotate instead of repeating the same plan. */
function jitter(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000 }

const pct = (v: number) => Math.round(v * 100)
function reason(a: Activity, inp: PlanInput): string {
  if (a.id === 'review') return tr`${inp.due} position${inp.due === 1 ? ' is' : 's are'} due. Reviewing on time is what makes them stick.`
  if (a.id === 'analyse' && inp.unreviewedGames) return tr`${inp.unreviewedGames} of your games ${inp.unreviewedGames === 1 ? 'has' : 'have'} not been reviewed yet.`
  const s = a.skills.map((k) => inp.skills[k]).sort((x, y) => x.value - y.value)[0]
  if (!s?.n) return tr`No results yet. A first session shows where you stand.`
  if (s.value < 0.45 && s.confidence > 0.3) return tr`A weak point: ${pct(s.value)} where 50 is expected at your level, from ${s.n} results.`
  if (s.value > 0.6 && s.confidence > 0.4) return tr`Going well (${pct(s.value)}). A short session keeps it sharp.`
  return tr`On track (${pct(s.value)} from ${s.n} results).`
}

export function weakestThemes(themes: Stat[], allowed?: string[]): Stat[] {
  return themes.filter((t) => t.n >= 3 && (!allowed || allowed.includes(t.key)) && priority(t) > 1.05).sort((a, b) => priority(b) - priority(a))
}

export function makePlan(inp: PlanInput): PlanBlock[] {
  const mk = (a: Activity, minutes: number, extra: Partial<PlanBlock> = {}): PlanBlock => ({ id: `${inp.day}-${a.id}`, activity: a.id, minutes, title: a.title, objective: objective(a, inp), why: reason(a, inp), to: a.to, measure: a.measure, next: a.next, done: false, ...extra })
  if (inp.rest) {
    const out: PlanBlock[] = []
    if (inp.due) out.push(mk(ACTIVITIES.review, Math.min(15, Math.max(5, Math.round(inp.due * 0.7)))))
    out.push({ id: `${inp.day}-rest`, activity: 'rest', minutes: 0, title: tr`Rest day`, objective: tr`Let the week settle. No new material today.`, why: tr`Planned recovery. Consolidation happens between sessions.`, to: '/progress', measure: tr`None`, next: tr`Training resumes tomorrow.`, done: false })
    return out
  }
  let left = Math.max(10, inp.minutes)
  const out: PlanBlock[] = []
  if (inp.due >= 3) { const m = Math.min(Math.round(left * 0.3), Math.max(5, Math.round(inp.due * 0.8))); out.push(mk(ACTIVITIES.review, round5(m))); left -= round5(m) }
  const score = (a: Activity) => {
    const p = Math.max(...a.skills.map((k) => priority(inp.skills[k]) * (inp.focus?.[k] ?? 1)))
    let x = a.share * p * (0.9 + 0.2 * jitter(inp.day + a.id))
    if (inp.recent.includes(a.id) && p < 1.4) x *= 0.75
    if (a.id === 'analyse') x *= inp.unreviewedGames ? 1.35 : 0
    return x
  }
  const ranked = Object.values(ACTIVITIES).filter((a) => a.id !== 'review').map((a) => ({ a, s: score(a) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s)
  const want = left <= 20 ? 2 : left <= 35 ? 3 : left <= 60 ? 4 : left <= 100 ? 5 : 7
  const chosen: typeof ranked = []
  let need = 0
  for (const x of ranked) { if (chosen.length >= want) break; if (need + x.a.min > left) continue; chosen.push(x); need += x.a.min }
  const total = chosen.reduce((n, x) => n + x.s, 0), spare = left - need
  const mins = chosen.map((x) => x.a.min + Math.floor((spare * x.s) / total / 5) * 5)
  let rest = left - mins.reduce((a, b) => a + b, 0)
  for (let i = 0; rest >= 5 && mins.length; i = (i + 1) % mins.length) { mins[i] += 5; rest -= 5 }
  // order: fresh mind for calculation first, play and review last
  const order: ActivityId[] = ['tactics', 'calculation', 'visualization', 'coach', 'opening', 'strategy', 'endgame', 'analyse', 'play']
  chosen.map((x, i) => mk(x.a, mins[i])).sort((x, y) => order.indexOf(x.activity) - order.indexOf(y.activity)).forEach((b) => out.push(b))
  return out
}
const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5)

function objective(a: Activity, inp: PlanInput): string {
  const label = inp.motifLabel ?? ((t: string) => t)
  if (a.id === 'tactics') { const w = weakestThemes(inp.themes).slice(0, 2); return w.length ? tr`Extra work on ${w.map((t) => label(t.key).toLowerCase()).join(' and ')}. Calculate the whole line before you move.` : tr`Mixed themes. Calculate the whole line before you move.` }
  return ({
    review: tr`Recall the move before you touch a piece.`, calculation: tr`Name candidates first, then follow each line to a quiet end.`, opening: tr`Recall your lines and say the plan behind each move.`, endgame: tr`Win the won positions and hold the drawn ones against the engine.`,
    strategy: tr`Name the feature, then the plan it suggests.`, visualization: tr`Keep the position clear in your head without looking.`, analyse: tr`Find the turning points yourself before you see the engine.`, play: tr`Use your time. Check threats before every move.`, coach: tr`Answer threat, candidates and reply before the reveal.`,
  } as Record<string, string>)[a.id]
}

// ---- long-term programs ----
export interface Phase { name: string; weeks: number; focus: Partial<Record<Skill, number>>; goal: string }
export interface Program { id: string; name: string; days: number; about: string; phases: Phase[] }
export const PROGRAMS: Program[] = [
  { id: 'd30', name: tr`30-day improvement challenge`, days: 30, about: tr`Daily tactics and calculation, one game a week reviewed in depth.`, phases: [
    { name: tr`Clean up blunders`, weeks: 2, focus: { tactics: 1.5, calculation: 1.2, practical: 1.1 }, goal: tr`Check threats on every move; solve short tactics reliably.` },
    { name: tr`Use it in games`, weeks: 3, focus: { calculation: 1.3, practical: 1.4, analysis: 1.3 }, goal: tr`Play and review serious games with the same habits.` }] },
  { id: 'd90', name: tr`90-day development program`, days: 90, about: tr`Three blocks: tactics, endgames with strategy, then openings with games.`, phases: [
    { name: tr`Tactical base`, weeks: 4, focus: { tactics: 1.5, calculation: 1.4 }, goal: tr`Raise accuracy before speed.` },
    { name: tr`Endgames and structure`, weeks: 4, focus: { endgame: 1.6, strategy: 1.5 }, goal: tr`Know the key rook and pawn endings; name plans from pawn structure.` },
    { name: tr`Repertoire and practice`, weeks: 5, focus: { opening: 1.5, practical: 1.5, analysis: 1.3, time: 1.3 }, goal: tr`Reach positions you know and play them with a plan.` }] },
  { id: 'm6', name: tr`6-month advanced program`, days: 182, about: tr`Two rounds through all areas, the second at greater depth.`, phases: [
    { name: tr`Calculation`, weeks: 5, focus: { calculation: 1.6, tactics: 1.3, visualization: 1.5 }, goal: tr`Four to five plies without moving pieces.` },
    { name: tr`Endgames`, weeks: 5, focus: { endgame: 1.7, calculation: 1.1 }, goal: tr`Win and hold theoretical positions against the engine.` },
    { name: tr`Strategy`, weeks: 5, focus: { strategy: 1.7, analysis: 1.3 }, goal: tr`Explain plans for both sides before checking.` },
    { name: tr`Repertoire`, weeks: 5, focus: { opening: 1.7, strategy: 1.1 }, goal: tr`A complete, coherent repertoire in long-term memory.` },
    { name: tr`Tournament form`, weeks: 6, focus: { practical: 1.6, time: 1.6, analysis: 1.4 }, goal: tr`Serious games with full reviews and clock discipline.` }] },
  { id: 'm12', name: tr`12-month elite program`, days: 365, about: tr`Four quarters, each with a theme, a consolidation block and a repeated assessment.`, phases: [
    { name: tr`Quarter 1: calculation`, weeks: 13, focus: { calculation: 1.6, tactics: 1.4, visualization: 1.4 }, goal: tr`Make calculation your strength.` },
    { name: tr`Quarter 2: endgames and technique`, weeks: 13, focus: { endgame: 1.6, strategy: 1.3 }, goal: tr`Convert and defend with confidence.` },
    { name: tr`Quarter 3: strategy and openings`, weeks: 13, focus: { strategy: 1.5, opening: 1.6 }, goal: tr`A repertoire you understand down to the endgames it produces.` },
    { name: tr`Quarter 4: competition`, weeks: 13, focus: { practical: 1.6, time: 1.5, analysis: 1.5 }, goal: tr`Peak for tournaments and learn from every game.` }] },
]
export const programById = (id: string) => PROGRAMS.find((p) => p.id === id)
export function programDay(p: Program, startDay: string, day: string) {
  const n = Math.round((Date.parse(day) - Date.parse(startDay)) / 86_400_000)
  let w = Math.floor(n / 7), i = 0
  while (i < p.phases.length - 1 && w >= p.phases[i].weeks) { w -= p.phases[i].weeks; i++ }
  return { n, finished: n >= p.days, phase: p.phases[i], phaseIndex: i, week: Math.floor(n / 7) + 1, rest: n % 7 === 6, revision: Math.floor(n / 7) % 4 === 3, assessment: n > 0 && n % 28 === 0 }
}
