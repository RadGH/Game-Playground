// R7 playtest: plays Railbloom the way a new player would (real clicks / touches on the page's own buttons and on
// the map), with a picture at every step. Not a pass / fail test — the pictures and the notes it prints are read.
//   node prototypes/railbloom/tests/r7-play.mjs [--view desktop|phone] [--tag before] [--base http://localhost:8401] [--until rail]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const VIEW = flag('--view', 'desktop'), TAG = flag('--tag', 'play'), BASE = flag('--base', 'http://localhost:8401'), UNTIL = flag('--until', '');
const SEED = +flag('--seed', 4242), FROM = flag('--from', '');
const phone = VIEW === 'phone';
const size = phone ? { width: 390, height: 844 } : { width: 1366, height: 860 };
const OUT = join(HERE, '..', 'shots', 'r7', `${TAG}-${VIEW}`);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
const page = await ctx.newPage();
const errors = [], notes = [];
page.on('console', m => { if (m.type() === 'error' && !/api\/|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGE ' + String(e).slice(0, 300)));
const cdp = await ctx.newCDPSession(page);
let n = 0;
const shot = async (name) => { n++; const f = join(OUT, `${String(n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); return f; };
const note = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); notes.push(s); console.log('  ·', s); };
const wait = ms => page.waitForTimeout(ms);
const ev = (f, a) => page.evaluate(f, a);
const state = () => ev(() => window.gameEye.state());

// ---- pointing at things the way the device does
const tapXY = async (x, y) => {
  if (!phone) { await page.mouse.move(x, y); await wait(60); await page.mouse.down(); await wait(40); await page.mouse.up(); }
  else { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await wait(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await wait(250);
};
const dragXY = async (a, b, steps = 10) => {
  if (!phone) { await page.mouse.move(a[0], a[1]); await page.mouse.down(); for (let k = 1; k <= steps; k++) { await page.mouse.move(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps); await wait(25); } await wait(120); await page.mouse.up(); }
  else {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a[0], y: a[1], id: 1 }] });
    for (let k = 1; k <= steps; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a[0] + (b[0] - a[0]) * k / steps, y: a[1] + (b[1] - a[1]) * k / steps, id: 1 }] }); await wait(25); }
    await wait(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await wait(300);
};
const tap = async (sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); const b = await l.boundingBox(); if (!b) { note('MISSING', sel); return false; } await tapXY(b.x + b.width / 2, b.y + b.height / 2); return true; };
/** Screen position of a map point (tile units). */
const scr = (x, z) => ev(async ([x, z]) => { const { groundY } = await import(new URL('js/render/units.js', location.href).href); const a = window.gameEye.app; const s = a.view.toScreen(x, Math.max(0, groundY(a.mirror.world, x, z)), z); return [s.x, s.y]; }, [x, z]);
const look = async (x, z, dist) => { await ev(([x, z, d]) => window.gameEye.app.view.flyTo(x, z, d), [x, z, dist]); await wait(350); };
const mapTap = async (x, z) => { const p = await scr(x, z); await tapXY(p[0], p[1]); };
const mapDrag = async (a, b) => { const p = await scr(...a), q = await scr(...b); await dragXY(p, q, 14); };
/** On a phone a finished drag waits for Build; on a desktop it builds on release. */
const confirm = async () => { if (phone) { const ok = await page.locator('[data-confirm]:not([hidden]) [data-c=yes], [data-confirm]:not([hidden]) [data-l=yes]').first().isVisible().catch(() => false); if (!ok) { note('no Build button to press'); return false; } await tap('[data-confirm] [data-c=yes], [data-confirm] [data-l=yes]'); } await wait(350); return true; };
const closeWin = async () => { for (let i = 0; i < 4 && await page.locator('.uk-shade, .wn-modal, .cr-modal, .gdlg').count(); i++) { await page.keyboard.press('Escape'); await wait(250); } };
const step = async (days) => { for (let d = 0; d < days; d += 30) await ev(k => window.gameEye.app.host.step(k), Math.min(30, days - d)); await wait(500); };
const stop = async (at) => { if (UNTIL !== at) return false; await finish(); return true; };
async function finish() {
  writeFileSync(join(OUT, 'notes.json'), JSON.stringify({ view: VIEW, notes, errors }, null, 1));
  console.log(`errors: ${errors.length}`); for (const e of errors.slice(0, 8)) console.log('   !', e);
  await browser.close();
  process.exit(0);
}

// ================================================================ 1. title → new region
await page.goto(`${BASE}/prototypes/railbloom/?fresh=${Date.now()}`);
await ev(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
await wait(1500); await shot('title');
let hx, hz, gx, gz;
if (FROM !== 'town2') {
await tap('[data-t=new]'); await page.waitForSelector('.rb-kinds'); await wait(900);
await page.fill('#rb-seed', String(SEED)); await page.locator('#rb-seed').blur(); await wait(600);
await shot('new-region');
await tap('[data-start]');
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 120000 });
await wait(2500); await shot('first-look');
note('guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));

// ================================================================ 2. the first town: land, hall, streets, power, water, zones
// a new player picks a flat-looking tile near the middle; we pick the flattest dry one near a river
const A = await ev(() => { const a = window.gameEye.app, W = a.mirror.world; let best = null; for (const p of W.parcels) { if (!['plain', 'farm', 'port'].includes(p.trait)) continue; const d = Math.hypot(p.px - 3.5, p.pz - 3.5); let wet = 0; for (let z = p.pz * 32; z < p.pz * 32 + 32; z += 2) for (let x = p.px * 32; x < p.px * 32 + 32; x += 2) if (W.water[z * 256 + x]) wet++; const s = d + wet * 0.05 + (p.trait === 'plain' ? 0 : 0.3); if (!best || s < best.s) best = { s, id: p.id, px: p.px, pz: p.pz, trait: p.trait, wet }; } return best; });
note('first land tile', A);
const ax = A.px * 32, az = A.pz * 32;
await look(ax + 16, az + 16, 200); await shot('land-tool');
await mapTap(ax + 16, az + 16); await wait(500); await shot('land-card');
await tap('[data-buy]'); await wait(600); await shot('land-bought');
note('after buying, card foot:', await page.locator('.uk-win').innerText().catch(() => '(no window)'));
if (await page.locator('[data-hall]').count()) { await tap('[data-hall]'); await wait(1400); } else { await closeWin(); }
await shot('hall-tool');
note('guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));
// find a flat dry 2×2 near the tile's middle
const hallAt = await ev(async ([ax, az]) => { const { placeCheck } = await import(new URL('js/sim/build.js', location.href).href); const a = window.gameEye.app; for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = ax + 15 + dx, z = az + 15 + dz; if (placeCheck(a.mirror, a.pid, { id: 'townhall', x, z, rot: 0 }).ok) return [x, z]; } return null; }, [ax, az]);
note('hall at', hallAt);
await mapTap(hallAt[0] + 1, hallAt[1] + 1); if (phone) { await shot('hall-confirm'); await confirm(); }
await wait(900); await shot('hall-placed');
note('towns', (await state()).towns, 'guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));
if (await stop('hall')) process.exit(0);

// streets: a cross through the hall and two side streets (drags on the map)
await tap('[data-tool=roads]'); await wait(400); await shot('roads-tool');
hx = hallAt[0]; hz = hallAt[1];
await look(hx, hz, phone ? 95 : 80);
const roads = [];
for (const dz of [-10, -6, -2, 2, 6, 10]) roads.push([[hx - 11, hz + dz], [hx + 12, hz + dz]]);
for (const dx of [-10, -4, 2, 8]) roads.push([[hx + dx, hz - 11], [hx + dx, hz + 11]]);
for (let k = 0; k < roads.length; k++) { await mapDrag(roads[k][0], roads[k][1]); if (k === 0) await shot('road-drag-end'); await confirm(); }
await shot('roads-built');
note('road tiles', await ev(() => window.gameEye.app.mirror.road.reduce((s, v) => s + (v ? 1 : 0), 0)), 'guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));

// power + water
await tap('[data-tool=utility]'); await wait(400); await shot('power-options');
note('power options:', (await page.locator('[data-opts] .rb-opt').allInnerTexts()).map(s => s.replace(/\n/g, ' / ')).join(' | '));
const placeNear = async (id, cx, cz) => {
  const at = await ev(async ([id, cx, cz]) => { const { placeCheck, footprint } = await import(new URL('js/sim/build.js', location.href).href); const a = window.gameEye.app, D = a.D.byId[id], [w, d] = footprint(D, 0); for (let r = 0; r < 14; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = cx + dx, z = cz + dz; if (placeCheck(a.mirror, a.pid, { id, x, z, rot: 0 }).ok) return [x + Math.floor((w - 1) / 2), z + Math.floor((d - 1) / 2), w, d]; } return null; }, [id, cx, cz]);
  if (!at) { note('NO PLACE for', id); return null; }
  if (!await tap(`[data-opt="b:${id}"]`)) return null;
  await mapTap(at[0] + 0.5, at[1] + 0.5); await confirm();
  return at;
};
note('coal at', await placeNear('power_coal', hx + 10, hz + 13));
await shot('power-placed');
note('guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));
note('water tower at', await placeNear('water_tower', hx - 8, hz + 12));
await shot('water-placed');
note('guide:', await page.locator('[data-guide]').innerText().catch(() => '(none)'));

// zones
await tap('[data-tool=zones]'); await wait(400); await shot('zones-tool');
note('zone options:', (await page.locator('[data-opts] .rb-opt').allInnerTexts()).map(s => s.replace(/\n/g, ' / ')).join(' | '));
await mapDrag([hx - 11, hz - 10], [hx + 1, hz + 1]); if (phone) await shot('zone-confirm'); await confirm();
await mapDrag([hx - 11, hz + 3], [hx + 1, hz + 10]); await confirm();
await tap('[data-opt="zone:2"]'); await mapDrag([hx + 3, hz - 10], [hx + 12, hz + 1]); await confirm();
await tap('[data-opt="zone:3"]'); await mapDrag([hx + 3, hz + 3], [hx + 12, hz + 10]); await confirm();
await shot('zoned');
note('zoned tiles', await ev(() => window.gameEye.app.mirror.zone.reduce((s, v) => s + (v ? 1 : 0), 0)), 'money', (await state()).money);
note('guide after zoning:', await page.locator('[data-guide]').isVisible().catch(() => false) ? await page.locator('[data-guide]').innerText() : '(hidden — no next step told)');
if (await stop('zones')) process.exit(0);

// ================================================================ 3. watch it grow (the first minutes)
await tap('[data-tool=zones]');      // put the tool away, as a player would to watch
await tap('[data-speed-v="4"]');
await wait(8000); await shot('grow-8s'); note('after 8 s at ×4', await state());
await wait(12000); await shot('grow-20s'); note('after 20 s at ×4', await state());
await step(300); await shot('year-1'); note('about a year in', await state());
await look(hx, hz, 28); await shot('street-level');
await look(hx, hz, 80);
// the windows a curious player opens
await tap('[data-act=town]'); await wait(500); await shot('town-card'); await page.locator('.uk-tab, [data-tab]').nth(1).click().catch(() => {}); await wait(300); await shot('town-reach'); await closeWin();
await tap('[data-act=budget]'); await wait(500); await shot('money'); await closeWin();
await tap('[data-act=council]'); await wait(700); await shot('council'); await tap('[data-adv=teo]'); await wait(400); await shot('council-teo'); await closeWin();
await tap('[data-act=feed]'); await wait(600); await shot('citywire'); await closeWin();
await tap('[data-act=ages]:visible'); await wait(500); await shot('ages'); await closeWin();
await tap('[data-act=views]'); await wait(500); await shot('views'); await closeWin();
await tap('[data-act=reach]'); await wait(500); await shot('reach-pill'); await closeWin();
// tap a house
const house = await ev(() => { const b = Object.values(window.gameEye.app.mirror.buildings).find(b => b.kind === 'res' && b.s === 1); return b ? [b.x + b.w / 2, b.z + b.d / 2] : null; });
if (house) { await look(house[0], house[1], 40); await mapTap(house[0], house[1]); await wait(500); await shot('inspect-house'); await closeWin(); }
await look(hx, hz, 80);
await step(360); await shot('year-2'); note('two years in', await state());
if (await stop('grow')) process.exit(0);

// ================================================================ 4. a second town
note('guide:', await page.locator('[data-guide]').isVisible().catch(() => false) ? await page.locator('[data-guide]').innerText() : '(hidden)');
const B = await ev(([aid]) => { const a = window.gameEye.app, W = a.mirror.world, A = W.parcels[aid]; let best = null; for (const p of W.parcels) { if (!['plain', 'farm', 'port', 'forest', 'beach'].includes(p.trait)) continue; const d = Math.abs(p.px - A.px) + Math.abs(p.pz - A.pz); if (d < 2 || d > 3) continue; let wet = 0, rough = 0; for (let z = p.pz * 32; z < p.pz * 32 + 32; z += 2) for (let x = p.px * 32; x < p.px * 32 + 32; x += 2) { if (W.water[z * 256 + x]) wet++; } const s = wet + (p.trait === 'plain' ? 0 : 20); if (!best || s < best.s) best = { s, id: p.id, px: p.px, pz: p.pz, trait: p.trait }; } return best; }, [A.id]);
note('second land tile', B);
await tap('[data-tool=land]'); await wait(300);
const bx = B.px * 32, bz = B.pz * 32;
await look((ax + bx) / 2 + 16, (az + bz) / 2 + 16, 260); await shot('land-tool-2');
await mapTap(bx + 16, bz + 16); await wait(500); await shot('land-card-2');
await tap('[data-buy]'); await wait(600);
if (await page.locator('[data-hall]').count()) { await tap('[data-hall]'); await wait(1400); } else await closeWin();
const hallB = await ev(async ([ax, az]) => { const { placeCheck } = await import(new URL('js/sim/build.js', location.href).href); const a = window.gameEye.app; for (let r = 0; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = ax + 15 + dx, z = az + 15 + dz; if (placeCheck(a.mirror, a.pid, { id: 'townhall', x, z, rot: 0 }).ok) return [x, z]; } return null; }, [bx, bz]);
await mapTap(hallB[0] + 1, hallB[1] + 1); await confirm(); await wait(800);
gx = hallB[0]; gz = hallB[1];
await tap('[data-tool=roads]'); await look(gx, gz, phone ? 95 : 80);
for (const dz of [-6, -2, 2, 6]) { await mapDrag([gx - 9, gz + dz], [gx + 10, gz + dz]); await confirm(); }
for (const dx of [-8, -2, 4, 10]) { await mapDrag([gx + dx, gz - 7], [gx + dx, gz + 7]); await confirm(); }
await tap('[data-tool=utility]'); await placeNear('power_wind', gx + 8, gz + 9); await placeNear('power_wind', gx + 5, gz + 9); await placeNear('water_tower', gx - 6, gz + 9);
await tap('[data-tool=zones]');
await tap('[data-opt="zone:1"]'); await mapDrag([gx - 9, gz - 6], [gx + 3, gz + 6]); await confirm();
await tap('[data-opt="zone:2"]'); await mapDrag([gx + 5, gz - 6], [gx + 10, gz + 1]); await confirm();
await tap('[data-opt="zone:3"]'); await mapDrag([gx + 5, gz + 3], [gx + 10, gz + 6]); await confirm();
await shot('town-2-built');
await step(360); await shot('town-2-year'); note('second town a year on', await state());
note('guide:', await page.locator('[data-guide]').isVisible().catch(() => false) ? await page.locator('[data-guide]').innerText() : '(hidden)');
writeFileSync(join(OUT, '..', `save-town2-${VIEW}.json`), JSON.stringify({ save: await ev(() => window.gameEye.app.host.save()), hx, hz, gx, gz }));
if (await stop('town2')) process.exit(0);
} else {
  const k = JSON.parse(readFileSync(join(OUT, '..', `save-town2-${VIEW}.json`), 'utf8'));
  ({ hx, hz, gx, gz } = k);
  await ev(async (d) => { const a = window.gameEye.app; await a.host.load(d); a.noAutosave = true; a.play(); }, k.save);
  await wait(2500);
}

// ================================================================ 5. the rail line between them
await tap('[data-tool=rail]'); await wait(500); await shot('rail-tool');
note('rail options:', (await page.locator('[data-opts] .rb-opt').allInnerTexts()).map(s => s.replace(/\n/g, ' / ')).join(' | '));
const mx = (hx + gx) / 2, mz = (hz + gz) / 2, span = Math.hypot(gx - hx, gz - hz);
await look(mx, mz, Math.max(150, span * (phone ? 2.6 : 1.5)));
const ux = (gx - hx) / span, uz = (gz - hz) / span;
// the line runs past the edge of each town (a station needs a level stretch beside the town, not a bridge end)
const side = +flag('--side', -16), r0 = [hx - uz * side - ux * 6 + 0.5, hz + ux * side - uz * 6 + 0.5], r1 = [gx - uz * side + ux * 6 + 0.5, gz + ux * side + uz * 6 + 0.5];
// on a phone: turn the map so the line runs up the screen (two fingers would do it), and let an advisor's bubble pass
if (phone) { await ev(([ux, uz]) => { const v = window.gameEye.app.view; v.rig.yaw = Math.atan2(-ux, -uz); v.place(); }, [ux, uz]); await wait(7500); for (const k of [2.4, 3, 3.6, 4.4, 5.2]) { await look(mx - uz * side, mz + ux * side, span * k); const a = await scr(...r0), b = await scr(...r1); if (await ev(([a, b]) => [a, b].every(([x, y]) => [[0, 0], [0, 36], [0, -36], [36, 0], [-36, 0]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.id === 'view')), [a, b])) { note('rail drag fits the clear part of the screen at', k, '× the span'); break; } } }
// drag, and look before letting go (the ghost with its bridge / tunnel split)
{ const p = await scr(...r0), q = await scr(...r1);
  if (!phone) { await page.mouse.move(p[0], p[1]); await page.mouse.down(); for (let k = 1; k <= 14; k++) { await page.mouse.move(p[0] + (q[0] - p[0]) * k / 14, p[1] + (q[1] - p[1]) * k / 14); await wait(30); } await wait(400); await shot('rail-ghost'); note('rail status:', await page.locator('[data-status]').innerText().catch(() => '')); await page.mouse.up(); await wait(500); }
  else { await dragXY(p, q, 14); await shot('rail-ghost'); note('rail status:', await page.locator('[data-status]').innerText().catch(() => '')); await confirm(); } }
await wait(600); await shot('rail-laid');

const railInfo = await ev(async () => { const { graphOf, planStation } = await import(new URL('js/sim/rail.js', location.href).href); const a = window.gameEye.app, g = graphOf(a.mirror); return g.edges().map(e => { const ok = k => planStation(a.mirror, a.pid, { x: e.pts[k].x, z: e.pts[k].z }); let i = 4, j = e.pts.length - 5; while (i < e.pts.length - 1 && !ok(i).ok) i++; while (j > 0 && !ok(j).ok) j--; return { n: e.pts.length, i, j, why: ok(4).why, a: [e.pts[i]?.x, e.pts[i]?.z], b: [e.pts[j]?.x, e.pts[j]?.z] }; }); });
note('rail edges', railInfo);
note('track pieces', railInfo.length, 'money', (await state()).money);
if (railInfo.length) {
  await tap('[data-opt="rail:station"]'); await wait(300);
  const ends = await ev(async ([hx, hz, gx, gz]) => { const { graphOf, planStation } = await import(new URL('js/sim/rail.js', location.href).href); const a = window.gameEye.app, g = graphOf(a.mirror), out = []; for (const [tx, tz] of [[hx, hz], [gx, gz]]) { let best = null; for (const e of g.edges()) for (let k = 0; k < e.pts.length; k += 2) { const p = e.pts[k], r = planStation(a.mirror, a.pid, { x: p.x, z: p.z }); if (!r.ok) continue; const d = Math.hypot(r.near.x - tx, r.near.z - tz); if (!best || d < best.d) best = { d, at: [r.near.x, r.near.z] }; } out.push(best?.at || null); } return out; }, [hx, hz, gx, gz]);
  note('station spots nearest each town', ends);
  for (const [which, pt] of [['a', ends[0]], ['b', ends[1]]].filter(x => x[1])) { await look(pt[0], pt[1], 45); await mapTap(pt[0], pt[1]); note('station tap', which, pt, await page.locator('[data-status]').innerText().catch(() => '')); if (which === 'a' && phone) await shot('station-confirm'); await confirm(); await wait(500); }
  await shot('station-placed');
  const sts = await ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); return graphOf(window.gameEye.app.mirror).stations().map(s => ({ id: s.id, x: s.x, z: s.z, name: s.name })); });
  note('stations', sts);
  await tap('[data-opt="rail:line"]'); await wait(300); await shot('line-tool');
  for (const s of sts) { await look(s.x, s.z, 60); await mapTap(s.x, s.z); await wait(300); }
  await shot('line-confirm');
  if (await page.locator('[data-confirm] [data-l=yes]').count()) await tap('[data-confirm] [data-l=yes]'); else note('NO Make line button'); await wait(800); await shot('line-made');
  note('lines', await ev(() => window.gameEye.app.mirror.lines.map(l => ({ name: l.name, trains: l.trains }))));
  await tap('[data-tool=rail]');
  // the month turns: the "Towns linked" card
  await step(31); await wait(1500); await shot('linked-card');
  note('linked card:', (await page.locator('.uk-win').innerText().catch(() => '(no card)')).replace(/\n+/g, ' / ').slice(0, 400));
  await closeWin();
  // goods: a depot beside each station, a freight line of one train
  await tap('[data-tool=rail]'); await wait(300); await tap('[data-opt="rail:depot"]'); await wait(300);
  const yards = await ev(async () => { const { graphOf, planStation } = await import(new URL('js/sim/rail.js', location.href).href); const a = window.gameEye.app, g = graphOf(a.mirror), e = g.edges()[0], n = e.pts.length; const out = []; for (const [k0, st] of [[Math.floor(n * 0.32), 2], [Math.floor(n * 0.68), -2]]) for (let k = k0; k > 0 && k < n; k += st) { const r = planStation(a.mirror, a.pid, { x: e.pts[k].x, z: e.pts[k].z, depot: true }); if (r.ok) { out.push([r.near.x, r.near.z]); break; } } return out; });
  note('depot spots', yards);
  for (const y of yards) { await look(y[0], y[1], 45); await mapTap(y[0], y[1]); if (phone) await shot('depot-confirm'); await confirm(); await wait(500); }
  await shot('depots');
  const dps = await ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); return graphOf(window.gameEye.app.mirror).stations().filter(s => s.kind === 'freight').map(s => ({ x: s.x, z: s.z, name: s.name })); });
  note('depots', dps);
  if (dps.length >= 2) { await tap('[data-opt="rail:line"]'); for (const d of dps) { await look(d.x, d.z, 45); await mapTap(d.x, d.z); await wait(300); } await tap('[data-confirm] [data-l=minus]'); await shot('goods-line-confirm'); await tap('[data-confirm] [data-l=yes]'); await wait(800); }
  await tap('[data-tool=rail]');
  await look(mx, mz, Math.max(120, span * 1.2)); await tap('[data-speed-v="2"]'); await wait(5000); await shot('trains-running');
  await look(dps[0]?.x ?? mx, dps[0]?.z ?? mz, 22); await wait(2500); await shot('depot-close');
  await step(90); await wait(1500); await shot('linked-3-months'); note('linked, 3 months', await state());
  await tap('[data-tool=rail]'); await tap('[data-opt="rail:lines"]'); await wait(500); await shot('lines-window'); await closeWin(); await tap('[data-tool=rail]');
  await tap('[data-act=town]'); await wait(400); await page.locator('.uk-tab, [data-tab]').nth(1).click().catch(() => {}); await wait(300); await shot('town-reach-linked'); await closeWin();
  await tap('[data-act=council]'); await wait(600); await shot('council-linked'); await closeWin();
  await tap('[data-act=feed]'); await wait(600); await shot('citywire-linked'); await closeWin();
}
if (await stop('rail')) process.exit(0);

// ================================================================ 6. take the wheel
await look(hx, hz, 80);
await tap('[data-act=drive]'); await wait(700); await shot('drive-board');
note('drive board:', (await page.locator('.uk-win').innerText().catch(() => '')).replace(/\n+/g, ' / ').slice(0, 600));
const go = page.locator('.uk-win [data-go], .uk-win [data-mission], .uk-win button.rb-primary').first();
if (await go.count()) { const b = await go.boundingBox(); await tapXY(b.x + b.width / 2, b.y + b.height / 2); await wait(2500); await shot('drive-start');
  if (!phone) { await page.keyboard.down('KeyW'); await wait(2500); await shot('drive-going'); await page.keyboard.down('KeyD'); await wait(700); await page.keyboard.up('KeyD'); await wait(2500); await page.keyboard.up('KeyW'); }
  else { const s = [size.width * 0.22, size.height * 0.84]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s[0], y: s[1], id: 1 }] }); for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s[0], y: s[1] - k * 9, id: 1 }] }); await wait(30); } await wait(2500); await shot('drive-going'); await wait(2500); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await shot('drive-later');
  note('drive state', await ev(() => { const d = window.gameEye.app.drive; return { active: d.active, s: d.state }; }));
  await ev(() => window.gameEye.app.drive.exit()); await wait(600);
}
if (await stop('drive')) process.exit(0);

// ================================================================ 7. toward the Smart Age
const t0 = (await state()).day;
let reached = null;
for (let y = 0; y < 22 && !reached; y++) { await step(360); const s = await state(); if (s.age >= 1) reached = s.day; if (y === 2) { await shot('year-plus-3'); note('3 years after the link', s); } }
await wait(1500); await look(hx, hz, 70); await shot('smart-age');
note('Smart Age reached on day', reached, '=', reached ? `${Math.floor(reached / 360)} years in (${Math.floor((reached - t0) / 360)} after the link)` : 'not in 22 years', await state());
await tap('[data-act=ages]:visible'); await wait(500); await shot('ages-smart'); await closeWin();
await finish();
