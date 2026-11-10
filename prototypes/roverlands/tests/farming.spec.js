// Expansion 1 M6 Farming in the real game page (index.html?view=simple, County solo through the page's own room):
// the farm's tractors parked in the yard; tractor + produce trailer cut a strip of field 1 with the mower down (Shift);
// tractor + seed drill plant it (fire = controller RB switches the drill on); tractor + bowser water it; the trailer is
// towed to the Marrow Flats market, tipped (RB) and sold for gold. Every wait is on the game's STATE (cells counted by
// js/game/farm-play.js, the room's load / gold), never on time. Then the phone's Jobs app shows the farming level with
// its progress line, at 1280, 402 and 360 px wide. Zero console errors. Pictures: tests/shots/farm-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/farming.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8558, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_500_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-farmspec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'farmspec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands farmspec on'); i++) await new Promise(r => setTimeout(r, 80));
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

async function start(browser, opts, profile = null) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(p => { if (p) localStorage.setItem('roverlands.profile', JSON.stringify(p)); else localStorage.removeItem('roverlands.profile'); localStorage.setItem('roverlands.soloMode', '"county"'); }, profile);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.debug().farm?.draws >= 0, null, { timeout: 180_000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.roverlands.ui.net.on('deny', m => (window.__denies ||= []).push(m)));
  return { ctx, page, errors };
}
const farmDbg = page => page.evaluate(() => window.roverlands.session.debug().farm);
/** The farm's machines in the yard, by kind (two of each kind: the nearest tractor to each implement). */
async function machines(page) {
  return page.evaluate(() => {
    const s = window.roverlands.session, list = [...s.ents.values()].filter(E => ['tractor', 'seed_drill', 'water_bowser', 'produce_trailer'].includes(E.kind));
    const pos = E => E.veh.rb.translation();
    const pair = kind => { const T = list.find(E => E.kind === kind); const tp = pos(T); const tr = list.filter(E => E.kind === 'tractor').sort((a, b) => Math.hypot(pos(a).x - tp.x, pos(a).z - tp.z) - Math.hypot(pos(b).x - tp.x, pos(b).z - tp.z))[0]; return { tractor: tr.id, tool: T.id }; };
    return { cut: pair('produce_trailer'), plant: pair('seed_drill'), water: pair('water_bowser') };
  });
}
/** Put a tractor and its implement at (x, z) facing yaw, the implement right behind the hook, then sit in the tractor and hitch. */
async function rig(page, tractor, tool, x, z, yaw = Math.PI) {
  await page.evaluate(({ tractor, tool, x, z, yaw }) => {
    const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(tractor), T = s.ents.get(tool);
    if (A.veh.towing) A.veh.unhitch();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.2, z], yaw);
    const back = 1.95 + T.def.hitch[2] + 0.5;
    const tx = x - fx * back, tz = z - fz * back;
    T.veh.teleport([tx, w.heightAt(tx, tz) + s.restLift(T.kind) + 0.2, tz], yaw);
    const seat = A.def.seats[0], p = A.veh.toWorld({ x: seat.exit[0], y: 0, z: seat.exit[2] });
    if (s.mySeat) s.standUp(true);
    s.teleport(p.x, p.z);
  }, { tractor, tool, x, z, yaw });
  await page.waitForTimeout(700);
  for (let tries = 0; tries < 4; tries++) {
    await page.keyboard.press('KeyE');
    try { await page.waitForFunction(id => window.roverlands.session.mySeat?.[0] === id && window.roverlands.session.mySeat[1] === 0, tractor, { timeout: 8000 }); break; } catch { if (tries === 3) { await page.screenshot({ path: join(SHOTS, 'farm-fail-sit.png') }); throw new Error('could not sit in the tractor: ' + JSON.stringify(await page.evaluate(id => { const s = window.roverlands.session, d = s.debug(); return { walker: d.walker, ent: d.ents.find(e => e.id === id), hint: s.hud().hint, blocking: window.roverlands.ui.blocking(), denies: window.__denies, screen: window.gameEye.state().screen, room: window.roverlands.ui.net.last.ents.list.find(e => e.id === id) }; }, tractor))); } }
  }
  await page.waitForTimeout(800);                    // it settles
  for (let tries = 0; tries < 4; tries++) {
    await page.keyboard.press('KeyT');
    try { await page.waitForFunction(id => !!window.roverlands.session.ents.get(id).veh.towing, tractor, { timeout: 6000 }); return; } catch { if (tries === 3) throw new Error('could not hitch ' + tool); }
  }
}
/** Move a used tractor + implement off the field (out of the next machine's way), side by side. */
async function park(page, tractor, tool, x, z) {
  await page.evaluate(({ tractor, tool, x, z }) => {
    const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(tractor), T = s.ents.get(tool);
    if (s.mySeat) s.standUp(true);
    if (A.veh.towing) A.veh.unhitch();
    A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.2, z], 0);
    T.veh.teleport([x + 6, w.heightAt(x + 6, z) + s.restLift(T.kind) + 0.2, z], 0);
  }, { tractor, tool, x, z });
  await page.waitForTimeout(500);
}
/** The tractor I sit in: where it is and which way it faces (yaw: 0 = +z, PI = -z). */
const pose = page => page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat?.[0]); if (!E) return null; const p = E.veh.rb.translation(), q = E.veh.rb.rotation(); const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y); return { x: p.x, z: p.z, yaw: Math.atan2(fx, fz) }; });
/**
 * Drive forward (W) until fn(state) is true, holding the tractor on a straight line through (x, z) at `yaw` the way a
 * player does: a touch of A or D whenever it wanders. Left alone, a tractor with an implement on the hook drifts a few
 * metres over a field's length (bumps, the drill's drag), and a 4 m crop row is a narrow thing to follow at the frame
 * rates headless WebGL gets. Steering +1 (D) turns right = toward a smaller yaw.
 */
async function driveUntil(page, fn, arg, line, timeout = 300_000) {
  const ux = Math.sin(line.yaw), uz = Math.cos(line.yaw);
  let key = null, worst = 0, seen = 0, steered = 0;
  const hold = async k => { if (k === key) return; if (key) await page.keyboard.up(key); if (k) await page.keyboard.down(k); key = k; };
  await page.keyboard.down('KeyW');
  const until = Date.now() + timeout;
  try {
    for (;;) {
      if (await page.evaluate(fn, arg)) break;
      if (Date.now() > until) throw new Error('timeout');
      const P = await pose(page);
      if (P) {
        seen++;
        // aim at a point 8 m further along the line, level with the tractor
        const along = (P.x - line.x) * ux + (P.z - line.z) * uz, off = (P.x - line.x) * uz - (P.z - line.z) * ux;
        worst = Math.max(worst, Math.abs(off));
        const tx = line.x + ux * (along + 8), tz = line.z + uz * (along + 8);
        let err = Math.atan2(tx - P.x, tz - P.z) - P.yaw; err = Math.atan2(Math.sin(err), Math.cos(err));
        if (Math.abs(err) > 0.05) steered++;
        await hold(err > 0.05 ? 'KeyA' : err < -0.05 ? 'KeyD' : null);
      }
      await page.waitForTimeout(150);
    }
  } catch (e) {
    throw new Error('drove and it never happened (' + e.message + ', worst ' + worst.toFixed(1) + ' m off the line): ' + JSON.stringify(await page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat?.[0]); const T = E && [...s.ents.values()].find(X => X.veh === E.veh.towing?.trailer); return { farm: s.debug().farm, hud: s.hud().farm, hint: s.hud().hint, kmh: s.hud().kmh, E: E && { kind: E.kind, p: E.veh.rb.translation(), acts: E.acts }, T: T && { kind: T.kind, p: T.veh.rb.translation(), acts: T.acts }, denies: (window.__denies || []).slice(-5) }; })));
  } finally { await hold(null); await page.keyboard.up('KeyW'); }
  return `${worst.toFixed(2)} m (${seen} looks, steered on ${steered})`;
}
const dbg = (page, id) => page.evaluate(id => { const s = window.roverlands.session, E = s.ents.get(id); return { acts: E?.acts, seat: s.mySeat, towing: !!s.ents.get(s.mySeat?.[0])?.veh.towing, hint: s.hud().hint, dev: s.hud().device, denies: (window.__denies || []).slice(-4), pads: navigator.getGamepads().length }; }, id);
/** Hold RB (fire) until the switch is on — at the frame rates headless WebGL gets, a short tap can fall between frames. */
async function holdRB(page, id, act) {
  await page.evaluate(b => window.__pad(0, { [b]: 1 }), RB);
  try { await page.waitForFunction(({ id, act }) => !!window.roverlands.session.ents.get(id).acts[act], { id, act }, { timeout: 30_000 }); }
  catch { throw new Error(act + ' did not switch on: ' + JSON.stringify(await dbg(page, id))); }
  finally { await page.evaluate(() => window.__pad(0, {})); }
}

test('farming: cut -> plant -> water -> sell, with the farm\'s own machines (County, ?view=simple)', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  const M = await machines(page);
  // field 1: the plot nearest the yard. Work a strip down its east side, heading south (-z)
  const strip = await page.evaluate(() => { const f = window.roverlands.session.farm.fields[0]; return { x: f.x0 + f.cols * 4 - 10, z: f.z0 + f.rows * 4 - 2, n: f.count }; });

  // ---- CUT: tractor + produce trailer, mower down (Shift), drive
  await rig(page, M.cut.tractor, M.cut.tool, strip.x, strip.z + 3);
  await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(id => !!window.roverlands.session.ents.get(id).acts.mower, M.cut.tractor, { timeout: 30_000 });
  await page.keyboard.up('ShiftLeft');
  const line = { x: strip.x, z: strip.z, yaw: Math.PI };
  console.log("off the line at most:", (await driveUntil(page, () => { const d = window.roverlands.session.debug().farm; return d.fields[0].cut >= 10 && d.pending === 0; }, undefined, line)));
  let d = await farmDbg(page);
  expect(d.fields[0].cut).toBeGreaterThanOrEqual(10);
  await page.waitForFunction(id => (window.roverlands.session.debug().farm.veh[id]?.load || 0) >= 10, M.cut.tool, { timeout: 30_000 });
  const hd = await page.evaluate(() => window.roverlands.session.hud());
  expect(hd.farm).toMatch(/Field 1 · Wheat/); expect(hd.farm).toMatch(/Trailer \d+ \/ 150/);
  await page.screenshot({ path: join(SHOTS, 'farm-cut.png') });
  const cut = d.fields[0].cut;
  await park(page, M.cut.tractor, M.cut.tool, strip.x + 30, strip.z + 20);

  // ---- PLANT: tractor + seed drill over the cut strip, drill switched on with fire (RB)
  await rig(page, M.plant.tractor, M.plant.tool, strip.x, strip.z + 8);
  await holdRB(page, M.plant.tool, 'door_sow');
  console.log("off the line at most:", (await driveUntil(page, () => { const d = window.roverlands.session.debug().farm; return d.fields[0].planted >= 8 && d.pending === 0; }, undefined, line)));
  await page.screenshot({ path: join(SHOTS, 'farm-plant.png') });
  await park(page, M.plant.tractor, M.plant.tool, strip.x + 30, strip.z + 34);

  // ---- WATER: tractor + bowser, spray on with fire (RB)
  await rig(page, M.water.tractor, M.water.tool, strip.x, strip.z + 9);
  await holdRB(page, M.water.tool, 'door_spray');
  console.log("off the line at most:", (await driveUntil(page, () => { const d = window.roverlands.session.debug().farm; return d.fields[0].watered >= 6 && d.pending === 0; }, undefined, line)));
  d = await farmDbg(page);
  expect(d.fields[0].watered).toBeGreaterThanOrEqual(6);
  expect(d.veh[M.water.tool].water).toBeLessThan(120);           // the tank went down
  await page.screenshot({ path: join(SHOTS, 'farm-water.png') });
  await park(page, M.water.tractor, M.water.tool, strip.x + 30, strip.z + 48);

  // ---- SELL: the trailer to the market, tip it (RB)
  const gold0 = await page.evaluate(() => window.roverlands.ui.profile().gold);
  const mk = await page.evaluate(() => { const s = window.roverlands.session.hud().spots.find(p => p.kind === 'sell'); return { x: s.x, z: s.z }; });
  await rig(page, M.cut.tractor, M.cut.tool, mk.x + 6, mk.z + 2, Math.PI / 2);
  await holdRB(page, M.cut.tool, 'door_bed');
  await page.waitForFunction(({ id }) => (window.roverlands.session.debug().farm.veh[id]?.load ?? 1) === 0, { id: M.cut.tool }, { timeout: 30_000 });
  await page.waitForFunction(g => window.roverlands.ui.profile().gold > g, gold0, { timeout: 15_000 });
  const gold1 = await page.evaluate(() => window.roverlands.ui.profile().gold);
  expect(gold1 - gold0).toBeGreaterThanOrEqual(cut * 3);       // 3 gold a cell of crop + the distance
  await page.screenshot({ path: join(SHOTS, 'farm-sell.png') });
  // the cutting, planting and watering paid too (batches of 10 cells)
  expect(gold1).toBeGreaterThan(200 + 12);
  // the room's level-1 progress counts each step once: nothing watered that was not planted, nothing planted not cut
  const pr = (await farmDbg(page)).prog.match(/cut (\d+)% · planted (\d+)% · watered (\d+)%/);
  expect(pr, 'the progress line').toBeTruthy();
  expect(+pr[3]).toBeLessThanOrEqual(+pr[2]); expect(+pr[2]).toBeLessThanOrEqual(+pr[1]); expect(+pr[3]).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await ctx.close();
});

const SIZES = [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone402', { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['phone360', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
for (const [name, opts] of SIZES) {
  test(`farming on a ${name} screen: crops in the field, the HUD farm line, the Jobs app with Start + progress`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, opts);
    // stand at the edge of field 1, facing it; cut a few cells (on the room, as the referee would) so all four looks show
    await page.evaluate(() => {
      const s = window.roverlands.session, f = s.farm.fields[0];
      s.teleport(f.x0 + f.cols * 4 - 6, f.z0 + f.rows * 4 + 6);
      s.cam.yaw = Math.PI;
    });
    await page.waitForFunction(() => window.roverlands.session.debug().farm.draws > 0, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const hd = await page.evaluate(() => window.roverlands.session.hud());
    expect(hd.farm).toMatch(/Field 1 · Wheat/);
    await page.screenshot({ path: join(SHOTS, `farm-field-${name}.png`) });
    // the phone: Jobs -> Farming shows level 1 open with its progress line from the room, and Start pins the yard
    await page.evaluate(() => window.roverlands.ui.openPhone('jobs'));
    await page.click('[data-job=farming]');
    await expect(page.locator('.rl-ph-prog')).toContainText('Field 1: cut 0%');
    await page.screenshot({ path: join(SHOTS, `farm-phone-${name}.png`) });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.click('[data-start]');
    await page.waitForFunction(() => window.roverlands.ui.net.last.pins && Object.keys(window.roverlands.ui.net.last.pins).length > 0, null, { timeout: 10_000 });
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
