import { useEffect } from 'react'
import { create } from 'zustand'
import Dexie from 'dexie'
import { tr } from '../i18n'
import { db } from '../db/db'
import { sfx } from '../ui/audio'
import { fxLevel } from '../ui/fx'
import { useApp } from '../state'
import { XP_PER_ATTEMPT, xpState } from './xp'
import { ACHIEVEMENTS, SOURCES, isDone, snapshot, type Achievement, type Source, type Snap } from './achievements'

/** What the sidebar, the dashboard and the celebrations read. Filled by the watcher below. */
export interface Rewards {
  seconds: number; attempts: number
  float: { amount: number; key: number; at: number } | null
  level: { n: number; key: number } | null
  unlocks: { a: Achievement; key: number }[]
}
export const useRewards = create<Rewards>(() => ({ seconds: 0, attempts: 0, float: null, level: null, unlocks: [] }))

const HIGH = 'gml-level-max', INIT = 'gml-rewards'
let seq = 0, seen = -1, quiet = false, last: Snap | undefined
/** Tables that changed since the last check; only these are read again. */
const dirty = new Set<Source>(SOURCES)
const store = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* storage blocked: the next visit may celebrate once */ } }
const load = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }

/** The next check records what it finds without any sign. Call it just before a backup is restored, and with false if that fails. */
export const quietNext = (on = true) => { quiet = on }
/** After the training data is deleted: levels start again, and what the kept games still prove comes back without a sign. */
export const forgetLevels = () => { quiet = true; try { localStorage.removeItem(HIGH) } catch { /* nothing stored */ } }

/** Moments wait while a game or a run is live, so that nothing covers the board or takes a click. */
let held = 0, waiting: (() => void)[] = []
const moment = (show: () => void) => { if (held) waiting.push(show); else show() }
export function useHold(on: boolean) {
  useEffect(() => {
    if (!on) return
    held++
    return () => { if (--held === 0) { const list = waiting; waiting = []; list.forEach((f) => f()) } }
  }, [on])
}

/** "+10 XP" near the bar: amounts added up for one second. Study minutes never call this. */
function addFloat(n: number) {
  const cur = useRewards.getState().float, now = Date.now(), key = ++seq
  useRewards.setState({ float: { amount: cur && now - cur.at < 1000 ? cur.amount + n : n, key, at: cur && now - cur.at < 1000 ? cur.at : now } })
  setTimeout(() => useRewards.setState((s) => (s.float?.key === key ? { float: null } : {})), 1400)
}
function showLevel(n: number) {
  if (fxLevel() === 'off') { useApp.getState().say(tr`Level ${n} reached.`); return }
  sfx('levelUp')
  useRewards.setState({ level: { n, key: ++seq } })
}
/** Cards for the queue, one after another. With effects off each one is a plain toast. */
function unlock(list: Achievement[]) {
  sfx('achievement')
  if (fxLevel() === 'off') { useApp.getState().say(tr`Achievement unlocked: ${list.map((a) => a.name).join(', ')}`); return }
  useRewards.setState((s) => ({ unlocks: [...s.unlocks, ...list.map((a) => ({ a, key: ++seq }))] }))
}

/** Event-based achievements (Puzzle Rush and the like) are granted here. Recorded once; the card shows once. */
export async function grant(id: string): Promise<void> {
  try { await db.achievements.add({ id, ts: Date.now() }) } catch { return } // already there, perhaps from another tab
  const a = ACHIEVEMENTS.find((x) => x.id === id)
  if (a) moment(() => unlock([a]))
}

/** One pass: XP, level, achievements. Silent on the first start after the update, and after a restore. */
async function evaluate(): Promise<void> {
  const changed = [...dirty]
  dirty.clear()
  const s = last = await snapshot(changed, last).catch((e) => { changed.forEach((t) => dirty.add(t)); throw e }), seconds = s.time.reduce((n, t) => n + t.seconds, 0), xp = xpState(seconds, s.as.length)
  const init = load(INIT) === null, silent = quiet || init
  quiet = false
  useRewards.setState({ seconds, attempts: s.as.length })
  if (!silent && seen >= 0 && s.as.length > seen) addFloat(XP_PER_ATTEMPT * (s.as.length - seen))
  seen = s.as.length
  const high = Number(load(HIGH)) || 0
  if (silent) store(HIGH, String(Math.max(high, xp.level)))
  else if (xp.level > high) { store(HIGH, String(xp.level)); moment(() => showLevel(xp.level)) }
  const earned = new Set((await db.achievements.toArray()).map((r) => r.id))
  const fresh = ACHIEVEMENTS.filter((a) => !earned.has(a.id) && isDone(a.check(s)))
  if (fresh.length) await db.achievements.bulkPut(fresh.map((a) => ({ id: a.id, ts: Date.now() })))
  if (fresh.length && init) useApp.getState().say(tr`${fresh.length} achievements from your earlier training.`)
  else if (fresh.length && !silent) moment(() => unlock(fresh))
  if (init) store(INIT, '1')
}

/** Starts the watcher: after the app loads, and again after each change to the training data (debounced). */
export function startRewards() {
  let timer: ReturnType<typeof setTimeout> | undefined, busy = false, again = false
  const run = async () => {
    if (busy) { again = true; return }
    busy = true
    try { await evaluate() } catch (e) { console.error(e) } finally { busy = false; if (again) { again = false; schedule() } }
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => void run(), 700) }
  // Every write counts, also one that only adds a review to a game. The keys look like "idb://grandmaster-lab/games/…".
  Dexie.on('storagemutated', (parts) => {
    const hit = SOURCES.filter((t) => Object.keys(parts).some((k) => k.startsWith(`idb://${db.name}/${t}/`)))
    if (hit.length) { hit.forEach((t) => dirty.add(t)); schedule() }
  })
  schedule()
}
export const dismissUnlock = (key: number) => useRewards.setState((s) => ({ unlocks: s.unlocks.filter((u) => u.key !== key) }))
export const dismissLevel = () => useRewards.setState({ level: null })
