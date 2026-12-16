import { Chess } from 'chess.js'
import { moveBetween, soundsOf } from '../src/ui/audio/moves'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SoundEvent } from '../src/ui/audio/types'

// Minimal Web Audio mock: nodes record their connections, start/stop times and onended.
class P { value = 0; setValueAtTime() { return this } linearRampToValueAtTime() { return this } exponentialRampToValueAtTime() { return this } setTargetAtTime() { return this } cancelScheduledValues() { return this } }
class N {
  gain = new P(); frequency = new P(); pan = new P(); Q = new P(); threshold = new P(); knee = new P(); ratio = new P(); attack = new P(); release = new P()
  type = ''; buffer: { duration: number } | null = null
  started: number | null = null; stopped: number | null = null
  onended: (() => void) | null = null
  conns: unknown[] = []; disc = 0
  constructor(public kind: string) {}
  connect(x: unknown) { this.conns.push(x); return x }
  disconnect() { this.disc++; this.conns = [] }
  start(t: number) { this.started = t }
  stop(t: number) { this.stopped = t }
}
let made = 0
class Ctx {
  static last: Ctx
  currentTime = 0; sampleRate = 44100; state = 'running'; nodes: N[] = []
  destination = new N('dest')
  constructor() { made++; Ctx.last = this }
  mk(kind: string) { const n = new N(kind); this.nodes.push(n); return n }
  createGain() { return this.mk('gain') }
  createOscillator() { return this.mk('osc') }
  createStereoPanner() { return this.mk('pan') }
  createBiquadFilter() { return this.mk('filter') }
  createBufferSource() { return this.mk('src') }
  createDynamicsCompressor() { return this.mk('comp') }
  createBuffer(_c: number, len: number) { return { duration: len / 44100, getChannelData: () => new Float32Array(len) } }
  suspend() { this.state = 'suspended'; return Promise.resolve() }
  resume() { this.state = 'running'; return Promise.resolve() }
}

const EVENTS: SoundEvent[] = ['move', 'capture', 'castle', 'check', 'promote', 'illegal', 'gameStart', 'win', 'loss', 'draw', 'lowTime', 'puzzleRight', 'puzzleWrong', 'streak', 'levelUp', 'achievement', 'uiTap', 'uiToggle', 'notify', 'brilliant', 'great', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'blunder']
const UI = ['uiTap', 'uiToggle', 'notify']
const PACKS = ['walnut', 'crystal', 'arcade', 'minimal'] as const

let fire = () => {}
/** Sound is off until the saved settings are known; here it is on. */
const load = async () => { const m = await import('../src/ui/audio/index'); m.configureAudio({ sound: true }); return m }
const reaches = (a: unknown, b: unknown, seen = new Set<unknown>()): boolean => {
  if (a === b) return true
  if (!(a instanceof N) || seen.has(a)) return false
  seen.add(a)
  return a.conns.some(c => reaches(c, b, seen))
}

beforeEach(() => {
  vi.resetModules()
  made = 0
  vi.stubGlobal('AudioContext', Ctx)
  const et = new EventTarget()
  vi.stubGlobal('addEventListener', (t: string, f: EventListener, o: AddEventListenerOptions) => et.addEventListener(t, f, o))
  fire = () => { et.dispatchEvent(new Event('pointerdown')) }
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('audio graph and packs', () => {
  it('every event in every pack makes a source and reaches its own bus only', async () => {
    const m = await load()
    for (const pack of PACKS) for (const ev of EVENTS) {
      const ctx = new Ctx()
      m.renderEvent(ctx as unknown as BaseAudioContext, ev, { square: 'd4' }, pack)
      const master = ctx.nodes.find(n => n.kind === 'gain' && n.conns.some(c => c instanceof N && c.kind === 'comp'))!
      const buses = ctx.nodes.filter(n => n.kind === 'gain' && n.conns.includes(master)) // sfx, ui, music
      const srcs = ctx.nodes.filter(n => n.started !== null)
      const want = UI.includes(ev) ? 1 : 0
      expect(srcs.length, `${pack} ${ev}`).toBeGreaterThan(0)
      expect(srcs.some(s => reaches(s, buses[want])), `${pack} ${ev} bus`).toBe(true)
      expect(srcs.some(s => reaches(s, buses[2])), `${pack} ${ev} music`).toBe(false)
      expect(srcs.some(s => reaches(s, buses[1 - want])), `${pack} ${ev} other`).toBe(false)
    }
  })

  it('pan follows the file: a is left, h is right, flip mirrors', async () => {
    const m = await load()
    const pan = (sq: string, flip = false) => { const c = new Ctx(); m.renderEvent(c as unknown as BaseAudioContext, 'move', { square: sq, flip }); return c.nodes.find(n => n.kind === 'pan')!.pan.value }
    expect(pan('a1')).toBeCloseTo(-0.6)
    expect(pan('h8')).toBeCloseTo(0.6)
    expect(pan('h8', true)).toBeCloseTo(-0.6)
    expect(pan('a1', true)).toBeGreaterThan(0)
  })

  it('queen capture is lower and longer than pawn capture', async () => {
    const m = await load()
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const cap = (piece: 'p' | 'q') => {
      const c = new Ctx(); m.renderEvent(c as unknown as BaseAudioContext, 'capture', { piece })
      const starts = c.nodes.filter(n => n.started !== null)
      return { f: c.nodes.find(n => n.kind === 'osc')!.frequency.value, len: Math.max(...starts.map(n => n.stopped!)) - Math.min(...starts.map(n => n.started!)) }
    }
    const p = cap('p'), q = cap('q')
    expect(q.f).toBeLessThan(p.f)
    expect(q.len).toBeGreaterThan(p.len)
  })

  it('streak climbs the pentatonic scale and stays at the top', async () => {
    const m = await load()
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const pitch = (n: number) => {
      const c = new Ctx(); m.renderEvent(c as unknown as BaseAudioContext, 'streak', { n }, 'walnut')
      return c.nodes.find(x => x.kind === 'osc')!.frequency.value
    }
    const semis = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(n => Math.round(69 + 12 * Math.log2(pitch(n) / 440)) - 60)
    for (let i = 1; i < semis.length; i++) expect(semis[i]).toBeGreaterThan(semis[i - 1])
    for (const s of semis) expect([0, 2, 4, 7, 9]).toContain(((s % 12) + 12) % 12)
    expect(pitch(25)).toBe(pitch(15))
  })

  it('random variation stays inside its limits', async () => {
    const e = await import('../src/ui/audio/engine')
    for (let r = 0; r <= 1.0001; r += 0.01) {
      const rnd = () => Math.min(r, 1)
      expect(e.jitter(rnd, 0.03)).toBeGreaterThanOrEqual(0.97 - 1e-9)
      expect(e.jitter(rnd, 0.03)).toBeLessThanOrEqual(1.03 + 1e-9)
      expect(e.jitter(rnd, 0.004)).toBeLessThanOrEqual(1.004 + 1e-9)
      expect(e.dbJitter(rnd)).toBeGreaterThanOrEqual(10 ** (-1.5 / 20) - 1e-9)
      expect(e.dbJitter(rnd)).toBeLessThanOrEqual(10 ** (1.5 / 20) + 1e-9)
    }
  })
})

describe('sound state', () => {
  it('creates no context before a gesture', async () => {
    const m = await load()
    m.initAudio()
    m.configureAudio({ sound: true })
    m.sfx('move')
    expect(made).toBe(0)
    expect(m.audioState().created).toBe(false)
    fire()
    expect(made).toBe(1)
    m.sfx('move')
    expect(m.audioState()).toMatchObject({ created: true, state: 'running' })
  })

  it('with sound off no context is created and an existing one is suspended', async () => {
    const m = await load()
    m.initAudio()
    m.configureAudio({ sound: false })
    fire()
    m.sfx('move')
    expect(made).toBe(0)
    m.configureAudio({ sound: true })
    fire()
    expect(made).toBe(1)
    const before = Ctx.last.nodes.length
    m.configureAudio({ sound: false, music: true })
    m.sfx('capture', { piece: 'q' })
    expect(Ctx.last.nodes.length).toBe(before)
    await new Promise(r => setTimeout(r, 120))
    expect(Ctx.last.state).toBe('suspended')
  })

  it('caps simultaneous voices and keeps the last 20 events', async () => {
    const m = await load()
    m.initAudio(); fire()
    for (let i = 0; i < 30; i++) m.sfx('move')
    expect(m.audioState().voices).toBe(24)
    expect(m.lastSounds().length).toBe(20)
  })

  it('disconnects nodes once their sources have ended', async () => {
    const m = await load()
    m.initAudio(); fire()
    const c = Ctx.last, base = c.nodes.length
    m.sfx('capture', { piece: 'q' })
    const made_ = c.nodes.slice(base)
    made_.filter(n => n.started !== null).forEach(s => s.onended?.())
    expect(made_.every(n => n.disc > 0)).toBe(true)
    expect(m.audioState().voices).toBe(0)
  })

  it('demo plays only with a context and sound on', async () => {
    const m = await load()
    m.initAudio(); fire()
    const base = Ctx.last.nodes.length
    m.demo('crystal')
    expect(Ctx.last.nodes.length).toBeGreaterThan(base)
  })

  it('music starts, keeps scheduling, and stops when switched off', async () => {
    vi.useFakeTimers()
    const m = await load()
    m.initAudio(); fire()
    const c = Ctx.last
    const oscs = () => c.nodes.filter(n => n.kind === 'osc').length
    m.configureAudio({ music: true })
    const first = oscs()
    expect(first).toBeGreaterThan(0)
    c.currentTime = 6
    vi.advanceTimersByTime(1000)
    expect(oscs()).toBeGreaterThan(first)
    m.configureAudio({ music: false })
    const n0 = c.nodes.length
    c.currentTime = 40
    vi.advanceTimersByTime(5000)
    expect(c.nodes.length).toBe(n0)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('moves on the board', () => {
  const after = (fen: string, san: string) => { const c = new Chess(fen), m = c.move(san); return soundsOf(moveBetween(fen, c.fen(), m), m.to, false).map(([e, o]) => (e === 'capture' ? `${e}:${o.piece}` : e)) }
  it('names the sound of every kind of move', () => {
    expect(after('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4')).toEqual(['move'])
    expect(after('r3k2r/8/8/3q4/8/2N5/8/R3K2R w KQkq - 0 1', 'Nxd5')).toEqual(['capture:q'])
    expect(after('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'O-O')).toEqual(['castle'])
    expect(after('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'axb8=Q+')).toEqual(['capture:n', 'promote', 'check'])
    expect(after('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+')).toEqual(['check'])
  })
  it('a jump to another position is a plain move', () => {
    expect(soundsOf(moveBetween('8/8/8/8/8/8/8/K1k5 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', { from: 'e2', to: 'e4' }), 'e4', false)[0][0]).toBe('move')
  })
})
