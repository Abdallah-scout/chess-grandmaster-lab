// Serves dist-web the way GitHub Pages does: in a subfolder, no special headers, 404.html for unknown addresses. For tests only.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const base = process.env.BASE_PATH || '/chess-grandmaster-lab/'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' }
createServer((req, res) => {
  const path = normalize(decodeURIComponent(req.url.split('?')[0])).replaceAll('\\', '/')
  if (!path.startsWith(base)) { res.statusCode = 404; return res.end('outside the project folder') }
  let file = join('dist-web', path.slice(base.length) || 'index.html')
  if (!existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; file = 'dist-web/404.html' }
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  res.end(readFileSync(file))
}).listen(4180, '127.0.0.1')
