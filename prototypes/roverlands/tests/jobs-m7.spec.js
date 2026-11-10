// Expansion 1 M7 — the emergency + haul jobs in the real game page (index.html?view=simple, County solo through the
// page's own room), each with the County's own vehicles parked at their stations:
//   fire       E at the Marrow Flats fire station sign takes the call; the fire truck drives the last stretch to the
//              hay fire, F twice to the water cannon, aim, hold RB until the room says it is out; paid, level 1 done
//   ambulance  the phone's Jobs app Start takes the call; the ambulance drives up to the patient and stops (the crew
//              loads them), then the last stretch into the hospital yard; delivered, paid
//   tow        T in the tow truck at the tow yard sign takes the call; the winch (T) pulls the wreck in, T lifts it
//              (`hook`), the pair drives the last stretch into a tow yard; paid
//   patrol     the runaway really drives its road (its driver runs in this page); the hits go through the real step
//   haul       the Parcel Van stops in the depot yard (loaded) and at each parcel stop (delivered)
// Long legs across the county are a teleport (a test hook); every job STEP is the game's own. Every wait is on STATE,
// never on time. Then the HUD at 1280, 402 and 360 px with a call on. Zero console errors. Pictures: tests/shots/m7-*.png.
// Run (from the playground root, under the shared lock):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/jobs-m7.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8572, ROOT = `http://127.0.0.1:${PORT}/`;
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 1_500_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-m7spec-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'm7spec'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands m7spec on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

// a pretend controller (buttons AND sticks) + an autopilot that steers it toward a point
const PADS = () => {
  const pads = [];
  window.__pad = (i, buttons = {}, axes = null) => {
    pads[i] ||= { index: i, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
    if (axes) pads[i].axes = axes.slice();
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};
const PARTS = (process.env.M7_PARTS || 'fire,ambulance,tow,patrol,haul').split(',');   // (debugging: run some of the main test)
const RB = 5, RT = 7, LT = 6, X = 2, Y = 3, R3 = 11, DLEFT = 14;

async function start(browser, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(() => { localStorage.removeItem('roverlands.profile'); localStorage.setItem('roverlands.soloMode', '"county"'); });
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.session.work, null, { timeout: 180_000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.roverlands.ui.net.on('deny', m => (window.__denies ||= []).push(m)));
  // an autopilot on the pretend controller: steer toward (x, z), gas until within `stop` m, then brake to a halt
  await page.evaluate(() => {
    window.__drive = (x, z, stop = 6, top = 9) => new Promise(res => {
      const s = window.roverlands.session, t0 = performance.now();
      const id = setInterval(() => {
        const E = s.ents.get(s.mySeat?.[0]); if (!E) { clearInterval(id); window.__pad(0, {}, [0, 0, 0, 0]); return res('no vehicle'); }
        const p = E.veh.rb.translation(), q = E.veh.rb.rotation();
        const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), yaw = Math.atan2(fx, fz);
        let d = Math.atan2(x - p.x, z - p.z) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        const dist = Math.hypot(x - p.x, z - p.z), sp = E.veh.forwardSpeed();
        if (dist <= stop || performance.now() - t0 > 90_000) {
          window.__pad(0, { [6]: 1 }, [0, 0, 0, 0]);
          if (Math.abs(sp) < 0.4) { clearInterval(id); window.__pad(0, {}, [0, 0, 0, 0]); res(dist <= stop ? 'there' : 'timeout'); }
          return;
        }
        const want = Math.min(top, 2 + dist * 0.35);
        window.__pad(0, { [7]: sp < want ? 1 : 0, [6]: sp > want + 2 ? 0.6 : 0 }, [Math.max(-1, Math.min(1, -d * 2.2)), 0, 0, 0]);
      }, 50);
    });
  });
  return { ctx, page, errors };
}
const W = page => page.evaluate(() => window.roverlands.session.work.debug());
const gold = page => page.evaluate(() => window.roverlands.ui.net.last?.profile?.profile?.gold ?? 0);
const jobDone = (page, id) => page.evaluate(id => window.roverlands.ui.net.last?.profile?.profile?.jobs?.[id]?.done || [], id);
async function why(page) {
  return JSON.stringify(await page.evaluate(() => { const s = window.roverlands.session, E = s.ents.get(s.mySeat?.[0]); return { work: s.work.debug(), hud: { farm: s.hud().farm, hint: s.hud().hint, toasts: s.hud().toasts }, seat: s.mySeat, E: E && { kind: E.kind, p: E.veh.rb.translation(), acts: E.acts }, denies: (window.__denies || []).slice(-5) }; }));
}
async function waitState(page, fn, arg, timeout, what) {
  try { await page.waitForFunction(fn, arg, { timeout, polling: 200 }); }
  catch { await page.screenshot({ path: join(SHOTS, `m7-fail-${what.replace(/\W+/g, '-')}.png`) }); throw new Error(`${what} never happened: ${await why(page)}`); }
}
/** Put vehicle `id` at (x, z) facing `yaw`, walk up to its driver's door and get in (E). */
async function board(page, id, x, z, yaw) {
  await page.evaluate(({ id, x, z, yaw }) => {
    const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(id);
    if (s.mySeat) s.standUp(true);
    if (A.veh.towing) A.veh.unhitch();
    if (x != null) A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.3, z], yaw);
    const seat = A.def.seats[0], p = A.veh.toWorld({ x: seat.exit[0], y: 0, z: seat.exit[2] });
    s.teleport(p.x, p.z);
  }, { id, x, z, yaw });
  await page.waitForTimeout(700);
  for (let tries = 0; tries < 4; tries++) {
    await page.keyboard.press('KeyE');
    try { await page.waitForFunction(id => window.roverlands.session.mySeat?.[0] === id && window.roverlands.session.mySeat[1] === 0, id, { timeout: 8000 }); break; }
    catch { if (tries === 3) throw new Error('could not get in: ' + await why(page)); }
  }
  await page.waitForTimeout(600);
}
const entsOf = (page, kind) => page.evaluate(k => [...window.roverlands.session.ents.values()].filter(E => E.kind === k).map(E => { const t = E.veh.rb.translation(); return { id: E.id, x: t.x, z: t.z }; }), kind);
/** The autopilot to (x, z); a picture and the state if it never gets there. */
async function drive(page, x, z, stop, top, what) {
  const r = await page.evaluate(({ x, z, stop, top }) => window.__drive(x, z, stop, top), { x, z, stop, top });
  if (r !== 'there') { await page.screenshot({ path: join(SHOTS, `m7-fail-${what}.png`) }); throw new Error(`drive (${what}): ${r} ${await why(page)}`); }
}
const press = async (page, button, until, arg, what) => {
  for (let k = 0; k < 6; k++) {
    await page.evaluate(b => window.__pad(0, { [b]: 1 }), button); await page.waitForTimeout(700); await page.evaluate(() => window.__pad(0, {}));     // held across a few slow headless frames (one edge)
    try { await page.waitForFunction(until, arg, { timeout: 4000 }); return; } catch { /* again */ }
  }
  throw new Error(what + ': ' + await why(page));
};

test('M7 jobs: fire, ambulance, tow, patrol, haul with the County\'s own vehicles (?view=simple)', async ({ browser }) => {
  const { ctx, page, errors } = await start(browser, { viewport: { width: 1280, height: 800 } });
  const me = await page.evaluate(() => window.roverlands.ui.net.you);
  const signs = await page.evaluate(() => window.roverlands.session.work.test.signs());
  expect(signs.filter(s => s.job === 'fire').length).toBe(2);

  if (PARTS.includes('fire')) {
  // ================================================================== FIRE: E at the sign, drive, spray it out
  const fs = signs.filter(s => s.job === 'fire').sort((a, b) => a.x - b.x)[0];          // Marrow Flats (the west one)
  await page.evaluate(({ x, z }) => window.roverlands.session.teleport(x + 1.5, z), fs);
  await page.waitForFunction(() => /take a fire call/i.test(window.roverlands.session.hud().hint || ''), null, { timeout: 15_000 });
  await page.keyboard.press('KeyE');
  await waitState(page, me => window.roverlands.session.work.debug().fires.some(f => f.by === me), me, 30_000, 'a fire call');
  const fire = (await W(page)).fires.find(f => f.by === me);
  expect(fire.kind).toBe('hay');
  const truck = (await entsOf(page, 'fire_truck')).sort((a, b) => Math.hypot(a.x - fs.x, a.z - fs.z) - Math.hypot(b.x - fs.x, b.z - fs.z))[0];
  // the long leg is a teleport; the last 30 m are driven
  await board(page, truck.id, fire.x + 55, fire.z, -Math.PI / 2);
  expect(await page.evaluate(() => window.roverlands.session.hud().farm)).toMatch(/Hay fire · severity \d/);
  await drive(page, fire.x + 20, fire.z, 4, 9, 'fire');
  await page.screenshot({ path: join(SHOTS, 'm7-fire-arrive.png') });
  // F twice: passenger, then the cannon
  await press(page, Y, () => window.roverlands.session.mySeat?.[1] === 1, null, 'to the passenger seat');
  await press(page, Y, () => window.roverlands.session.mySeat?.[1] === 2, null, 'to the cannon');
  const g0 = await gold(page);
  // aim: face the fire and find the pitch whose water lands in it, then hold fire until the room says it is out
  let best = null;
  for (const pitch of [0.05, 0.15, 0.25, 0.35, 0.45]) {
    const got = await page.evaluate(async ({ f, pitch }) => {
      const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation();
      const d0 = s.work.debug().stats.drops;
      const end = performance.now() + 1500;
      while (performance.now() < end) { s.cam.yaw = Math.atan2(f.x - t.x, f.z - t.z); s.cam.pitch = pitch; window.__pad(0, { 5: 1 }); await new Promise(r => setTimeout(r, 50)); }
      window.__pad(0, {});
      return s.work.debug().stats.drops - d0;
    }, { f: fire, pitch });
    if (!best || got > best.got) best = { pitch, got };
    if (got > 20) break;
  }
  expect(best.got, 'water landed in the fire').toBeGreaterThan(0);
  await page.evaluate(({ f, pitch }) => {
    const s = window.roverlands.session, E = s.ents.get(s.mySeat[0]), t = E.veh.rb.translation();
    window.__aim = setInterval(() => { s.cam.yaw = Math.atan2(f.x - t.x, f.z - t.z); s.cam.pitch = pitch; window.__pad(0, { 5: 1 }); }, 50);
  }, { f: fire, pitch: best.pitch });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS, 'm7-fire-spray.png') });
  await waitState(page, id => !window.roverlands.session.work.debug().fires.some(f => f.id === id), fire.id, 240_000, 'the fire going out');
  await page.evaluate(() => { clearInterval(window.__aim); window.__pad(0, {}); });
  await page.waitForFunction(g => (window.roverlands.ui.net.last?.profile?.profile?.gold ?? 0) > g, g0, { timeout: 10_000 });
  expect(await jobDone(page, 'fire')).toContain(1);
  expect((await W(page)).stats.sprays).toBeGreaterThan(0);

  }
  if (PARTS.includes('ambulance')) {
  // ================================================================== AMBULANCE: phone Start, load, hospital
  await page.evaluate(() => { const s = window.roverlands.session; if (s.mySeat) s.standUp(true); });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.roverlands.ui.openPhone('jobs')); await page.click('[data-job=ambulance]'); await page.click('[data-start]');
  await page.evaluate(() => window.roverlands.ui.closePhone());
  await waitState(page, me => window.roverlands.session.work.debug().patients.some(p => p.by === me), me, 30_000, 'an ambulance call');
  const pat = (await W(page)).patients.find(p => p.by === me);
  const amb = (await entsOf(page, 'ambulance'))[0];
  // approach along the road the patient lies beside: from 40 m back
  const appr = await page.evaluate(p => { const w = window.roverlands.world; let best = null; for (const r of w.roads) for (const q of r.pts) { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d > 30 && d < 45 && (!best || Math.abs(d - 38) < best.e)) best = { x: q[0], z: q[1], e: Math.abs(d - 38) }; } return best; }, pat);
  await board(page, amb.id, appr.x, appr.z, Math.atan2(pat.x - appr.x, pat.z - appr.z));
  await drive(page, pat.x, pat.z, 7, 7, 'patient');
  await waitState(page, id => window.roverlands.session.work.debug().patients.some(p => p.id === id && p.state === 'aboard'), pat.id, 30_000, 'the patient loaded');
  await page.screenshot({ path: join(SHOTS, 'm7-amb-loaded.png') });
  // the long leg to the hospital is a teleport; the last stretch into the yard is driven
  const hosp = await page.evaluate(() => window.roverlands.world.sites.places.find(p => p.id === 'port_lindell_hospital'));
  // on the street in front of the yard, facing in (north)
  await page.evaluate(({ h, id }) => { const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(id); const x = h.x + 6, z = h.yard.z1 + 7; A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.3, z], Math.PI); }, { h: hosp, id: amb.id });
  await page.waitForTimeout(800);
  const g1 = await gold(page);
  await drive(page, hosp.x + 6, hosp.z, 4, 5, 'hospital');
  await waitState(page, id => !window.roverlands.session.work.debug().patients.some(p => p.id === id), pat.id, 30_000, 'the patient delivered');
  await page.waitForFunction(g => (window.roverlands.ui.net.last?.profile?.profile?.gold ?? 0) > g, g1, { timeout: 10_000 });
  expect(await jobDone(page, 'ambulance')).toContain(1);

  }
  if (PARTS.includes('tow')) {
  // ================================================================== TOW: H at the yard sign, winch, hook, yard
  const ty = signs.filter(s => s.job === 'tow').sort((a, b) => Math.hypot(a.x + 600, a.z) - Math.hypot(b.x + 600, b.z))[0];   // Port Lindell's
  const tow = (await entsOf(page, 'tow_truck')).sort((a, b) => Math.hypot(a.x - ty.x, a.z - ty.z) - Math.hypot(b.x - ty.x, b.z - ty.z))[0];
  await board(page, tow.id, ty.x + 6, ty.z - 4, 0);
  await waitState(page, () => /take a tow call/i.test(window.roverlands.session.hud().hint || ''), null, 15_000, 'the tow sign hint');
  await press(page, DLEFT, me => window.roverlands.session.work.debug().wrecks.some(w => w.by === me), me, 'T at the tow yard sign');
  const wreck = (await W(page)).wrecks.find(w => w.by === me);
  // put the truck 12 m ahead of the wreck's nose, same heading (its tow point toward the wreck), and run the winch
  await page.waitForFunction(id => !!window.roverlands.session.ents.get(id)?.model, wreck.ent, { timeout: 30_000 });
  await page.evaluate(({ tid, wid }) => {
    const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(tid), Wr = s.ents.get(wid), q = Wr.veh.rb.rotation();
    const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), fx = Math.sin(yaw), fz = Math.cos(yaw), hp = Wr.veh.frontHitchWorld();
    const d = 12 - A.def.tow[2], x = hp.x + fx * d, z = hp.z + fz * d;
    A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.3, z], yaw);
  }, { tid: tow.id, wid: wreck.ent });
  await page.waitForTimeout(1200);
  await press(page, DLEFT, () => window.roverlands.session.work.debug().winch, null, 'the winch');
  await page.screenshot({ path: join(SHOTS, 'm7-tow-winch.png') });
  // the winch pulls it in and lifts it (as if T were pressed once it is close)
  await waitState(page, tid => !window.roverlands.session.work.debug().winch && !!window.roverlands.session.ents.get(tid).veh.towing, tow.id, 60_000, 'the winch pulling it in and lifting it');
  await waitState(page, wid => window.roverlands.session.work.debug().wrecks.some(w => w.ent === wid && w.hooked != null), wreck.ent, 15_000, 'the room noting the hook');
  // travel: unhitch, carry both to the yard's street, hitch again (a test hook), then drive the last stretch in
  const yard = await page.evaluate(() => window.roverlands.world.sites.places.find(p => p.id === 'port_lindell_tow_yard'));
  await page.evaluate(({ tid, wid, y }) => {
    const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(tid), Wr = s.ents.get(wid);
    A.veh.unhitch();
    // on the street in front of the yard, heading west along it, the wreck behind
    const x = y.x + 34, z = y.yard.z1 + 5, yaw = -Math.PI / 2;
    A.veh.teleport([x, w.heightAt(x, z) + s.restLift(A.kind) + 0.3, z], yaw);
    const tp = A.veh.towPointWorld(), bx = -Math.sin(yaw), bz = -Math.cos(yaw), wx = tp.x + bx * 2.75, wz = tp.z + bz * 2.75;
    Wr.veh.teleport([wx, w.heightAt(wx, wz) + s.restLift(Wr.kind) + 0.3, wz], yaw);
    A.veh.hitch(Wr.veh);
  }, { tid: tow.id, wid: wreck.ent, y: yard });
  await page.waitForTimeout(1000);
  const g2 = await gold(page);
  await page.evaluate(y => window.__drive(y.x + 6, y.z, 5, 4), yard);     // (stopping anywhere in the yard drops it)
  await waitState(page, wid => !window.roverlands.session.work.debug().wrecks.some(w => w.ent === wid), wreck.ent, 30_000, 'the wreck dropped at the yard');
  await page.waitForFunction(g => (window.roverlands.ui.net.last?.profile?.profile?.gold ?? 0) > g, g2, { timeout: 10_000 });
  expect(await jobDone(page, 'tow')).toContain(1);
  await page.screenshot({ path: join(SHOTS, 'm7-tow-done.png') });

  }
  if (PARTS.includes('patrol')) {
  // ================================================================== PATROL: the runaway drives itself; hits stop it
  const cop = (await entsOf(page, 'police_car'))[0];
  await board(page, cop.id);
  await page.evaluate(() => window.roverlands.session.work.test.start('patrol'));
  await waitState(page, () => window.roverlands.session.work.debug().runaways.length > 0, null, 30_000, 'a patrol call');
  const run = (await W(page)).runaways[0];
  const p0 = await page.evaluate(id => { const t = window.roverlands.session.ents.get(id)?.veh.rb.translation(); return t && [t.x, t.z]; }, run.ent);
  await waitState(page, ({ id, p0 }) => { const E = window.roverlands.session.ents.get(id); if (!E) return false; const t = E.veh.rb.translation(); return Math.hypot(t.x - p0[0], t.z - p0[1]) > 40; }, { id: run.ent, p0 }, 120_000, 'the runaway driving off');
  // siren on (RB at the wheel), catch up (a teleport beside it), and the hits
  await press(page, RB, id => !!window.roverlands.session.ents.get(id).acts.siren, cop.id, 'the siren');
  await page.evaluate(({ cid, rid }) => { const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(cid), R = s.ents.get(rid), t = R.veh.rb.translation(); A.veh.teleport([t.x + 3, w.heightAt(t.x + 3, t.z) + s.restLift(A.kind) + 0.3, t.z], 0); }, { cid: cop.id, rid: run.ent });
  await page.waitForTimeout(600);
  const g3 = await gold(page);
  for (let k = 0; k < 8; k++) {
    await page.evaluate(({ rid, cid }) => { const s = window.roverlands.session, w = window.roverlands.world, A = s.ents.get(cid), R = s.ents.get(rid), t = R.veh.rb.translation(); A.veh.teleport([t.x + 3, w.heightAt(t.x + 3, t.z) + s.restLift(A.kind) + 0.3, t.z], 0); s.work.test.hit(rid, cid, 30); }, { rid: run.ent, cid: cop.id });
    await page.waitForTimeout(500);
    if ((await W(page)).runaways.find(r => r.id === run.id)?.stopped) break;
  }
  await waitState(page, id => window.roverlands.session.work.debug().runaways.find(r => r.id === id)?.stopped !== false, run.id, 20_000, 'the runaway stopped');
  await page.waitForFunction(g => (window.roverlands.ui.net.last?.profile?.profile?.gold ?? 0) > g, g3, { timeout: 10_000 });
  expect(await jobDone(page, 'patrol')).toContain(1);

  }
  if (PARTS.includes('haul')) {
  // ================================================================== HAUL: parcels around Marrow Flats
  const depot = await page.evaluate(() => window.roverlands.world.sites.places.find(p => p.id === 'marrow_flats_depot'));
  const van = (await entsOf(page, 'delivery_van')).sort((a, b) => Math.hypot(a.x - depot.x, a.z - depot.z) - Math.hypot(b.x - depot.x, b.z - depot.z))[0];
  await board(page, van.id);
  await page.evaluate(() => window.roverlands.session.work.test.start('haul'));
  await waitState(page, () => !!window.roverlands.session.work.debug().order, null, 15_000, 'the freight order');
  // it is parked in the yard: stopped there, it loads
  await waitState(page, () => window.roverlands.session.work.debug().loads.length > 0, null, 30_000, 'the van loaded');
  const load = (await W(page)).loads[0];
  expect(load.cargo).toBe('parcels');
  const g4 = await gold(page);
  for (const stop of load.dest.list) {
    await page.evaluate(({ id, s }) => { const S = window.roverlands.session, w = window.roverlands.world, A = S.ents.get(id); A.veh.teleport([s.x, w.heightAt(s.x, s.z) + S.restLift(A.kind) + 0.3, s.z], 0); }, { id: van.id, s: stop });
    await waitState(page, sid => !window.roverlands.session.work.debug().loads.some(l => l.dest.list?.some(q => q.id === sid && !q.done)), stop.id, 30_000, 'a parcel stop');
  }
  await waitState(page, () => window.roverlands.session.work.debug().loads.length === 0, null, 15_000, 'the parcel round done');
  expect(await gold(page)).toBeGreaterThan(g4);
  expect(await jobDone(page, 'haul')).toContain(1);
  await page.screenshot({ path: join(SHOTS, 'm7-haul-done.png') });

  }
  expect(errors, errors.join('\n')).toEqual([]);
  await ctx.close();
});

// the HUD with a call on, at a desktop and two phone widths: the job line and the hint readable and on screen
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone402', { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['phone360', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  test(`M7 HUD with a fire call on (${name})`, async ({ browser }) => {
    const { ctx, page, errors } = await start(browser, opts);
    const me = await page.evaluate(() => window.roverlands.ui.net.you);
    await page.evaluate(() => window.roverlands.session.work.test.start('fire'));
    await waitState(page, me => window.roverlands.session.work.debug().fires.some(f => f.by === me), me, 30_000, 'a fire call');
    const fire = (await W(page)).fires.find(f => f.by === me);
    const truck = (await entsOf(page, 'fire_truck')).sort((a, b) => a.x - b.x)[0];
    await board(page, truck.id, fire.x + 22, fire.z, -Math.PI / 2);
    await page.evaluate(f => { const s = window.roverlands.session; s.cam.yaw = -Math.PI / 2; }, fire);
    await page.waitForTimeout(1500);
    const hd = await page.evaluate(() => window.roverlands.session.hud());
    expect(hd.farm).toMatch(/Hay fire · severity/);
    expect(hd.farm).toMatch(/Tank \d+%/); expect(hd.hint).toMatch(/water cannon/);
    // whatever element shows the line is on screen and inside the width
    const box = await page.evaluate(() => { const el = [...document.querySelectorAll('body *')].find(e => e.children.length === 0 && /Hay fire · severity/.test(e.textContent || '')); if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight, fs: parseFloat(getComputedStyle(el).fontSize) }; });
    expect(box, 'the job line is drawn').not.toBeNull();
    expect(box.l).toBeGreaterThanOrEqual(0); expect(box.r).toBeLessThanOrEqual(box.w + 1); expect(box.b).toBeLessThanOrEqual(box.h);
    expect(box.fs).toBeGreaterThanOrEqual(11);
    await page.screenshot({ path: join(SHOTS, `m7-hud-${name}.png`) });
    expect(errors, errors.join('\n')).toEqual([]);
    await ctx.close();
  });
}
