let ctx: AudioContext | null = null
/** Short synthesized clicks; no audio files. */
export function play(kind: 'move' | 'check' | 'end' | 'good' | 'bad') {
  try {
    ctx ??= new AudioContext()
    const notes = { move: [180], check: [520, 390], end: [392, 523, 659], good: [523, 784], bad: [220, 165] }[kind]
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.09
      o.type = kind === 'move' ? 'triangle' : 'sine'; o.frequency.setValueAtTime(f, t)
      g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'move' ? 0.07 : 0.2))
      o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 0.22)
    })
  } catch { /* audio is optional */ }
}
