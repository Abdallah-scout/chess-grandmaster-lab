import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { fenOf, onboard, typeMove } from './helpers'

type Raw = [string, string, string, number, string, string]
const puzzles = JSON.parse(readFileSync('public/data/puzzles.json', 'utf8')) as Raw[]
const uci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
const key = (f: string) => f.split(' ').slice(0, 4).join(' ')
/** Finds which puzzle is on the board by its position after the opponent's first move. */
const byStart = new Map(puzzles.map((p) => { const c = new Chess(p[1]); c.move(uci(p[2].split(' ')[0])); return [key(c.fen()), p] }))
async function current(page: Page) { let p: Raw | undefined; await expect.poll(async () => { p = byStart.get(key((await fenOf(page)) ?? '')); return !!p }).toBe(true); return p! }
async function solve(page: Page, p: Raw) {
  const ms = p[2].split(' '), c = new Chess(p[1]); c.move(uci(ms[0]))
  for (let i = 1; i < ms.length; i += 2) { await typeMove(page, c.move(uci(ms[i])).san); if (ms[i + 1]) { c.move(uci(ms[i + 1])); await expect.poll(async () => key((await fenOf(page))!)).toBe(key(c.fen())) } }
}
test.beforeEach(async ({ page }) => { await onboard(page) })

test('puzzle: solving raises the rating, a miss lowers it and joins the reviews', async ({ page }) => {
  await page.goto('/tactics'); await solve(page, await current(page)); await expect(page.getByText('Solved', { exact: true })).toBeVisible(); await expect(page.getByText(/^\+\d+ rating/)).toBeVisible()
  await page.getByRole('button', { name: 'Next puzzle' }).click(); const p = await current(page), c = new Chess(p[1]); c.move(uci(p[2].split(' ')[0])); const good = p[2].split(' ')[1], bad = c.moves({ verbose: true }).find((m) => m.lan !== good && !m.san.includes('#'))!
  await typeMove(page, bad.san); await expect(page.getByText('Not the move')).toBeVisible(); await page.getByRole('button', { name: 'Show the solution' }).click(); await expect(page.getByText('Solution', { exact: true })).toBeVisible(); await expect(page.getByText(/^−\d+ rating/)).toBeVisible()
  await page.goto('/review'); await expect(page.getByText(/1 scheduled|is due/).first()).toBeVisible(); await page.goto('/'); await expect(page.getByText('2 puzzles, give or take')).toBeVisible()
})
test('calculation lab grades the full line', async ({ page }) => {
  await page.goto('/calculation'); const p = await current(page), ms = p[2].split(' '), c = new Chess(p[1]); c.move(uci(ms[0]))
  const sans = ms.slice(1).map((u) => c.move(uci(u)).san)
  await typeMove(page, sans[0]); await page.getByRole('button', { name: 'Continue to the line' }).click()
  for (const s of sans) await typeMove(page, s)
  await page.getByRole('button', { name: 'My line is complete' }).click(); await page.getByRole('radio', { name: p[1].includes(' b ') ? 'White is better' : 'Black is better' }).click()
  await expect(page.getByText(`You saw ${sans.length} of ${sans.length} plies correctly.`)).toBeVisible({ timeout: 25_000 }); await expect(page.getByRole('heading', { name: 'The resulting position' })).toBeVisible()
})
test('coach: every question can be answered, and the explanation has four levels', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/coach'); await page.getByRole('button', { name: 'No serious threat' }).click({ timeout: 30_000 }); await page.getByRole('button', { name: 'Next question' }).click({ timeout: 30_000 })
  for (const s of ['cxd5', 'b3', 'dxc5']) await typeMove(page, s === 'dxc5' ? 'a3' : s)
  await page.getByRole('button', { name: 'Check candidates' }).click(); await page.getByRole('button', { name: 'Next question' }).click({ timeout: 30_000 })
  await page.getByRole('button', { name: 'cxd5' }).click(); await page.getByRole('button', { name: 'Next question' }).click()
  await page.locator('[data-square="f6"]').click(); await page.locator('[data-square="d5"]').click(); await page.getByRole('button', { name: 'Next question' }).click({ timeout: 30_000 })
  await page.getByRole('radio', { name: 'About equal' }).click(); await page.getByRole('button', { name: 'See the full answer' }).click({ timeout: 30_000 }); await expect(page.getByRole('heading', { name: 'What the engine would consider' })).toBeVisible()
  await page.getByRole('button', { name: 'Full explanation' }).click(); const n: number[] = []
  for (const l of ['Simple', 'Intermediate', 'Advanced', 'Deep']) { await page.getByRole('radio', { name: l }).click(); n.push((await page.locator('.coach-sec').allTextContents()).join('').length) }
  expect(n[0]).toBeLessThan(n[3])
})
test('opening line: learn, recall from memory and schedule', async ({ page }) => {
  await page.goto('/openings?id=italian'); await page.getByRole('button', { name: 'Add to repertoire' }).first().click(); await expect(page.getByRole('button', { name: 'In repertoire' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Test me' }).first().click(); await typeMove(page, 'd4'); await expect(page.getByText('That is not your line.')).toBeVisible(); await typeMove(page, 'e4'); await expect.poll(() => fenOf(page)).toContain('4p3/4P3')
  await typeMove(page, 'Nf3'); await page.goto('/openings?tab=rep'); await expect(page.getByText('Italian Game: Giuoco Pianissimo')).toBeVisible(); await page.goto('/review'); await expect(page.getByText('1 position is due')).toBeVisible()
})
test('positional exercise and plan exercise', async ({ page }) => {
  await page.goto('/strategy?topic=king-safety'); await page.getByRole('button', { name: /Train on/ }).click(); await page.getByRole('radio', { name: 'White' }).click(); await expect(page.locator('.feedback')).toBeVisible(); await page.getByRole('button', { name: 'Next position' }).click()
  await page.goto('/strategy?topic=restriction'); await page.getByRole('button', { name: 'Explain the plan' }).click(); await page.getByLabel('Your plan for the next five to ten moves').fill('Double rooks on the open file and trade the bad bishop', { timeout: 40_000 }); await page.getByRole('button', { name: 'Compare with the coach' }).click(); await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: 'Save result' }).click(); await expect(page.getByRole('button', { name: 'Next position' })).toBeVisible(); await page.goto('/notes'); await expect(page.getByText('Plan exercise: Restricting counterplay')).toBeVisible()
})
test('endgame: a move that throws away the win is reported', async ({ page, context }) => {
  await context.route('https://tablebase.lichess.ovh/**', (r) => r.abort())
  await page.goto('/endgames?topic=mates&pos=mate-q'); await typeMove(page, 'Qd4+'); await expect(page.getByText('Qd4+ lets the win slip.')).toBeVisible({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Take back' }).click(); await typeMove(page, 'Qg4'); await expect.poll(() => fenOf(page), { timeout: 20_000 }).toMatch(/6Q1.* w /)
  await page.getByRole('button', { name: 'Stop here' }).click(); await expect(page.getByText('Method.')).toBeVisible()
})
test('assessment runs through and stores a result', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/assessment'); await page.getByRole('button', { name: 'Start the assessment' }).click(); await expect(page.getByText('Task 1 of 16')).toBeVisible()
  for (let i = 1; i <= 16; i++) {
    await expect(page.getByText(`Task ${i} of 16`)).toBeVisible()
    if (i <= 8) {
      const p = await current(page); if (i <= 6) await solve(page, p); else { const c = new Chess(p[1]), ms = p[2].split(' '); c.move(uci(ms[0])); for (const u of ms.slice(1)) await typeMove(page, c.move(uci(u)).san); await page.getByRole('button', { name: 'Check my line' }).click() }
    } else if (i <= 12) { if (await page.getByRole('button', { name: 'Check', exact: true }).count()) { await page.locator('[data-square="d5"]').click(); await page.getByRole('button', { name: 'Check', exact: true }).click() } else if (await page.getByLabel('Type a move in algebraic notation').count()) await typeMove(page, new Chess((await fenOf(page))!).moves()[0]); else await page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio').first().click() } else await page.locator('.panel .btn').first().click()
    await page.getByRole('button', { name: i === 16 ? 'See my plan' : 'Next task' }).click({ timeout: 30_000 })
  }
  await expect(page.getByRole('heading', { name: 'Today’s plan' })).toBeVisible(); await page.goto('/assessment'); await expect(page.getByRole('heading', { name: /Last result/ })).toBeVisible(); await expect(page.locator('.meter')).toHaveCount(4)
})
test('program: start, see phases, plan follows', async ({ page }) => {
  await page.goto('/program'); await page.getByRole('radio', { name: /30-day/ }).click(); await page.getByRole('radio', { name: '2 hours' }).click(); await page.getByRole('button', { name: 'Start program' }).click(); await expect(page.getByText('Day 1 of 30, week 1.')).toBeVisible(); await page.goto('/'); await expect(page.getByText(/120 minutes, 0 of/)).toBeVisible()
})
