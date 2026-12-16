/** Placeholder while a page loads. The text is for screen readers; the shapes shimmer only when effects are on. */
export function Skeleton({ shape, label }: { shape: 'page' | 'board' | 'list'; label: string }) {
  return (
    <div className={`skeleton ${shape}`} role="status">
      <p className="sr">{label}</p>
      <div aria-hidden="true">
        {shape === 'page' && <><div className="sk sk-title" /><div className="sk" /><div className="sk sk-short" /></>}
        {shape === 'board' && <div className="board-wrap"><div className="board-frame"><div className="board sk" /></div></div>}
        {shape === 'list' && <div className="sk-rows">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" />)}</div>}
      </div>
    </div>
  )
}
