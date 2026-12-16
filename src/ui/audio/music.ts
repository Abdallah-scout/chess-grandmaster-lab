import { cfg, ensure, S, type Graph } from './engine'

/** Calm generative loop: slow pad chords in D minor plus sparse piano notes from the pentatonic scale. */
const CH = 6 // seconds per chord
const CHORDS = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]]
const VARIANT = [[50, 53, 57], [53, 57, 60], [46, 50, 53], [48, 52, 55]]
const PENT = [62, 65, 67, 69, 72]
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)

let bus: GainNode | null = null, pads: BiquadFilterNode | null = null
let timer: ReturnType<typeof setInterval> | undefined
let next = 0, idx = 0

function nodes(g: Graph): void {
  if (bus) return
  const c = g.ctx
  bus = c.createGain(); bus.gain.value = 0
  pads = c.createBiquadFilter(); pads.type = 'lowpass'; pads.frequency.value = 900
  pads.connect(bus); bus.connect(g.buses.music)
}

function chord(c: BaseAudioContext, t: number, notes: number[]): void {
  for (const m of notes) {
    const o = c.createOscillator(), gn = c.createGain()
    o.type = 'triangle'; o.frequency.value = mtof(m)
    o.connect(gn).connect(pads!)
    gn.gain.setValueAtTime(0, t)
    gn.gain.linearRampToValueAtTime(0.03, t + 2.5)
    gn.gain.setValueAtTime(0.03, t + CH)
    gn.gain.linearRampToValueAtTime(0, t + CH + 2.5)
    o.start(t); o.stop(t + CH + 2.6)
    o.onended = () => { o.disconnect(); gn.disconnect() }
  }
}

function piano(c: BaseAudioContext, t: number, m: number): void {
  const o = c.createOscillator(), gn = c.createGain()
  o.type = 'sine'; o.frequency.value = mtof(m)
  o.connect(gn).connect(bus!)
  gn.gain.setValueAtTime(0.0001, t)
  gn.gain.exponentialRampToValueAtTime(0.05, t + 0.01)
  gn.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
  o.start(t); o.stop(t + 2.3)
  o.onended = () => { o.disconnect(); gn.disconnect() }
}

/** Look-ahead: schedules whole chords until about 8 s ahead of the audio clock. */
function fill(c: BaseAudioContext): void {
  if (next < c.currentTime + 0.1) next = c.currentTime + 0.1
  while (next < c.currentTime + 8) {
    const variant = Math.floor(idx / 4) % 2 === 1
    chord(c, next, variant ? VARIANT[idx % 4] : CHORDS[idx % 4])
    let t = next + 0.8 + Math.random()
    for (let k = 0; k < 3 && t < next + CH - 1.5; k++) {
      if (Math.random() < 0.7) piano(c, t, PENT[Math.floor(Math.random() * PENT.length)])
      t += 1.2 + Math.random() * 1.8
    }
    next += CH
    idx++
  }
}

/** Starts or fades the loop to match settings, focus and sound state. Creates nodes only when it plays. */
export function musicSync(): void {
  const want = cfg.music && cfg.sound && S.gestured && !S.hidden
  const g = want ? ensure() : S.g
  if (!g) return
  if (want) {
    nodes(g)
    bus!.gain.setTargetAtTime(1, g.ctx.currentTime, 0.6)
    if (!timer) { fill(g.ctx); timer = setInterval(() => { if (S.g && cfg.sound) fill(S.g.ctx) }, 1000) }
  } else if (bus) {
    bus.gain.setTargetAtTime(0, g.ctx.currentTime, 0.4)
    clearInterval(timer); timer = undefined
  }
}
