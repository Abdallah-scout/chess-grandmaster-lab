import { expect, test } from '@playwright/test'
import { Chess } from 'chess.js'
import { fenOf, onboard, typeMove, watch } from './helpers'

// White to play and mate in one: Ra8 is checkmate. A one-move game is too short to be stored or reviewed.
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'

test('a short game from a mate-in-one position shows the plain result, with no review', async ({ page }) => {
  const errs = watch(page)
  await onboard(page)
  await page.goto(`/play?fen=${encodeURIComponent(MATE_IN_ONE)}`)
  await page.getByRole('button', { name: 'Start game' }).click()
  await typeMove(page, 'Ra8')
  const result = page.getByRole('heading', { name: 'You won by checkmate.' })
  await expect(result).toBeVisible()
  await expect(page.getByRole('status').filter({ has: result })).toBeVisible()
  await expect(page.getByText('Quick review')).toHaveCount(0)
  await expect(page.getByText('Your accuracy', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New opponent' })).toBeVisible()
  expect(errs).toEqual([])
})

test('a normal game that is resigned gets a quick review, with the numbers filled in', async ({ page }) => {
  test.setTimeout(150_000)
  const errs = watch(page)
  await onboard(page)
  await page.goto('/play')
  await page.getByRole('button', { name: 'Start game' }).click()
  // six half-moves: play the first legal move each time, and wait for the engine to answer
  for (let i = 0; i < 3; i++) {
    const fen = (await fenOf(page)) ?? ''
    const san = new Chess(fen).moves()[0]
    await typeMove(page, san)
    await expect(page.getByLabel('Type a move in algebraic notation')).toBeEnabled({ timeout: 30_000 })
  }
  await page.getByRole('button', { name: 'Resign' }).click()
  await expect(page.getByRole('heading', { name: /You lost by resignation/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Review this game' })).toBeVisible()
  await expect(page.getByText('Your accuracy', { exact: true })).toBeVisible({ timeout: 120_000 })
  await expect(page.getByText(/Opponent: \d+%/)).toBeVisible()
  // the review page still asks for your own opinion first, and then opens the finished review at once
  await page.getByRole('link', { name: 'Review this game' }).click()
  await expect(page.getByRole('heading', { name: 'Your opinion first' })).toBeVisible()
  await page.getByRole('button', { name: 'Go straight to the engine' }).click()
  await expect(page.getByText(/^Last review:/)).toBeVisible({ timeout: 3000 })
  expect(errs).toEqual([])
})
