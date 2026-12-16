// Serves the built app on this computer only, with the headers the multi-threaded engine needs.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { coachMiddleware } from './coach.mjs'

const root = fileURLToPath(new URL(`../${process.env.DIST || 'dist'}`, import.meta.url)), port = +(process.env.PORT || 4173)
if (!existsSync(join(root, 'index.html'))) { console.error('No build found. Run: npm run build'); process.exit(1) }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' }
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https://explorer.lichess.ovh https://tablebase.lichess.ovh https://lichess.org https://api.chess.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
const api = coachMiddleware()

createServer((req, res) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy', CSP)
  api(req, res, () => {
    let p
    try { p = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])) } catch { res.statusCode = 400; return res.end() }
    let file = join(root, p)
    if (file !== root && !file.startsWith(root + sep)) { res.statusCode = 403; return res.end() }
    if (!existsSync(file) || statSync(file).isDirectory()) { if (extname(p)) { res.statusCode = 404; return res.end('Not found') } file = join(root, 'index.html') }
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
    res.setHeader('Cache-Control', file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache')
    createReadStream(file).pipe(res)
  })
}).on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`Port ${port} is in use. If the app is already running, open http://localhost:${port}`); process.exit(0) }
  throw e
}).listen(port, '127.0.0.1', () => console.log(`Chess Grandmaster Lab: http://localhost:${port}`))
