// Checks the translations: `npm run i18n` lists missing, outdated and broken entries; `npm run i18n -- --todo fr` prints what is missing as JSON.
import { parse } from '@babel/parser'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

export const LANGS = ['fr', 'ar', 'aeb']
/** Texts that reach trText() as data and so do not appear in tr`...`. */
const EXTRA = ['checkmate', 'stalemate', 'insufficient material', 'fivefold repetition', '75-move rule', 'threefold repetition', 'fifty-move rule', 'agreement', 'resignation', 'time', 'time, but there is not enough material to mate',
  'New to chess', 'Casual player', 'Club player', 'Tournament player', 'Titled player', 'National federation', 'My own guess', 'Bullet', 'Blitz', 'Rapid', 'Classical',
  'Mark the central squares on {0}’s third and fourth rank (c to f files) that its pawns can never guard again.', 'Mark the bad bishop: the one locked in by its own pawns.', 'Mark the central outpost for {0}: guarded by a pawn and safe from enemy pawns.',
  'Mark every pawn of {0} that is isolated or backward.', '{0} to move. Find the move that fits the position best.', '{0} to move', 'Find the move that fits the position best.', 'Whose king is in more danger?',
  'No {0} pawn can ever protect {1}.', 'No {0} pawn can ever protect {1} or {2}.', 'A knight of the other side would like it there.', '{0} of its own pawns stand on its colour.', 'Trade it or bring it outside the chain.',
  '{0} has one bishop left.', 'On which colour is {0}’s camp weak?', 'Mark {0}’s least active piece.', 'The {0} on {1} has {2} safe move.', 'The {0} on {1} has {2} safe moves.', 'Give it a job.', 'Isolated: {0}.', 'Backward: {0}.', '{0} is protected by a pawn, and no enemy pawn can attack it.', 'More enemy pieces and open lines point at {0}’s king.',
  '{0} has the two bishops.', 'What should {0} aim for?', 'Who wants to trade pieces, judging by space?', '{0} has more space in the centre.', '{0} is cramped, so trades help {1}.', 'It exchanges on {0}.']

function* walk(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { for (const x of n) yield* walk(x); return } if (n.type) yield n; for (const k in n) if (k !== 'loc' && typeof n[k] === 'object') yield* walk(n[k]) }
export function sourceKeys() {
  const keys = new Set()
  for (const f of readdirSync('src', { recursive: true }).map(String).filter((x) => /\.tsx?$/.test(x) && !x.endsWith('.d.ts')))
    for (const n of walk(parse(readFileSync(`src/${f}`, 'utf8'), { sourceType: 'module', plugins: ['typescript', ...(f.endsWith('x') ? ['jsx'] : [])] }).program))
      if (n.type === 'TaggedTemplateExpression' && n.tag.name === 'tr') keys.add(n.quasi.quasis.map((q, i) => (i ? `{${i - 1}}` : '') + q.value.cooked).join('').trim())
  return keys
}
const toRe = (k) => new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d+\}/g, '([^.!?]{0,40}?)')}$`)
/** Sentences of the bundled exercises that no template covers yet. */
export function dataKeys(keys) {
  const all = [...keys], exact = new Set(all), res = all.filter((k) => /\{\d+\}/.test(k) && k.replace(/\{\d+\}|[^A-Za-z]/g, '').length >= 6).map(toRe), out = new Set()
  for (const x of JSON.parse(readFileSync('public/data/strategy.json', 'utf8'))) for (const text of [x.prompt, x.why, ...(x.options ?? [])]) {
    if (exact.has(text) || res.some((r) => r.test(text))) continue
    for (const s of text.split(/(?<=[.!?]) +/)) if (/[a-z]{3}/.test(s) && !exact.has(s) && !res.some((r) => r.test(s))) out.add(s)
  }
  return out
}
if (process.argv[1]?.endsWith('i18n.mjs')) {
  const base = sourceKeys(); EXTRA.forEach((k) => base.add(k))
  const data = dataKeys(base), todo = process.argv[process.argv.indexOf('--todo') + 1], slots = (s) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))]
  if (process.argv.includes('--data')) { console.log([...data].join('\n')); process.exit() }
  data.forEach((k) => base.add(k))
  let bad = 0
  for (const l of LANGS) {
    const c = existsSync(`src/locales/${l}.json`) ? JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')) : { texts: {} }
    const missing = [...base].filter((k) => !c.texts[k]), old = Object.keys(c.texts).filter((k) => !base.has(k))
    if (process.argv.includes('--todo')) { if (l === todo) console.log(JSON.stringify(missing, null, 1)); continue }
    const broken = Object.entries(c.texts).filter(([k, v]) => slots(v).some((i) => !slots(k).includes(i)))
    const forms = Object.entries(c.texts).flatMap(([, v]) => [...v.matchAll(/\{\d+:([^}]+)\}/g)].map((m) => m[1])).filter((f) => !c.forms?.[f])
    bad += broken.length + forms.length + missing.length
    console.log(`${l}: ${base.size - missing.length} of ${base.size} translated, ${old.length} outdated, ${broken.length} with a wrong placeholder, unknown forms: ${[...new Set(forms)].join(', ') || 'none'}`)
    for (const k of missing.slice(0, 5)) console.log('  missing:', k.slice(0, 100)); for (const [k] of broken.slice(0, 5)) console.log('  placeholder:', k.slice(0, 100)); for (const k of old.slice(0, 5)) console.log('  outdated:', k.slice(0, 100))
  }
  process.exitCode = bad ? 1 : 0
}
