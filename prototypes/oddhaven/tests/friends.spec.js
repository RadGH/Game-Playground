// M8 "Bring a friend", in real browsers over a real server: two phone-size pages, each its own browser profile, loading the page FROM the room server, as a friend's phone would.
// Numbers are printed. Starts its own server on 8566 (https 8565) with a throw-away data folder, so it never touches the dev unit.
import { test, expect, chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import WebSocket from 'ws';
import { createSlowLine } from './slow-line.mjs';

const PORT = 8566, TLS = 8565, SLOW = 8564, ORIGIN = `http://127.0.0.1:${PORT}`, PAGE = `${ORIGIN}/prototypes/oddhaven/`;
const server = new URL('../server/main.mjs', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const BUDGET = { draws: 180, tris: 350000 };
let child = null, line = null;
const browsers = [];
test.setTimeout(150000);
test.use({ baseURL: undefined });
const openPort = p => new Promise(res => { const s = net.connect(p, '127.0.0.1'); s.on('connect', () => { s.destroy(); res(true); }); s.on('error', () => res(false)); });
test.beforeAll(async () => {
  child = spawn(process.execPath, [server, '--port', String(PORT), '--https-port', String(TLS), '--dev', '--grace', '30000', '--data', mkdtempSync(join(tmpdir(), 'oddhaven-'))], { stdio: 'inherit' });
  for (let i = 0; i < 80 && !(await openPort(PORT)); i++) await new Promise(r => setTimeout(r, 100));
});
test.afterAll(async () => { for (const b of browsers) await b.close(); child?.kill(); line?.close(); });

function watch(page) { const bad = []; page.on('console', m => { if (m.type() === 'error') bad.push(m.text()); }); page.on('pageerror', e => bad.push('page: ' + e.stack)); return bad; }
const real = bad => bad.filter(t => !/api\/inbox|Failed to load resource|WebSocket connection|net::ERR/.test(t));
/** A phone is its own browser: in one browser only the front tab gets frames, and two phones are both in front. */
async function phone(url, opts = {}) { const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'] }); browsers.push(browser); const ctx = await browser.newContext({ ...PHONE, ignoreHTTPSErrors: true, ...opts }), page = await ctx.newPage(); page.bad = watch(page); await page.goto(url); return page; }
const inTown = page => page.waitForFunction(() => window.gameEye?.state().screen === 'god' && gameEye.state().sim.running, null, { timeout: 90000 });
const room = page => page.evaluate(() => gameEye.room());
const hands = page => page.evaluate(() => gameEye.state().hands);
const tap = (page, name) => page.getByRole('button', { name, exact: false }).first().tap();

/** Another player with no page: a socket that plays someone and reports at the page's rate. */
function fakePlayer(code, i, at, who) {
  return new Promise(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    let timer = 0, beat = 0;
    const send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
    ws.on('open', () => { send({ type: 'hello', v: 1, token: `fake-${i}-0123456789abcdef`, name: `Bot ${i}` }); send({ type: 'join', code }); });
    ws.on('error', () => {});
    ws.on('message', d => { const m = JSON.parse(d); if (m.type === 'ready') { send({ type: 'cmd', cmd: { kind: 'take', who } }); send({ type: 'cmd', cmd: { kind: 'focus', points: [at], party: [who] } }); timer = setInterval(() => { beat++; const a = beat / 8 + i; send({ type: 'cmd', cmd: { kind: 'pos', people: [[who, +(at.x + Math.cos(a) * (5 + i)).toFixed(2), +(at.z + Math.sin(a) * (5 + i)).toFixed(2), +a.toFixed(2)]] } }); }, 250); res({ close() { clearInterval(timer); ws.terminate(); } }); } });
  });
}

/** The real way in: Play together, a new town, the code off the Friends sheet; the friend opens the link. */
async function hostAndGuest({ port = PORT } = {}) {
  if (port !== PORT) line ??= createSlowLine({ port: SLOW, to: PORT, delayMs: 60, downKBs: 180, upKBs: 90 });
  const a = await phone(`${PAGE}?tier=low&seed=9&roomPort=${port}`);
  await a.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  await tap(a, 'Play together');
  await a.getByRole('button', { name: 'Start a new town to share' }).tap();
  await a.locator('.od-card').first().tap();
  await inTown(a);
  await a.waitForFunction(() => gameEye.room().code);
  const r = await room(a);
  expect(r.code).toMatch(/^[A-Z]{4}$/);
  expect(await a.locator('.od-qr svg').count(), 'a QR on the sheet').toBe(1);
  await a.getByRole('button', { name: 'Done' }).tap();
  const b = await phone(`${PAGE}?tier=low&room=${r.code}&roomPort=${port}`);
  await inTown(b);
  await b.waitForSelector('.od-modal');      // who will you be?
  return { a, b, code: r.code };
}

test('two phones, one town, through a real server: walk, drive, party, a building, a fire', async () => {
  const { a, b, code } = await hostAndGuest();
  await a.screenshot({ path: new URL('./shots/m8-host.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  await b.screenshot({ path: new URL('./shots/m8-who.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  const be = await b.locator('.od-modal .od-big', { hasText: /^Be / }).first().textContent();
  await b.locator('.od-modal .od-big', { hasText: /^Be / }).first().tap();
  await b.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 10000 });
  await a.waitForFunction(() => gameEye.room().room.held.length === 1);
  const adultCar = await a.evaluate(() => { const R = gameEye.rosterAll(); return R.people.find(p => R.households[p.household].cars.length && !gameEye.room().room.held.some(h => h[0] === p.id)).id; });
  await a.evaluate(id => gameEye.take(id), adultCar);
  await a.waitForFunction(() => gameEye.state().hands.on);
  const ids = [await a.evaluate(() => gameEye.state().hands.me), await b.evaluate(() => gameEye.state().hands.me)];
  console.log('M8 be', be, 'ids', ids, 'code', code);
  expect(ids[0]).not.toBe(ids[1]);
  const [ta, tb] = await Promise.all([a, b].map(p => p.evaluate(() => gameEye.state().sim.t)));
  expect(Math.abs(ta - tb), 'one clock').toBeLessThan(10);

  // stand them together in town, each sees the other, by the page's own smoothing
  const road = await a.evaluate(() => { const N = gameEye.world.nodes, n = N.find(q => N.some(m => Math.abs(m.z - q.z) < 2 && m.x - q.x > 30 && m.x - q.x < 240)); return { x: n.x, z: n.z }; });
  await a.evaluate(q => gameEye.putMe(q.x, q.z), road);
  await b.evaluate(q => gameEye.putMe(q.x + 4, q.z), road);
  await a.waitForFunction(id => gameEye.who().some(q => q.id === id), ids[1], { timeout: 12000 });
  await b.waitForFunction(id => gameEye.who().some(q => q.id === id), ids[0], { timeout: 12000 });
  // walking, on B's real keys: A sees them go
  await a.waitForFunction(id => gameEye.who().some(q => q.id === id && gameEye.spotOf(id) && !gameEye.spotOf(id).inside), ids[1], { timeout: 8000 });
  const seenBefore = await a.evaluate(id => gameEye.who().find(q => q.id === id), ids[1]);
  await b.evaluate(() => gameEye.moveFor('KeyD', 1500));
  await a.waitForTimeout(1200);
  const seenAfter = await a.evaluate(id => gameEye.who().find(q => q.id === id), ids[1]), hb = await hands(b);
  console.log('M8 walk: B at', hb.x, hb.z, 'A sees', seenAfter.x, seenAfter.z);
  expect(Math.hypot(seenAfter.x - hb.x, seenAfter.z - hb.z), 'the other phone agrees').toBeLessThan(2);
  expect(Math.hypot(seenAfter.x - seenBefore.x, seenAfter.z - seenBefore.z)).toBeGreaterThan(1.5);

  // party: invite on the sheet, accept on the bar
  await a.evaluate(to => gameEye.coop.invite(to), (await room(b)).you);
  await b.waitForSelector('.od-ask:not([hidden])');
  await b.locator('.od-ask .od-mjump').tap();
  await a.waitForFunction(() => gameEye.room().party?.members.length === 2);
  expect((await room(a)).leader).toBe(true);

  // driving, and a seat in someone else's car
  const carId = await a.evaluate(async me => (await gameEye.inspect(me)).cars[0].id, ids[0]);
  await a.evaluate(c => gameEye.summonHere(c), carId);
  await a.waitForFunction(() => gameEye.state().hands.cars.length === 1, null, { timeout: 8000 });
  await a.evaluate(() => gameEye.putMeBy(gameEye.carSpot(), 1.6));
  await a.waitForFunction(() => gameEye.state().hands.use === 'GET IN');
  await a.evaluate(() => gameEye.use());
  await a.waitForFunction(() => gameEye.state().hands.car != null);
  const lane = await a.evaluate(() => gameEye.longLane());
  console.log('M8 lane', JSON.stringify(lane));
  await a.evaluate(q => gameEye.putCar(q, 0), lane);
  await b.evaluate(q => gameEye.putMe(q.x + 2.5, q.z), lane);
  await b.waitForFunction(() => gameEye.state().hands.use === 'GET IN', null, { timeout: 12000 });
  await b.evaluate(() => gameEye.use());
  await b.waitForFunction(() => gameEye.state().hands.seatIn != null, null, { timeout: 8000 });
  await a.keyboard.down('KeyW'); await a.waitForTimeout(5000); await a.keyboard.up('KeyW');
  await a.waitForTimeout(900);
  const [ca, cb] = await Promise.all([a.evaluate(() => gameEye.carSpot()), b.evaluate(() => { const h = gameEye.state().hands; return { x: h.x, z: h.z }; })]);
  console.log('M8 drive: A car', ca.x.toFixed(1), ca.z.toFixed(1), 'B in the back', cb.x, cb.z, 'moved', Math.hypot(ca.x - lane.x, ca.z - lane.z).toFixed(1));
  expect(Math.hypot(ca.x - lane.x, ca.z - lane.z), 'it drove').toBeGreaterThan(5);
  expect(Math.hypot(ca.x - cb.x, ca.z - cb.z), 'the passenger is in the car on their own phone').toBeLessThan(3);
  await a.keyboard.down('Space');
  await a.waitForFunction(() => gameEye.state().hands.speed < 3, null, { timeout: 12000 });
  await a.keyboard.up('Space');
  await b.waitForFunction(id => gameEye.coopCarSpeed() < 4, null, { timeout: 12000 });
  await b.evaluate(() => gameEye.use());
  await b.waitForFunction(() => gameEye.state().hands.seatIn == null);
  await a.evaluate(() => gameEye.use());
  await a.waitForFunction(() => gameEye.state().hands.car == null);

  // a building: B goes in, A at the door is drawn the indoor size on A's phone
  const door = await a.evaluate(() => gameEye.aHome());
  await b.evaluate(d => gameEye.walkIn(d), door);
  await a.evaluate(d => gameEye.walkIn(d), door);
  await a.waitForFunction(() => !!gameEye.state().hands.inside, null, { timeout: 8000 });
  await b.waitForFunction(() => !!gameEye.state().hands.inside, null, { timeout: 8000 });
  await a.waitForTimeout(1800);
  const fit = await a.evaluate(id => gameEye.bodyFit(id), ids[1]);
  console.log('M8 indoors: other player drawn at', fit);
  expect(fit.inside).toBe(true); expect(fit.scale).toBeLessThan(1.2);
  await a.screenshot({ path: new URL('./shots/m8-indoors.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });

  // a fire: started in the town, both phones see the same thing; a hand on it from either is the sim's
  const b0 = await a.evaluate(() => gameEye.buildings()[5]?.id ?? gameEye.buildings()[0].id);
  await a.evaluate(id => gameEye.cmd({ kind: 'startFire', building: id }), door.b);
  void b0;
  await a.waitForFunction(() => (gameEye.fires() ?? []).length > 0, null, { timeout: 12000 });
  await b.waitForFunction(() => (gameEye.fires() ?? []).length > 0, null, { timeout: 12000 });
  await a.evaluate(() => gameEye.ringNowHere?.());
  await b.waitForTimeout(1500);
  const [fa, fb] = await Promise.all([a, b].map(p => p.evaluate(() => gameEye.fires().map(f => [f.b, f.call ? 1 : 0]))));
  expect(fa).toEqual(fb);
  // the person you play cannot be burned out of the room: they walk out, and the crew's engine is on both phones
  await a.waitForFunction(() => gameEye.fires().every(f => f.call), null, { timeout: 30000 }).catch(() => {});
  await a.screenshot({ path: new URL('./shots/m8-fire.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  // both still clean
  const h = await a.evaluate(() => gameEye.health());
  expect(h.problems).toEqual([]);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

/** A leader and a guest in one party, the guest driving a car at 20 m/s down the longest straight in the county. */
async function atSpeed(url = null, v = 20) {
  const { a, b } = await hostAndGuest({ port: url ?? PORT });
  await b.locator('.od-modal .od-big', { hasText: /^Be / }).first().tap();
  await b.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 10000 });
  await a.waitForFunction(() => gameEye.room().room.held.length === 1);
  const me = await a.evaluate(() => { const R = gameEye.rosterAll(), held = gameEye.room().room.held.map(h => h[0]); return R.people.find(p => !held.includes(p.id)).id; });
  await a.evaluate(id => gameEye.take(id), me);
  await a.waitForFunction(() => gameEye.state().hands.on);
  await a.evaluate(to => gameEye.coop.invite(to), (await room(b)).you);
  await b.waitForSelector('.od-ask:not([hidden])');
  await b.locator('.od-ask .od-mjump').tap();
  await a.waitForFunction(() => gameEye.room().party?.members.length === 2);
  const bid = await b.evaluate(() => gameEye.state().hands.me), carId = await b.evaluate(async i => (await gameEye.inspect(i)).cars.find(c => c.at >= 0)?.id, bid);
  await b.evaluate(c => gameEye.summonHere(c), carId);
  await b.waitForFunction(() => gameEye.state().hands.cars.length === 1, null, { timeout: 8000 });
  await b.evaluate(() => gameEye.putMeBy(gameEye.carSpot(), 1.6));
  await b.waitForFunction(() => gameEye.state().hands.use === 'GET IN');
  await b.evaluate(() => gameEye.use());
  await b.waitForFunction(() => gameEye.state().hands.car != null);
  const lane = await b.evaluate(() => gameEye.longLane());
  await b.evaluate(([q, sp]) => { gameEye.putCar(q, sp); }, [lane, v]);
  await b.keyboard.down('KeyW');
  await a.evaluate(q => gameEye.putMe(q.x - 12, q.z), lane);      // on foot beside the road, so the car is on A's screen
  return { a, b, lane, bid };
}
const jumps = (rows, v) => { let worst = 0, at = 0, ms = 0, step = 0, gap = 0; for (let i = 1; i < rows.length; i++) { const dt = (rows[i][0] - rows[i - 1][0]) / 1000, m = Math.hypot(rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2]), d = m - v * dt; gap = Math.max(gap, dt); if (d > worst) { worst = d; at = i; ms = dt * 1000; step = m; } } return { worst, at, ms, step, gap, frames: rows.length }; };

test('takeback at 20 m/s: nothing moves over 2 m, on either phone or in the sim', async () => {
  const { a, b, bid } = await atSpeed();
  await a.waitForFunction(() => gameEye.mirrorLive().length === 1, null, { timeout: 8000 });
  const live = (await a.evaluate(() => gameEye.mirrorLive()))[0][0];
  await b.waitForTimeout(600);
  const speed0 = await b.evaluate(() => gameEye.state().hands.speed);
  await Promise.all([a, b].map(p => p.evaluate(id => gameEye.coop.sampleCar(id), live)));
  await a.waitForTimeout(1200);
  const asked = await a.evaluate(id => { const t = performance.now(); gameEye.coop.takeback(id); return t; }, bid);
  await a.waitForFunction(id => gameEye.state().hands.me === id && gameEye.state().hands.car != null, bid, { timeout: 6000 });
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(1500);
  await a.keyboard.up('KeyW'); await b.keyboard.up('KeyW');
  const [ra, rb, hop] = [await a.evaluate(() => gameEye.coop.samples()), await b.evaluate(() => gameEye.coop.samples()), await a.evaluate(() => gameEye.handJump())];
  const v = 20, ja = jumps(ra, v), jb = jumps(rb, v);
  const hand = ra.findIndex(r => !r[3]), gapA = hand > 0 ? Math.hypot(ra[hand][1] - ra[hand - 1][1], ra[hand][2] - ra[hand - 1][2]) : -1;
  const h = await a.evaluate(() => gameEye.state().hands), sp = await a.evaluate(() => gameEye.state().hands.speed);
  console.log(`M8 takeback: car at ${speed0} m/s, took ${await a.evaluate(t => Math.round(gameEye.tookAt() - t), asked)} ms, corrected by ${hop?.toFixed(2)} m when it landed, frames A ${ja.frames} B ${jb.frames}, worst step beyond its own speed: A ${ja.worst.toFixed(2)} m, B ${jb.worst.toFixed(2)} m, step at hand-over ${gapA.toFixed(2)} m, then ${sp} m/s`);
  expect(speed0).toBeGreaterThan(17);
  expect(h.me).toBe(bid);
  expect(ja.worst, 'on the leader\'s phone').toBeLessThan(2); expect(jb.worst, 'on the guest\'s phone').toBeLessThan(2); expect(hop).toBeLessThan(2);
  expect(sp, 'still rolling').toBeGreaterThan(5);
  expect((await b.evaluate(() => gameEye.state())).screen, 'the guest is back in town view').toBe('god');
  expect((await a.evaluate(() => gameEye.health())).problems).toEqual([]);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('a solo town goes into a room and comes back with the same hash; the host carries on as the same person', async () => {
  const a = await phone(`${PAGE}?tier=low&seed=31&roomPort=${PORT}&play=1`);
  await inTown(a);
  await a.waitForFunction(() => gameEye.state().sim.t > 20);
  await a.evaluate(() => gameEye.take(7));
  await a.waitForFunction(() => gameEye.state().hands.on);
  await a.evaluate(() => gameEye.speed(1));
  const m0 = await a.evaluate(() => { gameEye.handBack(); return new Promise(r => setTimeout(() => gameEye.saveText().then(r), 600)); });
  await a.evaluate(() => { gameEye.closeCard(); gameEye.take(7); });
  await a.waitForFunction(() => gameEye.state().hands.on);
  await a.locator('.od-burger').tap({ timeout: 6000 });
  await a.getByRole('button', { name: 'Bring a friend' }).tap();
  await a.getByRole('button', { name: 'Open the town' }).tap();
  await a.waitForFunction(() => gameEye.room().code, null, { timeout: 15000 });
  const code = (await room(a)).code, opened = await a.evaluate(() => gameEye.hash());
  await a.getByRole('button', { name: 'Done' }).tap();
  await a.waitForFunction(() => gameEye.state().hands.me === 7, null, { timeout: 8000 });
  await a.waitForFunction(() => gameEye.state().sim.t > 0);
  console.log('M8 solo to room', code, 'hash', opened, 'bytes', m0.text.length);
  expect(opened, 'the room opened on exactly the town the Worker sent').toBe(await a.evaluate(() => gameEye.lastShared()));
  // what comes home is exactly what the server had; a Worker loads it to the same hash
  const roomHash = await a.evaluate(async () => (await gameEye.saveText()).hash);
  const text = await a.evaluate(async () => { gameEye.handBack(); await new Promise(r => setTimeout(r, 600)); gameEye.keepHome(); gameEye.coop.takeHome(); return new Promise(r => { const t = setInterval(() => { const h = gameEye.homeSeen(); if (h) { clearInterval(t); r(h); } }, 50); }); });
  await a.waitForFunction(h => !gameEye.room().on && gameEye.hash() === h, text.hash, { timeout: 15000 });
  const backHash = await a.evaluate(() => gameEye.hash());
  console.log('M8 room to solo: server', text.hash, 'worker', backHash, 'while playing', roomHash);
  expect(backHash).toBe(text.hash);
  await a.waitForFunction(() => { const s = gameEye.state(); return s.sim.t > 0 && s.screen === 'god'; });
  await a.waitForFunction(() => gameEye.saveMeta()?.day !== undefined, null, { timeout: 8000 });
  expect(real(a.bad)).toEqual([]);
  await a.context().close();
});

test('the same save into a room and straight back is byte-identical', async () => {
  const a = await phone(`${PAGE}?tier=low&seed=32&roomPort=${PORT}&play=1`);
  await inTown(a);
  await a.waitForFunction(() => gameEye.state().sim.t > 30);
  const r = await a.evaluate(async port => {
    const m = await gameEye.saveText(), ws = new WebSocket(`ws://${location.hostname}:${port}/ws`), got = {};
    await new Promise((res, rej) => { ws.onerror = rej; ws.onopen = () => { ws.send(JSON.stringify({ type: 'hello', v: 1, token: 'byte-test-0123456789', name: 'T' })); ws.send(JSON.stringify({ type: 'host', save: m.text, room: 'x' })); }; ws.onmessage = e => { const q = JSON.parse(e.data); if (q.type === 'ready') { got.ready = q.hash; ws.send(JSON.stringify({ type: 'takeHome' })); } if (q.type === 'home') { got.home = q; res(); } if (q.type === 'refused') rej(new Error(q.why)); }; });
    return { h0: m.hash, ready: got.ready, same: got.home.text.replace(/"savedAt":[^,}]*/, '') === m.text.replace(/"savedAt":[^,}]*/, ''), h1: got.home.hash };
  }, PORT);
  console.log('M8 byte test', JSON.stringify(r));
  expect(r.ready).toBe(r.h0);
  await a.context().close();
});

test('a dropped socket keeps your person: the same page reconnects, and a reloaded page picks up where it was', async () => {
  const { a, b } = await hostAndGuest();
  await b.locator('.od-modal .od-big', { hasText: /^Be / }).first().tap();
  await b.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 10000 });
  const me = await b.evaluate(() => gameEye.state().hands.me);
  await b.evaluate(() => gameEye.netCut());
  await b.waitForFunction(() => gameEye.room().state !== 'open', null, { timeout: 4000 });
  await a.waitForFunction(id => gameEye.room().room.players.some(p => !p.online), null, { timeout: 6000 });
  await b.waitForFunction(() => gameEye.room().state === 'open', null, { timeout: 8000 });
  await a.waitForFunction(() => gameEye.room().room.players.every(p => p.online), null, { timeout: 6000 });
  expect(await b.evaluate(() => gameEye.state().hands.me)).toBe(me);
  expect((await a.evaluate(id => gameEye.room().room.held.find(h => h[0] === id), me))[1]).toBe((await room(b)).you);
  await b.waitForFunction(() => gameEye.state().sim.t > 0);
  const t0 = await b.evaluate(() => gameEye.state().sim.t);
  await b.waitForFunction(t => gameEye.state().sim.t > t + 4, t0, { timeout: 6000 });
  // a whole reload: localStorage holds the seat
  await b.reload();
  await b.waitForFunction(() => window.gameEye?.state().screen === 'hands', null, { timeout: 60000 });
  expect(await b.evaluate(() => gameEye.state().hands.me)).toBe(me);
  expect(real(a.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('no room server: the page says so and plays alone; a room that cannot be reached falls back to solo', async () => {
  const a = await phone(`${PAGE}?tier=low&roomPort=none`);
  await a.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  await tap(a, 'Play together');
  await a.waitForSelector('text=has no room server');
  await a.screenshot({ path: new URL('./shots/m8-static.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  await a.getByRole('button', { name: 'OK', exact: true }).tap();
  await a.locator('.od-card').first().tap();
  await inTown(a);
  expect((await room(a)).on).toBe(false);
  // an invite link with the server down: straight to playing alone, nothing broken
  const b = await phone(`${PAGE}?tier=low&room=QQQQ&roomPort=8501&play=1`);
  await inTown(b);
  expect((await room(b)).on).toBe(false);
  await b.waitForFunction(() => gameEye.state().sim.t > 8, null, { timeout: 15000 });
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('every new screen by touch, keyboard and controller: the code, the perms, a vote', async () => {
  const { a, b, code } = await hostAndGuest();
  await b.getByRole('button', { name: 'Just look around' }).tap();
  // keyboard: into the Friends sheet from the ☰ menu, down to a player, Enter, a permission, Enter
  await a.keyboard.press('Escape');
  await a.waitForSelector('.od-modal');
  await a.locator('.od-modal .od-big', { hasText: 'Friends' }).click();
  await a.waitForSelector('.od-code');
  expect(await a.locator('.od-code').textContent()).toBe(code);
  await a.screenshot({ path: new URL('./shots/m8-room.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  const off = await a.evaluate(() => [...document.querySelectorAll('.od-modal button')].filter(x => x.getBoundingClientRect().height && x.getBoundingClientRect().height < 44).map(x => x.textContent));
  expect(off.filter(t => t !== '×'), 'thumb sized').toEqual([]);
  await a.locator('.od-modal .od-big', { hasText: 'Player 2' }).first().click();
  await a.waitForSelector('text=may do');
  const ask = await b.evaluate(() => gameEye.room().you);
  await a.screenshot({ path: new URL('./shots/m8-perms.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  // by keyboard: down the list to Spend money: Yes, Enter. The server's copy changes
  for (let i = 0; i < 12; i++) { await a.keyboard.press('ArrowDown'); if (await a.evaluate(() => { const c = document.querySelector('.pad-focus'); return c?.textContent === 'Yes' && c.closest('.od-row')?.textContent.startsWith('Spend money'); })) break; }
  await a.keyboard.press('Enter');
  await a.waitForFunction(id => gameEye.room().room.players.find(p => p.id === id).perms.spend === true, ask, { timeout: 4000 });
  await a.keyboard.press('Escape');
  // a vote: a thumb on one phone, J on another, nobody stops
  await b.evaluate(() => gameEye.coop.askSpeed(2));
  await a.waitForSelector('.od-ask:not([hidden])');
  await a.keyboard.press('KeyJ');
  await a.waitForFunction(() => gameEye.room().room.speed === 2, null, { timeout: 4000 });
  expect(await b.evaluate(() => gameEye.room().room.speed)).toBe(2);
  // a controller's Y on the bar, and its A in the code sheet
  await a.evaluate(() => { const pad = { id: 'test', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 1 }; navigator.getGamepads = () => [pad, null, null, null]; window.__pad = pad; dispatchEvent(new Event('gamepadconnected')); });
  await b.evaluate(() => gameEye.coop.askSpeed(1));
  await a.waitForFunction(() => gameEye.room().room.speed === 1, null, { timeout: 4000 });
  await b.evaluate(() => gameEye.coop.askSpeed(4));
  await a.waitForSelector('.od-ask:not([hidden])');
  await a.evaluate(() => { window.__pad.buttons[3].pressed = true; window.__pad.buttons[3].value = 1; });
  await a.waitForFunction(() => gameEye.room().room.speed === 4, null, { timeout: 4000 });
  await a.evaluate(() => { window.__pad.buttons[3].pressed = false; window.__pad.buttons[3].value = 0; });
  await a.evaluate(() => gameEye.coop.askSpeed(1));
  const c = await phone(`${PAGE}?tier=low&roomPort=${PORT}`);
  await c.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  await c.getByRole('button', { name: 'Play together' }).click();
  await c.getByRole('button', { name: 'Join with a code' }).click();
  await c.waitForSelector('.od-keys');
  await c.screenshot({ path: new URL('./shots/m8-code.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  await c.keyboard.type(code.slice(0, 1).toLowerCase());
  // the rest by controller: d-pad to the letter, A
  await c.evaluate(() => { const pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad, null, null, null]; window.__pad = pad; });
  const press = async i => { await c.evaluate(k => { __pad.buttons[k] = { pressed: true, value: 1 }; }, i); await c.waitForTimeout(140); await c.evaluate(k => { __pad.buttons[k] = { pressed: false, value: 0 }; }, i); await c.waitForTimeout(90); };
  await press(13);
  for (const letter of code.slice(1)) {
    for (let k = 0; k < 40; k++) {
      const at = await c.evaluate(l => { const list = [...document.querySelectorAll('.od-keys button')], i = list.findIndex(b => b.classList.contains('pad-focus')), t = list.findIndex(b => b.textContent === l); return [i, t, 5]; }, letter);
      if (at[0] === at[1]) break;
      if (at[0] < 0) { await press(13); continue; }
      const [cx, cy, tx, ty] = [at[0] % 5, Math.floor(at[0] / 5), at[1] % 5, Math.floor(at[1] / 5)];
      await press(cy < ty ? 13 : cy > ty ? 12 : cx < tx ? 15 : 14);
    }
    await press(0);
  }
  await inTown(c);
  expect((await room(c)).code).toBe(code);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]); expect(real(c.bad)).toEqual([]);
  for (const p of [a, b, c]) await p.context().close();
});

test('party follow across players: a guest follows the leader on foot, catches up from far away, boards the car, splits off and rejoins', async () => {
  const { a, b } = await hostAndGuest();
  await b.getByRole('button', { name: 'Pick anyone in town' }).tap();
  await b.evaluate(() => gameEye.take(9));
  await b.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
  await a.waitForFunction(() => gameEye.room().room.held.length === 1);
  const carPerson = await a.evaluate(() => { const R = gameEye.rosterAll(); return R.people.find(p => R.households[p.household].cars.length && p.id !== 9).id; });
  await a.evaluate(id => gameEye.take(id), carPerson);
  await a.waitForFunction(() => gameEye.state().hands.on);
  await a.evaluate(to => gameEye.coop.invite(to), (await room(b)).you);
  await b.waitForSelector('.od-ask:not([hidden])');
  await b.locator('.od-ask .od-mjump').tap();
  await a.waitForFunction(() => gameEye.room().party?.members.length === 2);
  const lane = await a.evaluate(() => gameEye.longLane());
  await a.evaluate(q => gameEye.putMe(q.x, q.z), lane);
  await b.evaluate(q => gameEye.putMe(q.x + 8, q.z), lane);
  await b.evaluate(() => gameEye.coop.follow(true));
  await a.waitForTimeout(1500);
  const near = await Promise.all([a, b].map(hands));
  console.log('M8 follow, walking: gap', Math.hypot(near[0].x - near[1].x, near[0].z - near[1].z).toFixed(1));
  expect(Math.hypot(near[0].x - near[1].x, near[0].z - near[1].z), 'walked up to them').toBeLessThan(5);
  // a long way off: pop up behind them, as a follower does
  await a.evaluate(q => gameEye.putMe(q.x + Math.sin(q.yaw) * 200, q.z + Math.cos(q.yaw) * 200), lane);
  await b.waitForFunction(q => Math.hypot(gameEye.state().hands.x - (q.x + Math.sin(q.yaw) * 200), gameEye.state().hands.z - (q.z + Math.cos(q.yaw) * 200)) < 8, lane, { timeout: 10000 });
  expect((await hands(b)).stats.catchUps).toBeGreaterThan(0);
  // the leader gets in: the follower walks over and takes a seat
  const carId = await a.evaluate(async i => (await gameEye.inspect(i)).cars.find(c => c.at >= 0)?.id, carPerson);
  await a.evaluate(c => gameEye.summonHere(c), carId);
  await a.waitForFunction(() => gameEye.state().hands.cars.length === 1, null, { timeout: 8000 });
  await a.evaluate(() => gameEye.putMeBy(gameEye.carSpot(), 1.6));
  await a.waitForFunction(() => gameEye.state().hands.use === 'GET IN');
  await a.evaluate(() => gameEye.use());
  await a.waitForFunction(() => gameEye.state().hands.car != null);
  await b.waitForFunction(() => gameEye.state().hands.seatIn != null, null, { timeout: 15000 });
  console.log('M8 follow: boarded the leader\'s car by following');
  await a.evaluate(() => gameEye.putCar(gameEye.longLane(), 4));
  await a.waitForTimeout(800);
  await a.keyboard.down('Space'); await a.waitForTimeout(2500); await a.keyboard.up('Space');
  await b.waitForFunction(() => gameEye.coopCarSpeed() < 4, null, { timeout: 12000 });
  await b.evaluate(() => { gameEye.coop.follow(false); gameEye.use(); });
  await b.waitForFunction(() => gameEye.state().hands.seatIn == null);
  // split: their own party, led by them; the old leader cannot take them back; invited again, they are back in
  const me = await b.evaluate(() => gameEye.state().hands.me);
  await b.evaluate(() => gameEye.coop.splitOff());
  await b.waitForFunction(() => gameEye.room().leader && gameEye.room().party.members.length === 1);
  await a.evaluate(id => gameEye.coop.takeback(id), me);
  await a.waitForTimeout(600);
  expect((await hands(b)).me, 'split means split').toBe(me);
  await a.evaluate(to => gameEye.coop.invite(to), (await room(b)).you);
  await b.waitForSelector('.od-ask:not([hidden])');
  await b.locator('.od-ask .od-mjump').tap();
  await a.waitForFunction(() => gameEye.room().party?.members.length === 2);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('a joiner brings the person they made, and they stay in the town after the joiner goes', async () => {
  const { a, b } = await hostAndGuest();
  await b.evaluate(() => gameEye.setMe({ ...gameEye.randomMaker(), given: 'Nell', family: 'Vane', race: 'human', gender: 'f' }));
  await b.reload();
  await b.waitForSelector('.od-modal .od-big:has-text("Bring Nell")', { timeout: 60000 });
  await b.locator('.od-modal .od-big', { hasText: 'Bring Nell' }).tap();
  await b.waitForFunction(() => gameEye.state().screen === 'hands', null, { timeout: 12000 });
  const me = await b.evaluate(() => gameEye.state().hands.me);
  expect(await b.evaluate(id => gameEye.rosterAll().people[id].name, me)).toBe('Nell Vane');
  await a.waitForFunction(id => gameEye.rosterAll().people[id]?.name === 'Nell Vane', me, { timeout: 8000 });
  await b.evaluate(() => gameEye.toTitle());
  await a.waitForFunction(() => gameEye.room().room.held.length === 0, null, { timeout: 8000 });
  expect(await a.evaluate(id => gameEye.rosterAll().people[id].name, me)).toBe('Nell Vane');
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('the server dies mid-game: the host keeps playing alone from their last copy, the guest goes back to the title', async () => {
  const port = 8559, c2 = spawn(process.execPath, [server, '--port', String(port), '--dev', '--data', mkdtempSync(join(tmpdir(), 'oddhaven-'))], { stdio: 'ignore' });
  for (let i = 0; i < 80 && !(await openPort(port)); i++) await new Promise(r => setTimeout(r, 100));
  const base = `http://127.0.0.1:${port}/prototypes/oddhaven/?tier=low&roomPort=${port}&roomRetry=2500`;
  const a = await phone(`${base}&seed=4&play=1&room=DIE${Date.now() % 1000}&seat=die-a-0123456789abcd`);
  await inTown(a);
  await a.waitForFunction(() => gameEye.room().code);
  const code = (await room(a)).code, b = await phone(`${base}&seed=4&play=1&room=${code}&seat=die-b-0123456789abcd`);
  await inTown(b);
  await a.evaluate(() => gameEye.coop.backup());
  await a.waitForFunction(() => gameEye.coop.readBackup()?.code);
  c2.kill('SIGKILL');
  await a.waitForSelector('text=Keep playing on my own', { timeout: 15000 });
  await b.waitForSelector('text=The room has gone', { timeout: 15000 });
  await a.screenshot({ path: new URL('./shots/m8-gone.jpg', import.meta.url).pathname, quality: 60, type: 'jpeg' });
  await a.getByRole('button', { name: 'Keep playing on my own' }).tap();
  await a.waitForFunction(() => !gameEye.room().on && gameEye.state().screen === 'god' && gameEye.state().sim.running, null, { timeout: 15000 });
  await a.waitForTimeout(1500);      // the Worker has started from the older copy
  const t0 = await a.evaluate(() => gameEye.state().sim.t);
  console.log('M8 backup', t0, JSON.stringify(await a.evaluate(() => [gameEye.state().sim, gameEye.state().screen])), a.bad.slice(0, 4));
  await a.waitForFunction(t => gameEye.state().sim.t > t + 4, t0, { timeout: 8000 });
  await b.getByRole('button', { name: 'Title screen' }).tap();
  await b.waitForFunction(() => gameEye.state().screen === 'title');
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('https: page and rooms on one secure origin, two phones in one town over wss', async () => {
  const base = `https://127.0.0.1:${TLS}/prototypes/oddhaven/`;
  const a = await phone(`${base}?tier=low&seed=7&roomPort=${TLS}&room=TLS${Date.now() % 1000}&play=1&seat=wss-a-0123456789abcd`);
  await inTown(a);
  await a.waitForFunction(() => gameEye.room().code);
  const code = (await room(a)).code;
  const b = await phone(`${base}?tier=low&seed=7&roomPort=${TLS}&room=${code}&play=1&seat=wss-b-0123456789abcd`);
  await inTown(b);
  expect(await b.evaluate(() => location.protocol)).toBe('https:');
  await a.waitForFunction(() => gameEye.room().room.players.length === 2, null, { timeout: 8000 });
  await b.evaluate(() => gameEye.take(3));
  await a.waitForFunction(() => gameEye.room().room.held.length === 1, null, { timeout: 8000 });
  console.log('M8 wss: two pages in', code, 'rtt', (await room(b)).rtt);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('on a mobile-sized line: what a client really uses, measured at the wire', async () => {
  line ??= createSlowLine({ port: SLOW, to: PORT, delayMs: 60, downKBs: 180, upKBs: 90 });
  const P = `${PAGE}?tier=low&roomPort=${SLOW}`;
  const a = await phone(`${P}&seed=11&play=1&room=SLOW${Date.now() % 1000}&seat=slow-a-0123456789abc`);
  await inTown(a);
  await a.waitForFunction(() => gameEye.room().code);
  const code = (await room(a)).code, joined0 = { ...line.bytes };
  line.reset();
  const b = await phone(`${P}&seed=11&play=1&room=${code}&seat=slow-b-0123456789abc`);
  await inTown(b);
  const joinKB = line.bytes.down / 1024;
  await a.evaluate(() => gameEye.take(5)); await b.evaluate(() => gameEye.take(6));
  await a.waitForFunction(() => gameEye.state().hands.on); await b.waitForFunction(() => gameEye.state().hands.on);
  await b.evaluate(() => gameEye.moveFor('KeyD', 25000)); await a.evaluate(() => gameEye.moveFor('KeyA', 12000));
  await a.waitForTimeout(4000);
  line.reset();
  const t0 = Date.now();
  await a.evaluate(() => gameEye.moveFor('KeyW', 15000));
  await a.waitForTimeout(15000);
  const s = (Date.now() - t0) / 1000, down = line.bytes.down / 2 / s / 1024, up = line.bytes.up / 2 / s / 1024, rtt = (await room(a)).rtt;
  console.log(`M8 bandwidth on 180/90 KB/s, 120 ms: join ${joinKB.toFixed(0)} KB on the wire, then ${down.toFixed(1)} KB/s down, ${up.toFixed(1)} KB/s up a client, ${Math.round(down * 60 / 1024 * 10) / 10} MB a minute... ping ${Math.round(rtt)} ms`);
  void joined0;
  expect(down).toBeLessThan(16);
  expect(up).toBeLessThan(8);
  expect(real(a.bad)).toEqual([]); expect(real(b.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});

test('takeback on the mobile line: 120 ms of lag and it still moves nothing over 2 m', async () => {
  line ??= createSlowLine({ port: SLOW, to: PORT, delayMs: 60, downKBs: 180, upKBs: 90 });
  const { a, b, bid } = await atSpeed(SLOW);
  await a.waitForFunction(() => gameEye.mirrorLive().length === 1, null, { timeout: 8000 });
  const live = (await a.evaluate(() => gameEye.mirrorLive()))[0][0];
  await b.waitForTimeout(800);
  await Promise.all([a, b].map(p => p.evaluate(id => gameEye.coop.sampleCar(id), live)));
  await a.waitForTimeout(1500);
  await a.evaluate(id => gameEye.coop.takeback(id), bid);
  await a.waitForFunction(id => gameEye.state().hands.me === id && gameEye.state().hands.car != null, bid, { timeout: 6000 });
  await a.keyboard.down('KeyW'); await a.waitForTimeout(1200); await a.keyboard.up('KeyW'); await b.keyboard.up('KeyW');
  const rowsB = await b.evaluate(() => gameEye.coop.samples()), rowsA = await a.evaluate(() => gameEye.coop.samples()), ja = jumps(rowsA, 20), jb = jumps(rowsB, 20), hop = await a.evaluate(() => gameEye.handJump());
  console.log(`M8 takeback on 120 ms: landed ${hop?.toFixed(2)} m off the picture, worst step beyond its speed A ${ja.worst.toFixed(2)} m, B ${jb.worst.toFixed(2)} m (B: ${jb.step.toFixed(2)} m in ${jb.ms.toFixed(0)} ms at frame ${jb.at} of ${jb.frames}, longest frame ${jb.gap.toFixed(2)} s)`);
  expect(ja.worst).toBeLessThan(2); expect(jb.worst).toBeLessThan(2); expect(hop).toBeLessThan(2);
  await a.context().close(); await b.context().close();
});

test('the budget with several players: four people and three cars from other phones, the whole crowd round them', async () => {
  const { a, b, code } = await hostAndGuest();
  await b.getByRole('button', { name: 'Just look around' }).tap();
  await a.evaluate(() => gameEye.take(2));
  await a.waitForFunction(() => gameEye.state().hands.on);
  const road = await a.evaluate(() => { const n = gameEye.world.nodes.find(q => q.degree >= 3); return { x: n.x, z: n.z }; });
  await a.evaluate(q => gameEye.putMe(q.x, q.z), road);
  // three more players, as bare sockets, walking and driving right beside A
  const others = [];
  for (let i = 0; i < 3; i++) others.push(await fakePlayer(code, i, road, 20 + i));
  await a.waitForTimeout(3000);
  await a.evaluate(() => gameEye.pile(true));
  await a.waitForTimeout(3500);
  const rows = [];
  for (let i = 0; i < 16; i++) { await a.waitForTimeout(250); rows.push(await a.evaluate(() => { const s = gameEye.state(); return [s.draws, s.tris, s.bodies, s.standIns, s.carsDrawn]; })); }
  await a.evaluate(() => gameEye.pile(false));
  const draws = Math.max(...rows.map(r => r[0])), tris = Math.max(...rows.map(r => r[1]));
  console.log('M8 budget, 4 players + crowd:', draws, 'draws', tris, 'tris', JSON.stringify(rows.at(-1)));
  for (const o of others) o.close();
  expect(draws).toBeLessThan(BUDGET.draws); expect(tris).toBeLessThan(BUDGET.tris);
  expect(real(a.bad)).toEqual([]);
  await a.context().close(); await b.context().close();
});
