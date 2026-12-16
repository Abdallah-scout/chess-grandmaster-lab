import { spawn } from 'node:child_process'
import { Engine, type Transport } from '../src/engine/engine'

export function nodeTransport(): Transport {
  const p = spawn(process.execPath, ['public/engine/stockfish-19-lite-single.js'])
  let buf = ''
  return {
    post: (c) => { p.stdin.write(c + '\n') },
    onLine: (cb) => { p.stdout.on('data', (d) => { buf += d; const ls = buf.split('\n'); buf = ls.pop()!; ls.forEach((l) => cb(l.trim())) }) },
    onError: (cb) => { p.on('error', cb); p.on('exit', (c) => { if (c) cb(new Error('engine exited ' + c)) }) },
    terminate: () => { p.kill() },
  }
}
export const nodeEngine = () => new Engine(nodeTransport)
