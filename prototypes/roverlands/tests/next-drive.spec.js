// The next-batch vehicles (data/vehicles-next.json) in the real game loop, before they have world pads: drive.html in
// Sandbox with vehicles.json served WITH the next batch appended, each vehicle put down with the room's `spawn`
// message, then driven from the driver seat with the keyboard. The tractor also lowers its mower (Shift), hitches the
// produce trailer (T) and tips it with fire (controller RB: the `tow_work` seat switch -> the trailer's door_bed act);
// the tow truck hitches a sedan by its front bumper and pulls it. Zero page errors.
// Run: flock ~/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/next-drive.spec.js
import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 300_000 });
const SHOTS = 'prototypes/roverlands/tests/shots/';

const PADS = () => {
  const pads = [];
  window.__pad = (i, buttons = {}) => {
    pads[i] ||= { index: i, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};

async function boot(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(PADS);
  await page.route('**/data/vehicles.json', async route => {
    const r = await route.fetch(), all = await r.json();
    const next = await (await route.fetch({ url: route.request().url().replace('vehicles.json', 'vehicles-next.json') })).json();
    await route.fulfill({ response: r, json: { ...all, vehicles: [...all.vehicles, ...(next?.vehicles || [])] } });
  });
  await page.goto('prototypes/roverlands/drive.html?seed=7&mode=sandbox&view=simple');
  await page.waitForFunction(() => window.rover?.ready && rover.session.walker, null, { timeout: 120_000 });
  return errors;
}
// put a vehicle down `ahead` metres east of me (or at an exact spot), wait for it, return its id
async function spawn(page, kind, at = null, yaw = 0) {
  return page.evaluate(async ({ kind, at, yaw }) => {
    const s = rover.session, f = s.walker.feet, w = rover.world;
    const p = at || [f[0] + 7, 0, f[2]];
    p[1] = w.heightAt(p[0], p[2]) + 1.4;
    const before = new Set(s.debug().ents.map(e => e.id));
    rover.net.send({ t: 'spawn', kind, p, yaw });
    for (let i = 0; i < 200; i++) { await new Promise(r => setTimeout(r, 50)); const e = s.debug().ents.find(e => e.kind === kind && !before.has(e.id)); if (e) return e.id; }
    return null;
  }, { kind, at, yaw });
}
// seed 7: a flat, empty strip west of the home lot, x -30, z 600..670 (the lot itself is walled and full of parked
// vehicles, so a straight run from there depended on where the last one stopped)
const OPEN = [-30, 0, 606];
async function toOpen(page) { await page.evaluate(([x, , z]) => rover.session.teleport(x + 4, z - 4), OPEN); await page.waitForTimeout(500); }
async function sitIn(page, id) {
  for (let tries = 0; tries < 3; tries++) {
    await page.evaluate(id => { const E = rover.session.ents.get(id), s = E.def.seats[0], p = E.veh.toWorld({ x: s.exit[0], y: 0, z: s.exit[2] }); rover.session.teleport(p.x, p.z); }, id);
    await page.waitForTimeout(600);
    await page.keyboard.press('KeyE');
    try { await page.waitForFunction(id => rover.session.mySeat?.[0] === id && rover.session.mySeat[1] === 0, id, { timeout: 8000 }); return; } catch { /* again */ }
  }
  throw new Error('could not sit in ' + id);
}
const speed = (page, id) => page.evaluate(id => rover.session.ents.get(id).veh.forwardSpeed(), id);
async function driveFor(page, id, ms, keys = ['KeyW']) { for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(ms); const v = await speed(page, id); for (const k of keys) await page.keyboard.up(k); return v; }
// hold keys (or the controller's fire) until a condition holds: headless software rendering runs the game far slower
// than real time, so these waits are on state, never on a fixed time
async function holdUntil(page, keys, fn, arg, timeout = 60_000) {
  for (const k of keys) if (k === 'RB') await page.evaluate(() => window.__pad(0, { 5: 1 })); else await page.keyboard.down(k);
  try { await page.waitForFunction(fn, arg, { timeout }); }
  finally { for (const k of keys) if (k === 'RB') await page.evaluate(() => window.__pad(0, {})); else await page.keyboard.up(k); }
}
async function stop(page, id) { await page.keyboard.down('KeyS'); await page.waitForFunction(id => Math.abs(rover.session.ents.get(id).veh.forwardSpeed()) < 1, id, { timeout: 20_000 }).catch(() => {}); await page.keyboard.up('KeyS'); }

for (const kind of ['tractor', 'tow_truck', 'delivery_van']) {
  test(`drive: ${kind} spawns, seats a driver and drives`, async ({ page }) => {
    const errors = await boot(page);
    const id = await spawn(page, kind);
    expect(id).not.toBeNull();
    await sitIn(page, id);
    const want = kind === 'tractor' ? 8 : 12;
    await holdUntil(page, ['KeyW'], ({ id, want }) => rover.session.ents.get(id).veh.forwardSpeed() > want, { id, want });
    const v = await speed(page, id);
    console.log(`[m5 drive] ${kind}: reached ${v.toFixed(1)} m/s`);
    expect(v).toBeGreaterThan(want);
    await page.screenshot({ path: `${SHOTS}m5-drive-${kind}.png` });
    expect(errors).toEqual([]);
  });
}

for (const imp of ['produce_trailer', 'seed_drill', 'water_bowser']) test(`drive: tractor ${imp === 'produce_trailer' ? 'lowers + raises the mower, ' : ''}hitches the ${imp}, switches it on with fire and pulls it`, async ({ page }) => {
  const errors = await boot(page);
  await toOpen(page);
  const id = await spawn(page, 'tractor', [...OPEN], 0);
  await sitIn(page, id);
  await page.waitForTimeout(800);
  // mower down with Shift: the deck reaches the ground and the room's `mower` switch comes on
  if (imp === 'produce_trailer') {
    await holdUntil(page, ['ShiftLeft'], id => rover.session.ents.get(id).veh.mowerDown() > 0.9 && rover.session.ents.get(id).acts.mower === true, id);
    await holdUntil(page, ['Space'], id => rover.session.ents.get(id).veh.mowerDown() < 0.05 && !rover.session.ents.get(id).acts.mower, id);
  }
  {
    // put the implement down lined up behind the drawbar
    const at = await page.evaluate(imp => {
      const s = rover.session, T = s.ents.get(s.mySeat[0]);
      const tp = T.veh.towPointWorld(), q = T.veh.rb.rotation(), yaw = 2 * Math.atan2(q.y, q.w);
      return { p: [tp.x - Math.sin(yaw) * 3.2, 0, tp.z - Math.cos(yaw) * 3.2], yaw };
    }, imp);
    const tid = await spawn(page, imp, at.p, at.yaw);
    expect(tid, imp).not.toBeNull();
    // back up until the tongue is in reach, then T
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => rover.session.hud().hitch, null, { timeout: 20_000 });
    await page.keyboard.up('KeyS');
    await page.keyboard.press('KeyT');
    await page.waitForFunction(tid => { const s = rover.session, T = s.ents.get(s.mySeat[0]); return T.veh.towing?.trailer === s.ents.get(tid).veh; }, tid, { timeout: 15_000 });
    // fire = RB on a controller: the towed implement's work switch flips
    const work = await page.evaluate(tid => rover.session.ents.get(tid).def.work, tid);
    await holdUntil(page, ['RB'], ({ tid, work }) => rover.session.ents.get(tid).acts[work] === true, { tid, work });
    await holdUntil(page, ['KeyW'], tid => rover.session.ents.get(tid).veh.speed() > 5, tid);
    const v = await speed(page, id), tv = await page.evaluate(tid => rover.session.ents.get(tid).veh.speed(), tid);
    console.log(`[m5 drive] tractor + ${imp}: tractor ${v.toFixed(1)} m/s, ${imp} ${tv.toFixed(1)} m/s, ${work} on`);
    expect(tv).toBeGreaterThan(4);
    await page.screenshot({ path: `${SHOTS}m5-drive-tractor-${imp}.png` });
    if (imp === 'produce_trailer') {
      await stop(page, id);
      await page.waitForFunction(tid => rover.session.ents.get(tid).veh.tipAngle < -0.5, tid, { timeout: 60_000 });
      await page.screenshot({ path: `${SHOTS}m5-drive-tipped.png` });
    }
    // switch off and unhitch
    await holdUntil(page, ['RB'], ({ tid, work }) => !rover.session.ents.get(tid).acts[work], { tid, work });
    await stop(page, id);
    await page.keyboard.press('KeyT');
    await page.waitForFunction(() => { const s = rover.session; return !s.ents.get(s.mySeat[0]).veh.towing; }, null, { timeout: 10_000 });
    await stop(page, id);
  }
  expect(errors).toEqual([]);
});

test('drive: the tow truck backs up to a sedan, T lifts it by the front bumper, and it tows it', async ({ page }) => {
  const errors = await boot(page);
  await toOpen(page);
  const id = await spawn(page, 'tow_truck', [...OPEN], 0);
  await sitIn(page, id);
  await page.waitForTimeout(800);
  const at = await page.evaluate(() => {
    const s = rover.session, T = s.ents.get(s.mySeat[0]);
    const tp = T.veh.towPointWorld(), q = T.veh.rb.rotation(), yaw = 2 * Math.atan2(q.y, q.w);
    return { p: [tp.x - Math.sin(yaw) * 3.4, 0, tp.z - Math.cos(yaw) * 3.4], yaw };
  });
  const cid = await spawn(page, 'sedan', at.p, at.yaw);
  expect(cid).not.toBeNull();
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => rover.session.hud().hitch, null, { timeout: 20_000 });
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyT');
  await page.waitForFunction(cid => { const s = rover.session; return s.ents.get(s.mySeat[0]).veh.towing?.trailer === s.ents.get(cid).veh; }, cid, { timeout: 15_000 });
  // amber lights on with fire
  await holdUntil(page, ['RB'], () => { const s = rover.session; return s.ents.get(s.mySeat[0]).acts.lights === true; });
  await holdUntil(page, ['KeyW'], cid => rover.session.ents.get(cid).veh.speed() > 8, cid);
  const cv = await page.evaluate(cid => rover.session.ents.get(cid).veh.speed(), cid);
  console.log(`[m5 drive] tow truck + sedan: sedan ${cv.toFixed(1)} m/s`);
  expect(cv).toBeGreaterThan(8);
  await page.screenshot({ path: `${SHOTS}m5-drive-tow.png` });
  expect(errors).toEqual([]);
});
