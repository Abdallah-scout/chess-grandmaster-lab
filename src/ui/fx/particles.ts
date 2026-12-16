import { fxLevel } from './index'

/** One canvas over a board. Positions are in squares (0..8 across the displayed board), so flipping needs no extra maths. */
type Kind = 'dust' | 'shard' | 'gold' | 'confetti' | 'glow'
interface P { k: Kind; x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; max: number; size: number; color: string }
interface Trail { x1: number; y1: number; x2: number; y2: number; color: string; life: number }

const LIMIT = 260
const GRAVITY = 9 // squares per second squared
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

export class Particles {
  private ctx: CanvasRenderingContext2D | null
  private list: P[] = []
  private trails: Trail[] = []
  private raf = 0
  private last = 0
  private cell = 1
  private dpr = 1
  private onVis = () => { if (document.hidden) this.clear() }

  private canvas: HTMLCanvasElement
  private host: HTMLElement
  constructor(canvas: HTMLCanvasElement, host: HTMLElement) {
    this.canvas = canvas; this.host = host
    this.ctx = canvas.getContext('2d')
    document.addEventListener('visibilitychange', this.onVis)
  }

  /** Reads the board size once per effect (never per frame) and sizes the canvas to it, at most 2x device pixels. */
  private fit() {
    const r = this.host.getBoundingClientRect()
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(r.width * this.dpr), h = Math.round(r.height * this.dpr)
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
    this.cell = r.width / 8
  }
  private scale() { return fxLevel() === 'full' ? 1.5 : 1 }
  private push(p: P) { if (this.list.length < LIMIT) this.list.push(p) }

  /** Burst at a square position (x, y in squares). Shards and dust are short; gold is for promotion. */
  burst(k: 'dust' | 'shard' | 'gold', o: { x: number; y: number; color?: string; n?: number }) {
    if (fxLevel() === 'off') return
    this.fit()
    const n = Math.round((o.n ?? 8) * this.scale())
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = k === 'dust' ? rnd(0.4, 1.2) : rnd(1.5, 3.4), life = k === 'dust' ? 0.35 : rnd(0.7, 1.1)
      this.push({ k, x: o.x, y: o.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (k === 'dust' ? 0.6 : 2.2), rot: rnd(0, 6), vr: rnd(-9, 9), life, max: life, size: k === 'dust' ? rnd(0.04, 0.07) : rnd(0.07, 0.13), color: o.color ?? (k === 'gold' ? '#e8c35a' : '#d8cbb0') })
    }
    this.start()
  }
  /** Soft line from one square to another, fading in 600 ms. */
  trail(from: { x: number; y: number }, to: { x: number; y: number }, color = '#f1d37a') {
    if (fxLevel() === 'off') return
    this.fit()
    this.trails.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, color, life: 0.6 })
    this.start()
  }
  /** Gold confetti falling from the top corners of the board. */
  confetti() {
    if (fxLevel() === 'off') return
    this.fit()
    const n = Math.round(90 * this.scale()), cols = ['#e8c35a', '#f6e7b4', '#b98a2c', '#f4efe2']
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0
      const life = rnd(1.8, 2.8)
      this.push({ k: 'confetti', x: left ? rnd(-0.2, 0.6) : rnd(7.4, 8.2), y: rnd(-0.6, 0.4), vx: (left ? 1 : -1) * rnd(1, 3.2), vy: rnd(0.5, 2.5), rot: rnd(0, 6), vr: rnd(-8, 8), life, max: life, size: rnd(0.08, 0.14), color: cols[i % cols.length] })
    }
    this.start()
  }
  /** Slow soft glows over the board (draw). */
  shimmer() {
    if (fxLevel() === 'off') return
    this.fit()
    for (let i = 0; i < 6; i++) this.push({ k: 'glow', x: rnd(0, 8), y: rnd(0, 8), vx: rnd(-0.4, 0.4), vy: rnd(-0.4, 0.4), rot: 0, vr: 0, life: 1.8, max: 1.8, size: rnd(1.2, 2), color: '#f4efe2' })
    this.start()
  }

  private start() {
    if (this.raf) return
    this.host.setAttribute('data-fx-live', '1')
    this.last = 0
    this.raf = requestAnimationFrame(this.frame)
  }
  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
    this.host.removeAttribute('data-fx-live')
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
  /** Drops everything and stops the loop (tab hidden or unmount). */
  clear() { this.list = []; this.trails = []; this.stop() }
  destroy() { this.clear(); document.removeEventListener('visibilitychange', this.onVis); this.canvas.remove() }

  private frame = (t: number) => {
    const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60
    this.last = t
    const c = this.ctx!, d = this.dpr
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    c.setTransform(d, 0, 0, d, 0, 0)
    this.list = this.list.filter((p) => (p.life -= dt) > 0)
    this.trails = this.trails.filter((tr) => (tr.life -= dt) > 0)
    for (const tr of this.trails) {
      c.globalAlpha = Math.max(0, tr.life / 0.6) * 0.8
      c.strokeStyle = tr.color; c.lineWidth = this.cell * 0.12; c.lineCap = 'round'
      c.beginPath(); c.moveTo(tr.x1 * this.cell, tr.y1 * this.cell); c.lineTo(tr.x2 * this.cell, tr.y2 * this.cell); c.stroke()
    }
    for (const p of this.list) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt
      if (p.k !== 'glow' && p.k !== 'dust') p.vy += GRAVITY * dt
      else if (p.k === 'dust') p.vx *= 0.96
      const a = Math.max(0, p.life / p.max), px = p.x * this.cell, py = p.y * this.cell, s = p.size * this.cell
      c.globalAlpha = p.k === 'glow' ? Math.sin(Math.PI * a) * 0.22 : Math.min(1, a * 1.6)
      c.fillStyle = p.color
      if (p.k === 'dust' || p.k === 'glow') { c.beginPath(); c.arc(px, py, p.k === 'glow' ? s * 6 : s * 1.6, 0, Math.PI * 2); c.fill(); continue }
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot)
      c.setTransform(d * cs, d * sn, -d * sn, d * cs, px * d, py * d)
      c.fillRect(-s / 2, -s / 2, s, p.k === 'confetti' ? s * 0.5 : s * 0.7)
      c.setTransform(d, 0, 0, d, 0, 0)
    }
    c.globalAlpha = 1
    if (this.list.length || this.trails.length) this.raf = requestAnimationFrame(this.frame)
    else this.stop()
  }
}

/** Creates the canvas the first time an effect needs it. Callers check fxLevel() first. */
export function makeParticles(host: HTMLElement): Particles {
  const c = document.createElement('canvas')
  c.className = 'fx-canvas'
  c.setAttribute('aria-hidden', 'true')
  host.appendChild(c)
  return new Particles(c, host)
}
