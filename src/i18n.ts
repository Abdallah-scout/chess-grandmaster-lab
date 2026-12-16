/**
 * Translations. English is the source language and the key: tr`Depth ${n}, still searching` looks up "Depth {0}, still searching".
 * A text without a translation stays English, so a missing entry never breaks a page.
 * Catalogs are loaded before the app starts; changing the language reloads the page.
 */
export const LANGS = { en: 'English', fr: 'Français', ar: 'العربية', aeb: 'تونسي' } as const
export type Lang = keyof typeof LANGS
/** `texts`: English to translation. `forms`: inflected words, used as {0:le} in a translation (see docs/TRANSLATING.md). */
export interface Catalog { texts: Record<string, string>; forms?: Record<string, Record<string, string>> }

const KEY = 'gml-lang', LOCALES: Record<Lang, string> = { en: 'en', fr: 'fr', ar: 'ar-TN-u-nu-latn', aeb: 'ar-TN-u-nu-latn' }
let lang: Lang = 'en', cat: Catalog = { texts: {} }, patterns: { re: RegExp; key: string }[] | null = null

export const getLang = () => lang
export const locale = () => LOCALES[lang]
export const isRtl = (l: Lang = lang) => l === 'ar' || l === 'aeb'

export function detect(saved: string | null, prefs: readonly string[]): Lang {
  if (saved && saved in LANGS) return saved as Lang
  for (const p of prefs) {
    const l = p.toLowerCase()
    if (l === 'ar-tn' || l.startsWith('aeb')) return 'aeb'
    const base = l.split('-')[0]
    if (base in LANGS) return base as Lang
  }
  return 'en'
}
export function loadCatalog(l: Lang, c: Catalog) { lang = l; cat = c; patterns = null }
export async function loadLanguage() {
  let saved: string | null = null
  try { saved = localStorage.getItem(KEY) } catch { /* storage blocked: follow the browser */ }
  const l = detect(saved, navigator.languages ?? [navigator.language])
  try {
    if (l !== 'en') {
      const c = l === 'fr' ? await import('./locales/fr.json') : l === 'ar' ? await import('./locales/ar.json') : await import('./locales/aeb.json')
      loadCatalog(l, c.default as Catalog)
      if (isRtl(l)) await import('./arabic')
    }
  } catch { loadCatalog('en', { texts: {} }) }
  document.documentElement.lang = lang === 'aeb' ? 'ar-TN' : lang // screen readers know ar-TN, not aeb
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr'
}
export function setLanguage(l: Lang) { localStorage.setItem(KEY, l); location.reload() }

/** Moves, squares and scores inside right-to-left text would otherwise lose their order ("+Nf3"). */
const LATIN = /[+\-−#]?[A-Za-z0-9][A-Za-z0-9+#=/.:×x'’\-–]*(?: (?:\.\.\.)?[A-Za-z0-9+\-#][A-Za-z0-9+#=/.:×x'’\-–]*)*[+#%]?/g
export const isolate = (s: string) => (isRtl() && !s.includes('\u2066') ? s.replace(LATIN, (m) => (/[A-Za-z+#\-−/]/.test(m) ? `\u2066${m}\u2069` : m)) : s)

const form = (name: string, v: string) => cat.forms?.[name]?.[v] ?? v
function fill(key: string, args: unknown[]): string {
  const bare = key.trim(), hit = cat.texts[bare]
  const text = hit === undefined ? bare : hit
  let out = isolate(text).replace(/\{(\d+)(?::([\p{L}\w]+))?\}/gu, (_, i: string, f?: string) => { const a = args[+i], v = a === null || a === undefined || a === false || a === true ? '' : String(a); return f ? form(f, v) : isolate(v) })
  // A translated sentence may begin with an inflected word that the English one has in the middle ("la dame en d5...").
  if (/^\{\d+:/.test(text) && /^([A-Z]|\{)/.test(bare) && !/^the /.test(bare) && bare.endsWith('.')) out = out.charAt(0).toLocaleUpperCase() + out.slice(1)
  if (bare === key) return out
  return key.slice(0, key.length - key.trimStart().length) + out + key.slice(key.trimEnd().length)
}
/** Translates a template. Elements inside it (links, bold text) are kept, and the result is then a list React can show. */
export function tr(parts: TemplateStringsArray, ...args: unknown[]): string {
  const key = parts.reduce((s, p, i) => s + (i ? `{${i - 1}}` : '') + p, '')
  if (!args.some((a) => a !== null && typeof a === 'object')) return fill(key, args)
  const text = cat.texts[key.trim()] ?? key
  return text.split(/(\{\d+(?::[\p{L}\w]+)?\})/u).map((p) => { const m = p.match(/^\{(\d+)(?::([\p{L}\w]+))?\}$/u); if (!m) return isolate(p); const a = args[+m[1]]; return typeof a === 'string' && m[2] ? form(m[2], a) : a }) as unknown as string
}

/** Translates finished English text, such as the bundled exercises: whole text first, then sentence by sentence, also against templates. */
export function trText(s: string): string {
  if (lang === 'en' || !s) return s
  return whole(s) ?? s.split(/(?<=[.!?]) +/).map((x) => whole(x) ?? isolate(x)).join(' ')
}
function whole(s: string): string | null {
  if (cat.texts[s] !== undefined) return isolate(cat.texts[s])
  patterns ??= Object.keys(cat.texts).filter((k) => /\{\d+\}/.test(k) && k.replace(/\{\d+\}|[^A-Za-z]/g, '').length >= 6).sort((a, b) => b.length - a.length)
    .map((key) => ({ key, re: new RegExp(`^${key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d+\}/g, '([^.!?]{0,40}?)')}$`) }))
  for (const p of patterns) { const m = s.match(p.re); if (m) return fill(p.key, m.slice(1).map((a) => (a && cat.texts[a]) || a)) }
  return null
}
