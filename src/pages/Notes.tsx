import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fenError, turnOf } from '../core/game'
import { db, dayOf, type Note } from '../db/db'
import { useLive } from '../state'
import { Board } from '../ui/Board'
import { download } from '../ui/parts'

export default function Notes() {
  const notes = useLive(() => db.notes.orderBy('ts').reverse().toArray()), [open, setOpen] = useState<number | null>(null), [find, setFind] = useState(''), [edit, setEdit] = useState<Partial<Note> | null>(null), [ask, setAsk] = useState<number | null>(null), [err, setErr] = useState('')
  const save = async () => {
    const fen = edit!.fen?.trim() || undefined, e = fen ? fenError(fen) : null
    if (e) return setErr(e)
    const n = { title: edit!.title!.trim(), body: edit!.body ?? '', fen }
    if (edit!.id) await db.notes.update(edit!.id, n); else await db.notes.add({ ts: Date.now(), kind: 'note', ...n })
    setEdit(null); setErr('')
  }
  const list = (notes ?? []).filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(find.toLowerCase()))
  return (
    <>
      <div className="head"><div><h1>Lessons</h1><p>What you learned from games, coach sessions and plan exercises, in your own words.</p></div><div className="row"><button className="btn main" onClick={() => setEdit({ title: '', body: '' })}>Write a lesson</button>{!!notes?.length && <button className="btn" onClick={() => download(`lessons-${dayOf()}.md`, notes.map((n) => `## ${n.title}\n\n${dayOf(n.ts)}\n\n${n.body}\n${n.fen ? `\nPosition: ${n.fen}\n` : ''}`).join('\n'), 'text/markdown')}>Export as text</button>}</div></div>
      {edit && <form className="panel stack" style={{ marginBottom: '1rem', maxWidth: '46rem' }} onSubmit={(e) => { e.preventDefault(); void save() }}><label className="field"><span>Title</span><input value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required /></label><label className="field"><span>Lesson</span><textarea value={edit.body ?? ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></label><label className="field"><span>Position as FEN (optional)</span><input value={edit.fen ?? ''} onChange={(e) => { setErr(''); setEdit({ ...edit, fen: e.target.value }) }} /></label>{err && <p className="note bad" role="alert">{err}</p>}<div className="row"><button className="btn main" disabled={!edit.title?.trim()}>Save lesson</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button></div></form>}
      {!notes ? <p className="note">Loading lessons.</p> : !notes.length ? <p>No lessons yet. Save one from a <Link to="/games">game review</Link>, or write your own.</p> : <><input aria-label="Search lessons" placeholder="Search lessons" value={find} onChange={(e) => setFind(e.target.value)} style={{ maxWidth: '20rem', marginBottom: '.6rem' }} />
        <ul className="list">{list.map((n) => <li key={n.id}><button className="item" aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}><span>{n.title}<small>{new Date(n.ts).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}</small></span></button>
          {open === n.id && <div className="cols" style={{ padding: '0 .3rem 1rem' }}>{n.fen && !fenError(n.fen) && <Board fen={n.fen} orientation={turnOf(n.fen)} label={n.title} />}<div className="stack"><p className="prose" style={{ whiteSpace: 'pre-wrap' }}>{n.body}</p><div className="row">{n.fen && <Link className="btn" to={`/analysis?fen=${encodeURIComponent(n.fen)}`}>Analyse</Link>}<button className="btn" onClick={() => { setEdit(n); window.scrollTo(0, 0) }}>Edit</button>{ask === n.id ? <><button className="btn danger" onClick={() => { void db.notes.delete(n.id); setAsk(null) }}>Delete lesson</button><button className="btn" onClick={() => setAsk(null)}>Keep</button></> : <button className="btn" onClick={() => setAsk(n.id)}>Delete</button>}</div></div></div>}</li>)}</ul></>}
    </>
  )
}
