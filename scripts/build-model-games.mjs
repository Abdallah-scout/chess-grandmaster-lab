// Builds public/data/model-games.json: real masters games that reach each opening's lines.
// Strictly sequential requests, 1200 ms apart; 429 waits 65 s and retries (max 3).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { OPENINGS } from '../src/data/openings.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/data/model-games.json');
const UA = 'chess-training-app';
const GAP_MS = 1200;
const RETRY_WAIT_MS = 65000;
const MAX_RETRIES = 3;
const PLY_STARTS = [14, 12, 10, 8, 6];
const PICK = 4;
const MIN_PLIES = 30;

let lastStart = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, accept) {
  for (let attempt = 0; ; attempt++) {
    const wait = lastStart + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept } });
    } catch (e) {
      console.warn(`    network error: ${e.message}`);
      return null;
    }
    if (res.status === 429) {
      if (attempt >= MAX_RETRIES) {
        console.warn('    429 after max retries, giving up on this request');
        return null;
      }
      console.warn('    HTTP 429, waiting 65 s before retry');
      await sleep(RETRY_WAIT_MS);
      continue;
    }
    if (!res.ok) {
      console.warn(`    HTTP ${res.status} for ${url}`);
      return null;
    }
    return res;
  }
}

// Plays the first n SAN moves; returns the Chess instance or null if a move is illegal.
function playSans(sans, n) {
  const chess = new Chess();
  try {
    for (const san of sans.slice(0, n)) chess.move(san);
  } catch {
    return null;
  }
  return chess;
}

async function loadGame(cand) {
  const g = cand.game;
  const res = await request(
    `https://explorer.lichess.ovh/masters/pgn/${encodeURIComponent(g.id)}`,
    'application/x-chess-pgn, text/plain',
  );
  if (!res) return null;
  const pgn = await res.text();
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (e) {
    console.warn(`    ${g.id}: PGN does not load (${e.message}), skipped`);
    return null;
  }
  const history = chess.history();
  if (history.length < MIN_PLIES) {
    console.warn(`    ${g.id}: only ${history.length} plies, skipped`);
    return null;
  }
  const headers = chess.getHeaders();
  return {
    id: g.id,
    line: cand.line,
    white: g.white?.name ?? headers.White ?? '',
    black: g.black?.name ?? headers.Black ?? '',
    whiteElo: g.white?.rating ?? null,
    blackElo: g.black?.rating ?? null,
    year: g.year ?? null,
    event: headers.Event ?? '',
    result: headers.Result ?? '',
    moves: history.join(' '),
  };
}

const out = {};

for (const opening of OPENINGS) {
  console.log(`${opening.id} (side ${opening.side})`);
  const cands = new Map(); // game id -> { game, line }

  for (const line of opening.lines) {
    const sans = line.moves.trim().split(/\s+/);
    for (const n of PLY_STARTS) {
      if (n > sans.length) continue;
      const chess = playSans(sans, n);
      if (!chess) continue;
      const fen = chess.fen();
      const res = await request(
        `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&topGames=15&moves=0`,
        'application/json',
      );
      if (!res) continue;
      const data = await res.json();
      const games = data.topGames ?? [];
      console.log(`  ${line.name} @ ${n} plies: ${games.length} games`);
      if (games.length === 0) continue;
      for (const g of games) if (!cands.has(g.id)) cands.set(g.id, { game: g, line: line.name });
      break;
    }
  }

  const sideColor = opening.side === 'w' ? 'white' : 'black';
  const ranked = [...cands.values()]
    .map((c) => {
      const g = c.game;
      const avg = ((g.white?.rating ?? 0) + (g.black?.rating ?? 0)) / 2;
      return {
        ...c,
        avg,
        winSide: g.winner === sideColor ? 1 : 0,
        decisive: g.winner === 'white' || g.winner === 'black' ? 1 : 0,
      };
    })
    .sort((a, b) => b.winSide - a.winSide || b.decisive - a.decisive || b.avg - a.avg);

  const picked = [];
  const usedLines = new Set();
  const tryAdd = async (c, requireNewLine) => {
    if (picked.length >= PICK) return;
    if (requireNewLine && usedLines.has(c.line)) return;
    const rec = await loadGame(c);
    if (rec) {
      picked.push(rec);
      usedLines.add(c.line);
    }
  };
  for (const c of ranked) await tryAdd(c, true);
  for (const c of ranked) await tryAdd(c, false);

  out[opening.id] = picked;
  console.log(`  -> ${picked.length} games`);
  if (picked.length < 2) console.warn(`  WARNING: ${opening.id} has fewer than 2 games`);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${OUT}`);
