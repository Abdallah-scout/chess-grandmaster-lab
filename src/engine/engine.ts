import { tr } from '../i18n'
import { asset } from '../site'
import { Chess } from 'chess.js'
import { parseBestmove, parseInfo, type Analysis, type Line } from './uci'

export interface Transport { post(cmd: string): void; onLine(cb: (l: string) => void): void; onError(cb: (e: Error) => void): void; terminate(): void }

export interface Budget { depth?: number; movetime?: number; nodes?: number; multipv?: number }
export interface AnalyseOptions extends Budget {
  searchmoves?: string[]
  onUpdate?: (a: Analysis) => void
  /** cancel everything queued or running first; used by live boards */
  replace?: boolean
  signal?: AbortSignal
}
export interface EngineInfo { name: string; threads: number; hash: number; nps: number; restarts: number; state: 'idle' | 'starting' | 'ready' | 'searching' | 'failed'; error?: string }

export const PRESETS = {
  quick: { label: tr`Quick`, depth: 14, movetime: 1500, multipv: 2, about: tr`About a second. Good for checking a single move.` },
  standard: { label: tr`Standard`, depth: 18, movetime: 5000, multipv: 3, about: tr`Up to 5 seconds with three lines.` },
  deep: { label: tr`Deep`, depth: 26, movetime: 30000, multipv: 3, about: tr`Up to 30 seconds. For critical positions.` },
  prep: { label: tr`Tournament preparation`, depth: 32, movetime: 120000, multipv: 5, about: tr`Up to 2 minutes with five lines. For opening and adjournment work.` },
} as const
export type PresetId = keyof typeof PRESETS | 'custom'

interface Job { fen: string; o: AnalyseOptions; lines: Map<number, Line>; resolve: (a: Analysis) => void; reject: (e: Error) => void; cancelled: boolean }

export class Engine {
  info: EngineInfo
  private t: Transport | null = null
  private starting: Promise<void> | null = null
  private waiters: { test: (l: string) => boolean; done: () => void; fail: (e: Error) => void }[] = []
  private queue: Job[] = []
  private job: Job | null = null
  private watchdog?: ReturnType<typeof setTimeout>
  private multipv = 0
  private listeners = new Set<() => void>()
  private make: () => Transport
  private graceMs: number

  constructor(make: () => Transport, opts: { threads?: number; hash?: number; graceMs?: number } = {}) {
    this.make = make
    this.graceMs = opts.graceMs ?? 8000
    this.info = { name: 'Stockfish', threads: opts.threads ?? 1, hash: opts.hash ?? 32, nps: 0, restarts: 0, state: 'idle' }
  }

  subscribe(cb: () => void) { this.listeners.add(cb); return () => { this.listeners.delete(cb) } }
  private patch(p: Partial<EngineInfo>) { this.info = { ...this.info, ...p }; this.listeners.forEach((l) => l()) }

  private waitFor(test: (l: string) => boolean, ms: number): Promise<void> {
    return new Promise((res, rej) => {
      const w = { test, done: () => { clearTimeout(to); res() }, fail: (e: Error) => { clearTimeout(to); rej(e) } }
      const to = setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); rej(new Error(tr`The engine did not answer in time.`)) }, ms)
      this.waiters.push(w)
    })
  }

  start(): Promise<void> {
    return (this.starting ??= (async () => {
      this.patch({ state: 'starting', error: undefined })
      try {
        this.t = this.make()
        this.t.onLine((l) => this.onLine(l))
        this.t.onError((e) => this.crash(e))
        const ok = this.waitFor((l) => l === 'uciok', 30000)
        this.t.post('uci'); await ok
        this.t.post(`setoption name Threads value ${this.info.threads}`)
        this.t.post(`setoption name Hash value ${this.info.hash}`)
        this.multipv = 0
        const ready = this.waitFor((l) => l === 'readyok', 30000)
        this.t.post('isready'); await ready
        this.patch({ state: 'ready' })
      } catch (e) {
        this.t?.terminate(); this.t = null; this.starting = null
        this.patch({ state: 'failed', error: (e as Error).message })
        throw e
      }
    })())
  }

  /** Changing hash or threads takes effect from the next search. */
  async configure(o: { hash?: number; threads?: number }) {
    this.patch(o)
    if (!this.t) return
    this.cancelAll()
    this.t.terminate(); this.t = null; this.starting = null
    const j = this.job; this.job = null; clearTimeout(this.watchdog)
    if (j) j.resolve(this.result(j, null, true))
  }

  private onLine(l: string) {
    if (l.startsWith('id name ')) this.patch({ name: l.slice(8) })
    for (const w of [...this.waiters]) if (w.test(l)) { this.waiters = this.waiters.filter((x) => x !== w); w.done() }
    const j = this.job
    if (!j) return
    const line = parseInfo(l)
    if (line) {
      j.lines.set(line.multipv, line)
      if (line.multipv === 1 && line.nps) this.info = { ...this.info, nps: line.nps }
      if (!j.cancelled) j.o.onUpdate?.(this.result(j, null, false))
      return
    }
    const bm = parseBestmove(l)
    if (bm) {
      clearTimeout(this.watchdog)
      this.job = null
      this.patch({ state: 'ready' })
      j.resolve(this.result(j, bm.best, j.cancelled, bm.ponder))
      void this.pump()
    }
  }

  private result(j: Job, best: string | null, aborted: boolean, ponder?: string): Analysis {
    const lines = [...j.lines.values()].sort((a, b) => a.multipv - b.multipv)
    return { fen: j.fen, lines, bestmove: best ?? lines[0]?.pv[0] ?? null, ponder, aborted }
  }

  private crash(e: Error) {
    clearTimeout(this.watchdog)
    this.t?.terminate(); this.t = null; this.starting = null
    const ws = this.waiters; this.waiters = []
    ws.forEach((w) => w.fail(e))
    const j = this.job; this.job = null
    this.patch({ state: 'failed', error: e.message, restarts: this.info.restarts + 1 })
    j?.reject(e)
    void this.pump() // the next job starts a fresh worker
  }

  stop() { if (this.job && !this.job.cancelled) { this.job.cancelled = true; this.t?.post('stop') } }
  cancelAll() {
    const q = this.queue; this.queue = []
    q.forEach((j) => j.resolve(this.result(j, null, true)))
    this.stop()
  }
  dispose() { this.cancelAll(); clearTimeout(this.watchdog); this.t?.terminate(); this.t = null; this.starting = null }

  analyse(fen: string, o: AnalyseOptions = {}): Promise<Analysis> {
    const c = new Chess(fen) // throws on an illegal position; the engine never sees one
    if (o.replace) this.cancelAll()
    if (c.isGameOver() && !c.moves().length) {
      const a: Analysis = { fen, bestmove: null, aborted: false, lines: [{ multipv: 1, depth: 0, pv: [], ...(c.isCheckmate() ? { mate: 0 } : { cp: 0 }) }] }
      o.onUpdate?.(a)
      return Promise.resolve(a)
    }
    return new Promise((resolve, reject) => {
      const j: Job = { fen, o, lines: new Map(), resolve, reject, cancelled: false }
      o.signal?.addEventListener('abort', () => {
        if (this.job === j) this.stop()
        else if (this.queue.includes(j)) { this.queue = this.queue.filter((x) => x !== j); resolve(this.result(j, null, true)) }
      })
      if (o.signal?.aborted) return resolve(this.result(j, null, true))
      this.queue.push(j)
      void this.pump()
    })
  }

  private async pump() {
    if (this.job || !this.queue.length) return
    const j = this.queue.shift()!
    this.job = j
    try { await this.start() } catch (e) { if (this.job === j) this.job = null; j.reject(e as Error); void this.pump(); return }
    if (this.job !== j) return
    if (j.cancelled) { this.job = null; j.resolve(this.result(j, null, true)); void this.pump(); return }
    const mpv = Math.max(1, j.o.multipv ?? 1)
    if (mpv !== this.multipv) { this.t!.post(`setoption name MultiPV value ${mpv}`); this.multipv = mpv }
    this.t!.post(`position fen ${j.fen}`)
    const go = ['go']
    if (j.o.depth) go.push('depth', String(j.o.depth))
    if (j.o.movetime) go.push('movetime', String(j.o.movetime))
    if (j.o.nodes) go.push('nodes', String(j.o.nodes))
    if (go.length === 1) go.push('depth', '16')
    if (j.o.searchmoves?.length) go.push('searchmoves', ...j.o.searchmoves)
    this.patch({ state: 'searching' })
    this.t!.post(go.join(' '))
    const limit = (j.o.movetime ?? 120000) + this.graceMs
    this.watchdog = setTimeout(() => {
      this.t?.post('stop')
      this.watchdog = setTimeout(() => this.crash(new Error(tr`The engine stopped responding and was restarted.`)), this.graceMs)
    }, limit)
  }
}

// ---- browser side ----
const FILES = { multi: asset('engine/stockfish-19-lite.js'), single: asset('engine/stockfish-19-lite-single.js') }

/** Leaves cores free for the interface; memory follows what the device reports. */
export function resources() {
  const cores = globalThis.navigator?.hardwareConcurrency ?? 2
  const mem = (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 4
  const multi = !!globalThis.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' && cores >= 4
  return { cores, mem, multi, threads: multi ? Math.max(2, Math.min(8, Math.floor(cores / 2))) : 1, hash: mem >= 8 ? 128 : mem >= 4 ? 64 : 16 }
}

export function workerTransport(url: string): Transport {
  const w = new Worker(url)
  return {
    post: (c) => w.postMessage(c),
    onLine: (cb) => { w.onmessage = (e) => { if (typeof e.data === 'string') for (const l of e.data.split('\n')) cb(l.trim()) } },
    onError: (cb) => { w.onerror = (e) => cb(new Error(e.message || tr`The engine worker failed to load.`)) },
    terminate: () => w.terminate(),
  }
}

const pool = new Map<string, Engine>()
/** `analysis`: live boards. `play`: opponents. `batch`: whole-game review, so it never blocks the board. */
export function getEngine(role: 'analysis' | 'play' | 'batch' = 'analysis'): Engine {
  let e = pool.get(role)
  if (!e) {
    const r = resources()
    const multi = r.multi && role === 'analysis'
    e = new Engine(() => workerTransport(multi ? FILES.multi : FILES.single), { threads: multi ? r.threads : 1, hash: role === 'analysis' ? r.hash : 32 })
    pool.set(role, e)
  }
  return e
}
