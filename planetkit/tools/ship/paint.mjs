// Planet Kit skyship: Codex paints the clay sheet (ref/ship/base.png, ship_views.py) as a hand-painted prop — copied
// from vehiclekit/tools/paint.mjs (free, usage-limited). The alignment gate (ship_align.py) asks again when a view
// drifted more than 4 %.
//   node planetkit/tools/ship/paint.mjs [--again]
// Out: ref/ship/paint.png + ref/ship/paint.prompt.txt; Codex's log in ref/ship/job/codex.log
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = join(HERE, '..', '..');
export const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python')
  : 'python3');
process.env.PYTHONUTF8 = '1';

export const WHAT = 'a small two-seat fantasy skyship (a stout VTOL spacecraft) with stubby wings, a big rear engine bell, four downward lift-thruster pods, a glass cockpit canopy, a hatch on its left side and four landing legs with round feet';
export const LOOK = 'a sturdy, friendly adventurer\'s skyship that can fly to the moon: warm ivory enamel hull plates with clear painted panel seams and chunky rivet rows, deep teal trim on the spine, wing tips, tail fins and the hatch, polished brass bands, collars and porthole rings, dark heat-blued steel engine bells with warm orange heat tint near their mouths and soft glowing pale-blue cores inside, steel landing legs with shiny pistons and dark rubber feet, a blue-grey glass canopy with a painted window frame and one soft reflection, a small white nose lamp, a few scuffs and soot streaks behind the engines';
export const STYLE = 'hand-painted stylized game prop texture, the same painterly look as a classic hand-painted 2000s MMO: every surface painted by hand with soft lighting baked in from above, gentle dark occlusion in creases and under overlaps, bold readable shapes and panel lines, chunky rivets, bolts and seams, crisp painted highlights on metal edges, a little honest wear; no photographic detail, no noise, no fine scratches; like a painted toy or tabletop miniature; NOT pixel art';

function prompt() {
  return `Use your image generation tool to EDIT the attached base.png and save the result in the current working directory as painted.png (1536x1024 PNG). Do nothing else (do not write code, do not edit other files).
base.png is a model sheet: the SAME plain clay 3D model of ${WHAT} shown FIVE times on a flat grey background — from the LEFT SIDE, the RIGHT SIDE, the FRONT, the BACK, and the TOP (looking straight down). The clay is already coloured by material (ivory hull, teal trim, brass, dark engine metal, glass, rubber feet...).
Task: paint this exact model as a finished game prop texture reference, as if painting directly onto the clay. Keep every part the colour its clay shows.
Subject: ${LOOK}
Style: ${STYLE}
Hard rules (the painting is projected back onto the 3D model, so alignment matters more than anything):
- Keep all five figures EXACTLY where they are: same silhouette, same size, same outline, same position on the sheet. Do not move, resize, turn or redraw them; paint on top of them.
- Paint only on the model: nothing may stick out past its outline; no flames, no exhaust, no smoke, no other objects, no people, no pilot.
- All five views show the same design consistently (a seam or a stripe seen from the side is in the same place in the top view).
- Glass: blue-grey glass with one or two soft painted reflections; do not paint seats, people or interiors behind the glass.
- Even, flat studio lighting from above; keep the plain flat grey background exactly as it is; no floor shadow.
- No text, no letters or numbers, no logos, no insignia, no labels, no watermark.
`;
}

function runCodex(job, text) {
  rmSync(join(job, 'painted.png'), { force: true });
  const r = spawnSync('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-i', 'base.png', '-'], { cwd: job, input: text, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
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

export function gate(pic) {
  const a = spawnSync(PY, [join(HERE, 'ship_align.py'), 'ship', pic], { encoding: 'utf8' });
  process.stdout.write(a.stdout || a.stderr);
  const rep = JSON.parse(readFileSync(join(HERE, 'build', 'ship_align.json'), 'utf8'));
  return Math.max(...Object.values(rep).map(v => v.scale_off));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const again = process.argv.includes('--again');
  const dir = join(KIT, 'ref', 'ship'), job = join(dir, 'job'), out = join(dir, 'paint.png');
  if (existsSync(out) && !again) { console.log('ship: already painted (use --again)'); process.exit(0); }
  mkdirSync(job, { recursive: true });
  copyFileSync(join(dir, 'base.png'), join(job, 'base.png'));
  const text = prompt(); writeFileSync(join(dir, 'paint.prompt.txt'), text);
  let ok = false;
  for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
    const t0 = Date.now();
    if (!runCodex(job, text)) {
      console.error(`ship: Codex made no picture (try ${attempt}, see ${job}/codex.log)`);
      if (/usage limit|rate limit/i.test(readFileSync(join(job, 'codex.log'), 'utf8'))) { console.error('Codex usage limit reached'); process.exit(3); }
      continue;
    }
    const worst = gate(join(job, 'painted.png'));
    if (worst <= 0.04) { copyFileSync(join(job, 'painted.png'), out); ok = true; console.log(`ship: ref/ship/paint.png (try ${attempt}, ${Math.round((Date.now() - t0) / 1000)} s, worst ${(worst * 100).toFixed(1)}%)`); }
    else { copyFileSync(join(job, 'painted.png'), join(dir, `paint.rejected-${attempt}.png`)); console.error(`ship: a view is ${(worst * 100).toFixed(1)}% off on try ${attempt}`); }
  }
  process.exit(ok ? 0 : 1);
}
