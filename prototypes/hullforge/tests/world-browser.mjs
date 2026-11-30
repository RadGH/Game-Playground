// Round 2 in a real browser, pressing the real keys (rule 31): jobs board, standing, drone hangar, drones (B), scan
// (V), harpoon (G / hold T), a merchant and a convoy (F), founding and building an outpost (F), a raid warning, the
// jobs screen (K) and the star map. Screenshots land in test-results/hullforge-world/.
//   node prototypes/hullforge/tests/world-browser.mjs [base url]
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:8613';
const OUT = fileURLToPath(new URL('../../../test-results/hullforge-world/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|favicon/.test(m.text())) errors.push(m.text()); });
const shot = async n => { await page.waitForTimeout(250); await page.screenshot({ path: OUT + n + '.png' }); console.log('shot', n); };
const ev = (f, a) => page.evaluate(f, a);
process.on('exit', () => { if (errors.length) console.log('ERRORS:', errors.join('\n')); });
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const esc = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } };
const toFly = async () => { for (let i = 0; i < 6; i++) { if (await ev(() => !document.querySelector('#panels').children.length)) break; await esc(); } };

await page.goto(BASE + '/prototypes/hullforge/');
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 30000 });
await page.getByRole('button', { name: 'New game' }).click(); await page.waitForTimeout(600);
await page.getByRole('button', { name: 'Start' }).click();
await page.waitForFunction(() => window.gameEye.state().mode === 'docked', null, { timeout: 20000 });
await page.waitForSelector('.svc[data-svc="launch"]');
await ev(() => { app.G.credits = 60000; app.G.cargo = { iron: 60, copper: 20 }; app.redrawStation(); });
await shot('01-station');

// --- jobs board
await page.locator('.svc[data-svc="jobs-board"]').click(); await page.waitForTimeout(300);
await shot('02-jobs-board');
const offers = await page.locator('.w-card button', { hasText: 'Take job' }).count();
ok(offers >= 3, `jobs board offers ${offers} jobs`);
await page.locator('.w-card button', { hasText: 'Take job' }).first().click(); await page.waitForTimeout(200);
await page.locator('.w-card button', { hasText: 'Take job' }).first().click(); await page.waitForTimeout(200);
ok(await ev(() => app.G.missions.active.length === 2), 'took two jobs');
await shot('03-jobs-taken');
await page.locator('.w-card button', { hasText: 'Drop job' }).first().click(); await page.waitForSelector('.gdlg-modal');
await shot('04-drop-confirm');
await page.locator('.gdlg-modal button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(200);
ok(await ev(() => app.G.missions.active.length === 2), 'cancel keeps the job');
await esc();

// --- standing
await page.locator('.svc[data-svc="standing"]').click(); await page.waitForTimeout(300);
await shot('05-standing'); await esc();

// --- drone hangar: give the ship two drone bays first (as if fitted in the Shipyard)
await ev(async () => {
  const { makeItem } = await import('./js/sim/items.js');
  const G = app.G; const top = G.design.reduce((a, r) => (r[1] > a[1] ? r : a));
  for (const dx of [-1, 1]) { const it = makeItem('dronebay'); G.items.push(it); G.design.push([top[0] + dx, top[1], top[2] - 1, 'dronebay', 0, 0, it.uid, 0]); }
  app.redrawStation();
});
await page.locator('.svc[data-svc="drone-hangar"]').click(); await page.waitForTimeout(300);
await page.locator('.tabs button', { hasText: 'Buy drones' }).click(); await page.waitForTimeout(200);
await shot('06-hangar-buy');
await page.locator('.card button', { hasText: 'Buy' }).first().click(); await page.waitForTimeout(150);
await page.locator('.card button', { hasText: 'Buy' }).first().click(); await page.waitForTimeout(150);
await page.locator('.tabs button', { hasText: 'Your drones' }).click(); await page.waitForTimeout(200);
await shot('07-hangar-bays');
ok(await ev(() => Object.keys(app.G.droneBays).length === 2), 'two drones loaded into the two bays');
await esc();

// --- launch, drones out
await page.locator('.svc[data-svc="launch"]').click();
await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
await page.waitForTimeout(1500);   // (also lets Chrome's move-on-relayout mouse event pass before we aim)
ok(await ev(() => app.w.drones?.filter(s => s.body && !s.body.dead).length === 2), 'drones launched on their own');
await page.keyboard.press('KeyB'); await page.waitForTimeout(300);
ok(await ev(() => !app.w.drones.some(s => s.body && !s.body.dead)), 'B recalls');
await page.keyboard.press('KeyB'); await page.waitForTimeout(800);
ok(await ev(() => app.w.drones.filter(s => s.body && !s.body.dead).length === 2), 'B launches');
await shot('08-flying-drones');

// --- scan among rocks
await ev(() => { for (const b of app.w.bodies) if (b.kind === 'ship' && b.team === 'hostile') b.dead = true; const f = app.w.fields[0]; app.P.pos = { x: f.x + 300, y: f.y + 30, z: f.z }; app.P.vel = { x: 0, y: 0, z: 0 }; app.aimAt(f); });
await page.waitForTimeout(900);
await page.keyboard.press('KeyV'); await page.waitForTimeout(500);
ok(await ev(() => app.w.bodies.some(b => b.kind === 'rock' && b.scannedAt != null)), 'V scan marks rocks');
await shot('09-scan');
await page.waitForTimeout(1200); await shot('10-scan-marks');

// --- harpoon a rock
await ev(() => { const P = app.P; const rock = app.w.bodies.filter(b => b.kind === 'rock' && !b.cache && !b.derelict).sort((a, b) => a.radius - b.radius)[0]; const dir = { x: 1, y: 0, z: 0 }; P.pos = { x: rock.pos.x - dir.x * (rock.radius + 60), y: rock.pos.y, z: rock.pos.z }; P.vel = { x: 0, y: 0, z: 0 }; app.aimAt(rock.pos); window.__rock = rock; });
await page.waitForTimeout(1500);
await page.keyboard.press('KeyG');
for (let i = 0; i < 30; i++) { if (await ev(async () => { const { harpoonState } = await import('./js/sim/harpoon.js'); return harpoonState(app.w).tether?.b?.kind === 'rock'; })) break; await page.waitForTimeout(250); }
ok(await ev(async () => { const { harpoonState } = await import('./js/sim/harpoon.js'); return harpoonState(app.w).tether?.b?.kind === 'rock'; }), 'G hooks a rock');
await page.keyboard.down('KeyT'); await page.waitForTimeout(1200); await page.keyboard.up('KeyT');
await shot('11-harpoon');
await page.keyboard.press('KeyG'); await page.waitForTimeout(900);
ok(await ev(async () => { const { harpoonState } = await import('./js/sim/harpoon.js'); return !harpoonState(app.w).tether; }), 'G lets go');

// --- a merchant: fly up, F
await ev(async () => { const { spawnEncounter } = await import('./js/sim/encounters.js'); const P = app.P; const e = { id: 'm', kind: 'merchant', pos: { x: P.pos.x + 200, y: P.pos.y, z: P.pos.z }, seed: 77, state: 'idle' }; app.w.enc.push(e); spawnEncounter(app.w, e, app.G); P.pos = { x: e.body.pos.x - e.body.radius - 40, y: e.pos.y, z: e.pos.z }; app.aimAt(e.body.pos); });
await page.waitForTimeout(900); await shot('12-merchant-prompt');
await page.keyboard.press('KeyF'); await page.waitForSelector('.w-merchant');
await shot('13-merchant'); await esc();

// --- a convoy under attack: F joins the raiders after a confirm
await ev(async () => { const { spawnEncounter } = await import('./js/sim/encounters.js'); const P = app.P; P.pos = { x: P.pos.x, y: P.pos.y + 1500, z: P.pos.z }; P.vel = { x: 0, y: 0, z: 0 }; const e = { id: 'c', kind: 'convoy', pos: { x: P.pos.x, y: P.pos.y, z: P.pos.z + 450 }, seed: 5, state: 'idle' }; app.w.enc.push(e); spawnEncounter(app.w, e, app.G); app.aimAt(e.pos); window.__convoy = e; });
await page.waitForTimeout(1200); await shot('14-convoy');
await page.keyboard.press('KeyF'); await page.waitForSelector('.gdlg-modal');
await shot('15-join-confirm');
await page.locator('.gdlg-modal button', { hasText: 'Join them' }).click(); await page.waitForTimeout(300);
ok(await ev(() => window.__convoy.joined), 'joined the raiders');
await toFly();

// --- outpost: fly to the orbit spot, F, found, build
await ev(() => { for (const b of app.w.bodies) if (b.kind === 'ship' && b.team !== 'player') b.dead = true; const o = app.w.orbit; app.P.pos = { x: o.x - 120, y: o.y, z: o.z }; app.P.vel = { x: 0, y: 0, z: 0 }; app.aimAt(o); app.G.cargo = { iron: 200 }; });
await page.waitForTimeout(900); await shot('16-orbit-spot');
await page.keyboard.press('KeyF'); await page.waitForSelector('.w-outpost');
await shot('17-found-outpost');
await page.locator('.w-outpost button', { hasText: 'Found it' }).click(); await page.waitForTimeout(300);
for (const n of ['Build', 'Build', 'Build', 'Build']) { await page.locator('.w-outpost .w-card button', { hasText: n }).first().click(); await page.waitForTimeout(150); }
await ev(async () => { const { produce } = await import('./js/sim/outposts.js'); app.G.playTime += 2400; produce(app.G.outposts[0], app.G.playTime); });
await esc(); await page.keyboard.press('KeyF'); await page.waitForSelector('.w-outpost');
await shot('18-outpost');
ok(await ev(() => app.G.outposts.length === 1 && Object.keys(app.G.outposts[0].modules).length === 4), 'outpost founded with 4 modules');
await esc(); await toFly();
await ev(() => { const b = app.w.outpostBody; app.P.pos = { x: b.pos.x - 80, y: b.pos.y + 25, z: b.pos.z - 40 }; app.aimAt(b.pos); });
await page.waitForTimeout(900); await shot('19-outpost-body');

// --- raid warning on the tracker
await ev(() => { const o = app.G.outposts[0]; o.raid = { at: app.G.playTime + 175, warned: false, live: false }; if (app.w.raid) { for (const s of app.w.raid.ships) s.dead = true; app.w.raid = null; } });
await page.waitForTimeout(1600); await shot('20-raid-warning');
ok(await ev(() => !!document.querySelector('.w-alert')), 'raid warning shows');
await ev(() => { const o = app.G.outposts[0]; o.raid.at = app.G.playTime + 1; });
await page.waitForTimeout(2500);
ok(await ev(() => !!app.w.raid && app.w.raid.ships.length >= 2), 'live raid: raiders spawned at the outpost');
await page.waitForTimeout(1500); await shot('21-raid-live');

// --- jobs screen (K), standing (L), star map (M)
await page.keyboard.press('KeyK'); await page.waitForSelector('.w-jobs-log'); await shot('22-jobs-log'); await toFly();
await page.keyboard.press('KeyL'); await page.waitForSelector('.w-standing'); await shot('23-standing-flight'); await toFly();
await page.keyboard.press('KeyM'); await page.waitForTimeout(500); await shot('24-star-map'); await toFly();

ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
