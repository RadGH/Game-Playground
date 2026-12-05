// Tabard O8 (2026-12-05): in-game pictures for the paint-sheet v2 pilot — before / after the new paintings.
//   node avatar-3d/tabard/tests/qa-paint-v2-shots.mjs <label> [sets] [bodies] [outDir]      (dev server 8401)
// Per body x set: <outDir>/<label>_<set>_<body>.png — top row the PAINTING ONLY (the set's painted pieces: chest, hands,
// legs, feet; no props), idle: front, 3/4, side, back, side close-up of the hip and thigh (where the hand used to be
// painted), back 3/4; bottom row the FULL SET in walk and run frames (arms swing clear of the thighs).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [label = 'shots', setList = 'highmoor', bodyList = 'female,male', out = 'avatar-3d/tabard/shots/paint-v2'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const URL = 'http://localhost:8401/avatar-3d/tabard/index.html';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 420, height: 560 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(body, set) {
  await page.goto(`${URL}?tab=dress&body=${body}&set=${set}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(500);
}
async function paintOnly(set) {
  await page.evaluate(async set => {
    const T = window.__tabard, a = T.actors[0], D = T.data.items;
    const keep = new Set(D.sets[set].items.filter(id => D.items[id]?.paint));
    for (const id of D.sets[set].items) if (!keep.has(id)) await a.equip(D.items[id].slot, null);
  }, set);
  await page.waitForTimeout(400);
}
async function pose(clip, f) {
  await page.evaluate(([clip, f]) => {
    const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
    a.play(clip, 0); a._upd(0.001); const dur = a.duration?.() || 1.2; let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
  }, [clip, f]);
}
async function shot(cam, tgt, label) {
  await page.evaluate(([c, t]) => { const v = window.__tabard.view; v.controls.target.set(...t); v.camera.position.set(...c); v.controls.update(); }, [cam, tgt]);
  await page.waitForTimeout(220);
  return { label, b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64') };
}
const orbit = (deg, d = 3.0, y = 1.2, ty = 0.92) => { const r = deg * Math.PI / 180; return [[Math.sin(r) * d, y, Math.cos(r) * d], [0, ty, 0]]; };
async function sheet(tiles, cols, w, h, file, title) {
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:13px sans-serif"><div style="padding:6px 8px;font:15px Georgia;color:#f3d38c">${title}</div><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/${file}`, fullPage: true }); await p.close(); console.log('shot', file);
}
for (const set of setList.split(',')) for (const body of bodyList.split(',')) {
  const tiles = [];
  await open(body, set); await paintOnly(set); await pose('idle', 0.2);
  for (const [deg, l] of [[0, 'front'], [35, '3/4'], [90, 'side'], [180, 'back']]) { const [c, t] = orbit(deg); tiles.push(await shot(c, t, l)); }
  tiles.push(await shot([1.75, 0.9, 0.5], [0, 0.8, 0], 'hip + thigh'));
  tiles.push(await shot([-1.5, 0.9, -1.15], [0, 0.8, 0], 'thigh back 3/4'));
  await open(body, set);
  for (const [clip, f, deg, l] of [['walk', 0.25, 90, 'walk side'], ['walk', 0.25, 35, 'walk 3/4'], ['run', 0.2, 90, 'run side'], ['run', 0.7, -60, 'run 3/4'], ['idle', 0.2, 0, 'set front'], ['idle', 0.2, 180, 'set back']]) {
    await pose(clip, f); const [c, t] = orbit(deg); tiles.push(await shot(c, t, l));
  }
  await sheet(tiles, 6, 280, 373, `${label}_${set}_${body}.png`, `${label}: ${set} on the ${body === 'male' ? 'man' : 'woman'} — top: painting only, bottom: full set in motion`);
}
if (errs.length) console.log('page errors', errs.slice(0, 5));
await browser.close();
