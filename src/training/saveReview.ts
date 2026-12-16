import { db, logAttempt, type MistakeItem, type New, type SavedGame } from '../db/db'
import { criticalMoments, type GameReview } from './review'
import { newCard } from './srs'

/**
 * Stores a finished review. Own mistakes become review cards, and the game feeds the practical and time skills.
 * Running the review again replaces the earlier mistakes instead of counting the game twice.
 */
export async function saveReview(g: SavedGame, r: GameReview): Promise<number> {
  return db.transaction('rw', db.games, db.mistakes, db.cards, db.attempts, async () => {
    const old = await db.mistakes.where('gameId').equals(g.id).primaryKeys()
    await db.mistakes.bulkDelete(old); await db.cards.bulkDelete(old.map((m) => `mistake:${m}`))
    await db.attempts.where('ref').equals(`game:${g.id}`).delete()
    await db.games.update(g.id, { review: r })
    if (!g.userColor) return 0
    const s = r[g.userColor], own = criticalMoments(r, g.userColor, 8)
    for (const m of own) {
      const item: New<MistakeItem> = { ts: Date.now(), gameId: g.id, ply: m.ply, fen: m.fen, played: m.uci, best: m.best, pv: m.pv, category: m.category ?? 'positional', themes: m.themes, drop: m.drop }
      const id = await db.mistakes.add(item as MistakeItem)
      await db.cards.put({ ...newCard('mistake', String(id)), due: Date.now() + 86_400_000 })
    }
    // an average drop of 3.5 points per move counts as "as expected"; 0 is perfect, 8 or more is poor
    const score = Math.max(0, Math.min(1, 1 - s.avgDrop / 7)), base = { themes: [] as string[], ms: 0, ref: `game:${g.id}` }
    if (s.moves >= 10) await logAttempt({ ...base, kind: 'game', skill: 'practical', score })
    const clocked = r.moves.filter((m) => m.color === g.userColor && m.clock !== undefined)
    if (clocked.length >= 10) { const bad = clocked.filter((m) => m.timeTrouble).length / clocked.length; await logAttempt({ ...base, kind: 'game', skill: 'time', score: Math.max(0, 1 - bad - s.timeErrors * 0.15) }) }
    return own.length
  })
}
