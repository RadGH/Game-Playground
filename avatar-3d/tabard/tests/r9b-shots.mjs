// R9b (2026-12-22, Crownmarch art follow-up): close-ups of the pieces fixed after R9 — Strikeline's elbow pads, glove
// cuffs and knee pads (they stood off the limbs as big hoops), the field medic's satchel (4 cm off the hip) and the
// Vanguard power armour (bone / tan -> off-white). Both bodies, the idle (gun ready) and the aim frame of the shoot clip,
// plus a walk frame for the knees; a phone-sized close-up of each place and the whole figure.
//   node avatar-3d/tabard/tests/r9b-shots.mjs <tag> [only]     (tag: before | after; only: strikeline,medic,vanguard)
// Pictures: prototypes/crownmarch/tests/shots/r9b/<tag>/<set>-<body>-<view>.png (dev server 8401)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [TAG = 'after', ONLY = '', port = '8401'] = process.argv.slice(2);
const OUT = `prototypes/crownmarch/tests/shots/r9b/${TAG}/`;
mkdirSync(OUT, { recursive: true });
const only = ONLY ? ONLY.split(',') : null;
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs,.tool-header,.tb-head{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 820 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const open = async (body, set) => {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&wip=1`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors[0], null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(500);
};
// pose the actor (clip at time t, frozen) and aim the camera: yaw 0 = from the front; target = [x, y, z] or a bone name
const pose = (clip, t, yaw, dist, target, lift = 0.12) => page.evaluate(async ([clip, t, yaw, dist, target, lift]) => {
  const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
  await a._extra?.preload?.([clip]).catch(() => {});
  a.play(clip, 0); a._upd(0.001); const n = Math.max(1, Math.round(t * 60)); for (let i = 0; i < n; i++) a._upd(1 / 60);
  a.group.updateMatrixWorld(true);
  const v = window.__tabard.view; const p = { x: 0, y: 1.0, z: 0 };
  if (typeof target === 'string') { const w = a.bones[target].getWorldPosition(v.camera.position.clone()); Object.assign(p, { x: w.x, y: w.y, z: w.z }); }
  else Object.assign(p, { x: target[0], y: target[1], z: target[2] });
  v.controls.target.set(p.x, p.y, p.z);
  v.camera.position.set(p.x + Math.sin(yaw) * dist, p.y + lift, p.z + Math.cos(yaw) * dist); v.controls.update();
}, [clip, t, yaw, dist, target, lift]);
const snap = async name => { await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}${name}.png` }); console.log('shot', name); };

const CASES = [
  { key: 'strikeline', set: 'strikeline', views: async nm => {
    await page.setViewportSize({ width: 640, height: 820 });
    await pose('idle', 0.4, 0, 3.4, [0, 0.92, 0]); await snap(`${nm}-front`);
    await pose('shoot', 0.45, -0.9, 3.4, [0, 0.95, 0]); await snap(`${nm}-shoot`);
    await page.setViewportSize({ width: 390, height: 520 });
    await pose('idle', 0.4, 0.5, 0.75, 'lowerarm_l', 0.05); await snap(`${nm}-arms-idle`);
    await pose('shoot', 0.45, -0.9, 0.75, 'lowerarm_r', 0.05); await snap(`${nm}-arms-shoot`);
    await pose('shoot', 0.45, 2.2, 0.75, 'lowerarm_l', 0.05); await snap(`${nm}-arms-shoot-back`);
    await pose('idle', 0.4, 0.3, 0.85, 'calf_l', 0.1); await snap(`${nm}-knees-idle`);
    await pose('walk', 0.35, 1.4, 0.85, 'calf_l', 0.1); await snap(`${nm}-knees-walk`);
  } },
  { key: 'medic', set: 'fieldgrey', wear: [['belt', 'belt_fieldgrey_medic'], ['chest', 'chest_fieldgrey_medic']], views: async nm => {
    await page.setViewportSize({ width: 640, height: 820 });
    await pose('idle', 0.4, 0, 3.4, [0, 0.92, 0]); await snap(`${nm}-front`);
    await pose('shoot', 0.45, -0.9, 3.4, [0, 0.95, 0]); await snap(`${nm}-shoot`);
    await page.setViewportSize({ width: 390, height: 520 });
    await pose('idle', 0.4, 0.5, 0.8, 'pelvis', 0.05); await snap(`${nm}-hip-front`);
    await pose('idle', 0.4, 1.5, 0.8, 'pelvis', 0.05); await snap(`${nm}-hip-side`);
    await pose('walk', 0.35, 1.2, 0.8, 'pelvis', 0.05); await snap(`${nm}-hip-walk`);
  } },
  { key: 'vanguard', set: 'vanguard', views: async nm => {
    await page.setViewportSize({ width: 640, height: 820 });
    await pose('idle', 0.4, 0, 3.4, [0, 0.92, 0]); await snap(`${nm}-front`);
    await pose('idle', 0.4, Math.PI, 3.4, [0, 0.92, 0]); await snap(`${nm}-back`);
    await pose('shoot', 0.45, -0.9, 3.4, [0, 0.95, 0]); await snap(`${nm}-shoot`);
  } },
];
for (const C of CASES) {
  if (only && !only.includes(C.key)) continue;
  for (const body of ['male', 'female']) {
    await open(body, C.set);
    if (C.wear) await page.evaluate(async wear => { const a = window.__tabard.actors[0]; for (const [s, id] of wear) await a.equip(s, id); }, C.wear);
    await C.views(`${C.key}-${body}`);
  }
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : '0 errors');
await browser.close();
