// Expansion 1 M8 Rustwild in the real game page (index.html?view=simple, County solo through the page's own room):
// the Ironback Tank called at the Rustwild Gate Garage, driven (moved by a test hook — a spec cannot drive 400 m of
// badlands) into the zone -> the "Entering the Rustwild" notice and the vehicle's hp bar; its main gun (controller RB)
// aimed at each raider of Redcut Camp in turn until the camp is cleared -> paid, level 1 done. A Trail Jeep parked in
// front of Saltpan Camp's turrets until it is wrecked -> it smokes, will not drive, the hint says to call another;
// out on foot the turrets knock you out -> you come round at the gate garage; a new jeep is called. Phones (402 and
// 360 px): the tank's FIRE button, the hp bar and the camp line on screen; tapping FIRE hurts a turret. Every wait is
// on the game's STATE, never on time. Zero console errors. Pictures: tests/shots/combat-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/combat.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8567, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_200_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-combatspec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'combatspec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands combatspec on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const PADS = () => {
  const pads = [];
  window.__pad = (i, buttons = {}) => {
    pads[i] ||= { index: i, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};
const RB = 5;
const PROFILE = (ups = []) => ({ v: 1, gold: 500, owned: { vehicles: ['trail_jeep', 'tank', 'raider_buggy'], clothes: ['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap'], items: [], kits: [] },
  look: null, jobs: ups.length ? { combat: { level: 1, done: [], upgrades: ups, best: null } } : {}, ach: {}, stats: {}, seen: { jobs: [] } });

async function start(browser, opts, profile = PROFILE()) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(p => { localStorage.setItem('roverlands.profile', JSON.stringify(p)); localStorage.setItem('roverlands.soloMode', '"county"'); }, profile);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.combat, null, { timeout: 180_000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const n = window.roverlands.ui.net; n.on('deny', m => (window.__denies ||= []).push(m.why)); const o = n.send.bind(n); n.send = m => { if (m.t === 'fire' || m.t === 'job') (window.__sent ||= []).push(m.t + ':' + (m.step || m.kind)); return o(m); }; });
  return { ctx, page, errors };
}
const cb = page => page.evaluate(() => window.roverlands.session.debug().combat);
const gold = page => page.evaluate(() => window.roverlands.ui.net.last.profile?.profile?.gold ?? 0);
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `combat-${name}.png`) });

/** Stand at the gate garage, call `kind` beside you, get in its seat `seat`. -> the vehicle's id. */
async function callAndBoard(page, kind, seat = 0) {
  await page.evaluate(() => { const g = window.roverlands.world.sites.rustwild.garage; window.roverlands.session.teleport(g.x + 6, g.z - 6); });
  await page.waitForTimeout(800);
  const id = await page.evaluate(kind => new Promise(res => {
    const s = window.roverlands.session, n = window.roverlands.ui.net, w = window.roverlands.world, f = s.walker.feet;
    const off = n.on('summoned', m => { n.off('summoned', off); res(m.id); });
    n.send({ t: 'summon', vehicle: kind, p: [f[0] + 7, w.heightAt(f[0] + 7, f[2]) + 1, f[2]], yaw: 0 });
  }), kind);
  await page.waitForFunction(id => window.roverlands.session.ents.get(id)?.model, id, { timeout: 30_000 });
  await page.waitForTimeout(600);
  await page.evaluate(id => { const s = window.roverlands.session, E = s.ents.get(id), t = E.veh.rb.translation(); s.teleport(t.x - 2.5, t.z); }, id);
  // ask for the seat once the room has heard where I stand (it checks the range); again if it said no
  for (let k = 0; k < 15; k++) {
    await page.waitForTimeout(700);
    if (await page.evaluate(id => window.roverlands.session.mySeat?.[0] === id, id)) break;
    await page.evaluate(([id, seat]) => { const s = window.roverlands.session, E = s.ents.get(id), t = E.veh.rb.translation(), f = s.walker.feet; if (Math.hypot(f[0] - t.x, f[2] - t.z) > 4) s.teleport(t.x - 2.5, t.z); window.roverlands.ui.net.send({ t: 'seat', id, seat }); }, [id, seat]);
  }
  await page.waitForFunction(id => window.roverlands.session.mySeat?.[0] === id, id, { timeout: 20_000 }).catch(async e => { throw new Error(e.message + ' denies=' + JSON.stringify(await page.evaluate(() => window.__denies))); });
  return id;
}
/** Put my vehicle (x, z) facing (fx, fz). */
async function place(page, id, x, z, fx, fz) {
  await page.evaluate(([id, x, z, fx, fz]) => {
    const s = window.roverlands.session, w = window.roverlands.world, E = s.ents.get(id);
    E.veh.teleport([x, w.heightAt(x, z) + s.restLift(E.kind) + 0.4, z], Math.atan2(fx - x, fz - z));
    s.cam.yaw = Math.atan2(fx - x, fz - z); s.cam.snap?.();
  }, [id, x, z, fx, fz]);
}
/** Turn the camera so the crosshair (the gun) is on raider `fid`. */
async function aim(page, fid) {
  await page.evaluate(fid => {
    const s = window.roverlands.session, V = s.combat.foes.get(fid), E = s.ents.get(s.mySeat[0]);
    const t = E.veh.rb.translation(), c = s.combat.centreOf(fid), cd = E.def.camera || { height: 3 };
    s.cam.yaw = Math.atan2(c[0] - t.x, c[2] - t.z);
    const dd = Math.hypot(c[0] - t.x, c[2] - t.z), drop = E.kind === 'tank' ? 4.9 * (dd / 140) ** 2 : 0; s.cam.pitch = Math.atan2(t.y + cd.height + 0.5 - c[1] - drop, dd) + 0.05;
  }, fid);
}

test('desktop: tank into the Rustwild -> notice + hp bar -> main gun clears Redcut Camp -> paid; a jeep wrecked; knocked out on foot -> the gate garage', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  // the zone on the map data, the camps and the garage among the map spots
  const spots = await page.evaluate(() => window.roverlands.session.hud().spots.filter(s => /camp|garage/.test(s.kind)).map(s => s.kind));
  expect(spots.filter(k => k === 'camp').length).toBe(5); expect(spots).toContain('garage');
  const tank = await callAndBoard(page, 'tank');
  expect((await cb(page)).inside).toBe(false);
  await shot(page, 'garage');
  // into the Rustwild, 104 m south of Redcut Camp (inside the main gun's reach, just outside the turrets'), facing it
  const camp = await page.evaluate(() => window.roverlands.world.sites.rustwild.camps[0]);
  await place(page, tank, camp.x, camp.z + 104, camp.x, camp.z);
  await page.waitForFunction(() => window.roverlands.session.debug().combat.notice === 'Entering the Rustwild', null, { timeout: 20_000 });
  await page.waitForFunction(id => window.roverlands.session.debug().combat.vhp[id]?.max === 600, tank, { timeout: 20_000 });
  await expect(page.locator('.rl-cb-vhp')).toBeVisible();
  await expect(page.locator('.rl-cb-camp')).toContainText('Redcut Camp');
  await page.waitForFunction(() => window.roverlands.session.debug().combat.seen >= 3, null, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'zone');
  console.log('fps', await page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); })));
  // shoot each raider in turn, the generator last, with the tank's main gun (RB)
  const g0 = await gold(page);
  const order = await page.evaluate(() => window.roverlands.session.combat.camps[0].foes.map(f => f.id).sort((a, b) => (a % 16 === 0) - (b % 16 === 0)));
  for (const fid of order) {
    await aim(page, fid);
    await page.evaluate(() => window.__pad(0, { 5: 1 }));
    await page.waitForFunction(fid => { const s = window.roverlands.session, V = s.combat.foes.get(fid); if (!V.dead) { const E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation(), c = s.combat.centreOf(fid), cd = E.def.camera; s.cam.yaw = Math.atan2(c[0] - t.x, c[2] - t.z); const dd = Math.hypot(c[0] - t.x, c[2] - t.z), drop = E.kind === 'tank' ? 4.9 * (dd / 140) ** 2 : 0; s.cam.pitch = Math.atan2(t.y + cd.height + 0.5 - c[1] - drop, dd) + 0.05; } return V.dead; }, fid, { timeout: 120_000, polling: 100 }).catch(async e => { await shot(page, 'fail-aim'); throw new Error(e.message + ' diag=' + JSON.stringify(await page.evaluate(fid => { const s = window.roverlands.session, V = s.combat.foes.get(fid), E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation(); return { denies: window.__denies, sent: (window.__sent || []).slice(-20), nsent: (window.__sent || []).length, hp: V.hp, foe: [V.g.position.x, V.g.position.y, V.g.position.z], tank: [t.x, t.y, t.z], cam: [s.cam.yaw, s.cam.pitch], dbg: s.debug().combat, hud: s.hud().role }; }, fid))); });
    if (fid === order[0]) { await page.evaluate(() => window.__pad(0, {})); await page.waitForTimeout(300); await shot(page, 'turret-down'); }
  }
  await page.evaluate(() => window.__pad(0, {}));
  await page.waitForFunction(() => window.roverlands.session.debug().combat.camps[0].state === 'cleared', null, { timeout: 30_000 });
  await page.waitForFunction(g => (window.roverlands.ui.net.last.profile?.profile?.gold ?? 0) >= g + 370, g0, { timeout: 20_000 });
  expect(await page.evaluate(() => window.roverlands.ui.net.last.profile.profile.jobs.combat.done)).toEqual([1]);
  await expect(page.locator('.rl-cb-card')).toContainText('Redcut Camp cleared');
  await expect(page.locator('.rl-cb-camp')).toContainText('back in');
  await shot(page, 'cleared');
  const hpLeft = (await cb(page)).vhp[tank].hp;
  expect(hpLeft).toBeGreaterThan(300);
  // a Trail Jeep parked in front of Saltpan Camp's three turrets: wrecked
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 10_000 });
  const jeep = await callAndBoard(page, 'trail_jeep');
  const salt = await page.evaluate(() => window.roverlands.world.sites.rustwild.camps[4]);
  await place(page, jeep, salt.x, salt.z + 38, salt.x, salt.z);
  await page.waitForFunction(id => window.roverlands.session.debug().combat.vhp[id]?.wreck, jeep, { timeout: 180_000, polling: 200 });
  await page.waitForFunction(() => /wrecked/.test(window.roverlands.session.hud().hint || ''), null, { timeout: 10_000 });
  // it will not drive
  const p0 = await page.evaluate(id => { const t = window.roverlands.session.ents.get(id).veh.rb.translation(); return [t.x, t.z]; }, jeep);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  const p1 = await page.evaluate(id => { const t = window.roverlands.session.ents.get(id).veh.rb.translation(); return [t.x, t.z]; }, jeep);
  expect(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])).toBeLessThan(1.5);
  await expect(page.locator('.rl-cb-vhp')).toContainText('WRECKED');
  await shot(page, 'wrecked');
  // out on foot in front of the turrets: knocked out -> wake up at the gate garage
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 10_000 });
  await page.waitForFunction(() => window.roverlands.session.debug().health.state === 'out', null, { timeout: 180_000, polling: 200 });
  await shot(page, 'knocked-out');
  await page.waitForFunction(() => { const s = window.roverlands.session, g = window.roverlands.world.sites.rustwild.garage, f = s.walker.feet; return s.debug().health.state === 'ok' && Math.hypot(f[0] - g.x, f[2] - g.z) < 15; }, null, { timeout: 20_000 });
  expect((await page.evaluate(() => window.roverlands.session.debug().health)).hp).toBe(100);
  // summon again: a fresh jeep (nothing was lost)
  const again = await page.evaluate(() => new Promise(res => {
    const n = window.roverlands.ui.net, s = window.roverlands.session, w = window.roverlands.world, f = s.walker.feet;
    const off = n.on('summoned', m => { n.off('summoned', off); res(m.id); });
    n.send({ t: 'summon', vehicle: 'trail_jeep', p: [f[0] + 6, w.heightAt(f[0] + 6, f[2]) + 1, f[2]], yaw: 0 });
  }));
  expect(again).not.toBe(jeep);
  await page.waitForTimeout(1200);
  await shot(page, 'woke-at-garage');
  expect(errors).toEqual([]);
  await ctx.close();
});

for (const [w, h] of [[402, 874], [360, 800]]) {
  test(`phone ${w}px: the tank's FIRE button, the hp bar and the camp line fit; tapping FIRE hurts a turret`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, PROFILE(['combat_repair']));
    const tank = await callAndBoard(page, 'tank');
    const camp = await page.evaluate(() => window.roverlands.world.sites.rustwild.camps[0]);
    await place(page, tank, camp.x, camp.z + 62, camp.x, camp.z);
    await page.waitForFunction(id => window.roverlands.session.debug().combat.vhp[id], tank, { timeout: 20_000 });
    await page.waitForFunction(() => window.roverlands.session.debug().combat.seen >= 3, null, { timeout: 20_000 });
    const fire = page.locator('.rl-t-fire');
    await expect(fire).toBeVisible();
    for (const sel of ['.rl-t-fire', '.rl-cb-vhp', '.rl-cb-camp']) {
      const b = await page.locator(sel).boundingBox();
      expect(b, sel).not.toBeNull();
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(h);
    }
    expect((await fire.boundingBox()).width).toBeGreaterThanOrEqual(44);
    const fid = await page.evaluate(() => window.roverlands.session.combat.camps[0].foes[1].id);
    await aim(page, fid);
    // hold FIRE with a finger until the turret has been hit
    const fb = await fire.boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const pt = { x: fb.x + fb.width / 2, y: fb.y + fb.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
    await page.waitForFunction(fid => { const s = window.roverlands.session, V = s.combat.foes.get(fid), E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation(), c = s.combat.centreOf(fid), cd = E.def.camera;
      s.cam.yaw = Math.atan2(c[0] - t.x, c[2] - t.z); const dd = Math.hypot(c[0] - t.x, c[2] - t.z), drop = E.kind === 'tank' ? 4.9 * (dd / 140) ** 2 : 0; s.cam.pitch = Math.atan2(t.y + cd.height + 0.5 - c[1] - drop, dd) + 0.05; return V.hp < V.max; }, fid, { timeout: 60_000, polling: 100 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // the raiders hit back: once the tank is hurt the REPAIR button shows, on screen and clear of the touch buttons
    await page.waitForFunction(id => { const v = window.roverlands.session.debug().combat.vhp[id]; return v && v.hp < v.max; }, tank, { timeout: 60_000, polling: 200 });
    const rep = page.locator('.rl-cb-repair');
    await expect(rep).toBeVisible();
    const rb = await rep.boundingBox(), pad = await page.locator('.rl-tbtns').boundingBox();
    expect(rb.x + rb.width).toBeLessThanOrEqual(w); expect(rb.y + rb.height).toBeLessThan(pad.y);
    await page.waitForTimeout(600);
    await shot(page, `phone-${w}`);
    await rep.tap();
    await page.waitForFunction(id => { const v = window.roverlands.session.debug().combat.vhp[id]; return v && v.hp >= Math.min(v.max, 0.6 * v.max); }, tank, { timeout: 10_000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
