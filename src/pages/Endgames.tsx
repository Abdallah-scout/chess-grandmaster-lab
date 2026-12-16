import { tr } from '../i18n'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ENDGAMES, type EndgameTopic } from '../data/endgames'
import { db, logAttempt } from '../db/db'
import { schedule, useLive, useStudy } from '../state'
import { EndgameTrainer, type EndResult } from '../ui/EndgameTrainer'
import { Choice, FeedbackBox, Meter } from '../ui/parts'

export const saveEndgame = async (id: string, topic: string, r: EndResult, review = false) => {
  if (!r.rated) return
  const score = r.ok ? 1 : r.slips <= 1 ? 0.4 : 0
  await logAttempt({ kind: 'endgame', skill: 'endgame', themes: [`eg:${topic}`], score, ms: Math.round(r.ms), ref: id, review })
  await schedule('endgame', id, r.ok ? 4 : 1)
}
export default function Endgames() {
  useStudy('endgame')
  const [q, setQ] = useSearchParams()
  const topic = ENDGAMES.find((t) => t.id === q.get('topic'))
  const as = useLive(() => db.attempts.where('kind').equals('endgame').toArray()) ?? []
  const solved = new Map(as.map((a) => [a.ref, a.score === 1]))
  if (topic) return <Topic key={topic.id} t={topic} pos={q.get('pos')} solved={solved} go={(pos) => setQ(pos ? { topic: topic.id, pos } : { topic: topic.id })} back={() => setQ({})} />
  return (
    <>
      <div className="head"><div><h1>{tr`Endgames`}</h1><p>{tr`Learn the rule, then prove it against best defence. Positions with seven pieces or fewer are checked with the Lichess tablebase when you are online.`}</p></div></div>
      {[...new Set(ENDGAMES.map((t) => t.group))].map((g) => (
        <section key={g} className="stack" style={{ marginBottom: '1.4rem' }}><h2>{g}</h2><ul className="list">{ENDGAMES.filter((t) => t.group === g).map((t) => {
          const n = t.positions.filter((p) => solved.get(p.id)).length
          return <li key={t.id}><button className="item" onClick={() => setQ({ topic: t.id })}><span>{t.name}<small>{t.rule}</small></span><span className="tag num">{tr`${n} of ${t.positions.length} solved`}</span></button></li>
        })}</ul></section>
      ))}
    </>
  )
}
function Topic({ t, pos, solved, go, back }: { t: EndgameTopic; pos: string | null; solved: Map<string, boolean>; go: (p: string | null) => void; back: () => void }) {
  const p = t.positions.find((x) => x.id === pos), [swap, setSwap] = useState(false), [n, setN] = useState(0), [done, setDone] = useState(false)
  if (p) {
    const i = t.positions.indexOf(p), next = t.positions[i + 1]
    const again = (s = swap) => { setSwap(s); setN(n + 1); setDone(false) }
    return (
      <>
        <div className="row between" style={{ marginBottom: '1rem' }}><button className="btn" onClick={() => go(null)}>{tr`Back to ${t.name.toLowerCase()}`}</button>
          <div className="row"><Choice label={tr`Side`} value={swap ? 'b' : 'a'} onChange={(x) => again(x === 'b')} options={[['a', p.goal === 'win' ? tr`Winning side` : tr`Defending side`], ['b', p.goal === 'win' ? tr`Defending side` : tr`Attacking side`]] as const} /><button className="btn" onClick={() => again()}>{tr`Restart`}</button>{next && done && <button className="btn main" onClick={() => { setDone(false); setSwap(false); go(next.id) }}>{tr`Next position`}</button>}</div></div>
        <EndgameTrainer key={`${p.id}${swap}${n}`} pos={p} swap={swap} onResult={(r) => { setDone(true); void saveEndgame(p.id, t.id, r) }} />
      </>
    )
  }
  return (
    <>
      <div className="head"><div><h1>{t.name}</h1><p>{t.rule}</p></div><button className="btn" onClick={back}>{tr`All endgames`}</button></div>
      <div className="cols">
        <section className="stack"><h2>{tr`The method`}</h2>{t.text.map((x) => <p key={x} className="prose">{x}</p>)}<Meter label={tr`Positions solved`} value={t.positions.filter((x) => solved.get(x.id)).length / t.positions.length} /></section>
        <section className="stack"><h2>{tr`Check your understanding`}</h2>{t.check.map((c) => <Check key={c.q} c={c} topic={t.id} />)}</section>
        <section className="stack"><h2>{tr`Practise`}</h2><ul className="list">{t.positions.map((x) => <li key={x.id}><button className="item" onClick={() => go(x.id)}><span>{x.title}<small>{tr`${x.goal === 'win' ? tr`Win` : tr`Draw`} with ${x.side === 'w' ? tr`White` : tr`Black`}`}</small></span>{solved.has(x.id) && <span className="tag">{solved.get(x.id) ? tr`Solved` : tr`Try again`}</span>}</button></li>)}</ul></section>
      </div>
    </>
  )
}
export function Check({ c, topic, onAnswer }: { c: EndgameTopic['check'][number]; topic: string; onAnswer?: (ok: boolean) => void }) {
  const [a, setA] = useState<number | null>(null)
  const pick = (i: number) => { setA(i); onAnswer?.(i === c.answer); if (!onAnswer) void logAttempt({ kind: 'endgame', skill: 'endgame', themes: [`eg:${topic}`], score: i === c.answer ? 1 : 0, ms: 0, ref: `check:${topic}` }) }
  return <div className="panel stack"><p><b>{c.q}</b></p>{a === null ? <div className="stack">{c.options.map((o, i) => <button key={o} className="btn" style={{ justifyContent: 'start', textAlign: 'left' }} onClick={() => pick(i)}>{o}</button>)}</div> : <FeedbackBox ok={a === c.answer} text={[...(a === c.answer ? [] : [tr`Right answer: ${c.options[c.answer]}.`]), c.why]} />}</div>
}
