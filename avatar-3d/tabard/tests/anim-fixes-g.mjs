// Round G animation fixes (checklist G9): frame strips of each clip the owner flagged, with the gear it is played with,
// running on past the clip's end so the return to idle shows. Dev server 8401 must be up; takes the browser lock.
//   node avatar-3d/tabard/tests/anim-fixes-g.mjs before|after [clip…]   -> shots/anim-fixes-g/<clip>_<tag>.png
//   node avatar-3d/tabard/tests/anim-fixes-g.mjs swingslam [tag]          -> 2h Swing vs Slam, front + side, both bodies
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const [tag = 'after', ...args] = process.argv.slice(2);
const OUT = new URL('../shots/anim-fixes-g/', import.meta.url); mkdirSync(OUT, { recursive: true });
const BASE = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
const SWORD_SHIELD = [...BASE, 'sword_arming', 'shield_heater'], GREAT = [...BASE, 'wpn_gsword_ridgeback'];
const WAND_ORB = [...BASE, 'wpn_wand_hoop', 'wpn_orb_armillary'], WAND = [...BASE, 'wpn_wand_hoop'], WAND_TOME = [...BASE, 'wpn_wand_hoop', 'wpn_tome_codex'];
const WAND_SHIELD = [...BASE, 'wpn_wand_hoop', 'shield_heater'];
const JOBS = {
  slash: { items: SWORD_SHIELD, label: 'Slash, sword + shield' },
  slashBack: { items: SWORD_SHIELD, label: 'Backhand slash, sword + shield' },
  attack: { items: SWORD_SHIELD, label: 'Sword swing (library), sword + shield' },
  overhead2h: { items: GREAT, label: 'Overhead cleave, great sword' },
  smash2h: { items: GREAT, label: 'Crushing blow, great sword' },
  twohand: { items: GREAT, label: 'Two-handed swing, great sword' },
  slam: { items: GREAT, label: 'Slam, great sword' },
  sweep: { items: GREAT, label: 'Sweep, great sword' },
  spinSweep: { items: GREAT, label: 'Spinning sweep, great sword' },
  whirl: { items: GREAT, label: 'Whirl, great sword' },
  orbChannel: { items: WAND_ORB, label: 'Orb channel, wand + orb' },
  orbCast: { items: WAND_ORB, label: 'Orb cast, wand + orb' },
  castBook: { items: WAND_TOME, label: 'Read a spell, wand + tome' },
  wandCast: { items: WAND_SHIELD, label: 'Wand cast, wand + shield' },
  castPoint: { items: WAND_SHIELD, label: 'Wand flick, wand + shield' },
  cast: { items: WAND_SHIELD, label: 'Cast (library), wand + shield' },
  channel: { items: WAND_SHIELD, label: 'Channel (library), wand + shield' },
};
const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', e => { console.log('pageerror', e.message); failed = true; });
  page.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await page.goto('http://localhost:8401/avatar-3d/tabard/tools/anim-sheet.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  const save = (file, url) => { writeFileSync(new URL(file, OUT), Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', file); };
  if (tag === 'gait') {
    // G15: the run and the walk from behind at Oathwild's camera (4.6 m back, 10° down, looking at the shoulders), both
    // bodies, one loop each, plain clothes -> shots/anim-fixes-g/gait_<clip>_<tag>.png
    const t2 = args[0] || 'after';
    for (const clip of ['run', 'walk'])
      save(`gait_${clip}_${t2}.png`, await page.evaluate(async ([clip, items, t2]) => {
        const a = await window.H.make('male', clip, items); a.t._mixer.stopAllAction(); a.t.play(clip, 0); const D = a.t.duration();
        const n = 8, times = Array.from({ length: n }, (_, i) => +(D * i / n).toFixed(3));
        return window.H.strip({ clip, n, times, items, views: ['back', 'back34'], cell: [170, 240], camera: { target: [0, 1.3, 0], dist: 4.6 }, title: `${clip === 'run' ? 'Run (new)' : 'Walk (library)'} — ${t2}, from behind at the game camera, one loop (${D.toFixed(2)} s)` });
      }, [clip, BASE, t2]));
  } else if (tag === 'zoom') {
    // a close look at one stretch of a clip: zoom <clip> <from> <to> [views] -> build/_zoom_<clip>.png
    const [clip, from, to, views = 'front,side'] = args;
    const url = await page.evaluate(async ([clip, items, from, to, views]) => {
      const n = 12, times = Array.from({ length: n }, (_, i) => +(from + (to - from) * i / (n - 1)).toFixed(3));
      return window.H.strip({ clip, n, times, items, bodies: ['male'], views, title: clip + ' ' + from + '-' + to });
    }, [clip, JOBS[clip].items, +from, +to, views.split(',')]);
    writeFileSync(new URL('../build/_zoom_' + clip + '.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64')); console.log('zoom', clip);
  } else if (tag === 'swingslam') {
    const t2 = args[0] || 'after';
    for (const clip of ['twohand', 'slam'])
      save(`swing_vs_slam_${clip}_${t2}.png`, await page.evaluate(async ([clip, items, t2]) => {
        const a = await window.H.make('male', clip, items); a.t._mixer.stopAllAction(); a.t.play(clip, 0); const D = a.t.duration();
        const n = 10, times = Array.from({ length: n }, (_, i) => +(D * i / (n - 1)).toFixed(2));
        return window.H.strip({ clip, n, times, items, views: ['front', 'side'], title: `${clip === 'slam' ? 'Slam (straight down)' : 'Two-handed swing (left shoulder down to the right leg)'} — ${t2}, front + side` });
      }, [clip, GREAT, t2]));
  } else {
    for (const clip of args.length ? args : Object.keys(JOBS)) {
      const j = JOBS[clip];
      save(`${clip}_${tag}.png`, await page.evaluate(async ([clip, items, label, tag]) => {
        const a = await window.H.make('male', clip, items); a.t._mixer.stopAllAction(); a.t.play(clip, 0); const D = a.t.duration();
        const once = a.t._extra.clipFor(clip)?.userData.once ?? true;
        const end = once ? D + 1.2 : D, n = 12;
        const times = Array.from({ length: n }, (_, i) => +(end * i / (n - 1)).toFixed(2));
        return window.H.strip({ clip, n, times, items, bodies: ['male'], views: ['front34', 'side'], title: `${label} — ${tag} (${D.toFixed(2)} s${once ? ', then 1.2 s after the end' : ''})` });
      }, [clip, j.items, j.label, tag]));
    }
  }
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
