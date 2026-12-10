// Realm Kit R3 — Codex paints the soil ground pictures at 1024 px (ART ONLY — Codex writes no code).
//   node realmkit/tools/codex-ground.mjs [id…] [--again]
// Out: realmkit/_raw/ground/<id>/painted.png (not committed). Then (Blender's Python: Pillow + numpy):
//   D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe realmkit/tools/ground-textures.py
// → realmkit/textures/ground_<id>.webp (seamless, 1024 px, a height in the alpha channel for the height blend).
// The call and the "find the picture Codex kept" fallback are copied from biomekit/tools/codex-textures.mjs.
// Owner rule (2026-12-05): no other game's art or name as input or reference — the style below is our own words.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = JSON.parse(readFileSync(join(ROOT, 'data', 'ground-textures.json'), 'utf8'));
const args = process.argv.slice(2);
const again = args.includes('--again');
const want = args.filter(a => !a.startsWith('--'));
const ids = want.length ? want : Object.keys(S.textures);

function promptFor(id, t) {
  return `Use your image generation tool to create ONE new picture and save it in the current working directory as painted.png (1024x1024 PNG). Do nothing else (do not write code, do not edit other files).
It is a ground texture for an outdoor fantasy world seen from a walking character's height and from low flight: ${id.toUpperCase()}.
Subject: ${t.what}.
It must TILE SEAMLESSLY in both directions: the left edge continues into the right edge and the top edge into the bottom edge, with no visible seam, no frame and no vignette.
Fill the WHOLE picture edge to edge with the material, seen straight down from above (no perspective, no horizon), flat soft light from the top-left.
Style: ${S.style}.
Hard rules: no text, no letters, no numbers, no watermark, no people, no animals, no frame, no pure black anywhere (the darkest shadows are deep coloured tones).
`;
}

function runCodex(job, prompt) {
  rmSync(join(job, 'painted.png'), { force: true });
  const r = spawnSync('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-'],
    { cwd: job, input: prompt, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
  const strip = t => (t || '').replace(/[A-Za-z0-9+/=]{200,}/g, '<picture data>');
  writeFileSync(join(job, 'codex.log'), strip(r.stdout).slice(-20000) + '\n--- stderr ---\n' + strip(r.stderr).slice(-20000));
  if (existsSync(join(job, 'painted.png'))) return true;
  const sid = ((r.stderr || '') + (r.stdout || '')).match(/session id: ([0-9a-f-]+)/)?.[1];
  const gdir = sid && join(homedir(), '.codex', 'generated_images', sid);
  if (gdir && existsSync(gdir)) {
    const pics = readdirSync(gdir).filter(f => f.endsWith('.png')).map(f => join(gdir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (pics.length) { copyFileSync(pics[0], join(job, 'painted.png')); return true; }
  }
  return false;
}

let made = 0; const failed = [];
for (const id of ids) {
  const t = S.textures[id];
  if (!t) { console.error('unknown texture ' + id); continue; }
  const job = join(ROOT, '_raw', 'ground', id);
  mkdirSync(job, { recursive: true });
  if (existsSync(join(job, 'painted.png')) && !again) { console.log(`${id}: already painted`); continue; }
  const prompt = promptFor(id, t);
  writeFileSync(join(job, 'prompt.txt'), prompt);
  const t0 = Date.now();
  const ok = runCodex(job, prompt);
  console.log(`${id}: ${ok ? 'painted' : 'NO PICTURE (see _raw/ground/' + id + '/codex.log)'} in ${Math.round((Date.now() - t0) / 1000)} s`);
  if (ok) made++; else failed.push(id);
  const log = readFileSync(join(job, 'codex.log'), 'utf8');
  if (!ok && /usage limit|rate limit|quota/i.test(log)) { console.error('Codex usage limit reached — stopping; run again later'); break; }
}
console.log(`done: ${made} painted${failed.length ? ', failed: ' + failed.join(' ') : ''}`);
