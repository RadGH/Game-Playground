// Vehicle Kit (K2): Codex paints one model's clay sheet (ref/<id>/base.png, tools/vk_views.py) as a hand-painted
// Tabard-style prop — the same route as avatar-3d/tabard/tools/paint.mjs (free, usage-limited). An alignment gate
// (tools/vk_align.py) asks again when a view drifted more than 4 %.
//   node vehiclekit/tools/paint.mjs <id…> [--again] [--marks]
// Out: ref/<id>/paint.png + ref/<id>/paint.prompt.txt; Codex's log in ref/<id>/job/codex.log (not in git)
// --marks (H7): paint the marks sheet (ref/<id>/marks_base.png: the model with every module mark shown, looks.json
// <id>.marks) → ref/<id>/marks.png + marks.prompt.txt; the bake takes the marks' colours from it
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOOKS = JSON.parse(readFileSync(join(KIT, 'data', 'looks.json'), 'utf8'));
const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python')
  : 'python3');
process.env.PYTHONUTF8 = '1';

const again = process.argv.includes('--again'), MARKS = process.argv.includes('--marks');
const NAME = MARKS ? 'marks' : 'paint', BASE = MARKS ? 'marks_base.png' : 'base.png', TAG = MARKS ? '_marks' : '';
const ids = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!ids.length) { console.error('usage: paint.mjs <id…> [--again]'); process.exit(2); }

function prompt(id) {
  const L = MARKS ? { ...LOOKS[id], look: LOOKS[id].marks + '. The base vehicle: ' + LOOKS[id].look } : LOOKS[id];
  return `Use your image generation tool to EDIT the attached base.png and save the result in the current working directory as painted.png (1536x1024 PNG). Do nothing else (do not write code, do not edit other files).
base.png is a model sheet: the SAME plain clay 3D model of ${L.what} shown FIVE times on a flat grey background — from the LEFT SIDE, the RIGHT SIDE, the FRONT, the BACK, and the TOP (looking straight down). The clay is already coloured by material (body colour, glass, tyres, chrome, wood...).
Task: paint this exact model as a finished game prop texture reference, as if painting directly onto the clay. Keep every part the colour its clay shows (the body stays ${L.colour}).
Subject: ${L.look}
Style: ${LOOKS._style}
Hard rules (the painting is projected back onto the 3D model, so alignment matters more than anything):
- Keep all five figures EXACTLY where they are: same silhouette, same size, same outline, same position on the sheet. Do not move, resize, turn or redraw them; paint on top of them.
- Paint only on the model: nothing may stick out past its outline; add no other objects, no people, no animals, no drivers.
- All five views show the same design consistently (a stripe or a dent seen from the side is in the same place in the top view).
- Windows and glass: dark blue-grey glass with one or two soft painted reflections; do not paint seats, people or interiors behind the glass.
- Even, flat studio lighting from above; keep the plain flat grey background exactly as it is; no floor shadow.
- No text, no letters or numbers (number plates stay blank), no logos, no labels, no watermark.
`;
}

function runCodex(job, text) {
  rmSync(join(job, 'painted.png'), { force: true });
  const r = spawnSync('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-i', 'base.png', '-'], { cwd: job, input: text, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
  const strip = t => (t || '').replace(/[A-Za-z0-9+/=]{200,}/g, '<picture data>');
  writeFileSync(join(job, 'codex.log'), strip(r.stdout).slice(-20000) + '\n--- stderr ---\n' + strip(r.stderr).slice(-20000));
  if (existsSync(join(job, 'painted.png'))) return true;
  // Codex sometimes keeps the picture only in its own folder (the Tabard helm, 2026-11-22): take this session's newest
  const sid = ((r.stderr || '') + (r.stdout || '')).match(/session id: ([0-9a-f-]+)/)?.[1];
  const gdir = sid && join(homedir(), '.codex', 'generated_images', sid);
  if (gdir && existsSync(gdir)) {
    const pics = readdirSync(gdir).filter(f => f.endsWith('.png')).map(f => join(gdir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (pics.length) { copyFileSync(pics[0], join(job, 'painted.png')); return true; }
  }
  return false;
}

let failed = 0;
for (const id of ids) {
  const dir = join(KIT, 'ref', id), job = join(dir, MARKS ? 'job-marks' : 'job'), out = join(dir, NAME + '.png');
  if (existsSync(out) && !again) { console.log(`${id}: already painted (use --again)`); continue; }
  if (!LOOKS[id] || (MARKS && !LOOKS[id].marks)) { console.error(`${id}: no ${MARKS ? 'marks ' : ''}entry in data/looks.json`); failed++; continue; }
  mkdirSync(job, { recursive: true });
  copyFileSync(join(dir, BASE), join(job, 'base.png'));
  const text = prompt(id); writeFileSync(join(dir, NAME + '.prompt.txt'), text);
  let ok = false;
  for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
    const t0 = Date.now();
    if (!runCodex(job, text)) { console.error(`${id}: Codex made no picture (try ${attempt}, see ${job}/codex.log)`); if (/usage limit|rate limit/i.test(readFileSync(join(job, 'codex.log'), 'utf8'))) { console.error('Codex usage limit reached'); process.exit(3); } continue; }
    const a = spawnSync(PY, [join(KIT, 'tools', 'vk_align.py'), id, join(job, 'painted.png'), ...(MARKS ? ['--marks'] : [])], { encoding: 'utf8' });
    process.stdout.write(a.stdout || a.stderr);
    const rep = JSON.parse(readFileSync(join(KIT, 'build', `${id}${TAG}_align.json`), 'utf8'));
    const worst = Math.max(...Object.values(rep).map(v => v.scale_off));
    if (worst <= 0.04) { copyFileSync(join(job, 'painted.png'), out); ok = true; console.log(`${id}: ref/${id}/${NAME}.png (try ${attempt}, ${Math.round((Date.now() - t0) / 1000)} s, worst ${(worst * 100).toFixed(1)}%)`); }
    else { copyFileSync(join(job, 'painted.png'), join(dir, `${NAME}.rejected-${attempt}.png`)); console.error(`${id}: a view is ${(worst * 100).toFixed(1)}% off on try ${attempt} — painting again`); }
  }
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
