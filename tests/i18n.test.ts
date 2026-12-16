import { readFileSync } from 'node:fs'
import { afterEach, expect, test } from 'vitest'
import { detect, tr, trText, loadCatalog } from '../src/i18n'

const plain = (s: string) => s.replace(/[\u2066\u2069]/g, '')
afterEach(() => loadCatalog('en', { texts: {} }))

test('picks the language: saved choice, then browser, then English', () => {
  expect(detect('fr', ['ar'])).toBe('fr'); expect(detect(null, ['ar-TN', 'fr'])).toBe('aeb'); expect(detect(null, ['ar-EG'])).toBe('ar')
  expect(detect(null, ['de', 'fr-CA'])).toBe('fr'); expect(detect('xx', ['de'])).toBe('en')
})
test('fills placeholders in any order, with inflected words and spaces around the text', () => {
  loadCatalog('fr', { texts: { 'It captures the {0} on {1}.': 'En {1}, il prend {0:le}.', queen: 'dame' }, forms: { le: { dame: 'la dame' } } })
  expect(tr`It captures the ${tr`queen`} on ${'d5'}.`).toBe('En d5, il prend la dame.')
  expect(tr` Missing text ${1} `).toBe(' Missing text 1 ')
})
test('a sentence that starts with an inflected word gets a capital letter', () => {
  loadCatalog('fr', { texts: { 'The {0} on {1} is pinned.': '{0:le} en {1} est clouée.', queen: 'dame' }, forms: { le: { dame: 'la dame' } } })
  expect(tr`The ${tr`queen`} on ${'d5'} is pinned.`).toBe('La dame en d5 est clouée.')
})
test('translates bundled exercises sentence by sentence', () => {
  loadCatalog('fr', { texts: { '{0} to move.': 'Trait aux {0}.', 'Use the rooks.': 'Active tes tours.', White: 'Blancs', 'The {0} on {1} has {2} safe moves.': '{0} en {1} : {2} cases sûres.', bishop: 'fou' } })
  expect(trText('White to move. Use the rooks.')).toBe('Trait aux Blancs. Active tes tours.')
  expect(trText('The bishop on c8 has 2 safe moves.')).toBe('fou en c8 : 2 cases sûres.')
})
test('keeps moves readable inside Arabic text', () => {
  loadCatalog('ar', { texts: { 'Best was {0}.': 'الأفضل {0}.' } })
  expect(tr`Best was ${'Nf3+'}.`).toBe('الأفضل \u2066Nf3+\u2069.')
})
test('the bundled exercises are fully translated', () => {
  const items = JSON.parse(readFileSync('public/data/strategy.json', 'utf8')) as { prompt: string; why: string; options?: string[] }[]
  for (const l of ['fr', 'ar', 'aeb'] as const) {
    loadCatalog(l, JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')))
    const left = items.flatMap((x) => [x.prompt, x.why, ...(x.options ?? [])]).filter((s) => / (the|is|of|to|and) |The /.test(plain(trText(s))))
    expect(left, l).toEqual([])
  }
})
