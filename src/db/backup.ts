import { tr } from '../i18n'
import { parsePgn } from '../core/game'
import { db, type LabDB } from './db'

export const TABLES = ['profile', 'settings', 'games', 'attempts', 'time', 'cards', 'repertoire', 'notes', 'mistakes', 'plans', 'program', 'ratings', 'achievements'] as const
export type TableName = (typeof TABLES)[number]
/** Tables that older backups do not have: a file without them is read as empty. */
const OPTIONAL: TableName[] = ['achievements']
export interface Backup { app: 'chess-grandmaster-lab'; version: 1; exportedAt: string; checksum: string; data: Record<TableName, unknown[]> }

async function digest(text: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function exportAll(d: LabDB = db): Promise<Backup> {
  const data = {} as Backup['data']
  for (const t of TABLES) data[t] = await d.table(t).toArray()
  return { app: 'chess-grandmaster-lab', version: 1, exportedAt: new Date().toISOString(), checksum: await digest(JSON.stringify(data)), data }
}

/** Validates everything before touching the database, then replaces all tables in one transaction. */
export async function importAll(text: string, d: LabDB = db): Promise<Record<string, number>> {
  let b: Backup
  try { b = JSON.parse(text) } catch { throw new Error(tr`This file is not valid JSON, so it is not a backup of this app.`) }
  if (b?.app !== 'chess-grandmaster-lab' || !b.data) throw new Error(tr`This file is not a Chess Grandmaster Lab backup.`)
  if (b.version !== 1) throw new Error(tr`This backup has version ${b.version}; this app reads version 1.`)
  for (const t of TABLES) if (!Array.isArray(b.data[t]) && !OPTIONAL.includes(t)) throw new Error(tr`The backup is incomplete: "${t}" is missing.`)
  // The checksum covers the data as the file has it, so it is checked before the missing tables are filled in.
  if ((await digest(JSON.stringify(b.data))) !== b.checksum) throw new Error(tr`The backup was changed or damaged: its checksum does not match. Nothing was imported.`)
  for (const t of OPTIONAL) b.data[t] ??= []
  await d.transaction('rw', TABLES.map((t) => d.table(t)), async () => {
    for (const t of TABLES) { await d.table(t).clear(); await d.table(t).bulkAdd(b.data[t]) }
  })
  return Object.fromEntries(TABLES.map((t) => [t, b.data[t].length]))
}

export interface Issue { table: string; id: unknown; problem: string }
/** Looks for records that cannot be used: unreadable games, orphans, broken schedules. */
export async function checkIntegrity(d: LabDB = db): Promise<{ checked: number; issues: Issue[] }> {
  const issues: Issue[] = []
  let checked = 0
  const games = await d.games.toArray(), ids = new Set(games.map((g) => g.id))
  for (const g of games) { checked++; try { parsePgn(g.pgn) } catch (e) { issues.push({ table: 'games', id: g.id, problem: (e as Error).message }) } }
  for (const m of await d.mistakes.toArray()) { checked++; if (!ids.has(m.gameId)) issues.push({ table: 'mistakes', id: m.id, problem: tr`Its game was deleted.` }) }
  for (const c of await d.cards.toArray()) { checked++; if (!Number.isFinite(c.due) || !Number.isFinite(c.interval) || c.ease < 1) issues.push({ table: 'cards', id: c.id, problem: tr`Broken review schedule.` }) }
  for (const a of await d.attempts.toArray()) { checked++; if (!(a.score >= 0 && a.score <= 1)) issues.push({ table: 'attempts', id: a.id, problem: tr`Score outside 0 to 1.` }) }
  return { checked, issues }
}
export async function repair(issues: Issue[], d: LabDB = db) { for (const i of issues) await d.table(i.table).delete(i.id as never) }

export const CLEARABLE: Record<string, { label: string; tables: TableName[] }> = {
  games: { label: tr`Games and their reviews`, tables: ['games', 'mistakes'] },
  training: { label: tr`Training history, study time and achievements`, tables: ['attempts', 'time', 'ratings', 'achievements'] },
  cards: { label: tr`Review schedule`, tables: ['cards'] },
  repertoire: { label: tr`Opening repertoire`, tables: ['repertoire'] },
  notes: { label: tr`Lessons and coach notes`, tables: ['notes'] },
  plans: { label: tr`Plans and program`, tables: ['plans', 'program'] },
}
export async function clearTables(ts: readonly TableName[], d: LabDB = db) { for (const t of ts) await d.table(t).clear() }
