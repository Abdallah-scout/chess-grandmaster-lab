import { describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import { LabDB, SCHEMA_V1 } from '../src/db/db'
import { TABLES, exportAll, importAll } from '../src/db/backup'

const digest = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('')
/** A backup file as the version before the achievements table wrote it: no 'achievements' key at all. */
async function oldFile() {
  const data = Object.fromEntries(TABLES.filter((t) => t !== 'achievements').map((t) => [t, t === 'attempts' ? [{ id: 1, ts: 5, kind: 'puzzle', skill: 'tactics', themes: [], score: 1, ms: 0, ref: 'a' }] : []]))
  return JSON.stringify({ app: 'chess-grandmaster-lab', version: 1, exportedAt: '2026-01-01T00:00:00.000Z', checksum: await digest(JSON.stringify(data)), data })
}

describe('backup with the achievements table', () => {
  it('reads a backup made before the table existed, and treats the table as empty', async () => {
    const d = new LabDB('bk-old'), counts = await importAll(await oldFile(), d)
    expect(counts.achievements).toBe(0)
    expect(counts.attempts).toBe(1)
    expect(await d.achievements.count()).toBe(0)
    expect(await d.attempts.count()).toBe(1)
    d.close()
  })
  it('round-trips the achievements table in a new file', async () => {
    const a = new LabDB('bk-src'), b = new LabDB('bk-dst')
    await a.achievements.put({ id: 'first-step', ts: 42 })
    const file = JSON.stringify(await exportAll(a))
    expect(JSON.parse(file).data.achievements).toEqual([{ id: 'first-step', ts: 42 }])
    await importAll(file, b)
    expect(await b.achievements.toArray()).toEqual([{ id: 'first-step', ts: 42 }])
    a.close(); b.close()
  })
  it('still refuses a changed old file, and a file missing an ordinary table', async () => {
    const d = new LabDB('bk-bad'), text = await oldFile()
    await expect(importAll(text.replace('"ref":"a"', '"ref":"b"'), d)).rejects.toThrow(/checksum/)
    const parsed = JSON.parse(text)
    delete parsed.data.games
    await expect(importAll(JSON.stringify(parsed), d)).rejects.toThrow(/games/)
    d.close()
  })
})

describe('database upgrade', () => {
  it('opens a version 1 database as version 2 with its data intact', async () => {
    const old = new Dexie('upgrade-v1'); old.version(1).stores(SCHEMA_V1)
    await old.open()
    await old.table('attempts').add({ ts: 1, kind: 'puzzle', skill: 'tactics', themes: [], score: 1, ms: 0, ref: 'k' })
    await old.table('time').add({ ts: 2, day: '2026-01-01', activity: 'tactics', seconds: 90 })
    old.close()
    const d = new LabDB('upgrade-v1')
    await d.open()
    expect(d.verno).toBe(2)
    expect(await d.attempts.count()).toBe(1)
    expect((await d.time.toArray())[0].seconds).toBe(90)
    await d.achievements.put({ id: 'first-step', ts: 3 })
    expect(await d.achievements.get('first-step')).toEqual({ id: 'first-step', ts: 3 })
    d.close()
  })
})
