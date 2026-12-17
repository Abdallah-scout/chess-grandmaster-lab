import { useEffect, useState } from 'react'
import { useFx } from './index'

/** Set once the first page of this session has animated its numbers. Read at mount, so the numbers of one page count together. */
let counted = false

/** Counts up once per session, tabular, with the real value always in the accessible text. No count when effects are off. */
export function CountUp({ to }: { to: number }) {
  const fx = useFx(), [shown, setShown] = useState(() => (fx === 'off' || counted ? to : 0))
  useEffect(() => {
    if (fx === 'off' || counted) { setShown(to); return }
    counted = true
    const t0 = performance.now(); let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 600), e = 1 - (1 - k) ** 3
      setShown(Math.round(to * e))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <><span className="sr">{to}</span><span className="num" aria-hidden="true">{shown}</span></>
}
