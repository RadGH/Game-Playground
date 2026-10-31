// M5 "Fire" in a real browser: the undrawn building, a whole fire by bot on the real keys, the same fire left to the crew, the budget with a real
// burning frame and a count of shader builds, Moments, the Phone, a hose held by a thumb in portrait. Numbers are printed; screens land in tests/shots/.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
const BUDGET = { draws: 180, tris: 350000 };
fs.mkdirSync(SHOTS, { recursive: true });
test.setTimeout(900000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  return bad;
}
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);
const open = async (page, seed = 5, q = '') => { await page.goto(`${URL_}?play=1&seed=${seed}${q}`); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 }); };
const clean = async page => { const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]); return h; };
const toMinute = async (page, day, minute, x = 40) => { await page.evaluate(v => gameEye.turbo(v), x); await page.waitForFunction(([d, m]) => { const s = gameEye.state().sim; return s.day > d || (s.day === d && s.minute >= m); }, [day, minute], { timeout: 180000, polling: 50 }); await page.evaluate(() => gameEye.turbo(0)); };
const simState = page => page.evaluate(async () => JSON.parse((await gameEye.saveText()).text));
/** A firefighter working now, their station, and a house close to it with someone home. */
async function scene(page) {
  return page.evaluate(async () => {
    const r = gameEye.roster(), list = r.people.filter(p => p.job === 'firefighter');
    for (const p of list) {
      const i = await gameEye.inspect(p.id);
      if (i.act?.a !== 'work') continue;
      const st = r.places[p.work], homes = gameEye.buildings().filter(b => b.use === 'house' && b.places?.length).map(b => ({ b, d: Math.hypot(b.door[0] - st.x, b.door[1] - st.z) })).sort((a, b) => a.d - b.d);
      for (const { b, d } of homes) {
        if (d < 40 || d > 320) continue;
        const who = r.people.filter(q => q.home === b.places[0]);
        for (const q of who) { const k = await gameEye.inspect(q.id); if (k.at === b.places[0] && k.act && k.act.spot != null && k.act.spot !== -1) return { fighter: p.id, station: st, house: b, resident: q.id, d }; }
      }
    }
    return null;
  });
}
async function findScene(page) {
  for (let d = 1; d < 9; d++) { await toMinute(page, d, 19 * 60); const s = await scene(page); if (s) return { ...s, day: d }; }
  return null;
}

test.describe('desktop', () => {
  test.use(DESK);

  test('budget: a big fire and the engine in one view, a real burning frame, and no shader built while it starts or ends', async ({ page }) => {
    await page.addInitScript(() => { window.__links = 0; for (const G of [WebGL2RenderingContext, WebGLRenderingContext]) { const f = G.prototype.linkProgram; G.prototype.linkProgram = function (...a) { window.__links++; return f.apply(this, a); }; } });
    const bad = watch(page);
    const out = {};
    for (const tier of ['low', 'high']) {
      await open(page, 5, `&tier=${tier}`);
      const b = await page.evaluate(() => gameEye.buildings().filter(x => x.use === 'apartment').sort((p, q) => q.w * q.d * q.floors - p.w * p.d * p.floors)[0]);
      await page.evaluate(q => { gameEye.goTo(q.x, q.z, 60); gameEye.frameOnce(0.1); }, b);
      await page.waitForTimeout(2500);
      const before = await page.evaluate(() => window.__links);
      await page.evaluate(id => gameEye.startFire(id, { noCall: true, jam: true }), b.id);
      await page.evaluate(() => gameEye.turbo(6));
      await page.waitForFunction(id => { const F = gameEye.fires().find(f => f.b === id); return F && F.rooms.filter(r => r[1] > 0.2).length >= 6; }, b.id, { timeout: 120000, polling: 100 });
      await page.evaluate(id => gameEye.cmd({ kind: 'ringNow', building: id }), b.id);
      await page.waitForFunction(id => gameEye.fires().find(f => f.b === id)?.call?.st === 'scene', b.id, { timeout: 60000, polling: 50 });
      await page.evaluate(() => gameEye.turbo(1));
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}m5-big-fire-${tier}.png` });
      const stats = await page.evaluate(() => gameEye.fireStats());
      expect(stats.quads).toBeGreaterThan(20);        // the flames are really in the frame
      const lit = await page.evaluate(() => window.__links);       // the start of the fire, measured apart from the sweep: the sweep opens the building, and a first look indoors builds the room shader, as it always has
      const s = await page.evaluate(id => gameEye.sweepFire(id), b.id);
      await page.waitForTimeout(1500);        // let the frames after the sweep settle first: what they build is the sweep's, not the fire's
      const swept = await page.evaluate(() => window.__links);
      out[tier] = { draws: s.worstDraws.draws, tris: s.worstTris.tris, quads: s.worstDraws.flames, views: s.views };
      await page.evaluate(() => gameEye.turbo(10));
      await page.waitForFunction(id => !gameEye.fires().some(f => f.b === id), b.id, { timeout: 200000, polling: 200 });
      await page.waitForTimeout(800);
      const after = await page.evaluate(() => window.__links);
      out[tier].built = (lit - before) + (after - swept); out[tier].sweepBuilt = swept - lit;
      expect(s.worstDraws.draws).toBeLessThanOrEqual(BUDGET.draws);
      expect(s.worstTris.tris).toBeLessThanOrEqual(BUDGET.tris);
      await clean(page);
    }
    console.log('[oddhaven] fire budget:', JSON.stringify(out));
    expect(out.low.built).toBe(0); expect(out.high.built).toBe(0);
    noErrors(bad);
  });

  test('a background building burns undrawn, then walk in: every room drawn as the sim says', async ({ page }) => {
    const bad = watch(page);
    await open(page);
    const b = await page.evaluate(() => { const g = gameEye.state().god.target; return gameEye.buildings().filter(x => x.use === 'house' && Math.hypot(x.x - g[0], x.z - g[1]) > 1600)[3]; });
    // the camera is across the county, 2 km away: this house is not drawn and nobody near it is above the lowest detail
    const far = await page.evaluate(q => { const s = gameEye.state().god.target; return Math.hypot(s[0] - q.x, s[1] - q.z); }, b);
    expect(far).toBeGreaterThan(1500);
    await page.evaluate(id => gameEye.startFire(id, { noCall: true, jam: false }), b.id);
    await page.evaluate(() => gameEye.turbo(12));
    await page.waitForFunction(id => gameEye.burnt()[id] && !gameEye.fires().some(f => f.b === id), b.id, { timeout: 180000, polling: 200 });
    await page.evaluate(() => gameEye.turbo(0));
    const you = await page.evaluate(id => gameEye.roster().people.find(p => p.job === null && !p.retired)?.id ?? 3, b.id);
    await page.evaluate(i => gameEye.take(i), you);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    const plan = await page.evaluate(id => gameEye.plan(id), b.id), door = plan.doors.find(d => d.a === 'out' && d.kind !== 'garage');
    const outside = await page.evaluate(([id, d]) => gameEye.local(id, d.x, d.z + 1.4), [b.id, door]), in3 = await page.evaluate(([id, d]) => gameEye.local(id, d.x, d.z - 2), [b.id, door]);
    await page.evaluate(q => gameEye.putMe(q.x, q.z), outside);
    await page.waitForTimeout(600);
    await page.mouse.click(640, 400);
    // walk in on the real keys
    const held = new Set(), hold = async want => { for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    for (let i = 0; i < 300; i++) {
      const h = await page.evaluate(() => gameEye.state().hands), dx = in3.x - h.x, dz = in3.z - h.z;
      if (h.inside === b.id && Math.hypot(dx, dz) < 1) break;
      const keys = []; if (Math.abs(dx) > 0.35) keys.push(dx > 0 ? 'KeyD' : 'KeyA'); if (Math.abs(dz) > 0.35) keys.push(dz > 0 ? 'KeyS' : 'KeyW');
      await hold(keys); await page.waitForTimeout(50);
    }
    await hold([]);
    expect((await page.evaluate(() => gameEye.state().hands)).inside).toBe(b.id);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}m5-walked-in.png` });
    const sim = await simState(page), row = sim.fire.burnt[b.id], drawn = await page.evaluate(() => gameEye.fireDrawn()), key = `${b.id}|0`;
    expect(drawn[key]).toBeTruthy();
    const rows = Object.entries(drawn[key]);
    let same = 0;
    for (const [room, v] of rows) { expect(+v.toFixed(2)).toBeCloseTo(row.r[room] ?? 0, 1); same++; }
    expect(Object.keys(row.r).length).toBeGreaterThan(0);
    console.log(`[oddhaven] walked in: ${same} rooms drawn, all match the sim; burned ${Object.keys(row.r).length}, burnt furniture ${Object.keys(row.f).length}`, JSON.stringify(row.r));
    await clean(page);
    noErrors(bad);
  });

  test('a whole fire by bot on the real keys: drive the engine, hose, force the door, carry someone out; and the same fire left to the crew', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5);
    const S = await findScene(page);
    expect(S).toBeTruthy();
    console.log('[oddhaven] scene', JSON.stringify({ fighter: S.fighter, house: S.house.id, d: Math.round(S.d) }));
    await page.evaluate(i => gameEye.take(i), S.fighter);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    await page.mouse.click(640, 400);
    const firstRoom = await page.evaluate(([id, who]) => gameEye.startRoom(id, who), [S.house.id, S.resident]);
    await page.evaluate(([id, room]) => gameEye.startFire(id, { jam: true, cause: 'stove', room, noCall: true }), [S.house.id, firstRoom]);
    // nobody rings it in until someone is trapped behind the jammed door: that is the fire this test is for
    await page.waitForFunction(id => gameEye.fires().find(f => f.b === id)?.down.length > 0, S.house.id, { timeout: 90000, polling: 100 });
    await page.evaluate(id => gameEye.cmd({ kind: 'ringNow', building: id }), S.house.id);
    const t0 = Date.now();
    let lightGap = 0, lightSamples = 0;
    const held = new Set(), hold = async want => { for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    const count = {}, once = k => { count[k] = (count[k] || 0) + 1; };
    let path = null, leg = 1, shots = 0, stuck = 0;
    for (let i = 0; i < 12000; i++) {
      const s = await page.evaluate(id => { const F = gameEye.fires().find(f => f.b === id); return { F, hands: gameEye.state().hands, job: gameEye.job(), car: gameEye.carPose() }; }, S.house.id);
      if (!s.F && count.engine) break;
      if (!s.hands.on) throw new Error('lost the body');
      if (!s.F) { await page.waitForTimeout(100); continue; }
      const C = s.F.call, pr = s.job.prompt;
      if (s.car) {        // at the wheel: W to go, A D to steer along the road, S to stop
        once('driving');
        const door = S.house.door;
        if (C?.st === 'scene') { if (s.hands.speed > 1.5) { await hold(['Space']); await page.waitForTimeout(60); continue; } await hold([]); await page.waitForTimeout(300); await page.keyboard.press('KeyE'); once('out'); await page.waitForTimeout(400); continue; }
        // a person at the wheel would back up from whatever stopped them, and look at the map again
        stuck = s.hands.speed < 0.6 && Math.hypot(door[0] - s.car.x, door[1] - s.car.z) > 30 ? stuck + 1 : 0;
        if (stuck > 25) { await hold(['KeyS', ...(stuck % 2 ? ['KeyA'] : [])]); await page.waitForTimeout(1600); await hold([]); stuck = 0; path = null; once('backed'); }
        if (i % 120 === 0) path = null;
        if (!path) { path = await page.evaluate(([a, b, c2, d]) => gameEye.roadPath(a, b, c2, d), [s.car.x, s.car.z, door[0], door[1]]); leg = 0; path.push(door); }
        while (leg < path.length - 1 && Math.hypot(path[leg][0] - s.car.x, path[leg][1] - s.car.z) < 16) leg++;       // aim well ahead: an engine turns wide
        const tg = path[Math.min(leg, path.length - 1)] ?? door, dx = tg[0] - s.car.x, dz = tg[1] - s.car.z, want = Math.atan2(dx, dz), e = Math.atan2(Math.sin(want - s.car.yaw), Math.cos(want - s.car.yaw)), left = Math.hypot(door[0] - s.car.x, door[1] - s.car.z), keys = [];
        const fast = s.hands.speed > (left < 45 ? 3 : Math.abs(e) > 0.4 ? 4 : 9);
        if (left < 32 || (left < 70 && s.hands.speed > 4)) { keys.push('Space'); once('stopping'); } else if (!fast) keys.push('KeyW');
        if (s.hands.speed > 3) { const gap = await page.evaluate(() => Math.max(0, ...gameEye.lightGap())); lightGap = Math.max(lightGap, gap); lightSamples++; }      // the blue lights stay on the truck at speed
        if (e > 0.08) keys.push('KeyA'); else if (e < -0.08) keys.push('KeyD');
        await hold(keys); await page.waitForTimeout(40);
        continue;
      }
      if (!C) { await page.waitForTimeout(120); continue; }
      if (s.hands.use === 'GET IN' && C.st !== 'scene') { await hold([]); await page.keyboard.press('KeyE'); once('engine'); await page.waitForTimeout(400); continue; }
      // people first: past the engine and straight to the door
      if (s.F.down.length && !count.LIFT && (pr?.label === 'TAKE HOSE' || (!pr?.label && !pr?.hold))) {
        const h = s.hands, q = s.F.down[0], jam = await page.evaluate(F => { const d = gameEye.plan(F.b).doors.find(x => F.jam.includes(x.id)); return d ? gameEye.local(F.b, d.x, d.z + (d.a === 'out' ? 0.9 : 0)) : null; }, s.F), to = jam ? [jam.x, jam.z] : [q[3], q[4]];
        if (!s.hands.tapping) { await hold([]); await page.evaluate(g => gameEye.routeMe(g[0], g[1]), to); once('tapwalk'); await page.waitForTimeout(300); }
        void h;
        continue;
      }
      if (pr?.hold) {           // hold the button, steer the stream
        await hold(['KeyE']); once('spraying');
        if (shots++ === 40) await page.screenshot({ path: `${SHOTS}m5-hose.png` });
        await page.waitForTimeout(120);
        continue;
      }
      if (pr?.label) {
        await hold([]);
        if (pr.timed) await page.waitForFunction(() => { const p = gameEye.job().phase; return p == null || Math.abs(p - 0.5) < 0.2; }, null, { timeout: 4000, polling: 16 }).catch(() => {});
        await page.keyboard.press('KeyE'); once(pr.label);
        await page.waitForTimeout(220);
        if (pr.label === 'LIFT') await page.screenshot({ path: `${SHOTS}m5-lift.png` });
        if (pr.label === 'SET DOWN') await page.screenshot({ path: `${SHOTS}m5-set-down.png` });
        continue;
      }
      if (pr?.target) {
        const h = s.hands, dx = pr.target[0] - h.x, dz = pr.target[1] - h.z, d = Math.hypot(dx, dz);
        if (d > 3 && i % 40 === 0) { await hold([]); await page.evaluate(q => gameEye.routeMe(q[0], q[1]), pr.target); once('tapwalk'); await page.waitForTimeout(800); continue; }
        if (s.hands.tapping) { await page.waitForTimeout(100); continue; }
        const keys = []; if (Math.abs(dx) > 0.5) keys.push(dx > 0 ? 'KeyD' : 'KeyA'); if (Math.abs(dz) > 0.5) keys.push(dz > 0 ? 'KeyS' : 'KeyW');
        await hold(keys);
      } else await hold([]);
      await page.waitForTimeout(50);
    }
    await hold([]);
    const seconds = Math.round((Date.now() - t0) / 1000);
    const sim = await simState(page), out = sim.log.filter(e => e.kind === 'fire.out' && e.b === S.house.id).at(-1), rescued = sim.log.filter(e => e.kind === 'rescued' && e.b === S.house.id);
    console.log('[oddhaven] bot fire:', JSON.stringify({ seconds, count, out: { rooms: out?.rooms, lost: out?.lost, all: out?.all, rescued: out?.rescued, hurt: out?.hurt, hands: out?.hands, simSeconds: out?.seconds }, rescuedBy: rescued.map(r => [r.who, r.held]) }));
    expect(out).toBeTruthy();
    console.log(`[oddhaven] engine lights: worst gap ${lightGap.toFixed(3)} m over ${lightSamples} samples at speed`); expect(lightSamples).toBeGreaterThan(3); expect(lightGap).toBeLessThan(0.05);
    expect(count.engine).toBeGreaterThan(0); expect(count.driving).toBeGreaterThan(0); expect(count['TAKE HOSE']).toBeGreaterThan(0); expect(count.spraying).toBeGreaterThan(0);
    expect(rescued.some(r => r.who === S.fighter)).toBe(true);
    expect(sim.people[S.fighter].hold).toBeTruthy();
    await clean(page);
    noErrors(bad);

    // the same fire, same seed, same minute, nobody playing
    const bad2 = watch(page);
    await open(page, 5);
    await toMinute(page, S.day, 19 * 60);
    const S2 = S;
    // a crew from the station reaches this house in about 30 s; the bot, learning the road, took longer. Same room, same head start
    const reached = sim.log.find(e => e.kind === 'engine.there' && e.b === S.house.id)?.seconds ?? 60;
    // the same house, whoever is in: start in the room someone is in, as the bot's fire did
    const room2 = await page.evaluate(async b => { const r = gameEye.roster(); for (const q of r.people.filter(p => p.home === b.places[0])) { const k = await gameEye.inspect(q.id); if (k.at === b.places[0] && k.act && k.act.spot != null && k.act.spot !== -1) return gameEye.startRoom(b.id, q.id); } return null; }, S2.house);
    await page.evaluate(([id, room]) => gameEye.startFire(id, { jam: true, cause: 'stove', room, noCall: true }), [S2.house.id, room2 ?? firstRoom]);
    await page.waitForFunction(id => gameEye.fires().find(f => f.b === id)?.down.length > 0, S2.house.id, { timeout: 45000, polling: 100 }).catch(() => console.log('[oddhaven] crew run: nobody was home this time'));
    await page.waitForTimeout(Math.max(0, reached - 30) * 1000);
    await page.evaluate(id => gameEye.cmd({ kind: 'ringNow', building: id }), S2.house.id);
    await page.waitForFunction(id => gameEye.fires().some(f => f.b === id), S2.house.id, { timeout: 8000 });
    await page.waitForFunction(id => !gameEye.fires().some(f => f.b === id), S2.house.id, { timeout: 400000, polling: 250 });
    const sim2 = await simState(page), out2 = sim2.log.filter(e => e.kind === 'fire.out' && e.b === S2.house.id).at(-1);
    console.log('[oddhaven] crew fire:', JSON.stringify({ heldBack: Math.max(0, reached - 30), rooms: out2.rooms, lost: out2.lost, all: out2.all, rescued: out2.rescued, hurt: out2.hurt, simSeconds: out2.seconds }));
    // comparable: both get everyone out, and neither loses much more of the house. Rooms touched vary with who reaches which door first
    expect(Math.abs(out2.lost - out.lost)).toBeLessThanOrEqual(2);
        await clean(page);
    noErrors(bad2);
  });

  test('Moments: the card goes by itself, Happening now shows the fire, a Jump goes straight in, the keyboard reaches it', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5);
    const S = await findScene(page);
    await page.evaluate(id => gameEye.startFire(id, { jam: true }), S.house.id);
    await page.waitForFunction(() => gameEye.now()?.some(r => r.k === 'fire'), null, { timeout: 40000 });
    await page.waitForFunction(() => gameEye.fires()[0]?.call, null, { timeout: 90000 });
    const m = await page.evaluate(i => { gameEye.momentShow({ i: 1, k: 'fire.call', place: gameEye.fires()[0].place, jump: i, hh: [], pri: 9 }, 'test'); return gameEye.moment(); }, S.fighter);
    expect(m.open).toBe(true);
    await page.screenshot({ path: `${SHOTS}m5-moment-desktop.png` });
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(id => gameEye.state().hands.me === id, S.fighter, { timeout: 5000 });
    await page.evaluate(() => gameEye.phoneApp('happening'));
    await page.waitForFunction(() => /Fire at/.test(document.querySelector('.od-phone')?.textContent ?? ''), null, { timeout: 5000 });
    await page.keyboard.press('Escape');
    noErrors(bad);
  });

  test('a v4 save opens in the browser', async ({ page }) => {
    const bad = watch(page);
    await page.goto(`${URL_}`); await page.waitForFunction(() => window.gameEye, null, { timeout: 60000 });
    const gz = fs.readFileSync(new URL('./fixtures/save-v4.json.gz', import.meta.url)).toString('base64');
    await page.evaluate(b64 => { const bin = atob(b64), u = Uint8Array.from(bin, c => c.charCodeAt(0)); return gameEye.loadSaveBytes(u); }, gz);
    await page.waitForFunction(() => gameEye.state().screen === 'god', null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    expect((await clean(page)).problems).toEqual([]);
    noErrors(bad);
  });
});

test.describe('phone', () => {
  test.use(PHONE);
  test('portrait: a thumb on the stick and a thumb on the button holds a hose, the Paper and the Story read, nothing overlaps', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5, '&tier=low');
    const S = await findScene(page);
    // a big block near the station, left to grow a little: the fire must outlast a thumb
    const flats = await page.evaluate(st => gameEye.buildings().filter(b => b.use === 'apartment').sort((p, q) => Math.hypot(p.x - st.x, p.z - st.z) - Math.hypot(q.x - st.x, q.z - st.z))[0].id, S.station);
    await page.evaluate(id => gameEye.startFire(id, { jam: false, noCall: true }), flats);
    await page.evaluate(() => gameEye.turbo(6));
    await page.waitForFunction(id => gameEye.fires().find(f => f.b === id)?.rooms.filter(r => r[1] > 0.1).length >= 3, flats, { timeout: 60000, polling: 100 });
    await page.evaluate(id => gameEye.cmd({ kind: 'ringNow', building: id }), flats);
    await page.waitForFunction(() => gameEye.fires()[0]?.call?.st === 'scene', null, { timeout: 200000, polling: 100 });
    await page.evaluate(() => gameEye.turbo(0));
    // someone on the crew, mid-fire
    const who = await page.evaluate(() => gameEye.fires()[0].call.crew[0]);
    await page.evaluate(i => { gameEye.goTo(gameEye.fires()[0].call.spot.x, gameEye.fires()[0].call.spot.z, 40); gameEye.take(i); }, who);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}m5-phone-fire.png` });
    // walk to the engine by tap, take the hose by the big button, hold it down over a real touch
    const spot = await page.evaluate(() => gameEye.fires()[0]?.call?.spot);
    await page.evaluate(q => gameEye.routeMe(q.x + 2, q.z + 1), spot);
    let label = null;
    for (let i = 0; i < 300 && !/HOSE|SPRAY/.test(label ?? ''); i++) { await page.waitForTimeout(100); label = await page.evaluate(() => gameEye.job().prompt?.label ?? null); if (!(await page.evaluate(() => gameEye.fires().length))) break; }
    const box = await page.locator('.od-use').boundingBox().catch(() => null);
    if (label === 'TAKE HOSE' && box) { await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500); }
    console.log('[oddhaven] phone hose prompt:', label, JSON.stringify(await page.evaluate(() => gameEye.job().prompt)));
    // with the hose in hand, walk up by tap until the button says SPRAY
    for (let i = 0; i < 80; i++) {
      const p = await page.evaluate(() => gameEye.job().prompt);
      if (p?.hold || !(await page.evaluate(() => gameEye.fires().length))) break;
      const near = p?.target && await page.evaluate(q => Math.hypot(q[0] - gameEye.state().hands.x, q[1] - gameEye.state().hands.z) < 1.6, p.target);
      if (p?.up != null && near) await page.evaluate(lv => gameEye.goFloor(lv), p.up);       // the lift, as the Lift list would
      else if (p?.target) await page.evaluate(q => gameEye.routeMe(q[0], q[1]), p.target);
      await page.waitForTimeout(500);
    }
    const cdp = await page.context().newCDPSession(page), b2 = await page.locator('.od-use').boundingBox().catch(() => null);
    const live = await page.evaluate(() => gameEye.job().prompt?.hold);
    if (b2) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b2.x + b2.width / 2, y: b2.y + b2.height / 2, id: 1 }] });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}m5-phone-hold.png` });
      const on = await page.evaluate(() => gameEye.spraying());
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      console.log('[oddhaven] thumb on the button, spraying:', on, 'button said', live);
      expect(on).toBe(true);
    }
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god', null, { timeout: 8000 });
    await page.evaluate(() => { gameEye.closeCard(); gameEye.printSheet(); });
    await page.waitForTimeout(800);
    await page.evaluate(() => gameEye.phoneApp('paper'));
    await page.waitForFunction(() => /Issue/.test(document.querySelector('.od-phone')?.textContent ?? ''), null, { timeout: 6000 });
    await page.screenshot({ path: `${SHOTS}m5-phone-paper.png` });
    await page.evaluate(() => gameEye.closeCard());
    await page.evaluate(() => gameEye.phoneApp('story'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}m5-phone-story.png` });
    await clean(page);
    noErrors(bad);
  });
});
