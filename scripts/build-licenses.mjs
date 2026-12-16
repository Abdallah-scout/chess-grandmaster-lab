// Collects the license texts of everything that ships in dist/ into one file.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages, out = ['Licenses of the software and artwork in Chess Grandmaster Lab.', 'Stockfish: GPL-3.0, see /engine/COPYING.txt. Source: https://github.com/nmrugg/stockfish.js and https://github.com/official-stockfish/Stockfish (sf_19).']
const missing = []
for (const [p, v] of Object.entries(lock)) {
  if (!p || v.dev || v.optional || !existsSync(p)) continue
  const f = readdirSync(p).find((x) => /^(licen[sc]e|copying)/i.test(x)), name = p.replace(/^.*node_modules\//, '')
  if (!f) missing.push(`${name} ${v.version} (${v.license})`)
  out.push(`==== ${name} ${v.version}, ${v.license} ====\n${f ? readFileSync(`${p}/${f}`, 'utf8').trim() : 'The package names this license but contains no license file.'}`)
}
const mit = 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
out.push(`==== Chess pieces Fantasy, Celtic, Spatial, MIT ====\nCopyright (c) Maurizio Monge\n\n${mit}`, '==== Chess pieces Chessnut, Apache-2.0 ====\nCopyright Alexis Luengas. Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0\nThe full text of this license is included above with Dexie.')
writeFileSync('public/licenses.txt', out.join('\n\n') + '\n')
console.log(`${out.length} entries. Without a license file: ${missing.join(', ') || 'none'}`)
