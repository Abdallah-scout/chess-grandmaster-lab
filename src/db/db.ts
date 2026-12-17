import { tr } from '../i18n'
import Dexie, { type EntityTable } from 'dexie'
import type { Color } from 'chess.js'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../engine/classify'
import type { GameReview } from '../training/review'
import type { PlanBlock } from '../training/plan'
import type { Rating } from '../training/rating'
import type { Card } from '../training/srs'
import type { Pack } from '../ui/audio/types'

export type Skill = 'tactics' | 'calculation' | 'strategy' | 'opening' | 'endgame' | 'visualization' | 'time' | 'practical' | 'analysis'
export const SKILLS: Record<Skill, string> = {
  tactics: tr`Tactical vision`, calculation: tr`Calculation`, strategy: tr`Strategic understanding`, opening: tr`Opening preparation`, endgame: tr`Endgame knowledge`,
  visualization: tr`Visualization`, time: tr`Time management`, practical: tr`Practical decisions`, analysis: tr`Game analysis`,
}

export interface Profile {
  id: 'me'; name: string; rating: number | null; platform: string; timeControl: string; years: number | null; experience: string
  minutes: number; ambition: string; repertoireText: string; styleSharp: number; styleTheory: number
  onboarded: boolean; baseline?: { ts: number; results: Partial<Record<Skill, { score: number; n: number }>> }[]
  puzzle: Rating; opponentLevel: number; createdAt: number
}
export interface Settings {
  id: 'app'; boardTheme: string; pieceSet: string; sound: boolean; coordinates: boolean; animation: boolean; effects: 'off' | 'subtle' | 'full'; showLegal: boolean
  volume: number; sfxVolume: number; uiVolume: number; music: boolean; musicVolume: number; soundPack: Pack
  preset: string; customDepth: number; customTime: number; customLines: number; hash: number; threads: number
  thresholds: Thresholds; online: boolean; lichessUser: string; llm: boolean; coachLevel: 1 | 2 | 3 | 4; reminder: string
}
export interface SavedGame {
  id: number; ts: number; pgn: string; white: string; black: string; result: string; date: string
  source: 'arena' | 'import' | 'manual' | 'lichess' | 'chesscom'; extId?: string; userColor: Color | null; plies: number; opening?: string
  review?: GameReview; selfReview?: { ts: number; marks: number[]; score: number; hits: number; missed: number; extra: number }; vsLevel?: number; style?: string
}
export interface Attempt {
  id: number; ts: number; kind: 'puzzle' | 'calculation' | 'opening' | 'endgame' | 'strategy' | 'visualization' | 'socratic' | 'selfreview' | 'game' | 'mistake'
  skill: Skill; themes: string[]; score: number /* 0..1 */; expected?: number; ms: number; ref: string; review?: boolean; meta?: Record<string, number | string>; baseline?: boolean
}
export interface StudyTime { id: number; ts: number; day: string; activity: string; seconds: number }
export interface RepLine { id: number; side: Color; name: string; openingId: string; moves: string; enabled: boolean }
export interface Note { id: number; ts: number; kind: 'lesson' | 'coach' | 'note'; title: string; body: string; fen?: string }
export interface MistakeItem { id: number; ts: number; gameId: number; ply: number; fen: string; played: string; best: string; pv: string[]; category: string; themes: string[]; drop: number }
export interface DayPlan { day: string; minutes: number; blocks: PlanBlock[] }
export interface ProgramState { id: 'active'; program: string; startDay: string; minutes: number; target: string }
export interface RatingPoint { id: number; ts: number; kind: 'puzzle' | 'declared'; value: number; rd: number }
export interface EarnedAchievement { id: string; ts: number }

export class LabDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>; settings!: EntityTable<Settings, 'id'>; games!: EntityTable<SavedGame, 'id'>; attempts!: EntityTable<Attempt, 'id'>
  time!: EntityTable<StudyTime, 'id'>; cards!: EntityTable<Card, 'id'>; repertoire!: EntityTable<RepLine, 'id'>; notes!: EntityTable<Note, 'id'>
  mistakes!: EntityTable<MistakeItem, 'id'>; plans!: EntityTable<DayPlan, 'day'>; program!: EntityTable<ProgramState, 'id'>; ratings!: EntityTable<RatingPoint, 'id'>
  achievements!: EntityTable<EarnedAchievement, 'id'>
  constructor(name = 'grandmaster-lab') {
    super(name)
    this.version(1).stores(SCHEMA_V1)
    this.version(2).stores({ achievements: 'id, ts' }) // only the new table; the version 1 tables stay as they are
  }
}
/** The schema of version 1, kept as it was so that the upgrade can be tested. */
export const SCHEMA_V1 = {
  profile: 'id', settings: 'id', games: '++id, ts, source, extId', attempts: '++id, ts, kind, skill, ref, *themes', time: '++id, ts, day, activity',
  cards: 'id, kind, due', repertoire: '++id, side, openingId', notes: '++id, ts, kind', mistakes: '++id, ts, gameId, category', plans: 'day', program: 'id', ratings: '++id, ts, kind',
}
export const db = new LabDB()
export type New<T extends { id: unknown }> = Omit<T, 'id'>

export const defaultProfile = (): Profile => ({
  id: 'me', name: '', rating: null, platform: 'Lichess', timeControl: 'Rapid', years: null, experience: 'Club player', minutes: 60, ambition: '', repertoireText: '',
  styleSharp: 5, styleTheory: 5, onboarded: false, puzzle: { r: 1500, rd: 300 }, opponentLevel: 4, createdAt: Date.now(),
})
export const defaultSettings = (): Settings => ({
  id: 'app', boardTheme: 'gold', pieceSet: 'chessnut', sound: true, coordinates: true, animation: true, effects: 'subtle', showLegal: true, volume: 0.6, sfxVolume: 1, uiVolume: 0.5, music: false, musicVolume: 0.4, soundPack: 'walnut',
  preset: 'standard', customDepth: 20, customTime: 10, customLines: 3, hash: 0, threads: 0, thresholds: DEFAULT_THRESHOLDS, online: true, lichessUser: '', llm: false, coachLevel: 2, reminder: '',
})
export const getProfile = async () => ({ ...defaultProfile(), ...(await db.profile.get('me')) })
export const getSettings = async () => ({ ...defaultSettings(), ...(await db.settings.get('app')) })
export const saveProfile = async (p: Partial<Profile>) => { await db.profile.put({ ...(await getProfile()), ...p, id: 'me' }) }

/** Local calendar day, e.g. 2026-12-16 */
export const dayOf = (ts: number | Date = Date.now()) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const addDays = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)) }

export const logAttempt = (a: Omit<Attempt, 'id' | 'ts'>) => db.attempts.add({ ...a, ts: Date.now() })
