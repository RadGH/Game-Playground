#!/usr/bin/env node
// Icon Kit — paint library pictures with Codex's image tool (free, usage-limited) instead of FLUX on fal.ai (paid): the
// same prompt (data/ability-prompts.json style + subject + family colours, docs/icon-style.md), the same raw file
// (_raw/abilities/<id>.png + .json), then tools/finish-abilities.py makes the 256 px WebP and runs the edge check, as for
// the FLUX pictures. Added 2026-12-17 for Crownmarch R5's research and strength icons.
//   node iconkit/tools/paint-abilities-codex.mjs <id…> [--again] [--jobs 2]
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { promptFor } from './paint-abilities.mjs';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = JSON.parse(readFileSync(join(KIT, 'data', 'ability-prompts.json'), 'utf8'));
const RAW = join(KIT, '_raw', 'abilities'); mkdirSync(RAW, { recursive: true });
const args = process.argv.slice(2), ids = args.filter(a => !a.startsWith('--') && !/^\d+$/.test(a)), again = args.includes('--again');
const jobs = +(args[args.indexOf('--jobs') + 1] || 2) || 2;

function runCodex(cwd, prompt) {
  return new Promise(res => {
    const p = spawn('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-'], { cwd, shell: process.platform === 'win32' });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
    const stop = setTimeout(() => p.kill(), 15 * 60e3);   // a stuck painter; cleared when it ends (else the tool waits it out)
    p.on('close', code => { clearTimeout(stop); res({ code, out, err }); });
    p.stdin.end(prompt);
  });
}
/** The newest picture Codex's image tool made since t0 (its generated_images folder), if it did not save one itself. */
function newest(t0) {
  const root = join(homedir(), '.codex', 'generated_images'); if (!existsSync(root)) return null;
  let best = null;
  for (const d of readdirSync(root)) { const dd = join(root, d); if (!statSync(dd).isDirectory()) continue; for (const f of readdirSync(dd)) { const ff = join(dd, f), m = statSync(ff).mtimeMs; if (m > t0 && (!best || m > best.m)) best = { f: ff, m }; } }
  return best?.f || null;
}

async function paint(id) {
  const out = join(RAW, id + '.png');
  if (existsSync(out) && !again) { console.log(`${id}: have it`); return true; }
  const job = join(RAW, '_job-' + id); mkdirSync(job, { recursive: true }); rmSync(join(job, 'painted.png'), { force: true });
  const prompt = `Use your image generation tool to CREATE a new square picture (1024x1024) and save it in the current working directory as painted.png. Do nothing else (no code, no other files).
${promptFor(id)}
Do not draw any of these: ${P.negative}.`;
  for (let tries = 1; tries <= 2; tries++) {
    const t0 = Date.now();
    const r = await runCodex(job, prompt);
    writeFileSync(join(job, 'codex.log'), (r.out || '').slice(-8000) + '\n--- stderr ---\n' + (r.err || '').slice(-8000));
    const got = existsSync(join(job, 'painted.png')) ? join(job, 'painted.png') : newest(t0);
    if (got) {
      copyFileSync(got, out);
      writeFileSync(join(RAW, id + '.json'), JSON.stringify({ id, model: 'codex/image_gen', seed: null, price: 0, prompt: promptFor(id), at: new Date().toISOString() }, null, 1));
      console.log(`${id}: painted (try ${tries}, ${Math.round((Date.now() - t0) / 1000)} s)`); return true;
    }
    console.log(`${id}: no picture (try ${tries}) — see ${join(job, 'codex.log')}`);
  }
  return false;
}

const queue = [...ids]; let ok = 0;
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) { if (await paint(queue.shift())) ok++; } }));
console.log(`${ok} of ${ids.length} painted`);
process.exitCode = ok === ids.length ? 0 : 1;
