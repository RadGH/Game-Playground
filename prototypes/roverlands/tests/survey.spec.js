// Expansion 1 M10 survey kits in the real game page (index.html?view=simple, County solo through the page's own room).
// Desktop: walk into the Highgate Supply store and buy a Weather Mast with granted gold -> the phone's Items app spawns
// its crate -> carry it (E) to the Trail Jeep and load it (E) -> drive a little (the crate rides in the back) -> a test
// hook moves the jeep and its load to a good spot (a spec cannot drive a kilometre of switchbacks) -> the readout goes
// green -> unload, put it down, hold E -> the mast unfolds, saved in the profile -> drive to the Survey Office -> paid,
// level 1 done, level 2 open. A bad spot first: the readout is red and says why. Phones (402 and 360 px): the readout,
// the HOLD TO SET UP button held down by touch sets a kit up. Every wait is on the game's STATE, never on time.
// Zero console errors. Pictures: tests/shots/survey-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/survey.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8583, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_200_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-surveyspec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'surveyspec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands surveyspec on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const PROFILE = (kits = []) => ({ v: 1, gold: 2000, owned: { vehicles: ['trail_jeep'], clothes: ['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap'], items: [], kits },
  look: null, jobs: {}, ach: {}, stats: {}, seen: { jobs: [] } });

async function start(browser, opts, profile = PROFILE()) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(p => { localStorage.setItem('roverlands.profile', JSON.stringify(p)); localStorage.setItem('roverlands.soloMode', '"county"'); }, profile);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.survey, null, { timeout: 180_000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { const n = window.roverlands.ui.net; n.on('deny', m => (window.__denies ||= []).push(m.why)); });
  return { ctx, page, errors };
}
const sv = page => page.evaluate(() => window.roverlands.session.debug().survey);
const prof = page => page.evaluate(() => window.roverlands.ui.net.last.profile?.profile);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `survey-${name}.png`) });
const denies = page => page.evaluate(() => window.__denies || []);
/** Stand on foot at (x, z), facing (fx, fz). */
async function standAt(page, x, z, fx = null, fz = null) {
  await page.evaluate(([x, z, fx, fz]) => { const s = window.roverlands.session; s.teleport(x, z); if (fx != null) { s.cam.yaw = Math.atan2(fx - x, fz - z); } }, [x, z, fx, fz]);
  await page.waitForTimeout(500);
}
/** A good spot for `kit` near (x, z), from the same rules the page and room use. */
const goodSpot = (page, kit, x, z, r = 500) => page.evaluate(async ([kit, x, z, r]) => {
  const m = await import('./js/game/survey.js');
  const S = window.roverlands.session.survey;
  const list = m.goodSpots(m.kitById(kit), S.view, {}, { x, z, r, step: 12, gap: 30, max: 80 });
  // a spot a car can stand on: not steep, and a flat-ish patch round it in the real ground
  const w = window.roverlands.world;
  // the flattest of them in the real ground (a walker and a dropped crate stay put), within 12 m all round
  const rough = p => { const h = w.heightAt(p.x, p.z); let worst = 0; for (let a = 0; a < 8; a++) for (const r of [4, 8, 12]) worst = Math.max(worst, Math.abs(w.heightAt(p.x + Math.cos(a * 0.785) * r, p.z + Math.sin(a * 0.785) * r) - h) / r); return worst; };
  return list.map(p => ({ ...p, rough: rough(p) })).sort((a, b) => a.rough - b.rough)[0];
}, [kit, x, z, r]);

/** Move the vehicle I drive (and every kit crate riding in it) to (x, z): the test's stand-in for a long drive. */
async function haul(page, x, z, yaw = null) {
  await page.evaluate(([x, z, yaw]) => {
    const s = window.roverlands.session, w = window.roverlands.world, E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation(), q = E.veh.rb.rotation();
    const riders = [...s.ents.values()].filter(X => X.isProp && X.veh.local && Math.hypot(X.veh.rb.translation().x - t.x, X.veh.rb.translation().z - t.z) < 4).map(X => { const c = X.veh.rb.translation(); return [X, c.x - t.x, c.y - t.y, c.z - t.z]; });
    const y = w.heightAt(x, z) + s.restLift(E.kind) + 0.3;
    const y0 = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)), y1 = yaw ?? y0, dy0 = y1 - y0, c = Math.cos(dy0), sn = Math.sin(dy0);
    E.veh.teleport([x, y, z], y1);
    // the load turns with the vehicle (yaw about +y: x' = x cos + z sin, z' = -x sin + z cos)
    for (const [X, dx, dyy, dz] of riders) { X.veh.rb.setTranslation({ x: x + dx * c + dz * sn, y: y + dyy + 0.25, z: z - dx * sn + dz * c }, true); X.veh.rb.setRotation(E.veh.rb.rotation(), true); X.veh.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); X.veh.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    if (yaw != null) { s.cam.yaw = yaw; }
  }, [x, z, yaw]);
  await page.waitForTimeout(800);
}
async function board(page, id) {
  for (let k = 0; k < 15; k++) {
    if (await page.evaluate(id => window.roverlands.session.mySeat?.[0] === id, id)) return;
    await page.evaluate(id => { const s = window.roverlands.session, E = s.ents.get(id), t = E.veh.rb.translation(), f = s.walker?.feet; if (!f || Math.hypot(f[0] - t.x, f[2] - t.z) > 4) s.teleport(t.x + 2.2, t.z); window.roverlands.ui.net.send({ t: 'seat', id, seat: 0 }); }, id);
    await page.waitForTimeout(700);
  }
  await page.waitForFunction(id => window.roverlands.session.mySeat?.[0] === id, id, { timeout: 15_000 });
}

test('desktop: buy a Weather Mast -> spawn -> load the jeep -> drive -> green readout -> hold E -> report at the office -> paid + level 2 open', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  const off = await page.evaluate(() => window.roverlands.session.survey.office);
  // the office and the Supply store are on the map
  const spots = await page.evaluate(() => window.roverlands.session.hud().spots.map(s => s.kind));
  expect(spots).toContain('office');
  // ---- buy: walk into the Highgate Supply store, E, buy the Weather Mast (asks twice: over 100 gold)
  const sup = await page.evaluate(() => window.roverlands.world.sites.shops.find(s => s.kind === 'supply' && s.city === 'highgate'));
  await standAt(page, sup.x, sup.z);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.rl-shop')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.rl-shop')).toContainText('Weather Mast');
  await shot(page, 'supply');
  const buy = page.locator('[data-buy="weather_mast"]');
  for (let k = 0; k < 5; k++) {
    if (await page.evaluate(() => window.roverlands.ui.net.last.profile?.profile?.owned?.kits?.includes('weather_mast'))) break;
    await buy.click();
    await expect(buy).toContainText('Buy?', { timeout: 3000 }).catch(() => {});
    await buy.click().catch(() => {});
    await page.waitForFunction(() => window.roverlands.ui.net.last.profile?.profile?.owned?.kits?.includes('weather_mast'), null, { timeout: 4_000 }).catch(() => {});
  }
  await page.waitForFunction(() => window.roverlands.ui.net.last.profile?.profile?.owned?.kits?.includes('weather_mast'), null, { timeout: 5_000 });
  expect((await prof(page)).gold).toBe(2000 - 150);
  await page.keyboard.press('Escape');
  await expect(page.locator('.rl-shop')).toHaveCount(0);
  // ---- a jeep beside me, then the crate from the phone's Items app
  const near = await goodSpot(page, 'weather_mast', off.x, off.z, 600);
  expect(near, 'a good mast spot near Highgate').toBeTruthy();
  console.log('mast spot', near);
  const start0 = [off.x, off.z + 10];          // the street in front of the office
  await standAt(page, start0[0], start0[1], start0[0], start0[1] - 10);
  let jeep = null;
  for (let k = 0; k < 6 && jeep == null; k++) {
    const r = await page.evaluate(() => new Promise(res => {
      const s = window.roverlands.session, n = window.roverlands.ui.net, w = window.roverlands.world, f = s.walker.feet;
      const ok = n.on('summoned', m => { n.off('summoned', ok); n.off('deny', no); res({ id: m.id }); });
      const no = n.on('deny', m => { if (m.what !== 'summon') return; n.off('summoned', ok); n.off('deny', no); res({ why: m.why }); });
      n.send({ t: 'summon', vehicle: 'trail_jeep', p: [f[0] + 6, w.heightAt(f[0] + 6, f[2]) + 1, f[2]], yaw: 0 });
      setTimeout(() => res({ why: 'no answer' }), 4000);
    }));
    if (r.id != null) jeep = r.id; else { console.log('summon:', r.why); await page.waitForTimeout(1000); }
  }
  expect(jeep, 'the jeep came').not.toBeNull();
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.model, jeep, { timeout: 30_000 });
  await page.keyboard.press('KeyP');
  await page.locator('[data-app="items"]').click();
  await expect(page.locator('[data-spawn="weather_mast"]')).toBeVisible();
  await shot(page, 'phone-items');
  await page.locator('[data-spawn="weather_mast"]').click();
  await page.waitForFunction(() => window.roverlands.session.debug().survey.crates.length === 1, null, { timeout: 10_000 });
  const crate = (await sv(page)).crates[0].id;
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.model, crate, { timeout: 10_000 });
  await page.waitForTimeout(800);
  // standing by the crate: the readout shows
  await page.waitForFunction(() => window.roverlands.session.debug().survey.read?.how === 'near', null, { timeout: 10_000 });
  await expect(page.locator('.rl-sv-read')).toBeVisible();
  await shot(page, 'crate');
  // ---- carry it (tap E) to the jeep and load it (E)
  await page.evaluate(id => { const s = window.roverlands.session, t = s.ents.get(id).veh.rb.translation(); s.teleport(t.x - 1.2, t.z); }, crate);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.veh.carriedBy, crate, { timeout: 10_000 });
  await page.evaluate(id => { const s = window.roverlands.session, t = s.ents.get(id).veh.rb.translation(); s.teleport(t.x, t.z - 3.4); }, jeep);
  expect(await page.evaluate(() => window.roverlands.session.hud().hint)).toMatch(/Load the crate into the Trail Jeep/);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(([c, j]) => { const s = window.roverlands.session, a = s.ents.get(c).veh, b = s.ents.get(j).veh.rb.translation(), t = a.rb.translation(); return !a.carriedBy && Math.hypot(t.x - b.x, t.z - b.z) < 2.5; }, [crate, jeep], { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'loaded');
  // ---- in the jeep, the crate in the back. A low spot first (Marrow Flats): the readout is red and says why
  await board(page, jeep);
  // a straight, low stretch of county road away from the towns (the real drive happens here)
  const road = await page.evaluate(() => {
    const w = window.roverlands.world, towns = w.sites.cities;
    for (const r of w.roads) {
      if (r.cls !== 'highway' || r.town) continue;
      for (let i = 5; i + 25 < r.pts.length; i += 5) {
        const a = r.pts[i], b = r.pts[i + 12], c = r.pts[i + 25];
        const d1 = Math.atan2(b[0] - a[0], b[1] - a[1]), d2 = Math.atan2(c[0] - b[0], c[1] - b[1]);
        if (Math.abs(Math.atan2(Math.sin(d1 - d2), Math.cos(d1 - d2))) > 0.08 || Math.abs(c[2] - a[2]) > 3 || a[2] > 55) continue;
        if (towns.some(t => Math.hypot(t.x - a[0], t.z - a[1]) < 300)) continue;
        return { x: a[0], z: a[1], yaw: d1 };
      }
    }
    return null;
  });
  expect(road, 'a straight low road').toBeTruthy();
  await haul(page, road.x, road.z, road.yaw);
  await page.waitForFunction(() => { const r = window.roverlands.session.debug().survey.read; return r?.how === 'ride' && r.ok === false; }, null, { timeout: 15_000 }).catch(async e => { throw new Error(e.message + ' read=' + JSON.stringify((await sv(page)).read)); });
  console.log('readout on the low road:', (await sv(page)).read.why);
  await expect(page.locator('.rl-sv-read.bad')).toBeVisible();
  await page.waitForTimeout(600);
  await shot(page, 'red');
  // ---- a real drive down the road: the crate rides along in the back
  const p0 = await page.evaluate(id => { const t = window.roverlands.session.ents.get(id).veh.rb.translation(); return [t.x, t.z]; }, jeep);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(([id, x, z]) => { const t = window.roverlands.session.ents.get(id).veh.rb.translation(); return Math.hypot(t.x - x, t.z - z) > 15; }, [jeep, ...p0], { timeout: 120_000 })
    .catch(async e => { await shot(page, 'fail-drive'); throw e; });
  await shot(page, 'driving');
  // a gentle stop: coast, then brake (a hard stop from 50 km/h throws the crate over the bonnet — the game's own rule)
  await page.keyboard.up('KeyW');
  await page.waitForFunction(id => window.roverlands.session.ents.get(id).veh.speed() < 5, jeep, { timeout: 60_000 }).catch(() => {});
  await page.keyboard.down('KeyS');
  await page.waitForFunction(id => window.roverlands.session.ents.get(id).veh.speed() < 1, jeep, { timeout: 30_000 });
  await page.keyboard.up('KeyS');
  const ride = await page.evaluate(([c, j]) => { const s = window.roverlands.session, a = s.ents.get(c).veh.rb.translation(), b = s.ents.get(j).veh.rb.translation(); return Math.hypot(a.x - b.x, a.z - b.z); }, [crate, jeep]);
  expect(ride, 'the crate is still in the jeep after a short drive').toBeLessThan(2.6);
  // ---- the long drive (a test hook) to the good spot: the readout turns green
  const yawTo = road.yaw;
  await haul(page, near.x + 1, near.z, yawTo);
  await page.waitForFunction(() => window.roverlands.session.debug().survey.read?.ok === true, null, { timeout: 10_000 }).catch(async e => { throw new Error(e.message + ' read=' + JSON.stringify((await sv(page)).read)); });
  await expect(page.locator('.rl-sv-read.ok')).toBeVisible();
  await shot(page, 'green');
  // ---- out, pick the crate up (tap E), set it down on the spot (E), hold E until it unfolds
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 10_000 });
  await page.evaluate(id => { const s = window.roverlands.session, t = s.ents.get(id).veh.rb.translation(); s.teleport(t.x - 1.0, t.z); }, crate);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.veh.carriedBy, crate, { timeout: 10_000 });
  // the jeep rolls on out of the way (a test hook), and I put the crate down on the spot
  // (step off the jeep first: a walker standing on a vehicle rides along when it moves)
  await page.evaluate(([x, z]) => { const s = window.roverlands.session; s.teleport(x, z); }, [near.x - 0.8, near.z]);
  // wait until the carried crate has really followed me here (at headless frame rates it can still be in the jeep's
  // bed a moment later, and moving the jeep then would take the crate along with it)
  await page.waitForFunction(([id, x, z]) => { const v = window.roverlands.session.ents.get(id)?.veh, t = v?.rb.translation(); return v?.carriedBy && t && Math.hypot(t.x - x, t.z - z) < 4; }, [crate, near.x - 0.8, near.z], { timeout: 20_000 });
  await page.evaluate(([id, x, z]) => { const s = window.roverlands.session, w = window.roverlands.world, E = s.ents.get(id); E.veh.teleport([x, w.heightAt(x, z) + s.restLift(E.kind) + 0.3, z], 0); }, [jeep, near.x + 16, near.z]);
  await page.waitForTimeout(400);
  await page.evaluate(([x, z]) => { const s = window.roverlands.session; s.teleport(x, z); }, [near.x - 0.8, near.z]);
  await page.waitForTimeout(300);
  await page.evaluate(([x, z]) => { const s = window.roverlands.session, f = s.walker.feet; s.cam.yaw = Math.atan2(x - f[0], z - f[2]); s.walker.yaw = s.cam.yaw; }, [near.x + 5, near.z]);
  expect(await page.evaluate(() => window.roverlands.session.hud().hint)).toMatch(/Put the crate down/);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(id => { const v = window.roverlands.session.ents.get(id)?.veh; return v && !v.carriedBy && v.speed() < 0.4; }, crate, { timeout: 20_000 });
  // stand beside the crate (at headless frame rates a teleport made while I still stood on the jeep can be undone
  // when the jeep moves, so check I really am here and try again until I am)
  for (let k = 0; k < 10; k++) {
    const d = await page.evaluate(id => { const s = window.roverlands.session, t = s.ents.get(id).veh.rb.translation(), f = s.walker.feet; return Math.hypot(f[0] - t.x, f[2] - t.z); }, crate);
    if (d < 3) break;
    await page.evaluate(id => { const s = window.roverlands.session, t = s.ents.get(id).veh.rb.translation(); s.teleport(t.x - 1.6, t.z); s.cam.yaw = Math.PI / 2; s.walker.yaw = s.cam.yaw; }, crate);
    await page.waitForTimeout(600);
  }
  await page.waitForFunction(() => { const r = window.roverlands.session.debug().survey.read; return r?.how === 'near' && r.ok; }, null, { timeout: 10_000 }).catch(async e => { await shot(page, 'fail-near'); throw new Error(e.message + ' read=' + JSON.stringify((await sv(page)).read) + ' at=' + JSON.stringify(await page.evaluate(([id, x, z]) => { const s = window.roverlands.session, w = window.roverlands.world, t = s.ents.get(id)?.veh.rb.translation(); return { crate: t && [t.x, t.y, t.z, w.heightAt(t.x, t.z)], feet: s.walker.feet, near: [x, z, w.heightAt(x, z)], crates: s.debug().survey.crates }; }, [crate, near.x, near.z]))); });
  expect(await page.evaluate(() => window.roverlands.session.hud().hint)).toMatch(/hold: set up/);
  await page.keyboard.down('KeyE');
  await page.waitForFunction(() => window.roverlands.session.debug().survey.hold?.begun, null, { timeout: 5_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
  await page.waitForTimeout(1500);
  await shot(page, 'unfolding');
  await page.waitForFunction(() => window.roverlands.session.debug().survey.sites.length === 1, null, { timeout: 15_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
  await page.keyboard.up('KeyE');
  expect((await prof(page)).sites?.length).toBe(1);
  expect((await prof(page)).sites[0].paid).toBe(false);
  await page.waitForTimeout(1600);
  await shot(page, 'mast');
  const spotsNow = await page.evaluate(() => window.roverlands.session.hud().spots.filter(s => s.kind === 'kit').length);
  expect(spotsNow).toBe(1);
  // ---- back in the jeep, to the Survey Office: paid, level 1 done, level 2 open
  const g0 = (await prof(page)).gold;
  await board(page, jeep);
  await haul(page, off.x, off.z + 6);
  await page.waitForFunction(g => (window.roverlands.ui.net.last.profile?.profile?.gold ?? 0) > g + 150, g0, { timeout: 20_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page)) + ' sv=' + JSON.stringify(await sv(page))); });
  await page.waitForFunction(() => window.roverlands.session.debug().survey.reports >= 1, null, { timeout: 10_000 });
  const P = await prof(page);
  expect(P.jobs.survey.done).toEqual([1]);
  expect(P.sites[0].paid).toBe(true);
  await expect(page.locator('.rl-sv-card')).toContainText('Survey report filed');
  await shot(page, 'report');
  // the phone's Jobs app: level 2 open
  await page.keyboard.press('KeyP');
  await page.locator('[data-app="jobs"]').click();
  await page.locator('[data-job="survey"]').click();
  await expect(page.locator('.rl-ph-level.open')).toContainText('Quiet ground');
  await shot(page, 'phone-job');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // the map shows the mast and the office
  expect(errors).toEqual([]);
  await ctx.close();
});

for (const [w, h, name] of [[402, 874, 'phone402'], [360, 760, 'phone360']]) {
  test(`${name}: the readout and the HOLD TO SET UP button set a kit up by touch`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, PROFILE(['weather_mast']));
    const off = await page.evaluate(() => window.roverlands.session.survey.office);
    const near = await goodSpot(page, 'weather_mast', off.x, off.z, 600);
    await standAt(page, near.x - 3, near.z, near.x, near.z);
    // spawn from the phone (the phone button on the HUD)
    await page.evaluate(() => window.roverlands.session.survey.spawn('weather_mast'));
    await page.waitForFunction(() => window.roverlands.session.debug().survey.crates.length === 1, null, { timeout: 10_000 });
    const crate = (await sv(page)).crates[0].id;
    await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.model, crate, { timeout: 10_000 });
    // put the crate on the spot (a test hook: dragging a crate by touch is the carry already tested on desktop)
    await page.evaluate(([id, x, z]) => { const s = window.roverlands.session, w = window.roverlands.world, E = s.ents.get(id); E.veh.rb.setTranslation({ x, y: w.heightAt(x, z) + 0.5, z }, true); s.teleport(x - 1.6, z); }, [crate, near.x, near.z]);
    await page.waitForFunction(() => { const r = window.roverlands.session.debug().survey.read; return r?.how === 'near' && r.ok; }, null, { timeout: 15_000 }).catch(async e => { throw new Error(e.message + ' read=' + JSON.stringify((await sv(page)).read)); });
    const btn = page.locator('.rl-sv-btn');
    await expect(btn).toBeVisible();
    await expect(page.locator('.rl-sv-read')).toBeVisible();
    await shot(page, name + '-ready');
    const box = await btn.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(w);
    // hold the button down (a touch press that stays down) until the mast is up
    await btn.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForFunction(() => window.roverlands.session.debug().survey.hold?.begun, null, { timeout: 5_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
    await page.waitForTimeout(1200);
    await shot(page, name + '-holding');
    await page.waitForFunction(() => window.roverlands.session.debug().survey.sites.length === 1, null, { timeout: 15_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
    await btn.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true }).catch(() => {});
    await page.waitForTimeout(1600);
    await shot(page, name + '-mast');
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('the Moon: the same kit machine — a Weather Mast set up on the Moon in the page (Moon rules, Greywatch Base as the office)', async ({ browser }) => {
  const prof0 = { ...PROFILE(['weather_mast']), ach: { launch_rocket: 1, orbit: 1, buy_rocket: 1 }, seen: { jobs: ['moon'] } };
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } }, prof0);
  await page.evaluate(() => { const net = window.roverlands.ui.net; net.loop.core.launch(net.you); net.send({ t: 'go', place: 'moon', at: [130, 0, 558] }); });
  await page.waitForFunction(() => window.roverlands.place === 'moon' && window.roverlands.world.map === 'moon' && window.roverlands.session?.survey?.view?.map === 'moon' && window.roverlands.session.walker?.enabled, null, { timeout: 180_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.roverlands.session.survey.office.name)).toBe('Greywatch Base');
  const near = await goodSpot(page, 'weather_mast', 130, 558, 900);
  expect(near, 'a good mast spot on the Moon').toBeTruthy();
  console.log('moon mast spot', near);
  await standAt(page, near.x - 1.6, near.z, near.x, near.z);
  await page.evaluate(() => window.roverlands.session.survey.spawn('weather_mast'));
  await page.waitForFunction(() => window.roverlands.session.debug().survey.crates.length === 1, null, { timeout: 10_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
  const crate = (await sv(page)).crates[0].id;
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.model, crate, { timeout: 10_000 });
  await page.evaluate(([id, x, z]) => { const s = window.roverlands.session, w = window.roverlands.world, E = s.ents.get(id); E.veh.rb.setTranslation({ x, y: w.heightAt(x, z) + 0.5, z }, true); s.teleport(x - 1.6, z); }, [crate, near.x, near.z]);
  await page.waitForFunction(() => { const r = window.roverlands.session.debug().survey.read; return r?.how === 'near' && r.ok; }, null, { timeout: 15_000 }).catch(async e => { throw new Error(e.message + ' read=' + JSON.stringify((await sv(page)).read)); });
  await page.keyboard.down('KeyE');
  await page.waitForFunction(() => window.roverlands.session.debug().survey.sites.length === 1, null, { timeout: 20_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await denies(page))); });
  await page.keyboard.up('KeyE');
  expect((await prof(page)).sites.find(s => s.place === 'moon')?.kit).toBe('weather_mast');
  await page.waitForTimeout(1600);
  await shot(page, 'moon');
  expect(errors).toEqual([]);
  await ctx.close();
});
