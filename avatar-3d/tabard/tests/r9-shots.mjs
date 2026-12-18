// R9 (2026-12-18, Crownmarch's future soldiers): close-ups of the four new sets and the new guns on the Tabard bodies, in the
// dressing room (dev server 8401). Sets: both bodies, front / back / a walk frame / the attack frame (aiming a gun, the
// blade's slash) / the head; the field medic's pieces over Fieldgrey; guns: held, from the side and three-quarter, aiming.
//   node avatar-3d/tabard/tests/r9-shots.mjs [outDir] [only]     (only: a set or gun id, comma list)
// Pictures: <outDir>/tabard-<id>-<body>-<view>.png (default prototypes/crownmarch/tests/shots/r9/)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [OUT = 'prototypes/crownmarch/tests/shots/r9/', ONLY = '', port = '8401'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const only = ONLY ? ONLY.split(',') : null;
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const SETS = [
  { id: 'fieldgrey', attack: 'shoot' }, { id: 'strikeline', attack: 'shoot' }, { id: 'vanguard', attack: 'shoot' }, { id: 'shadeweave', attack: 'slash' },
  { id: 'fieldgrey', name: 'fieldgrey-medic', wear: [['belt', 'belt_fieldgrey_medic'], ['chest', 'chest_fieldgrey_medic']], attack: 'shoot' },
];
// each gun in the hands of the set that carries it
const GUNS = [['wpn_gun_service', 'fieldgrey'], ['wpn_gun_carbine', 'strikeline'], ['wpn_gun_sniper', 'strikeline'], ['wpn_gun_ray', 'vanguard'],
  ['wpn_gun_mortar', 'vanguard'], ['wpn_gun_pistol', 'strikeline'], ['wpn_blade_energy', 'shadeweave']];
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
const snap = async name => { await page.waitForTimeout(250); await page.screenshot({ path: `${OUT}tabard-${name}.png` }); console.log('shot', name); };

for (const S of SETS) {
  if (only && !only.includes(S.name || S.id)) continue;
  for (const body of ['male', 'female']) {
    await open(body, S.id);
    if (S.wear) await page.evaluate(async wear => { const a = window.__tabard.actors[0]; for (const [s, id] of wear) await a.equip(s, id); }, S.wear);
    const nm = `${S.name || S.id}-${body}`;
    await page.setViewportSize({ width: 640, height: 820 });
    await pose('idle', 0.4, 0, 3.4, [0, 0.92, 0]); await snap(`${nm}-front`);
    await pose('idle', 0.4, Math.PI, 3.4, [0, 0.92, 0]); await snap(`${nm}-back`);
    await pose('walk', 0.35, 0.75, 3.4, [0, 0.92, 0]); await snap(`${nm}-walk`);
    await pose(S.attack, S.attack === 'shoot' ? 0.45 : 0.3, -0.9, 3.4, [0, 0.95, 0]); await snap(`${nm}-${S.attack}`);
    await page.setViewportSize({ width: 640, height: 640 });
    await pose('idle', 0.4, 0.55, 0.95, 'Head', 0.04); await snap(`${nm}-head`);
  }
}
for (const [gun, set] of GUNS) {
  if (only && !only.includes(gun)) continue;
  await open('male', set);
  await page.evaluate(async gun => { const a = window.__tabard.actors[0]; await a.equip('offhand', null).catch(() => {}); await a.equip('mainhand', gun); }, gun);
  await page.setViewportSize({ width: 900, height: 640 });
  const atk = gun === 'wpn_blade_energy' ? 'slash' : 'shoot', tt = gun === 'wpn_blade_energy' ? 0.15 : 0.45;
  await pose(atk, tt, -Math.PI / 2, 1.35, 'hand_r', 0.06); await snap(`${gun}-side`);
  await pose(atk, tt, -0.75, 1.3, 'hand_r', 0.1); await snap(`${gun}-34`);
}
console.log(errs.length ? 'PAGE ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
