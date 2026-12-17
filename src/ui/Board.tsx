import { tr } from '../i18n'
import { asset } from '../site'
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { SQUARES, fileOf, rankOf, PIECE, SIDE } from '../coach/features'
import { useApp } from '../state'
import { moveSound, sfx } from './audio'
import { moveBetween } from './audio/moves'
import { fxLevel, haptic, springTo, useFx } from './fx'
import { makeParticles, type Particles } from './fx/particles'
import { BadgeMark } from './fx/Badge'
import type { BadgeKind } from '../engine/classify'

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
  /** a grade badge for one square (review) */
  badge?: { square: string; grade: BadgeKind } | null
  /** the result, once the game is over and its last position is shown; plays one finale */
  finale?: 'win' | 'loss' | 'draw' | null
  /** a small board: no sound, no particles, no vibration */
  quiet?: boolean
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
/** The square whose piece a move takes (en passant takes beside the target). */
const takenSquare = (m: Move) => (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) as Square
const CAPTURE_SHARDS: Record<PieceSymbol, number> = { p: 8, n: 10, b: 10, r: 11, q: 14, k: 10 }
const chebyshev = (a: string, b: string) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]))

export const Board = memo(function Board({ fen, orientation = 'w', movable = null, onMove, lastMove, arrows = [], marks = {}, onSquare, hidden, label = tr`Chessboard`, badge, finale, quiet }: BoardProps) {
  const { pieceSet, boardTheme, coordinates, animation, showLegal } = useApp((s) => s.settings)
  const level = useFx(), fxOn = level !== 'off' && !hidden && !quiet
  const box = useRef<HTMLDivElement>(null), sheen = useRef<HTMLDivElement>(null)
  const [sprites, setSprites] = useState<Sprite[]>(() => reconcile([], fen))
  const [spriteFen, setSpriteFen] = useState(fen)
  const [mv, setMv] = useState<Move | null>(null)
  const [ghosts, setGhosts] = useState<Sprite[]>([])
  if (spriteFen !== fen) {
    const next = reconcile(sprites, fen), m = lastMove ? moveBetween(spriteFen, fen, lastMove) : null
    setSpriteFen(fen); setSprites(next); setMv(m)
    // a captured piece stays on screen as a ghost until the capturing piece arrives
    setGhosts(m?.captured && fxOn ? sprites.filter((s) => !next.some((n) => n.id === s.id) && s.square === takenSquare(m)) : [])
  }
  const [sel, setSel] = useState<Square | null>(null)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number; moved: boolean } | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [cursor, setCursor] = useState<Square | null>(null)
  const [drawn, setDrawn] = useState<string[]>([])
  const drawFrom = useRef<Square | null>(null)
  const wasSelected = useRef(false)
  const landed = useRef<number | null>(null) // sprite that was just dropped: it must not slide from its origin
  const fxRef = useRef<Particles | null>(null)
  const finaleDone = useRef<string | null>(null)
  const tip = useRef<Animation | null>(null), landing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const sheenPoint = useRef<{ rect: DOMRect; x: number; y: number } | null>(null)
  const sheenFrame = useRef(0)

  const chess = useMemo(() => new Chess(fen), [fen])
  const legal = useMemo(() => (movable && (movable === 'both' || movable === chess.turn()) ? chess.moves({ verbose: true }) : []), [chess, movable])
  const check = chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null
  const mate = fxOn && chess.isCheckmate()
  const targets = useMemo(() => new Map(legal.filter((m) => m.from === (sel ?? drag?.from)).map((m) => [m.to, m])), [legal, sel, drag?.from])

  const heard = useRef(fen)
  useEffect(() => { setSel(null); setDrag(null); setPromo(null); setDrawn([]) }, [fen])
  useEffect(() => { // the one place where the position changes: sound, then the board effects
    const prev = heard.current, dropped = landed.current
    heard.current = fen; landed.current = null
    tip.current?.cancel(); tip.current = null; clearTimeout(landing.current) // a quick next move: the last one no longer lands
    if (prev === fen || !lastMove) return
    if (!quiet) moveSound(prev, fen, lastMove, orientation === 'b')
    setTimeout(() => setGhosts([]), 700) // a ghost whose animation never ends (effects switched off) goes anyway
    const m = fxOn ? moveBetween(prev, fen, lastMove) : null
    if (!m) return
    const fx = () => (hidden || fxLevel() === 'off' || !box.current ? null : (fxRef.current ??= makeParticles(box.current)))
    const at = (s: string) => ({ x: pos(s).x + 0.5, y: pos(s).y + 0.5 })
    const el = (s: string) => box.current?.querySelector<HTMLElement>(`[data-at="${s}"]`) ?? null
    fx()?.trail(at(m.from), at(m.to))
    haptic(m.captured ? 'capture' : /[+#]$/.test(m.san) ? 'check' : 'tap')
    const delay = animation && !dropped ? 170 : 0 // the piece slides first, then it lands
    landing.current = setTimeout(() => {
      const p = fx(), mover = el(m.to)
      if (mover) springTo(mover, [{ transform: 'scale(1,1)' }, { transform: m.captured ? 'scale(1.05,.9)' : 'scale(1.02,.94)' }, { transform: 'scale(1,1)' }], { duration: m.captured ? 170 : 140 })
      if (m.promotion && mover) springTo(mover, [{ transform: 'rotate(-90deg) scale(.6)' }, { transform: 'rotate(0deg) scale(1)' }], { duration: 420 })
      p?.burst('dust', { ...at(m.to), n: 6 })
      if (m.captured) p?.burst('shard', { ...at(takenSquare(m)), color: m.color === 'w' ? '#2b2620' : '#efe6d2', n: CAPTURE_SHARDS[m.captured] })
      if (m.promotion) p?.burst('gold', { ...at(m.to), n: 10 })
    }, delay)
    if (chess.isCheckmate()) { // the losing king tips over, then rocks back
      const king = el(chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? '')
      if (king) tip.current = king.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(100deg)', offset: 0.4 }, { transform: 'rotate(80deg)', offset: 0.7 }, { transform: 'rotate(90deg)' }], { duration: 700, delay: delay + 60, fill: 'forwards', easing: 'ease-out' })
    }
  }, [fen]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // once per position: confetti for a win, a shimmer for a draw, the veil (rendered) for a loss
    if (!finale || !fxOn || finaleDone.current === fen) return
    finaleDone.current = fen
    if (finale === 'loss') return
    if (finale === 'win') haptic('win')
    const p = (fxRef.current ??= makeParticles(box.current!))
    if (finale === 'win') p.confetti(); else p.shimmer()
  }, [finale, fen, fxOn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { fxRef.current?.destroy(); fxRef.current = null; clearTimeout(landing.current); cancelAnimationFrame(sheenFrame.current) }, [])
  useEffect(() => { fxRef.current?.clear() }, [orientation]) // turned board: running particles would be on the wrong squares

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
  const move = (e: PointerEvent) => {
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY, moved: drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4 })
    else if (sheenPoint.current && sheen.current) { // sheen follows the pointer, at most once a frame
      sheenPoint.current.x = e.clientX; sheenPoint.current.y = e.clientY
      if (!sheenFrame.current) sheenFrame.current = requestAnimationFrame(() => {
        sheenFrame.current = 0
        const p = sheenPoint.current, r = p?.rect
        if (p && r && sheen.current) sheen.current.style.transform = `translate(${p.x - r.left - r.width * 0.3}px, ${p.y - r.top - r.width * 0.3}px)`
      })
    }
  }
  const enter = (e: PointerEvent) => {
    if (level !== 'full' || e.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
    sheenPoint.current = { rect: box.current!.getBoundingClientRect(), x: e.clientX, y: e.clientY }
    if (sheen.current) sheen.current.style.opacity = '1'
  }
  const leave = () => { sheenPoint.current = null; if (sheen.current) sheen.current.style.opacity = '0' }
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
    if (moved && s && tryMove(from, s)) landed.current = sprites.find((p) => p.square === from)?.id ?? null // dropped: no slide from the origin
    else if (moved) {
      setSel(null)
      if (s) sfx('illegal', { square: s, flip })
      if (fxOn) { // the piece goes back to its square with a small spring
        const r = box.current!.getBoundingClientRect(), w = r.width / 8, o = pos(from), el = box.current!.querySelector<HTMLElement>(`[data-at="${from}"]`)
        haptic('error')
        if (el) springTo(el, [{ transform: `translate(${e.clientX - r.left - w / 2 - o.x * w}px, ${e.clientY - r.top - w / 2 - o.y * w}px) scale(1.08)` }, { transform: 'translate(0px, 0px) scale(1)' }], { duration: 320 })
      }
    }
  }
  const key = (e: KeyboardEvent) => {
    if (promo) { if (e.key === 'Escape') { landed.current = null; setPromo(null) } return }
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
  const place = (s: string) => { const p = pos(s); return { translate: `${p.x * 100}% ${p.y * 100}%` } } // pieces: position in `translate`, so `transform` can scale them
  const ghost = (s: Square) => { const r = box.current!.getBoundingClientRect(), w = r.width / 8, o = pos(s); return { transform: `translate(${drag!.x - r.left - w / 2 - o.x * w}px, ${drag!.y - r.top - w / 2 - o.y * w}px) scale(1.08)`, transition: 'none', zIndex: 5 } }
  const pieceStyle = (p: Sprite) => {
    if (drag?.from === p.square && drag.moved) return ghost(p.square)
    const s: Record<string, string> = { ...place(p.square) }
    if (landed.current === p.id) s.transition = 'none'
    if (mv?.isKingsideCastle() || mv?.isQueensideCastle()) { if (p.type === 'r' && p.color === mv.color && p.square === (mv.to[0] === 'g' ? `f${mv.to[1]}` : `d${mv.to[1]}`)) s.transitionDelay = '60ms' }
    return s
  }

  return (
    <div className="board-wrap"><div className="board-frame">
      <div
        ref={box} className={`board theme-${boardTheme}${animation ? ' animate' : ''}${onSquare ? ' picking' : ''}${mate ? ' mate' : ''}`} tabIndex={0} role="application" data-testid="board" data-fen={fen}
        aria-label={tr`${label}. ${SIDE(chess.turn())} to move. Use the arrow keys to look around and Enter to pick a piece or square.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { landed.current = null; setDrag(null) }} onPointerEnter={enter} onPointerLeave={leave} onContextMenu={(e) => e.preventDefault()} onKeyDown={key} onBlur={() => setCursor(null)}
      >
        {SQUARES.map((s) => {
          const p = pos(s), dark = (p.x + p.y) % 2 === 1
          const cls = ['sq', dark ? 'dark' : 'light', lastMove && (lastMove.from === s || lastMove.to === s) ? 'last' : '', sel === s ? 'sel' : '', check === s ? 'check' : '', cursor === s ? 'cursor' : '', marks[s] ? `mark-${marks[s]}` : '', drawn.includes(s) ? 'circled' : '']
          const t = showLegal ? targets.get(s) : undefined
          const dist = sel ?? drag?.from
          return (
            <div key={s} data-square={s} className={cls.filter(Boolean).join(' ')} style={pct(s)}>
              {coordinates && p.x === 0 && <span className="co rank">{s[1]}</span>}
              {coordinates && p.y === 7 && <span className="co file">{s[0]}</span>}
              {t && <span className={`${t.captured ? 'ring' : 'dot'}${fxOn ? ' pop' : ''}`} style={fxOn && dist ? { animationDelay: `${Math.min(40, chebyshev(dist, s) * 8)}ms` } : undefined} />}
              {check === s && fxOn && <span key={fen} className="flash check-flash" />}
              {mv?.promotion && mv.to === s && fxOn && <span key={fen} className="flash gold-flash" />}
            </div>
          )
        })}
        {fxOn && <div ref={sheen} className="sheen" aria-hidden="true" />}
        {!hidden && sprites.map((p) => (
          <img key={p.id} data-at={p.square} className={`piece${drag?.from === p.square && drag.moved ? ' dragging' : ''}${fxOn && sel === p.square ? ' lift' : ''}`} alt="" draggable={false} src={asset(`pieces/${pieceSet}/${p.color}${p.type.toUpperCase()}.svg`)} style={pieceStyle(p)} />
        ))}
        {!hidden && ghosts.map((p) => (
          <img key={`g${p.id}`} className="piece ghost" alt="" draggable={false} src={asset(`pieces/${pieceSet}/${p.color}${p.type.toUpperCase()}.svg`)} style={place(p.square)} onAnimationEnd={() => setGhosts((g) => g.filter((x) => x.id !== p.id))} />
        ))}
        <Arrows arrows={[...arrows, ...drawn.filter((d) => d.length === 4).map((uci) => ({ uci, kind: 'user' as const }))]} pos={pos} />
        {badge && SQUARES.includes(badge.square as Square) && <BadgeMark square={badge.square} kind={badge.grade} {...pos(badge.square)} />}
        {finale === 'loss' && fxOn && <span key={fen} className="veil" aria-hidden="true" />}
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
      {arrows.map((a) => {
        const f = pos(a.uci.slice(0, 2)), t = pos(a.uci.slice(2, 4))
        const x1 = f.x + 0.5, y1 = f.y + 0.5, x2 = t.x + 0.5, y2 = t.y + 0.5
        const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len
        const bx = x2 - ux * 0.42, by = y2 - uy * 0.42, w = 0.2
        // keyed by the move, not the position in the list: a new arrow never replays the old ones
        return (
          <g key={`${a.kind ?? 'best'}${a.uci}`} className={`arrow ${a.kind ?? 'best'}`}>
            <line pathLength={1} x1={x1 + ux * 0.25} y1={y1 + uy * 0.25} x2={bx} y2={by} />
            <polygon points={`${x2 - ux * 0.08},${y2 - uy * 0.08} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} />
          </g>
        )
      })}
    </svg>
  )
}
