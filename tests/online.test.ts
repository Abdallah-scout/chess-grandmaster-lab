import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
beforeEach(() => { vi.resetModules(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('sends one request at a time', async () => {
  const open: ((r: Response) => void)[] = [], f = vi.fn(() => new Promise<Response>((r) => open.push(r))); vi.stubGlobal('fetch', f)
  const { tablebase } = await import('../src/online')
  const a = tablebase('a'), b = tablebase('b'); await vi.advanceTimersByTimeAsync(5000); expect(f).toHaveBeenCalledTimes(1)
  open[0](ok({ category: 'win' })); await vi.advanceTimersByTimeAsync(1000); await a; expect(f).toHaveBeenCalledTimes(2)
  open[1](ok({ category: 'draw' })); await vi.advanceTimersByTimeAsync(1000); expect((await b).category).toBe('draw')
})
it('waits a full minute after HTTP 429, for every service', async () => {
  const f = vi.fn(async () => ok({ category: 'win' })); f.mockResolvedValueOnce(new Response('', { status: 429 })); vi.stubGlobal('fetch', f)
  const { tablebase, explorer } = await import('../src/online')
  await expect(tablebase('a')).rejects.toThrow('waits one minute')
  await vi.advanceTimersByTimeAsync(59_000); await expect(explorer('b', 'masters')).rejects.toThrow('Try again in 1 seconds'); expect(f).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1_000); const p = tablebase('a'); await vi.advanceTimersByTimeAsync(1000); await p; expect(f).toHaveBeenCalledTimes(2)
})
it('asks nothing when online features are off', async () => {
  const f = vi.fn(); vi.stubGlobal('fetch', f)
  const { useApp } = await import('../src/state'), { tablebase } = await import('../src/online'), s = useApp.getState(); useApp.setState({ settings: { ...s.settings, online: false } })
  await expect(tablebase('a')).rejects.toThrow('switched off'); expect(f).not.toHaveBeenCalled()
})
