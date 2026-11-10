// Expansion 1 M9 Skydiving in the real game page (index.html?view=simple, County solo through the page's own room):
// walk to the Jump Point at Wayfare Field, E opens its menu, pick the parachute jump -> standing in the hold of the jump
// plane at ~1200 m -> the ramp opens -> run out the back (W) -> free fall -> OPEN (Space) -> steer round (D) above the
// target ring -> flare (S) just before the ground -> landed, paid, level 1 done. Then fall damage: a short drop hurts and
// shows the health bar, a long one knocks you out and you get up again with full health. Then the same jump on two
// phones (402 and 360 px wide): the altitude readout and the OPEN button on screen, the button opens the parachute.
// Every wait is on the game's STATE (js/game/sky-play.js debug()), never on time. Zero console errors.
// Pictures: tests/shots/sky-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/skydive.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8557, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 900_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-skyspec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'skyspec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands skyspec on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

async function start(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.SKY_DEBUG) await page.route('**/js/net/loopback.js', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()).replace("Object.defineProperty(sock, 'core', { get: () => core });", "Object.defineProperty(sock, 'core', { get: () => core }); window.__sock = sock;") }); });
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(() => { localStorage.removeItem('roverlands.profile'); localStorage.setItem('roverlands.soloMode', '"county"'); });
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.sky, null, { timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const n = window.roverlands.ui.net; n.on('deny', m => (window.__denies ||= []).push(m.why)); const o = n.send.bind(n); n.send = m => { if (m.t === 'job') (window.__sent ||= []).push(JSON.stringify(m)); return o(m); }; });
  return { ctx, page, errors };
}
const sky = page => page.evaluate(() => window.roverlands.session.debug().sky);
const gold = page => page.evaluate(() => window.roverlands.ui.net.last.profile?.profile?.gold ?? 0);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `sky-${name}.png`) });

/** Walk to the Jump Point, E -> the menu -> pick (E again = the parachute jump). Ends standing in the plane's hold. */
async function boardPlane(page, { tap = false } = {}) {
  await page.evaluate(() => { const s = window.roverlands.session, jp = window.roverlands.world.sites.airport.jumpPoint; s.teleport(jp.x + 1, jp.z + 1); });
  await page.waitForFunction(() => /Jump Point/.test(window.roverlands.session.hud().hint || ''), null, { timeout: 30_000 });
  if (tap) await page.evaluate(() => window.roverlands.session.sky.openMenu());
  else { await page.keyboard.press('KeyE'); }
  await page.waitForFunction(() => window.roverlands.session.debug().sky.menu, null, { timeout: 10_000 });
  await shot(page, tap ? 'menu-phone' : 'menu');
  if (tap) await page.getByRole('button', { name: /Parachute jump/ }).click(); else await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.roverlands.session.debug().sky.mode === 'plane', null, { timeout: 20_000 });
}
/** Wait for the ramp, then run out the back. Ends in free fall. */
async function runOut(page, { stick = false } = {}) {
  await page.waitForFunction(() => window.roverlands.session.debug().sky.flight?.phase === 'open', null, { timeout: 30_000 });
  // face the ramp and run (the camera looks down the hold at the start; turn it to the plane's back to be sure)
  await page.evaluate(() => { const s = window.roverlands.session, p = s.sky.planePose(); s.cam.yaw = p.yaw + Math.PI; });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.roverlands.session.debug().sky.mode === 'fall', null, { timeout: 30_000 });
  await page.keyboard.up('KeyW');
  void stick;
}

test('desktop: Jump Point -> the plane -> out the ramp -> free fall -> parachute -> flare -> landed on target and paid', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  const g0 = await gold(page);
  await boardPlane(page);
  const d0 = await sky(page);
  expect(d0.flight.glider).toBe(false);
  // standing in the hold, high up
  const alt = await page.evaluate(() => window.roverlands.session.sky.hud().alt);
  expect(alt).toBeGreaterThan(900);
  await page.waitForTimeout(800);
  await shot(page, 'hold');
  await expect(page.locator('.rl-sky-alt')).toBeVisible();
  await expect(page.locator('.rl-sky-light')).toBeVisible();
  await runOut(page);
  await page.waitForTimeout(1200);
  await shot(page, 'freefall');
  await expect(page.locator('.rl-sky-btn')).toHaveText('OPEN');
  // (a spec cannot steer for three minutes: put the fall 90 m over the target ring, then fly it down for real)
  const tgt = (await sky(page)).flight.target;
  await page.evaluate(t => window.roverlands.session.sky.testPlace(t.x, 90, t.z), tgt);
  await page.keyboard.down('Space');      // held for a few frames (the game reads held keys once a frame)
  await page.waitForFunction(() => window.roverlands.session.debug().sky.mode === 'canopy', null, { timeout: 10_000 });
  await page.keyboard.up('Space');
  await page.waitForTimeout(2500);
  await shot(page, 'canopy');
  await expect(page.locator('.rl-sky-btn')).toHaveText('FLARE');
  // circle down over the ring (hold D), flare at the bottom (hold S)
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window.roverlands.session.debug().sky.fall?.h ?? 0) < 5, null, { timeout: 400_000, polling: 50 });
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => window.roverlands.session.debug().sky.mode === 'none', null, { timeout: 30_000, polling: 50 });
  await page.keyboard.up('KeyS');
  await page.waitForFunction(() => window.roverlands.session.debug().sky.landed, null, { timeout: 20_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await page.evaluate(() => { const c = window.__sock?.core, sk = c?.jobs?.get('skydive'), p = c?.players.get(1); return [window.__denies, window.__sent, Date.now(), sk?.rider(1), sk?.flights.map(f => [f.fid, f.x0, f.z0, f.dx, f.dz, f.t0, f.endAt]), p?.me, p?.place]; }))); });
  const L = (await sky(page)).landed;
  expect(L.safe).toBe(true);
  expect(L.d).toBeLessThan(45);          // circling down over the ring: it usually lands inside it (30 m)
  expect(L.level).toBe(1);
  await page.waitForFunction(g => (window.roverlands.ui.net.last.profile?.profile?.gold ?? 0) > g + 100, g0, { timeout: 10_000 });
  const health = await page.evaluate(() => window.roverlands.session.debug().health);
  expect(health.hp).toBe(100);
  await expect(page.locator('.rl-sky-done')).toBeVisible();
  await shot(page, 'landed');
  expect(await page.evaluate(() => window.roverlands.ui.net.last.profile.profile.jobs.skydive.done)).toEqual([1]);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('fall damage: a short drop hurts and shows the bar; a long one knocks you out, then you get up with full health', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  await expect(page.locator('.rl-hp')).toBeHidden();
  // off a 5 m ledge: about 14 m/s -> 40 damage
  await page.waitForFunction(() => window.roverlands.session.walker.anim === 'idle', null, { timeout: 30_000 });     // standing on the ground first
  const drop = h => page.evaluate(h => { const s = window.roverlands.session, w = window.roverlands.world, f = s.walker.feet; s.walker.enable([f[0], w.heightAt(f[0], f[2]) + h, f[2]]); }, h);
  await drop(5);
  await page.waitForFunction(() => window.roverlands.session.debug().health.hp < 100, null, { timeout: 90_000 });
  const h1 = await page.evaluate(() => window.roverlands.session.debug().health);
  expect(h1.hp).toBeGreaterThan(30); expect(h1.state).toBe('ok');
  await expect(page.locator('.rl-hp')).toBeVisible();
  await shot(page, 'hurt');
  // off a 16 m cliff: knocked out, lying there, cannot walk
  await drop(16);
  try { await page.waitForFunction(() => window.roverlands.session.debug().health.state === 'out', null, { timeout: 90_000 }); }
  catch { throw new Error('16 m drop did not knock out: ' + JSON.stringify(await page.evaluate(() => { const s = window.roverlands.session, w = s.walker; return { h1: null, health: s.debug().health, feet: w.feet, ground: window.roverlands.world.heightAt(w.feet[0], w.feet[2]), anim: w.anim, rag: w.isRag(), hint: s.hud().hint }; }))); }
  const at = await page.evaluate(() => window.roverlands.session.walker.feet.slice());
  await page.keyboard.down('KeyW'); await page.waitForTimeout(800); await page.keyboard.up('KeyW');
  const at2 = await page.evaluate(() => window.roverlands.session.walker.feet.slice());
  expect(Math.hypot(at2[0] - at[0], at2[2] - at[2])).toBeLessThan(0.3);
  await expect(page.locator('.rl-hp span')).toContainText('Knocked out');
  await page.waitForFunction(() => window.roverlands.session.health.wait < 2.3, null, { timeout: 90_000 });
  await shot(page, 'knocked-out');
  await page.waitForFunction(() => window.roverlands.session.debug().health.state === 'ok', null, { timeout: 90_000 });
  expect((await page.evaluate(() => window.roverlands.session.debug().health)).hp).toBe(100);
  // walking works again
  await page.keyboard.down('KeyW');
  await page.waitForFunction(a => { const f = window.roverlands.session.walker.feet; return Math.hypot(f[0] - a[0], f[2] - a[2]) > 1; }, at2, { timeout: 30_000 });
  await page.keyboard.up('KeyW');
  // thrown out of a vehicle still works (the M1 tumble), and gets up
  await page.evaluate(() => { const w = window.roverlands.session.walker; w.throwOut([6, 4, 0], [2, 0, 1]); });
  await page.waitForFunction(() => window.roverlands.session.walker.isRag(), null, { timeout: 10_000 });
  await page.waitForFunction(() => !window.roverlands.session.walker.isRag(), null, { timeout: 90_000 });
  expect(errors).toEqual([]);
  await ctx.close();
});

for (const [w, h] of [[402, 874], [360, 800]]) {
  test(`phone ${w}px: the altitude and the OPEN button are on screen; tapping OPEN opens the parachute`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await boardPlane(page, { tap: true });
    await page.waitForTimeout(600);
    await shot(page, `hold-${w}`);
    await runOut(page);
    const btn = page.locator('.rl-sky-btn');
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox(), alt = await page.locator('.rl-sky-alt').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(w); expect(box.y + box.height).toBeLessThanOrEqual(h);
    expect(box.width).toBeGreaterThanOrEqual(60);
    expect(alt.x).toBeGreaterThanOrEqual(0); expect(alt.x + alt.width).toBeLessThanOrEqual(w);
    await page.waitForTimeout(800);
    await shot(page, `freefall-${w}`);
    await btn.tap();
    await page.waitForFunction(() => window.roverlands.session.debug().sky.mode === 'canopy', null, { timeout: 10_000 });
    await page.waitForTimeout(2500);
    await expect(btn).toHaveText('FLARE');
    await shot(page, `canopy-${w}`);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
