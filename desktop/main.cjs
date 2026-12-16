// Desktop window around the built app. The files come from the app itself, so it works without internet from the first start.
const { app, BrowserWindow, Menu, net, protocol, session, shell } = require('electron')
const { existsSync, readFileSync, writeFileSync } = require('node:fs')
const { extname, join, normalize, sep } = require('node:path')
const { pathToFileURL } = require('node:url')

const ROOT = join(__dirname, 'web'), HOME = 'app://lab/', SMOKE = process.argv.includes('--smoke')
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https://explorer.lichess.ovh https://tablebase.lichess.ovh https://lichess.org https://api.chess.com; frame-src 'none'; object-src 'none'; base-uri 'self'"
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }])
if (SMOKE) app.setPath('userData', join(app.getPath('temp'), `gml-smoke-${process.pid}`))

async function serve(request) {
  const path = normalize(decodeURIComponent(new URL(request.url).pathname)), file = join(ROOT, path)
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return new Response('Forbidden', { status: 403 })
  const found = extname(path) ? existsSync(file) : false
  if (extname(path) && !found) return new Response('Not found', { status: 404 })
  const r = await net.fetch(pathToFileURL(found ? file : join(ROOT, 'index.html')).href), headers = new Headers(r.headers)
  // Cross-origin isolation lets the engine use several processor cores.
  headers.set('Cross-Origin-Opener-Policy', 'same-origin'); headers.set('Cross-Origin-Embedder-Policy', 'require-corp'); headers.set('Content-Security-Policy', CSP)
  if (path.endsWith('.wasm')) headers.set('Content-Type', 'application/wasm')
  return new Response(r.body, { status: 200, headers })
}
const stateFile = () => join(app.getPath('userData'), 'window.json')
const size = () => { try { const { width, height, max } = JSON.parse(readFileSync(stateFile(), 'utf8')); return { width: Math.max(380, +width || 1366), height: Math.max(500, +height || 860), max: !!max } } catch { return { width: 1366, height: 860, max: false } } }
const outside = (url) => { if (/^https:\/\//.test(url)) void shell.openExternal(url) }

function open() {
  const s = size()
  const win = new BrowserWindow({ width: s.width, height: s.height, minWidth: 380, minHeight: 500, show: false, backgroundColor: '#120f0a', title: 'Chess Grandmaster Lab', icon: join(__dirname, 'icon.png'), autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } })
  if (s.max) win.maximize()
  win.once('ready-to-show', () => { if (!SMOKE) win.show() })
  win.on('close', () => { try { writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })) } catch { /* the size is only a convenience */ } })
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith(HOME)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#120f0a' } }; outside(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); outside(url) } })
  void win.loadURL(HOME)
  return win
}

/** `--smoke` starts the app, lets the engine think and reports. Used by the automatic builds. */
async function smoke(win) {
  const run = (code) => win.webContents.executeJavaScript(code), wait = async (code, what) => { for (let i = 0; i < 120; i++) { try { if (await run(code)) return } catch { /* page is changing */ } await new Promise((r) => setTimeout(r, 500)) } throw new Error(`Timed out: ${what}`) }
  try {
    await wait(`!!document.querySelector('h1')`, 'first page')
    await win.loadURL(`${HOME}analysis`)
    await wait(`document.querySelectorAll('img.piece').length === 32 && [...document.querySelectorAll('img.piece')].every((i) => i.naturalWidth > 0)`, 'pieces')
    await wait(`document.querySelectorAll('.lines li').length >= 3`, 'engine lines')
    console.log('SMOKE OK', JSON.stringify(await run(`({ isolated: crossOriginIsolated, cores: navigator.hardwareConcurrency, lang: document.documentElement.lang, line: document.querySelector('.lines li').textContent.slice(0, 40) })`)))
    app.exit(0)
  } catch (e) { console.error('SMOKE FAILED', e.message, await run('document.body.innerText.slice(0, 400)').catch(() => '')); app.exit(1) }
}

if (!SMOKE && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus() } })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'editMenu' }, { label: 'View', submenu: [{ role: 'reload' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { role: 'togglefullscreen' }] }]))
    protocol.handle('app', serve)
    session.defaultSession.setPermissionRequestHandler((_, what, done) => done(['notifications', 'clipboard-sanitized-write', 'fullscreen', 'persistent-storage'].includes(what)))
    const win = open()
    if (SMOKE) void smoke(win)
  })
}
