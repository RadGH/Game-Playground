// Expansion 1 M12 — Moon Work in the real game page (index.html?view=simple, County solo through the page's own room).
// Test doors only for the trip (a spec cannot fly the rocket every time; space.spec.js does that): the profile has the
// launch achievement (as the real launch gives it), the page's room puts me in orbit (core.launch, the same door
// room tests use), then the real `go` lands me at Greywatch Landing beside a Crater Crawler. Then, in the rover:
// drive up to a glowing sample, T swings the arm (three times), stop at the Sample Drop -> paid + level 1; take a run
// at the Hopper Ramp with W -> the room times the jump and scores it; stop in the Greywatch supply yard -> crates
// load, stop at Farside Depot -> delivered and paid. Every wait is on the game's STATE (session.moon.debug(), the
// profile), never on time. Then phones (402 + 360 px): the HUD line, the phone's Moon Work page. Zero console errors.
// Pictures: tests/shots/moon-jobs-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/moon-jobs.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8579, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_200_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-moonjobs-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'moonjobs'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands moonjobs on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const PROFILE = { v: 1, gold: 5000, owned: { vehicles: ['trail_jeep', 'rocket', 'landing_pod'], clothes: ['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap'], items: [], kits: [] },
  look: null, jobs: {}, ach: { launch_rocket: 1, orbit: 1, buy_rocket: 1 }, stats: {}, seen: { jobs: ['moon'] } };

const until = (page, fn, arg, timeout = 60_000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const md = page => page.evaluate(() => window.roverlands.session?.moon?.debug() || null);
const prof = page => page.evaluate(() => window.roverlands.ui.net.last.profile?.profile || null);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `moon-jobs-${name}.png`) });
async function press(page, key, check, tries = 4, arg = null) {
  for (let i = 0; i < tries; i++) {
    await page.keyboard.down(key); await page.waitForTimeout(350); await page.keyboard.up(key);
    try { await until(page, check, arg, 5000); return; } catch { /* the room had not heard where I am yet: again */ }
  }
  const why = await page.evaluate(() => ({ moon: window.roverlands.session?.moon?.debug(), toasts: window.roverlands.session?.hud().toasts, hint: window.roverlands.session?.hud().hint }));
  throw new Error(`${key} never did it: ${JSON.stringify(why).slice(0, 1500)}`);
}

/** Solo County, then the test door to orbit and the real `go` to the Moon. */
async function toMoon(browser, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(p => { localStorage.setItem('roverlands.profile', JSON.stringify(p)); localStorage.setItem('roverlands.soloMode', '"county"'); }, PROFILE);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await until(page, () => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker, null, 180_000);
  await page.waitForTimeout(3500);                   // the start banner goes
  await page.evaluate(() => { const net = window.roverlands.ui.net; net.loop.core.launch(net.you); net.send({ t: 'go', place: 'moon', at: [130, 0, 558] }); });
  await until(page, () => window.roverlands.place === 'moon' && window.roverlands.world.map === 'moon' && window.roverlands.session?.moon && window.roverlands.session.walker?.enabled, null, 180_000);
  await until(page, () => [...window.roverlands.session.ents.values()].some(X => X.kind === 'moon_rover' && X.model), null, 30_000);
  await until(page, () => window.roverlands.session.moon.debug().rocks > 0 && window.roverlands.ui.net.loop.core.jobs.get('moon') && window.roverlands.world.sites, null, 10_000);
  return { ctx, page, errors };
}
/** Walk up to the nearest rover and E into the driver's seat. */
async function board(page) {
  const rv = await page.evaluate(() => { const s = window.roverlands.session, f = s.walker.feet; let best = null; for (const X of s.ents.values()) if (X.kind === 'moon_rover') { const t = X.veh.rb.translation(), d = Math.hypot(t.x - f[0], t.z - f[2]); if (!best || d < best.d) best = { id: X.id, d, x: t.x, z: t.z }; } return best; });
  await page.evaluate(r => window.roverlands.session.teleport(r.x + 1.8, r.z + 0.5), rv);
  await until(page, () => /Get in Crater Crawler/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
  await page.waitForTimeout(600);
  await press(page, 'KeyE', () => { const s = window.roverlands.session; return s.mySeat && s.mySeat[1] === 0 && s.ents.get(s.mySeat[0])?.kind === 'moon_rover'; });
  await until(page, () => { const s = window.roverlands.session; return s.ents.get(s.mySeat[0]).veh.local; });
}
/** Put my rover at (x, z) facing `yaw`, stopped, and let it settle. */
async function park(page, x, z, yaw = 0) {
  await page.evaluate(([x, z, yaw]) => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]), w = window.roverlands.world;
    E.veh.teleport([x, w.heightAt(x, z) + s.restLift('moon_rover') + 0.3, z], yaw); E.veh.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); E.veh.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }, [x, z, yaw]);
  await until(page, () => { const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]); return E.veh.grounded() && E.veh.speed() < 0.6; }, null, 20_000);
}

test('desktop: land on the Moon, three samples in the rover\'s bin -> the Sample Drop pays; a ramp jump is scored; a supply crate to Farside', async ({ browser }) => {
  const { ctx, page, errors } = await toMoon(browser, { viewport: { width: 1280, height: 720 } });
  await shot(page, 'arrive');
  await board(page);
  const M = await page.evaluate(() => window.roverlands.session.moon.sites);
  const rocks = await page.evaluate(() => window.roverlands.session.moon.test.rocks());
  // ---- samples: the three rocks of the nearest sites to the base (Rille Bend + Bright Pit are both close)
  const pick = rocks.filter(r => ['rille_bend', 'bright_pit'].includes(M.samples[r.site].id)).slice(0, 3);
  for (const [i, r] of pick.entries()) {
    await park(page, r.x + 2.6, r.z, -Math.PI / 2);
    await until(page, () => /grab the sample/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
    if (i === 0) await shot(page, 'sample-arm');
    await press(page, 'KeyT', n => (window.roverlands.session.moon.debug().bins[0]?.samples.length || 0) >= n, 4, i + 1);
  }
  await shot(page, 'bin-full');
  const g0 = (await prof(page)).gold;
  await park(page, M.drop.x + 2, M.drop.z + 2, 0);
  await until(page, () => (window.roverlands.ui.net.last.profile?.profile?.jobs?.moon?.done || []).includes(1), null, 30_000);
  const p1 = await prof(page);
  expect(p1.gold).toBeGreaterThan(g0 + 250);
  expect(p1.ach.moon_sample).toBeTruthy();
  expect((await md(page)).bins.length).toBe(0);
  await page.waitForTimeout(400);
  await shot(page, 'samples-paid');
  // ---- a jump: a run at the first Hopper Ramp (north of the base: up the ramp is north)
  const ramp = M.ramps[0];
  await park(page, ramp.x, ramp.z + 45, ramp.yaw);
  await page.keyboard.down('KeyW');
  try { await until(page, () => window.roverlands.session.moon.debug().jump.state === 'air', null, 60_000); } finally { /* keep the gas on through the air */ }
  await page.waitForTimeout(500);
  await shot(page, 'jump-air');
  await page.keyboard.up('KeyW');
  await until(page, () => !!window.roverlands.session.moon.debug().lastJump, null, 60_000).catch(async e => {
    const d = await page.evaluate(() => ({ moon: window.roverlands.session.moon.debug(), toasts: window.roverlands.session.hud().toasts, flights: [...window.roverlands.ui.net.loop.core.jobs.get('moon').flights], ent: window.roverlands.session.debug().ents.find(x => x.kind === 'moon_rover' && x.local) }));
    throw new Error('no jump scored: ' + JSON.stringify(d).slice(0, 2500));
  });
  const J = (await md(page)).lastJump;
  console.log('jump', JSON.stringify(J), JSON.stringify((await md(page)).jump));
  expect(J.dist).toBeGreaterThan(10);
  expect(J.air).toBeGreaterThan(1);
  expect(J.gold).toBeGreaterThan(0);
  await shot(page, 'jump-scored');
  // ---- a supply run: stop in the Greywatch supply yard (crates load), then at Farside Depot (delivered)
  const G = M.yards.find(y => y.id === 'greywatch'), F = M.yards.find(y => y.id === 'farside');
  await park(page, G.x + 4, G.z + 2, 0);
  await until(page, () => (window.roverlands.session.moon.debug().bins[0]?.crates || 0) >= 1, null, 30_000);
  await page.waitForTimeout(500);
  await shot(page, 'crates-loaded');
  const g1 = (await prof(page)).gold;
  await park(page, F.x + 3, F.z + 2, Math.PI);
  await until(page, () => window.roverlands.session.moon.debug().bins.length === 0, null, 30_000);
  const p2 = await prof(page);
  expect(p2.gold).toBeGreaterThan(g1 + 150);
  expect(p2.ach.moon_farside).toBeTruthy();
  await shot(page, 'farside-delivered');
  // the dust: wheels on the regolith threw some up while driving
  expect((await md(page)).dust).toBeGreaterThan(0);
  console.log('moon debug', JSON.stringify({ ...(await md(page)), bins: undefined }));
  expect(errors).toEqual([]);
  await ctx.close();
});

for (const width of [402, 360]) {
  test(`phone ${width}: the HUD line and the phone's Moon Work page fit`, async ({ browser }) => {
    const { ctx, page, errors } = await toMoon(browser, { viewport: { width, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await board(page);
    const M = await page.evaluate(() => window.roverlands.session.moon.sites);
    const r = (await page.evaluate(() => window.roverlands.session.moon.test.rocks())).find(q => M.samples[q.site].id === 'bright_pit');
    await park(page, r.x + 2.6, r.z, -Math.PI / 2);
    await until(page, () => /grab the sample/.test(window.roverlands.session.hud().hint || ''), null, 20_000);
    // the HITCH button is there for the arm, inside the screen
    const hitch = page.locator('.rl-touch [data-k="hitch"], .rl-touch .rl-tbtn-hitch').first();
    await page.waitForTimeout(500);
    await shot(page, `phone-${width}-arm`);
    expect(await hitch.count()).toBe(1);
    {
      const bb = await hitch.boundingBox();
      expect(bb && bb.x >= 0 && bb.x + bb.width <= width).toBeTruthy();
      await hitch.dispatchEvent('pointerdown'); await page.waitForTimeout(250); await hitch.dispatchEvent('pointerup');
      await until(page, () => (window.roverlands.session.moon.debug().bins[0]?.samples.length || 0) >= 1, null, 15_000);      // the phone's HITCH button swings the arm
    }
    await page.evaluate(() => window.roverlands.ui.openPhone('jobs'));
    await page.locator('[data-job="moon"]').dispatchEvent('click');
    await expect(page.locator('.rl-ph-level', { hasText: 'Rock samples' })).toBeVisible();
    await page.waitForTimeout(300);
    const over = await page.evaluate(() => [...document.querySelectorAll('.rl-phone *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map(e => e.className).slice(0, 5));
    expect(over).toEqual([]);
    await shot(page, `phone-${width}-job`);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
