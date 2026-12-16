export type SoundEvent = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'illegal' | 'gameStart' | 'win' | 'loss' | 'draw' | 'lowTime' | 'puzzleRight' | 'puzzleWrong' | 'streak' | 'levelUp' | 'achievement' | 'uiTap' | 'uiToggle' | 'notify' | 'brilliant' | 'great' | 'best' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'blunder'
export type Pack = 'walnut' | 'crystal' | 'arcade' | 'minimal'
export const PACKS: Pack[] = ['walnut', 'crystal', 'arcade', 'minimal']
export interface SoundOpts { square?: string; flip?: boolean; piece?: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; n?: number; urgent?: boolean }
export interface AudioConfig { sound: boolean; volume: number; sfx: number; ui: number; music: boolean; musicVolume: number; pack: Pack }
/** One building block: kind k (knock, t tone, c click), start s, semitones from the pack root, length s, gain. */
export type Note = [k: 'k' | 't' | 'c', at: number, semis: number, len: number, gain: number]
