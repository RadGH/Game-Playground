#!/usr/bin/env node
// Draw every Fauna Kit animal's reference picture with Codex (free), a few at a time (one Codex job per folder).
//   node faunakit/tools/draw-set.mjs [id …]      (default: every refs.json item with set: "fauna" that has no picture yet)
import { readFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
const FAL = new URL('../../avatar-3d/fal/', import.meta.url);
const refs = JSON.parse(readFileSync(new URL('data/refs.json', FAL), 'utf8'));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : refs.items.filter(i => i.set === 'fauna' && !existsSync(new URL(`ref/${i.id}.png`, FAL))).map(i => i.id);
const run = id => new Promise(res => { const p = spawn(process.execPath, [new URL('tools/refdraw.mjs', FAL).pathname.replace(/^\/([A-Z]:)/, '$1'), id], { stdio: ['ignore', 'pipe', 'pipe'] }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', c => { console.log(id, c === 0 ? 'ok' : 'FAILED', o.trim().split('\n').pop()); res(); }); });
const queue = [...ids];
await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await run(queue.shift()); }));
