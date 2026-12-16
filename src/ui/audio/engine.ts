import { SCORE, TIMBRE } from './packs'
import type { AudioConfig, Pack, SoundEvent, SoundOpts } from './types'

/** Off until the saved settings are known. */
export const cfg: AudioConfig = { sound: false, volume: 0.8, sfx: 1, ui: 0.7, music: false, musicVolume: 0.4, pack: 'walnut' }
export interface Graph { ctx: AudioContext; master: GainNode; buses: { sfx: GainNode; ui: GainNode; music: GainNode } }
export const MAX_VOICES = 24
export const S = {
  gestured: false, hidden: false, g: null as Graph | null, active: 0,
  ring: [] as { event: SoundEvent; pack: Pack; opts: SoundOpts }[],
  samples: {} as Partial<Record<SoundEvent, AudioBuffer>>,
}

const UI_EVENTS: SoundEvent[] = ['uiTap', 'uiToggle', 'notify']
export const busOf = (e: SoundEvent): 'sfx' | 'ui' => UI_EVENTS.includes(e) ? 'ui' : 'sfx'

/** Master -> light compressor -> destination; sfx, ui and music buses feed the master. */
export function makeGraph(c: BaseAudioContext): Graph {
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.25
  const master = c.createGain()
  master.connect(comp).connect(c.destination)
  const bus = () => { const b = c.createGain(); b.connect(master); return b }
  return { ctx: c as AudioContext, master, buses: { sfx: bus(), ui: bus(), music: bus() } }
}

const setParam = (p: AudioParam, v: number, t: number) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.02) }

/** Pushes the config into the live graph, with short ramps unless the graph is new. Creates no nodes. */
export function applyGains(fresh = false): void {
  const g = S.g
  if (!g) return
  const t = g.ctx.currentTime
  if (fresh) { g.master.gain.value = cfg.volume; g.buses.sfx.gain.value = cfg.sfx; g.buses.ui.gain.value = cfg.ui; g.buses.music.gain.value = cfg.musicVolume; return }
  setParam(g.master.gain, cfg.sound ? cfg.volume : 0, t)
  setParam(g.buses.sfx.gain, cfg.sfx, t)
  setParam(g.buses.ui.gain, cfg.ui, t)
  setParam(g.buses.music.gain, cfg.musicVolume, t)
}

/** Creates the one AudioContext, only after a gesture and only while sound is on. */
export function ensure(): Graph | null {
  if (!cfg.sound || !S.gestured) return null
  try {
    if (!S.g) {
      const Ctor = (globalThis as unknown as { AudioContext?: new () => AudioContext }).AudioContext
      if (!Ctor) return null
      S.g = makeGraph(new Ctor())
      applyGains(true)
    }
    // Safari also has an "interrupted" state, after a phone call for example.
    if (S.g.ctx.state !== 'running') void S.g.ctx.resume().catch(() => {})
    return S.g
  } catch { return null }
}

/** Music ducks to 35 % for a moment on every sound effect, then comes back in about 600 ms. */
function duck(g: Graph): void {
  const p = g.buses.music.gain, t = g.ctx.currentTime, b = cfg.musicVolume
  p.cancelScheduledValues(t)
  p.setTargetAtTime(b * 0.35, t, 0.015) // starts from the present value, so overlapping effects do not jump
  p.setTargetAtTime(b, t + 0.2, 0.15)
}

/** Stereo pan from the square's file: a = -0.6 ... h = +0.6, mirrored when flipped. */
export function panOf(o: SoundOpts): number | undefined {
  if (!o.square || !/^[a-h][1-8]$/.test(o.square)) return undefined
  const p = -0.6 + (o.square.charCodeAt(0) - 97) * (1.2 / 7)
  return o.flip ? -p : p
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(c: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(c)
  if (!b) {
    b = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    noiseCache.set(c, b)
  }
  return b
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)
/** Random factor in [1-a, 1+a]. */
export const jitter = (r: () => number, a: number) => 1 + (r() * 2 - 1) * a
/** Random gain in dB, within ±1.5 dB, as a linear factor. */
export const dbJitter = (r: () => number) => 10 ** (((r() * 2 - 1) * 1.5) / 20)

function env(p: AudioParam, t: number, peak: number, attack: number, decay: number): void {
  p.setValueAtTime(0.0001, t)
  p.exponentialRampToValueAtTime(peak, t + attack)
  p.exponentialRampToValueAtTime(0.0001, t + attack + decay)
}

/**
 * Builds one event into `dest` starting at t0. Every source is tracked; when the last one ends,
 * all nodes are disconnected and onDone runs once.
 */
export function schedule(c: BaseAudioContext, dest: AudioNode, ev: SoundEvent, o: SoundOpts, pack: Pack, t0: number, rnd: () => number = Math.random, onDone?: () => void): void {
  const T = TIMBRE[pack]
  const nodes: AudioNode[] = []
  let live = 0, done = false
  const fin = () => { if (!done) { done = true; for (const n of nodes) n.disconnect(); onDone?.() } }
  const add = <N extends AudioNode>(n: N): N => { nodes.push(n); return n }
  const play = <N extends AudioScheduledSourceNode>(n: N, t: number, stop: number): void => {
    live++
    n.onended = () => { if (--live === 0) fin() }
    add(n); n.start(t); n.stop(stop)
  }
  const pan = panOf(o)
  let out: AudioNode = dest
  if (pan !== undefined) { const p = add(c.createStereoPanner()); p.pan.value = pan; p.connect(dest); out = p }

  const buf = S.samples[ev]
  if (buf) {
    const s = add(c.createBufferSource()), g = add(c.createGain())
    s.buffer = buf; g.gain.value = T.lvl * dbJitter(rnd)
    s.connect(g).connect(out)
    play(s, t0, t0 + buf.duration + 0.05)
    return
  }

  const knock = (t: number, f: number, a: number, d: number) => {
    const dd = d * T.kr
    T.modes.forEach((r, i) => {
      const x = add(c.createOscillator()), g = add(c.createGain())
      x.type = T.kw; x.frequency.value = f * r
      x.connect(g).connect(out)
      const dec = dd / (1 + i * 0.6)
      env(g.gain, t, a / (i + 1), 0.002, dec)
      play(x, t, t + 0.002 + dec + 0.03)
    })
    const b = add(c.createOscillator()), bg = add(c.createGain())
    b.type = 'sine'; b.frequency.value = f / 2
    b.connect(bg).connect(out)
    env(bg.gain, t, a * 0.35, 0.003, dd * 1.6)
    play(b, t, t + 0.003 + dd * 1.6 + 0.03)
    if (T.nz > 0) {
      const s = add(c.createBufferSource()), bp = add(c.createBiquadFilter()), g = add(c.createGain())
      s.buffer = noise(c); bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 1.5
      s.connect(bp).connect(g).connect(out)
      env(g.gain, t, a * T.nz, 0.001, 0.012)
      play(s, t, t + 0.03)
    }
  }

  const tone = (t: number, f: number, a: number, hold: number) => {
    const x = add(c.createOscillator()), lp = add(c.createBiquadFilter()), g = add(c.createGain())
    x.type = T.tw; x.frequency.value = f
    lp.type = 'lowpass'; lp.frequency.value = T.lp
    x.connect(lp).connect(g).connect(out)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(a, t + 0.006)
    g.gain.setValueAtTime(a, t + 0.006 + hold * 0.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + hold + T.td)
    if (T.fm > 0) {
      const m = add(c.createOscillator()), mg = add(c.createGain())
      m.frequency.value = 2 * f
      mg.gain.setValueAtTime(f * T.fm, t)
      mg.gain.exponentialRampToValueAtTime(0.01, t + T.td)
      m.connect(mg).connect(x.frequency)
      play(m, t, t + hold + T.td + 0.05)
    }
    play(x, t, t + hold + T.td + 0.05)
  }

  const click = (t: number, f: number, a: number, d: number) => {
    const s = add(c.createBufferSource()), bp = add(c.createBiquadFilter()), g = add(c.createGain())
    s.buffer = noise(c); bp.type = 'bandpass'; bp.frequency.value = f * 3; bp.Q.value = 2
    s.connect(bp).connect(g).connect(out)
    env(g.gain, t, a * 0.5, 0.0005, d)
    play(s, t, t + d + 0.03)
  }

  for (const [k, at, semis, len, g] of SCORE[ev](o)) {
    const t = t0 + at, base = mtof(T.root + semis), amp = g * T.lvl * dbJitter(rnd)
    if (k === 'k') knock(t, base * jitter(rnd, 0.03), amp, len)
    else if (k === 't') tone(t, base * jitter(rnd, 0.004), amp, len)
    else click(t, base * jitter(rnd, 0.03), amp, len)
  }
}

/** Schedules one event into an offline or live context, outside the voice cap. Used by the render checks. */
export function renderEvent(c: BaseAudioContext, ev: SoundEvent, o: SoundOpts = {}, pack: Pack = 'walnut', t0 = 0.01): void {
  const g = makeGraph(c)
  schedule(c, g.buses[busOf(ev)], ev, o, pack, t0)
}

/** Plays one effect if sound is on. Never throws. */
export function sfx(ev: SoundEvent, o: SoundOpts = {}): void {
  try {
    if (!cfg.sound || S.active >= MAX_VOICES) return
    const g = ensure()
    if (!g) return
    S.ring.push({ event: ev, pack: cfg.pack, opts: o })
    if (S.ring.length > 20) S.ring.shift()
    S.active++
    let released = false
    const release = () => { if (!released) { released = true; S.active-- } }
    setTimeout(release, 3000)
    const bus = g.buses[busOf(ev)]
    if (bus === g.buses.sfx) duck(g)
    try { schedule(g.ctx, bus, ev, o, cfg.pack, g.ctx.currentTime + 0.01, Math.random, release) } catch { release() }
  } catch { /* audio is optional */ }
}
