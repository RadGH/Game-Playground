// Expansion 1 M11 in the real game page (index.html?view=simple, County solo through the page's own room): buy the
// Skyreach Rocket at the sales desk by the launch site (the Homeward Pod comes with it), call it onto the pad from the
// phone, board it, W starts the countdown, ignition, liftoff with smoke, the booster separates, orbit -> the orbit
// screen (the planet below, three choices) -> Dock at Lantern Station -> float in zero-g from the docking hatch to the
// hub and down into the cupola (W along the view, Space pushes off, E grabs a rail) -> the docking hatch's menu ->
// Head home -> the pod falls glowing through reentry -> the parachute opens by itself -> touchdown. Then a second
// launch -> Land on the Moon -> walk in 1.62 m/s² (a jump goes high), get in the Crater Crawler beside the pad and drive
// it; then home from the Moon's pad and bail out of the pod: M9's parachute. Then phones (402 + 360 px): every space
// button inside the screen. Every wait is on the game's STATE (session.debug().space, window.roverlands.place), never
// on time. Zero console errors. Pictures: tests/shots/space-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/space.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8564, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_200_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-spacespec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'spacespec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands spacespec on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const RICH = { v: 1, gold: 260000, owned: { vehicles: ['trail_jeep'], clothes: ['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap'], items: [], kits: [] }, look: null, jobs: {}, ach: {}, stats: {}, seen: { jobs: [] } };
const OWNER = { ...RICH, owned: { ...RICH.owned, vehicles: ['trail_jeep', 'rocket', 'landing_pod'] } };

async function start(browser, opts, profile = RICH) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(p => { localStorage.setItem('roverlands.profile', JSON.stringify(p)); localStorage.setItem('roverlands.soloMode', '"county"'); window.roverlandsTest = { podAlt: 1600 }; }, profile);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.space, null, { timeout: 180_000 });
  await page.waitForTimeout(4500);                 // the start banner goes (a screen up blocks the shop)
  return { ctx, page, errors };
}
const sp = page => page.evaluate(() => window.roverlands.session?.debug().space || null);
const prof = page => page.evaluate(() => window.roverlands.ui.net.last.profile?.profile || null);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `space-${name}.png`) });
const until = (page, fn, arg, timeout = 60_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
/** Float me 0.8 m off a rail of `room`, toward the room's middle (within reach of the rail, clear of the wall). */
const byRail = (page, room) => page.evaluate(room => { const s = window.roverlands.session, st = window.roverlands.world.station, r = st.handholds.find(h => h.room === room), c = st.rooms.find(x => x.id === room).c;
  const d = [c[0] - r.x, c[1] - r.y, c[2] - r.z], ax = 'xyz'.indexOf(r.axis); d[ax] = 0; const L = Math.hypot(...d) || 1;
  s.space.float.p = [r.x + d[0] / L * 0.8, r.y + d[1] / L * 0.8, r.z + d[2] / L * 0.8]; s.space.float.v = [0, 0, 0]; }, room);
/** Hold a key long enough for a slow software-GL frame to see it, until `check` (the game's state) says it worked. */
async function press(page, key, check, tries = 4) {
  for (let i = 0; i < tries; i++) {
    await page.keyboard.down(key); await page.waitForTimeout(400); await page.keyboard.up(key);
    try { await until(page, check, null, 5000); return; } catch { /* the room had not heard where I am yet: again */ }
  }
  throw new Error(`${key} never did it`);
}
/** The pod under its parachute, slowed down: bring it to 30 m over the ground (a spec cannot wait out 400 m at 7 m/s). */
const lowerPod = page => page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation(), lv = E.veh.rb.linvel();
  if (Math.hypot(lv.x, lv.y, lv.z) < 15) E.veh.rb.setTranslation({ x: t.x, y: window.roverlands.world.heightAt(t.x, t.z) + 30, z: t.z }, true); });

/** Call the rocket onto the pad from the phone's Garage (standing at the launch site), walk up, E into the seat. */
async function callAndBoard(page) {
  await page.evaluate(() => { const L = window.roverlands.world.sites.launch; window.roverlands.session.teleport(L.x + 24, L.z); });
  await until(page, () => window.roverlands.session.walker.enabled);
  await page.waitForTimeout(1200);                 // the room hears where I am (it checks I am at the launch site)
  await page.evaluate(() => window.roverlands.ui.openPhone('garage'));
  await expect(page.locator('[data-summon="rocket"]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-summon="rocket"]').dispatchEvent('click');       // (see the Dealer buy below: DOM clicks)
  await until(page, () => [...window.roverlands.session.ents.values()].some(X => X.kind === 'rocket' && X.model), null, 30_000);
  // the pad, at the foot of the rocket
  await page.evaluate(() => { const L = window.roverlands.world.sites.launch; window.roverlands.session.teleport(L.pad.x + 2.4, L.pad.z + 0.6); });
  await until(page, () => /Get in Skyreach Rocket/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
  await page.waitForTimeout(800);
  await press(page, 'KeyE', () => { const s = window.roverlands.session; return s.mySeat && s.ents.get(s.mySeat[0])?.kind === 'rocket'; });
}
/** W -> countdown -> ignition -> climb; staging; then (a spec cannot wait out 3 km) the rocket put high and flying. */
async function launch(page, name) {
  await press(page, 'KeyW', () => window.roverlands.session.debug().space.rocket?.count != null);
  if (name) { await page.waitForTimeout(600); await shot(page, name + '-countdown'); }
  await until(page, () => window.roverlands.session.debug().space.rocket?.lit, null, 90_000);
  await until(page, () => window.roverlands.session.debug().space.rocket.alt > 25, null, 300_000);
  if (name) await shot(page, name + '-liftoff');
  const r = (await sp(page)).rocket;
  expect(r.lever).toBeGreaterThan(0.3);
  // high enough for the booster to go by itself, then the upper stage on to orbit
  await page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]); const t = E.veh.rb.translation(), L = window.roverlands.world.sites.launch; E.veh.rb.setTranslation({ x: t.x, y: L.y + 1490, z: t.z }, true); E.veh.rb.setLinvel({ x: 0, y: 140, z: 0 }, true); });
  await until(page, () => window.roverlands.session.debug().space.rocket?.staged, null, 60_000);
  if (name) { await page.waitForTimeout(700); await shot(page, name + '-staged'); }
  await page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]); const t = E.veh.rb.translation(), L = window.roverlands.world.sites.launch; E.veh.rb.setTranslation({ x: t.x, y: L.y + 2985, z: t.z }, true); E.veh.rb.setLinvel({ x: 0, y: 110, z: 0 }, true); });
  await until(page, () => !!window.roverlands.orbit, null, 60_000);
}

test('desktop: buy the rocket, launch, orbit, dock, float to the cupola, head home in the pod, parachute, touchdown', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  // the sales desk by the launch control block opens the Dealer; the rocket is the dearest thing there
  await page.evaluate(() => { const w = window.roverlands.world, c = w.objects.find(o => o.id === w.sites.launch.control); window.roverlands.session.teleport(c.x, c.z + c.shape.hz + 2); });
  await until(page, () => /Skyreach sales desk/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
  await shot(page, 'desk');
  await press(page, 'KeyE', () => !!document.querySelector('[data-buy="rocket"]'));
  const buy = page.locator('[data-buy="rocket"]');
  await expect(buy).toBeVisible({ timeout: 10_000 });
  // an expensive buy asks twice ("Buy? 250,000"). (DOM clicks: under software GL the list's 3D thumbnails keep the page
  // so busy that a mouse click can wait for minutes; the handler is the same)
  await buy.dispatchEvent('click');
  await expect(buy).toContainText('Buy?');
  await buy.dispatchEvent('click');
  await until(page, () => window.roverlands.ui.net.last.profile?.profile?.owned.vehicles.includes('rocket'), null, 20_000);
  const P = await prof(page);
  expect(P.owned.vehicles).toContain('landing_pod');
  expect(P.gold).toBe(10000);
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.rl-shop'), null, 10_000);
  await page.waitForTimeout(400);

  await callAndBoard(page);
  await shot(page, 'aboard');
  await expect(page.locator('.rl-space-btn')).toHaveText('LAUNCH');
  await launch(page, 'd');
  // the orbit screen: the planet below and three choices
  await expect(page.locator('.rl-orbit')).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, 'orbit');
  let A = (await prof(page)).ach;
  expect(A.launch_rocket).toBeTruthy(); expect(A.orbit).toBeTruthy();
  await page.getByRole('button', { name: /Dock at Lantern Station/ }).click();
  await until(page, () => window.roverlands.place === 'station' && window.roverlands.session?.debug().space?.float, null, 120_000);
  expect(await page.evaluate(() => window.roverlands.world.map)).toBe('station');
  await page.waitForTimeout(1500);
  await shot(page, 'station-dock');
  A = (await prof(page)).ach; expect(A.docked).toBeTruthy(); expect(A.station_visit).toBeTruthy();

  // float: aim at the hub's middle and hold W (gentle: a few m/s), then down through the floor tunnel into the cupola
  const aimAt = (x, y, z) => page.evaluate(([x, y, z]) => { const s = window.roverlands.session, p = s.space.float.p; const dx = x - p[0], dy = y - p[1], dz = z - p[2], h = Math.hypot(dx, dz);
    s.cam.yaw = Math.atan2(dx, dz); s.cam.pitch = Math.max(-0.6, Math.min(1.25, Math.atan2(-dy, h))); }, [x, y, z]);
  const floatTo = async (x, y, z, room, timeout = 240_000) => {
    await page.keyboard.down('KeyW');
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      await aimAt(x, y, z);
      const d = await sp(page);
      if (d.float.room === room && Math.hypot(d.float.p[0] - x, d.float.p[1] - y, d.float.p[2] - z) < 1.6) break;
      await page.waitForTimeout(150);
    }
    await page.keyboard.up('KeyW');
    const d = await sp(page); expect(d.float.room).toBe(room);
  };
  const d0 = (await sp(page)).float;
  await floatTo(-3, 0, 0, 'hub');
  const d1 = (await sp(page)).float;
  expect(d1.p[0] - d0.p[0]).toBeGreaterThan(20);
  expect(Math.hypot(...d1.v)).toBeLessThan(3);
  await floatTo(0, -1.5, 0, 'hub');
  // Space next to the hub floor pushes off it: look down the cupola tunnel and kick
  await page.evaluate(() => { const s = window.roverlands.session; s.space.float.p = [0, -3.3, 0.4]; s.space.float.v = [0, 0, 0]; s.cam.pitch = 1.2; });
  await until(page, () => window.roverlands.session.debug().space.float.wall < 1.4, null, 5000);
  await press(page, 'Space', () => Math.hypot(...window.roverlands.session.debug().space.float.v) > 2);
  await floatTo(0, -9.4, 0, 'cupola');
  await page.waitForTimeout(800);
  await shot(page, 'station-cupola');
  expect(await page.evaluate(() => window.roverlands.session.hud().hint)).toMatch(/Cupola window/);
  // E grabs the nearest rail and holds you still; E again lets go
  await byRail(page, 'cupola');
  await until(page, () => window.roverlands.session.debug().space.float.wall < 2, null, 5000);
  await press(page, 'KeyE', () => window.roverlands.session.debug().space.float.held);
  await expect(page.locator('.rl-space-btn2')).toHaveText('LET GO');
  const held = (await sp(page)).float.p; await page.waitForTimeout(600);
  expect((await sp(page)).float.p).toEqual(held);
  await press(page, 'KeyE', () => !window.roverlands.session.debug().space.float.held);

  // home: back to the docking hatch, its menu, Head home -> the pod over the county
  await page.evaluate(() => { const s = window.roverlands.session, h = window.roverlands.world.station.spots.find(x => x.id === 'dock_hatch'); s.space.float.p = [h.x + 1, h.y, h.z]; s.space.float.v = [0, 0, 0]; });
  await until(page, () => /Docking hatch/.test(window.roverlands.session.hud().hint || ''), null, 5000);
  await press(page, 'KeyE', () => !!document.querySelector('.rl-spacemenu:not([hidden])'));
  await shot(page, 'station-menu');
  await page.getByRole('button', { name: /Head home/ }).click();
  await until(page, () => window.roverlands.place === 'county' && window.roverlands.world.map === 'county' && (() => { const s = window.roverlands.session; return s?.mySeat && s.ents.get(s.mySeat[0])?.kind === 'landing_pod'; })(), null, 180_000);
  await until(page, () => (window.roverlands.session.debug().space.pod?.heat || 0) > 0.3, null, 60_000);
  await shot(page, 'pod-reentry');
  // a little steering with the thrusters on the way down
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); await page.keyboard.up('KeyD');
  await until(page, () => window.roverlands.session.debug().space.pod?.chute, null, 300_000);
  await page.waitForTimeout(2500);
  await shot(page, 'pod-chute');
  await until(page, () => { const s = window.roverlands.session, lv = s.ents.get(s.mySeat[0]).veh.rb.linvel(); return Math.hypot(lv.x, lv.y, lv.z) < 15; }, null, 300_000);
  await lowerPod(page);
  await until(page, () => window.roverlands.session.debug().space.pod?.done, null, 300_000);
  await page.waitForTimeout(800);
  await shot(page, 'pod-touchdown');
  await until(page, () => window.roverlands.ui.net.last.profile?.profile?.ach?.pod_home, null, 10_000);
  expect(await page.evaluate(() => window.roverlands.session.debug().health.state)).toBe('ok');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('desktop: orbit -> the Moon: walk in low gravity, drive the rover by the pad; home from the pad and bail out of the pod', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } }, OWNER);
  await callAndBoard(page);
  await launch(page, null);
  await page.getByRole('button', { name: /Land on the Moon/ }).click();
  await until(page, () => window.roverlands.place === 'moon' && window.roverlands.world.map === 'moon' && window.roverlands.session?.walker?.enabled, null, 180_000);
  await until(page, () => [...window.roverlands.session.ents.values()].some(X => X.kind === 'moon_rover' && X.model), null, 30_000);
  await page.waitForTimeout(1500);
  await shot(page, 'moon-arrive');
  expect((await prof(page)).ach.moon_landing).toBeTruthy();
  // the Moon's gravity: a jump goes a long way up and comes down slowly
  const g = await page.evaluate(() => window.roverlands.session.phys.gravity); expect(g).toBeCloseTo(1.62, 2);
  const y0 = await page.evaluate(() => window.roverlands.session.walker.feet[1]);
  await page.keyboard.down('Space'); await page.waitForTimeout(400); await page.keyboard.up('Space');
  let top = y0; const t0 = Date.now();
  while (Date.now() - t0 < 6000) { top = Math.max(top, await page.evaluate(() => window.roverlands.session.walker.feet[1])); await page.waitForTimeout(60); }
  expect(top - y0).toBeGreaterThan(2.5);      // on the planet the same jump is ~0.7 m
  // the rover beside the pad: in, drive
  const rv = await page.evaluate(() => { const s = window.roverlands.session, f = s.walker.feet; let best = null; for (const X of s.ents.values()) if (X.kind === 'moon_rover') { const t = X.veh.rb.translation(), d = Math.hypot(t.x - f[0], t.z - f[2]); if (!best || d < best.d) best = { id: X.id, d, x: t.x, z: t.z }; } return best; });
  expect(rv.d).toBeLessThan(12);
  await page.evaluate(r => window.roverlands.session.teleport(r.x + 1.8, r.z + 0.5), rv);
  await until(page, () => /Get in Crater Crawler/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
  await page.waitForTimeout(800);
  await press(page, 'KeyE', () => { const s = window.roverlands.session; return s.mySeat && s.ents.get(s.mySeat[0])?.kind === 'moon_rover'; });
  const p0 = await page.evaluate(() => { const s = window.roverlands.session, t = s.ents.get(s.mySeat[0]).veh.rb.translation(); return [t.x, t.z]; });
  await page.keyboard.down('KeyW');
  await until(page, p => { const s = window.roverlands.session, t = s.ents.get(s.mySeat[0]).veh.rb.translation(); return Math.hypot(t.x - p[0], t.z - p[1]) > 12; }, p0, 120_000);
  await page.keyboard.up('KeyW');
  await shot(page, 'moon-rover');
  // out, back to the pad: its menu -> Head home; out of the pod high up = a bail-out and M9's parachute
  await press(page, 'KeyE', () => !window.roverlands.session.mySeat && window.roverlands.session.walker.enabled);
  await page.evaluate(() => { const L = window.roverlands.world.sites.landing; window.roverlands.session.teleport(L.x + 1, L.z + 1); });
  await until(page, () => /Greywatch Landing/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
  await press(page, 'KeyE', () => !!document.querySelector('.rl-spacemenu:not([hidden])'));
  await shot(page, 'moon-menu');
  await page.getByRole('button', { name: /Head home/ }).click();
  await until(page, () => window.roverlands.place === 'county' && (() => { const s = window.roverlands.session; return s?.mySeat && s.ents.get(s.mySeat[0])?.kind === 'landing_pod'; })(), null, 180_000);
  await until(page, () => (window.roverlands.session.debug().space.pod?.heat || 0) > 0.1, null, 120_000);
  await press(page, 'KeyE', () => !window.roverlands.session.mySeat);
  await until(page, () => ['fall', 'canopy'].includes(window.roverlands.session.debug().sky?.mode), null, 60_000);
  await until(page, () => window.roverlands.ui.net.last.profile?.profile?.ach?.pod_bail, null, 10_000);
  await page.waitForTimeout(800);
  await shot(page, 'pod-bail');
  expect(errors).toEqual([]);
  await ctx.close();
});

for (const [name, size] of [['phone402', { width: 402, height: 780 }], ['phone360', { width: 360, height: 740 }]]) {
  test(`${name}: LAUNCH, the orbit choices, PUSH / GRAB on the station and CHUTE in the pod are all on the screen and work`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, { viewport: size, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, OWNER);
    const inView = async sel => { const b = await page.locator(sel).boundingBox(); expect(b, sel).toBeTruthy(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(size.width); expect(b.y + b.height).toBeLessThanOrEqual(size.height); };
    await callAndBoard(page);
    await expect(page.locator('.rl-space-btn')).toHaveText('LAUNCH', { timeout: 20_000 });
    await inView('.rl-space-btn');
    await shot(page, name + '-aboard');
    await page.locator('.rl-space-btn').tap();
    await until(page, () => window.roverlands.session.debug().space.rocket?.count != null, null, 10_000);
    await until(page, () => window.roverlands.session.debug().space.rocket?.lit, null, 90_000);
    await page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]); const t = E.veh.rb.translation(), L = window.roverlands.world.sites.launch; E.veh.setDoor?.('stage', true); E.veh.rb.setTranslation({ x: t.x, y: L.y + 2985, z: t.z }, true); E.veh.rb.setLinvel({ x: 0, y: 110, z: 0 }, true); });
    await until(page, () => !!window.roverlands.orbit, null, 60_000);
    await page.waitForTimeout(1500);
    for (const b of await page.locator('.rl-orbit [data-pick]').all()) { const bb = await b.boundingBox(); expect(bb.y + bb.height).toBeLessThanOrEqual(size.height); expect(bb.x).toBeGreaterThanOrEqual(0); }
    await shot(page, name + '-orbit');
    await page.getByRole('button', { name: /Dock at Lantern Station/ }).tap();
    await until(page, () => window.roverlands.place === 'station' && window.roverlands.session?.debug().space?.float, null, 120_000);
    await byRail(page, 'dock');
    await until(page, () => !!document.querySelector('.rl-space-btn2:not([hidden])'), null, 20_000);
    await inView('.rl-space-btn'); await inView('.rl-space-btn2');
    await page.waitForTimeout(600);
    await shot(page, name + '-station');
    await page.locator('.rl-space-btn2').tap();
    await until(page, () => window.roverlands.session.debug().space.float.held, null, 20_000);
    await page.locator('.rl-space-btn').tap();
    await until(page, () => Math.hypot(...window.roverlands.session.debug().space.float.v) > 2, null, 20_000);
    // home through the hatch menu (tap), then CHUTE by hand
    await page.evaluate(() => { const s = window.roverlands.session, h = window.roverlands.world.station.spots.find(x => x.id === 'dock_hatch'); s.space.float.p = [h.x + 1, h.y, h.z]; s.space.float.v = [0, 0, 0]; s.space.openTravel('station'); });
    for (const b of await page.locator('.rl-spacemenu [data-pick]').all()) { const bb = await b.boundingBox(); expect(bb.y + bb.height).toBeLessThanOrEqual(size.height); }
    await page.getByRole('button', { name: /Head home/ }).tap();
    await until(page, () => window.roverlands.place === 'county' && (() => { const s = window.roverlands.session; return s?.mySeat && s.ents.get(s.mySeat[0])?.kind === 'landing_pod'; })(), null, 180_000);
    await until(page, () => !!document.querySelector('.rl-space-btn:not([hidden])'), null, 20_000);
    await inView('.rl-space-btn');
    await expect(page.locator('.rl-space-btn')).toHaveText('CHUTE');
    await page.waitForTimeout(1000);
    await shot(page, name + '-pod');
    await page.locator('.rl-space-btn').tap();
    await until(page, () => window.roverlands.session.debug().space.pod?.chute, null, 30_000);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
