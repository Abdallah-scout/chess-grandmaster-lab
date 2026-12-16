import { tr } from '../i18n'
import { asset } from '../site'
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { SQUARES, fileOf, rankOf, PIECE, SIDE } from '../coach/features'
import { useApp } from '../state'
import { moveSound, sfx } from './audio'

export interface Arrow { uci: string; kind?: 'best' | 'alt' | 'threat' | 'user' }
export type Mark = 'good' | 'bad' | 'pick' | 'hint'
export interface BoardProps {
  fen: string
  orientation?: Color
  /** which side may be moved by hand; null makes the board read-only */
  movable?: Color | 'both' | null
  onMove?: (m: { from: Square; to: Square; promotion?: string }) => void
  lastMove?: { from: string; to: string } | null
  arrows?: Arrow[]
  marks?: Partial<Record<string, Mark>>
  /** square-picking mode, for exercises that ask for squares */
  onSquare?: (s: Square) => void
  hidden?: boolean
  label?: string
}
interface Sprite { id: number; square: Square; type: PieceSymbol; color: Color }

let spriteId = 1
const readBoard = (fen: string) => new Chess(fen).board().flat().filter(Boolean) as { square: Square; type: PieceSymbol; color: Color }[]
/** Keeps the identity of pieces between positions so that moves can be animated. */
function reconcile(prev: Sprite[], fen: string): Sprite[] {
  const next = readBoard(fen), left = [...prev], out: Sprite[] = [], open: typeof next = []
  for (const p of next) {
    const i = left.findIndex((s) => s.square === p.square && s.type === p.type && s.color === p.color)
    if (i >= 0) out.push(...left.splice(i, 1)); else open.push(p)
  }
  for (const p of open) {
    let i = left.findIndex((s) => s.type === p.type && s.color === p.color)
    if (i < 0) i = left.findIndex((s) => s.type === 'p' && s.color === p.color && '18'.includes(p.square[1])) // promotion
    out.push({ ...p, id: i >= 0 ? left.splice(i, 1)[0].id : spriteId++ })
  }
  return out.sort((a, b) => a.id - b.id)
}

export const Board = memo(function Board({ fen, orientation = 'w', movable = null, onMove, lastMove, arrows = [], marks = {}, onSquare, hidden, label = tr`Chessboard` }: BoardProps) {
  const { pieceSet, boardTheme, coordinates, animation, showLegal } = useApp((s) => s.settings)
  const box = useRef<HTMLDivElement>(null)
  const [sprites, setSprites] = useState<Sprite[]>(() => reconcile([], fen))
  const [spriteFen, setSpriteFen] = useState(fen)
  if (spriteFen !== fen) { setSpriteFen(fen); setSprites(reconcile(sprites, fen)) }
  const [sel, setSel] = useState<Square | null>(null)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number; moved: boolean } | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [cursor, setCursor] = useState<Square | null>(null)
  const [drawn, setDrawn] = useState<string[]>([])
  const drawFrom = useRef<Square | null>(null)
  const wasSelected = useRef(false)

  const chess = useMemo(() => new Chess(fen), [fen])
  const legal = useMemo(() => (movable && (movable === 'both' || movable === chess.turn()) ? chess.moves({ verbose: true }) : []), [chess, movable])
  const check = chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null
  const targets = useMemo(() => new Map(legal.filter((m) => m.from === (sel ?? drag?.from)).map((m) => [m.to, m])), [legal, sel, drag?.from])

  const heard = useRef(fen)
  useEffect(() => { setSel(null); setDrag(null); setPromo(null); setDrawn([]) }, [fen])
  useEffect(() => { const prev = heard.current; heard.current = fen; if (prev !== fen && lastMove) moveSound(prev, fen, lastMove, orientation === 'b') }, [fen]) // eslint-disable-line

  const flip = orientation === 'b'
  const pos = (s: string) => ({ x: flip ? 7 - fileOf(s) : fileOf(s), y: flip ? rankOf(s) - 1 : 8 - rankOf(s) })
  const at = (cx: number, cy: number): Square | null => {
    const r = box.current!.getBoundingClientRect()
    const x = Math.floor(((cx - r.left) / r.width) * 8), y = Math.floor(((cy - r.top) / r.height) * 8)
    if (x < 0 || y < 0 || x > 7 || y > 7) return null
    return SQUARES[flip ? (7 - y) * 8 + (7 - x) : y * 8 + x]
  }
  const tryMove = (from: Square, to: Square): boolean => {
    const ms = legal.filter((m: Move) => m.from === from && m.to === to)
    if (!ms.length) return false
    setSel(null)
    if (ms.length > 1) setPromo({ from, to }); else onMove?.({ from, to })
    return true
  }
  const canPick = (s: Square) => legal.some((m) => m.from === s)
  const activate = (s: Square) => {
    if (onSquare) return onSquare(s)
    if (sel && sel !== s && tryMove(sel, s)) return
    setSel(sel === s ? null : canPick(s) ? s : null)
  }

  const down = (e: PointerEvent) => {
    const s = at(e.clientX, e.clientY)
    if (!s || promo) return
    if (e.button === 2) { drawFrom.current = s; return }
    if (e.button !== 0) return
    if (drawn.length) setDrawn([])
    if (onSquare) return onSquare(s)
    if (sel && sel !== s && tryMove(sel, s)) return
    if (!canPick(s)) return setSel(null)
    wasSelected.current = sel === s
    setSel(s)
    setDrag({ from: s, x: e.clientX, y: e.clientY, moved: false })
    box.current!.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => { if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY, moved: drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4 }) }
  const up = (e: PointerEvent) => {
    const s = at(e.clientX, e.clientY)
    if (e.button === 2 && drawFrom.current) {
      const a = drawFrom.current; drawFrom.current = null
      if (s) { const u = s === a ? a : a + s; setDrawn((d) => (d.includes(u) ? d.filter((x) => x !== u) : [...d, u])) }
      return
    }
    if (!drag) return
    const { from, moved } = drag
    setDrag(null)
    if (s === from) { if (wasSelected.current && !moved) setSel(null); return }
    if (moved && (!s || !tryMove(from, s))) { setSel(null); if (s) sfx('illegal', { square: s, flip }) }
  }
  const key = (e: KeyboardEvent) => {
    if (promo) { if (e.key === 'Escape') setPromo(null); return }
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const c = cursor ?? (flip ? 'e7' : 'e2')
    if (d[e.key]) {
      e.preventDefault(); e.stopPropagation()
      const p = pos(c), x = Math.max(0, Math.min(7, p.x + d[e.key][0])), y = Math.max(0, Math.min(7, p.y + d[e.key][1]))
      setCursor(SQUARES[flip ? (7 - y) * 8 + (7 - x) : y * 8 + x])
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (cursor) activate(cursor); else setCursor(c) } else if (e.key === 'Escape') setSel(null)
  }
  const say = cursor ? (() => { const p = chess.get(cursor); return `${cursor}${p && !hidden ? `, ${SIDE(p.color)} ${PIECE[p.type]}` : tr`, empty`}${sel === cursor ? tr`, selected` : targets.has(cursor) ? tr`, possible move` : ''}` })() : ''

  const pct = (s: string) => { const p = pos(s); return { transform: `translate(${p.x * 100}%, ${p.y * 100}%)` } }
  const ghost = (s: Square) => { const r = box.current!.getBoundingClientRect(), w = r.width / 8; return { transform: `translate(${drag!.x - r.left - w / 2}px, ${drag!.y - r.top - w / 2}px) scale(1.12)`, transition: 'none', zIndex: 5, ...(s ? {} : {}) } }

  return (
    <div className="board-wrap"><div className="board-frame">
      <div
        ref={box} className={`board theme-${boardTheme}${animation ? ' animate' : ''}${onSquare ? ' picking' : ''}`} tabIndex={0} role="application" data-testid="board" data-fen={fen}
        aria-label={tr`${label}. ${SIDE(chess.turn())} to move. Use the arrow keys to look around and Enter to pick a piece or square.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} onContextMenu={(e) => e.preventDefault()} onKeyDown={key} onBlur={() => setCursor(null)}
      >
        {SQUARES.map((s) => {
          const p = pos(s), dark = (p.x + p.y) % 2 === 1
          const cls = ['sq', dark ? 'dark' : 'light', lastMove && (lastMove.from === s || lastMove.to === s) ? 'last' : '', sel === s ? 'sel' : '', check === s ? 'check' : '', cursor === s ? 'cursor' : '', marks[s] ? `mark-${marks[s]}` : '', drawn.includes(s) ? 'circled' : '']
          const t = showLegal ? targets.get(s) : undefined
          return (
            <div key={s} data-square={s} className={cls.filter(Boolean).join(' ')} style={pct(s)}>
              {coordinates && p.x === 0 && <span className="co rank">{s[1]}</span>}
              {coordinates && p.y === 7 && <span className="co file">{s[0]}</span>}
              {t && <span className={t.captured ? 'ring' : 'dot'} />}
            </div>
          )
        })}
        {!hidden && sprites.map((p) => (
          <img key={p.id} className={`piece${drag?.from === p.square && drag.moved ? ' dragging' : ''}`} alt="" draggable={false} src={asset(`pieces/${pieceSet}/${p.color}${p.type.toUpperCase()}.svg`)} style={drag?.from === p.square && drag.moved ? ghost(p.square) : pct(p.square)} />
        ))}
        <Arrows arrows={[...arrows, ...drawn.filter((d) => d.length === 4).map((uci) => ({ uci, kind: 'user' as const }))]} pos={pos} />
        {promo && (
          <div className="promo" role="dialog" aria-label={tr`Choose a piece for the promotion`}>
            {(['q', 'r', 'b', 'n'] as const).map((t, i) => (
              <button key={t} autoFocus={i === 0} aria-label={PIECE[t]} onPointerDown={(e) => e.stopPropagation()} onClick={() => { const { from, to } = promo; setPromo(null); onMove?.({ from, to, promotion: t }) }}>
                <img src={asset(`pieces/${pieceSet}/${chess.turn()}${t.toUpperCase()}.svg`)} alt="" />
              </button>
            ))}
          </div>
        )}
      </div></div>
      <span className="sr" aria-live="polite">{say}</span>
    </div>
  )
})

function Arrows({ arrows, pos }: { arrows: Arrow[]; pos: (s: string) => { x: number; y: number } }) {
  if (!arrows.length) return null
  return (
    <svg className="arrows" viewBox="0 0 8 8" aria-hidden>
      {arrows.map((a, i) => {
        const f = pos(a.uci.slice(0, 2)), t = pos(a.uci.slice(2, 4))
        const x1 = f.x + 0.5, y1 = f.y + 0.5, x2 = t.x + 0.5, y2 = t.y + 0.5
        const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len
        const bx = x2 - ux * 0.42, by = y2 - uy * 0.42, w = 0.2
        return (
          <g key={i + a.uci} className={`arrow ${a.kind ?? 'best'}`}>
            <line x1={x1 + ux * 0.25} y1={y1 + uy * 0.25} x2={bx} y2={by} />
            <polygon points={`${x2 - ux * 0.08},${y2 - uy * 0.08} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} />
          </g>
        )
      })}
    </svg>
  )
}
