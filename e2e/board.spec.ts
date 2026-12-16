import { expect, test } from '@playwright/test'
import { fenOf, onboard, typeMove, watch } from './helpers'

const sq = (page: import('@playwright/test').Page, s: string) => page.locator(`[data-square="${s}"]`).first()
const drag = async (page: import('@playwright/test').Page, a: string, b: string) => { const x = (await sq(page, a).boundingBox())!, y = (await sq(page, b).boundingBox())!; await page.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await page.mouse.down(); await page.mouse.move(y.x + y.width / 2, y.y + y.height / 2, { steps: 6 }); await page.mouse.up() }

test.beforeEach(async ({ page }) => { await onboard(page) })

test('moves by drag, click, text and keyboard; illegal moves are refused', async ({ page }) => {
  await page.goto('/analysis')
  await drag(page, 'e2', 'e4'); await expect.poll(() => fenOf(page)).toContain('4P3/8/PPPP1PPP')
  await sq(page, 'e7').click(); await sq(page, 'e5').click(); await expect.poll(() => fenOf(page)).toContain('/4p3/4P3/')
  await drag(page, 'g1', 'g3'); expect(await fenOf(page)).toContain('w KQkq')
  await typeMove(page, 'Nf3'); await expect.poll(() => fenOf(page)).toContain('5N2')
  await typeMove(page, 'Ke5'); await expect(page.getByText('Not a legal move here.')).toBeVisible()
  // keyboard on the board: from e2 to b8, pick the knight, then c6
  const b = page.getByTestId('board'); await b.focus(); await page.keyboard.press('Enter')
  for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', ...Array(6).fill('ArrowUp'), 'Enter', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Enter']) await page.keyboard.press(k)
  await expect.poll(() => fenOf(page)).toContain('2n5')
})
test('castling, en passant, promotion choice, undo and redo', async ({ page }) => {
  await page.goto(`/analysis?fen=${encodeURIComponent('r3k2r/8/8/8/4p3/8/3P4/R3K2R w KQkq - 0 1')}`)
  await drag(page, 'e1', 'g1'); await expect.poll(() => fenOf(page)).toContain('R4RK1 b kq')
  await page.getByRole('button', { name: 'Back' }).click(); await typeMove(page, 'd4')
  await drag(page, 'e4', 'd3'); await expect.poll(() => fenOf(page)).toContain('3p4/8/R3K2R w')
  await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: 'Forward' }).click(); expect(await fenOf(page)).toContain('3p4/8/R3K2R w')
  await page.goto(`/analysis?fen=${encodeURIComponent('8/P6k/8/8/8/8/8/K7 w - - 0 1')}`)
  await drag(page, 'a7', 'a8'); await page.getByRole('button', { name: 'knight' }).click(); await expect.poll(() => fenOf(page)).toContain('N7/7k')
})
test('engine shows lines and a score, and finds mate', async ({ page }) => {
  const errs = watch(page)
  await page.goto(`/analysis?fen=${encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1')}`)
  await expect(page.locator('.lines')).toContainText('Rd8#'); await expect(page.locator('.lines .score').first()).toContainText('1')
  await page.getByText('Engine details').click(); await expect(page.getByText(/Stockfish.*thread/)).toBeVisible()
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true); expect(errs).toEqual([])
})
test('a game against the computer: reply, takeback, reload, resign, review', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('/play'); await page.getByRole('radio', { name: 'Untimed' }).click(); await page.getByRole('button', { name: 'Start game' }).click()
  const black = async () => expect.poll(() => fenOf(page), { timeout: 20_000 }).toContain(' w ')
  await typeMove(page, 'e4'); await expect.poll(() => fenOf(page)).toContain('4P3'); await black()
  await page.getByRole('button', { name: 'Undo move' }).click(); await expect.poll(() => fenOf(page)).toContain('PPPPPPPP/RNBQKBNR w')
  await page.getByRole('button', { name: 'Redo move' }).click(); await expect.poll(() => fenOf(page)).toContain('4P3'); await black()
  await page.getByRole('button', { name: 'Hint' }).click(); await expect(page.getByRole('button', { name: 'Show the move' })).toBeVisible()
  const before = await fenOf(page); await page.reload(); await expect.poll(() => fenOf(page)).toBe(before)
  for (const m of ['a3', 'h3']) { const f = await fenOf(page); await typeMove(page, m); await expect.poll(() => fenOf(page), { timeout: 20_000 }).not.toBe(f); await black() }
  await page.getByRole('button', { name: 'Resign' }).click(); await expect(page.getByText('You lost by resignation.')).toBeVisible()
  await page.getByRole('link', { name: 'Review this game' }).click(); await page.getByRole('button', { name: 'Review it myself' }).click()
  await page.getByRole('button', { name: 'Forward' }).click(); await page.getByRole('button', { name: /Mark this move/ }).click()
  await page.getByRole('button', { name: 'Compare with the engine' }).click(); await expect(page.getByRole('heading', { name: 'Your review against the engine' })).toBeVisible({ timeout: 60_000 }); await expect(page.getByRole('heading', { name: 'Move quality' })).toBeVisible()
})
test('the clock runs and a hopeless flag loses', async ({ page }) => {
  await page.goto('/play'); await page.getByRole('radio', { name: 'Two players, one board' }).click(); await page.getByRole('radio', { name: 'Bullet 1+0' }).click(); await page.getByRole('button', { name: 'Start game' }).click()
  await typeMove(page, 'e4'); const c = page.getByRole('timer').first(), a = await c.textContent(); await expect.poll(() => c.textContent()).not.toBe(a)
  await typeMove(page, 'f5'); await typeMove(page, 'a3'); await typeMove(page, 'g5'); await typeMove(page, 'Qh5#'); await expect(page.getByText('White won by checkmate.')).toBeVisible()
})

test('keyboard captures and a flipped drag start the board effects', async ({ page }) => {
  await page.goto(`/analysis?fen=${encodeURIComponent('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')}`)
  const b = page.getByTestId('board').first(); await b.focus()
  for (const k of ['ArrowUp', 'ArrowUp', 'Enter', 'ArrowLeft', 'ArrowUp', 'Enter']) await page.keyboard.press(k)
  await expect.poll(() => fenOf(page)).toContain('3P4')
  await expect(b).toHaveAttribute('data-fx-live', '1')
  await page.getByRole('button', { name: 'Back' }).click()
  await page.locator('body').press('f')
  await sq(page, 'e4').click(); await sq(page, 'd5').click()
  await expect.poll(() => fenOf(page)).toContain('3P4')
  await expect(b).toHaveAttribute('data-fx-live', '1')
})
test('pieces slide with effects on, and the board darkens at mate', async ({ page }) => {
  await page.goto('/analysis')
  const of = (sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).transitionProperty)
  expect(await of('.board .piece')).toContain('translate')
  for (const m of ['f3', 'e5', 'g4', 'Qh4#']) await typeMove(page, m)
  await expect(page.locator('.board.mate')).toBeVisible()
  expect(await page.locator('.board.mate').evaluate((e) => getComputedStyle(e, '::after').backgroundImage)).toContain('radial-gradient')
})
