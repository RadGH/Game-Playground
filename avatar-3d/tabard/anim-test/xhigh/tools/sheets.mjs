// Picture sheets: frames across each clip, front + side, both bodies, holding the matching weapon.
//   node avatar-3d/tabard/anim-test/xhigh/tools/sheets.mjs [twohand,dual,bow,run,compare,dualpair] [port]
// Writes avatar-3d/tabard/anim-test/xhigh/<name>.png. One browser, closed at the end (the machine-wide heavy lock is
// taken by Playwright itself — tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [which = 'twohand,dual,bow,run,compare', port = '8401'] = process.argv.slice(2);
const OUT = new URL('../', import.meta.url);
const both = (clip, views = ['front', 'side'], extra = {}) => ['male', 'female'].flatMap(body => views.map(view => ({ body, clip, view, ...extra })));
const NAME = { male: 'Man', female: 'Woman' };
/** Close-ups that follow the hands: 3/4 front and side, both bodies. */
const closeups = (clip, follow = ['hand_r', 'hand_l'], zoom = 0.55) => ['male', 'female'].flatMap(body => [
  { body, clip, view: 'three', follow, zoom, label: `${NAME[body]} · hands\n3/4` },
  { body, clip, view: 'side', follow, zoom, label: `${NAME[body]} · hands\nside` }]);
const SHEETS = {
  twohand: { title: 'Two-hander swing — Chibi 2.6 twinSlam on Tabard (Wraith greatsword, both hands)', rows: both('xh_twohand'), n: 10, times: [0, 0.14, 0.28, 0.38, 0.45, 0.49, 0.53, 0.6, 0.78, 1] },
  twohandgrip: { title: 'Two-hander — close-up of both hands on the handle (3/4 front + side)', rows: closeups('xh_twohand'), n: 10, times: [0, 0.14, 0.28, 0.38, 0.45, 0.49, 0.53, 0.6, 0.78, 1], cell: [190, 190] },
  dual: { title: 'Dual-wield cross — Chibi 2.6 dualCross (two arming swords)', rows: both('xh_dual'), n: 9, times: [0, 0.2, 0.35, 0.45, 0.52, 0.58, 0.66, 0.8, 1] },
  dualgrip: { title: 'Dual-wield cross — close-up of the hands (3/4 front + side)', rows: closeups('xh_dual', ['hand_r', 'hand_l'], 0.9), n: 9, times: [0, 0.2, 0.35, 0.45, 0.52, 0.58, 0.66, 0.8, 1], cell: [200, 200] },
  dualcuts: { title: 'Dual-wield cuts — dualSlashR then dualSlashL (man)', rows: [{ body: 'male', clip: 'xh_dual_r', view: 'front', label: 'Man · cut R\nfront' }, { body: 'male', clip: 'xh_dual_r', view: 'side', label: 'Man · cut R\nside' }, { body: 'male', clip: 'xh_dual_l', view: 'front', label: 'Man · cut L\nfront' }, { body: 'male', clip: 'xh_dual_l', view: 'side', label: 'Man · cut L\nside' }], n: 7 },
  bow: { title: 'Bow — draw, hold, release (Chibi 2.6 shoot, re-timed; Horn Recurve)', rows: both('xh_bow', ['front', 'side']), n: 9, yRange: [0.1, 2.3] },
  run: { title: `Grounded run (new) — one cycle, 0.62 s, made for ${''}3.2 m/s; lines every 10 cm, red tick = hips`, rows: both('xh_run'), n: 10, guides: true, yRange: [-0.05, 2.0] },
  compare: { title: 'Old run (library Jog_Fwd_Loop) vs new grounded run — side view, each row across its own cycle (old 0.96 s, new 0.62 s); lines every 10 cm, red tick = hips', rows: [
    { body: 'male', clip: 'run', view: 'side', label: 'Man · OLD\nlibrary jog' }, { body: 'male', clip: 'xh_run', view: 'side', label: 'Man · NEW\ngrounded run' },
    { body: 'female', clip: 'run', view: 'side', label: 'Woman · OLD\nlibrary jog' }, { body: 'female', clip: 'xh_run', view: 'side', label: 'Woman · NEW\ngrounded run' }], n: 8, guides: true, yRange: [-0.05, 2.0] },
};
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const logs = []; page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); page.on('pageerror', e => logs.push(e.message));
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/anim-test/xhigh/index.html?clip=xh_run`);
  await page.waitForFunction(() => window.__xh?.ready, null, { timeout: 180000 });
  for (const name of which.split(',')) {
    const s = SHEETS[name]; if (!s) { console.log('no sheet', name); continue; }
    const t0 = Date.now();
    const url = await page.evaluate(opts => window.__xh.sheet(opts), s);
    const file = new URL(name === 'compare' ? 'run-compare.png' : `${name}.png`, OUT);
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', file.pathname.slice(1), ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  const errs = await page.evaluate(() => window.__xh.errors);
  if (errs.length || logs.length) console.log('errors:', [...errs, ...logs].join('\n'));
} finally { await browser.close(); }
