// Starts the installed debug build on the connected phone or emulator, opens the analysis page and waits for the engine.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const ID = 'io.github.abdallahscout.chessgrandmasterlab', adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 20000, maxBuffer: 1e8 }).trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (what, f, n = 60) => { let last; for (let i = 0; i < n; i++) { try { const v = await f(); if (v) return v } catch (e) { if (e.message !== last?.message) console.log(`${what}, try ${i}: ${e.message}`); last = e } await sleep(2000) } throw new Error(`Timed out: ${what}. ${last?.message ?? ''}`) }
let shot = () => {}
try {
  adb('shell', 'am', 'start', '-W', '-n', `${ID}/.MainActivity`)
  shot = (name) => writeFileSync(name, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8, timeout: 30000 }))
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
  console.log('engine works')
  shot('android-engine.png')
  const uri = await run(`Capacitor.nativePromise('Filesystem', 'writeFile', { path: 'test.json', data: '{}', directory: 'CACHE', encoding: 'utf8' }).then((f) => f.uri)`)
  if (!uri) throw new Error('The backup file could not be written')
  if (!await run(`!!Capacitor.Plugins.Share || Capacitor.isPluginAvailable('Share')`)) throw new Error('The share menu is missing')
  console.log('SMOKE OK', await run(`navigator.userAgent + ' | ' + document.querySelector('.lines li').textContent.slice(0, 40)`)); process.exit(0)
} catch (e) {
  const ask = (f) => { try { return f() } catch (x) { return `(${x.message.split('\n')[0]})` } }
  ask(() => shot('android-failed.png'))
  const log = ask(() => adb('logcat', '-d')).split('\n').filter((l) => /AndroidRuntime|FATAL|F DEBUG|chromium|Capacitor\/|lowmemorykiller|has died|ANR in|crash/i.test(l)).slice(-30).map((l) => l.slice(0, 220))
  const host = ask(() => execFileSync('sh', ['-c', 'uptime; free -m | sed -n 2p; ps -eo pid,stat,pcpu,rss,comm --sort=-pcpu | head -6; ps -eo pid,stat,comm | grep -i qemu; sudo -n dmesg | tail -4'], { encoding: 'utf8' }))
  const parts = [`SMOKE FAILED ${e.message}`, host, `devices: ${ask(() => adb('devices'))}`, `pid: ${ask(() => adb('shell', 'pidof', ID))}`, `exit: ${ask(() => adb('shell', 'dumpsys', 'activity', 'exit-info', ID)).slice(0, 900)}`, ...log]
  console.log(`::error::${parts.join('\n').replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A')}`); process.exit(1)
}
