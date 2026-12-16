// Starts the installed debug build on the connected phone or emulator, opens the analysis page and waits for the engine.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const ID = 'io.github.abdallahscout.chessgrandmasterlab', adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (what, f, n = 90) => { let last; for (let i = 0; i < n; i++) { try { const v = await f(); if (v) return v } catch (e) { last = e } await sleep(2000) } throw new Error(`Timed out: ${what}. ${last?.message ?? ''}`) }
let shot = () => {}
try {
  adb('shell', 'am', 'start', '-W', '-n', `${ID}/.MainActivity`)
  shot = (name) => writeFileSync(name, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }))
  const pid = await until('the app process', () => adb('shell', 'pidof', ID))
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
  // A new connection for every question, so a reload of the page or a lost connection cannot block the test.
  const run = async (expression) => {
    const page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'))
    if (!page) throw new Error('No page yet')
    const ws = new WebSocket(page.webSocketDebuggerUrl)
    try {
      const r = await new Promise((ok, bad) => {
        setTimeout(() => bad(new Error('No answer from the page')), 15000); ws.onerror = () => bad(new Error('No connection to the page')); ws.onclose = () => bad(new Error('The page closed the connection'))
        ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) ok(d) }
      })
      if (r.error || r.result?.exceptionDetails) throw new Error(r.error?.message ?? r.result.exceptionDetails.exception?.description ?? 'page error')
      return r.result?.result?.value
    } finally { ws.close() }
  }
  await until('the first page', () => run(`!!document.querySelector('h1')`))
  await sleep(1500); shot('android-start.png')
  await run(`location.href = '/analysis'`)
  await until('the pieces', () => run(`location.pathname === '/analysis' && document.querySelectorAll('img.piece').length === 32 && [...document.querySelectorAll('img.piece')].every((i) => i.naturalWidth > 0)`))
  await until('the engine', () => run(`document.querySelectorAll('.lines li').length >= 3`))
  shot('android-engine.png')
  const uri = await run(`Capacitor.nativePromise('Filesystem', 'writeFile', { path: 'test.json', data: '{}', directory: 'CACHE', encoding: 'utf8' }).then((f) => f.uri)`)
  if (!uri) throw new Error('The backup file could not be written')
  if (!await run(`!!Capacitor.Plugins.Share || Capacitor.isPluginAvailable('Share')`)) throw new Error('The share menu is missing')
  console.log('SMOKE OK', await run(`navigator.userAgent + ' | ' + document.querySelector('.lines li').textContent.slice(0, 40)`)); process.exit(0)
} catch (e) {
  let log = ''
  try { shot('android-failed.png'); log = adb('logcat', '-d', '-t', '3000').split('\n').filter((l) => /AndroidRuntime|FATAL|chromium|Capacitor|lowmemory|WebView|has died|ANR in/i.test(l)).slice(-25).join('%0A') } catch { /* no phone */ }
  console.log(`::error::SMOKE FAILED ${e.message}%0A${log}`); process.exit(1)
}
