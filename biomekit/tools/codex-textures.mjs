// Biome Kit: Codex paints the rock, moss and river-bank surfaces listed in tools/textures.json (ART ONLY — Codex writes no code).
//   node biomekit/tools/codex-textures.mjs [id…] [--again]
// Out: ref/<id>/painted.png (+ prompt.txt, codex.log). Then: node biomekit/tools/build-textures.mjs (seamless + small webp in textures/)
// Codex can run out of usage mid-batch: whatever is painted is kept; run again later for the rest (painted ids are
// skipped unless --again). An id Codex never painted falls back to the canvas-painted picture (build-textures.mjs prints which).
// Copied from housekit/tools/codex-textures.mjs (itself from avatar-3d/spellkit/tools/codex-sheets.mjs) (same call, same "find the picture Codex kept" fallback).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCodex } from '../../tools/lib/run-codex.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = JSON.parse(readFileSync(join(ROOT, 'tools', 'textures.json'), 'utf8'));
const args = process.argv.slice(2);
const again = args.includes('--again');
const want = args.filter(a => !a.startsWith('--'));
const ids = want.length ? want : Object.keys(S.textures);

function promptFor(id, t) {
  const [w, h] = t.picture || [1024, 1024];
  const tiling = t.tile === 'cells' ? 'Each emblem board is its own picture (they do not need to tile).'
    : t.tile === 'band' ? 'It must TILE left-to-right: the left edge continues seamlessly into the right edge (the top and bottom edges are the beam\'s own painted borders).'
      : 'It must TILE SEAMLESSLY in both directions: the left edge continues into the right edge and the top edge into the bottom edge, with no visible seam, no frame and no vignette.';
  return `Use your image generation tool to create ONE new picture and save it in the current working directory as painted.png (${w}x${h} PNG). Do nothing else (do not write code, do not edit other files).
It is a game texture for a fantasy outdoor scenery kit (rocks and river banks): ${id.toUpperCase()}.
Subject: ${t.what}.
${tiling}
Fill the WHOLE picture edge to edge with the material (no background, no border, no drop shadow, no perspective — seen straight on, flat lighting from the top-left).
Style: ${S.style}.
Hard rules: no text, no letters, no numbers, no watermark, no people, no frame.
`;
}

let made = 0; const failed = [];
for (const id of ids) {
  const t = S.textures[id];
  if (!t) { console.error('unknown texture ' + id); continue; }
  if (t.from) continue;                                     // made from another painting by build-atlas.mjs
  const job = join(ROOT, 'ref', id);
  mkdirSync(job, { recursive: true });
  if ((existsSync(join(job, 'painted.png')) || existsSync(join(job, 'painted.webp'))) && !again) { console.log(`${id}: already painted`); continue; }
  const prompt = promptFor(id, t) + (t.extra ? '\n' + t.extra + '\n' : '');
  writeFileSync(join(job, 'prompt.txt'), prompt);
  const t0 = Date.now();
  const ok = runCodex(job, prompt);
  console.log(`${id}: ${ok ? 'painted' : 'NO PICTURE (see ref/' + id + '/codex.log)'} in ${Math.round((Date.now() - t0) / 1000)} s`);
  if (ok) made++; else failed.push(id);
  const log = readFileSync(join(job, 'codex.log'), 'utf8');
  if (!ok && /usage limit|rate limit|quota/i.test(log)) { console.error('Codex usage limit reached — stopping; run again later'); break; }
}
console.log(`done: ${made} painted${failed.length ? ', failed: ' + failed.join(' ') : ''}`);
