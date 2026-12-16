// Makes the owner's Android signing key in a folder outside the repository. Run once: npm run android:key
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
const dir = process.argv[2] ?? join(homedir(), 'chess-android-key'), file = (n) => join(dir, n)
if (existsSync(file('release.p12'))) { console.error(`There is already a key in ${dir}. Nothing was changed.`); process.exit(1) }
const openssl = ['openssl', 'C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe'].find((c) => { try { execFileSync(c, ['version'], { stdio: 'ignore' }); return true } catch { return false } })
if (!openssl) { console.error('openssl was not found. It comes with Git for Windows.'); process.exit(1) }
mkdirSync(dir, { recursive: true })
const KEY_PASSWORD = randomBytes(24).toString('hex'), run = (...a) => execFileSync(openssl, a, { env: { ...process.env, KEY_PASSWORD, MSYS_NO_PATHCONV: '1' }, stdio: ['ignore', 'ignore', 'pipe'] })
run('req', '-x509', '-newkey', 'rsa:4096', '-sha256', '-days', '10950', '-nodes', '-subj', '/CN=Chess Grandmaster Lab', '-keyout', file('key.pem'), '-out', file('cert.pem'))
run('pkcs12', '-export', '-name', 'release', '-inkey', file('key.pem'), '-in', file('cert.pem'), '-out', file('release.p12'), '-passout', 'env:KEY_PASSWORD')
rmSync(file('key.pem')); rmSync(file('cert.pem'))
writeFileSync(file('ANDROID_KEY_PASSWORD.txt'), KEY_PASSWORD); writeFileSync(file('ANDROID_KEY_BASE64.txt'), readFileSync(file('release.p12')).toString('base64'))
console.log(`Done. The key is in ${dir}. Keep a copy of this folder in a safe place and show it to nobody.
Now open https://github.com/Abdallah-scout/chess-grandmaster-lab/settings/secrets/actions and add two secrets.
Each file in the folder has the name of the secret; its content is the value:
  ANDROID_KEY_BASE64
  ANDROID_KEY_PASSWORD`)
