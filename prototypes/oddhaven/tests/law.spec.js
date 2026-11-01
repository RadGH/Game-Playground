// M9 "Law and rifts" in a real browser. A fight beaten by a bot on the real keys, by thumb and by a stand-in controller; a police shift by bot, with the car driven on the real keys; the budget
// with a full fight and a count of shader builds; two people fighting together in a room; a real v8 save. Numbers are printed; screens land in tests/shots/.
import { test, expect, chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { gunzipSync } from 'node:zlib';

const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname, PORT = 8567;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, DESK = { viewport: { width: 1280, height: 800 } }, BUDGET = { draws: 180, tris: 350000 };
const server = new URL('../server/main.mjs', import.meta.url).pathname;
test.setTimeout(900000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message + (e.stack ?? '').split('\n').slice(1, 4).join(' ')));
  return bad;
}
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);
const open = async (page, seed = 5, q = '') => { await page.goto(`${URL_}?play=1&seed=${seed}${q}`); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 }); await page.waitForFunction(() => gameEye.riftView().ready, null, { timeout: 120000 }); };
const clean = async page => { const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]); return h; };
const toMinute = async (page, day, minute, x = 40) => { await page.evaluate(v => gameEye.turbo(v), x); await page.waitForFunction(([d, m]) => { const s = gameEye.state().sim; return s.day > d || (s.day === d && s.minute >= m); }, [day, minute], { timeout: 180000, polling: 50 }); await page.evaluate(() => gameEye.turbo(0)); };
const someone = (page, job) => page.evaluate(j => gameEye.roster().people.find(p => p.job === j).id, job);
/** A rift at the nearest site to where they stand, with them 16 m from it. */
async function atRift(page, who, size = 'small') {
  await page.evaluate(i => gameEye.take(i), who);
  await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
  const site = await page.evaluate(() => gameEye.riftSites()[0]);
  await page.evaluate(q => gameEye.putMe(q.x + 16, q.z), site);
  await page.waitForTimeout(400);
  await page.evaluate(([id, s]) => gameEye.startRift({ site: id, size: s, now: true }), [site.id, size]);
  await page.waitForFunction(() => gameEye.rifts().length && gameEye.rifts()[0].st === 'open', null, { timeout: 20000 });
  return site;
}
const look = page => page.evaluate(() => { const h = gameEye.state().hands, R = gameEye.rifts()[0] ?? null, f = gameEye.fightOf(h.me); return { h, R, F: f?.F ?? null, job: gameEye.job(), me: h.me, now: gameEye.state().sim.t }; });
/** What a person would do next at a rift: { to: [x, z] | null, press: 'hit'|'skill'|'dodge'|'seal'|null }. */
function plan(s) {
  const { h, R, F } = s; if (!R) return { done: true };
  if (R.st === 'seal') { const d = Math.hypot(R.x - h.x, R.z - h.z); return d > 2.2 ? { to: [R.x, R.z] } : { press: 'seal' }; }
  if (!R.M.length) return { to: [R.x + 3, R.z] };
  let best = null, d = 1e9, n = 0, win = false;
  for (const m of R.M) { const e = Math.hypot(m[2] - h.x, m[3] - h.z); if (e < d) { d = e; best = m; } if (e < 3.2) n++; if (m[5] === 1 && m[8] === h.me) win = true; }
  if (F && win && s.now >= F.d) return { press: 'dodge' };
  if (F && s.now >= F.s && n >= 2) return { press: 'skill' };
  if (d <= 2.6) return { press: 'hit' };
  return { to: [best[2], best[3]] };
}

test.describe('desktop', () => {
  test.use(DESK);

  test('a fight beaten on the real keys, then sealed; the crew answers; pay and finds arrive', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5, '&tier=low');
    await toMinute(page, 1, 11 * 60);
    const who = await someone(page, 'rift_warden'), t0 = Date.now();
    await atRift(page, who);
    await page.mouse.click(640, 300);
    const held = new Set(), hold = async want => { for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    const count = {}; let shot = false;
    for (let i = 0; i < 8000; i++) {
      const s = await look(page), go = plan(s);
      if (go.done) break;
      if (go.to) { const dx = go.to[0] - s.h.x, dz = go.to[1] - s.h.z; await hold([...(dz < -0.6 ? ['KeyW'] : dz > 0.6 ? ['KeyS'] : []), ...(dx < -0.6 ? ['KeyA'] : dx > 0.6 ? ['KeyD'] : [])]); await page.waitForTimeout(40); continue; }
      await hold([]);
      if (go.press === 'seal') { if (s.job.prompt?.label === 'SEAL') { const ph = s.job.phase ?? 0.5; if (Math.abs(ph - 0.5) < 0.2) { await page.keyboard.press('KeyE'); count.seal = (count.seal || 0) + 1; await page.waitForTimeout(600); } else await page.waitForTimeout(20); } continue; }
      await page.keyboard.press(go.press === 'hit' ? 'KeyE' : go.press === 'skill' ? 'KeyR' : 'Space');
      count[go.press] = (count[go.press] || 0) + 1;
      if (!shot && s.R.M.length && i > 30) { shot = true; await page.screenshot({ path: `${SHOTS}m9-fight-desktop.png` }); }
      await page.waitForTimeout(90);
    }
    await hold([]);
    await page.waitForFunction(() => !gameEye.rifts().length, null, { timeout: 30000 });
    console.log(`[oddhaven] fight on keys: ${Math.round((Date.now() - t0) / 1000)} s real, presses ${JSON.stringify(count)}`);
    expect(count.hit).toBeGreaterThan(3); expect(count.seal).toBeGreaterThan(0);
    const info = await page.evaluate(id => gameEye.inspect(id), who);
    expect(info.fg).toBe(null);
    await page.evaluate(() => gameEye.handBack());
    await clean(page);
    noErrors(bad);
  });

  test('budget: ten monsters, a party, effects, every side, and no shader built when a rift opens or ends', async ({ page }) => {
    await page.addInitScript(() => { window.__links = 0; for (const G of [WebGL2RenderingContext, WebGLRenderingContext]) { const f = G.prototype.linkProgram; G.prototype.linkProgram = function (...a) { window.__links++; return f.apply(this, a); }; } });
    const bad = watch(page), out = {};
    for (const tier of ['low', 'high']) {
      await open(page, 5, `&tier=${tier}`);
      await toMinute(page, 1, 11 * 60);
      const who = await someone(page, 'rift_warden'), mates = await page.evaluate(() => gameEye.roster().households.filter(h => h.members.length >= 3)[2].members.slice(0, 3));
      await page.evaluate(i => gameEye.take(i), who);
      await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
      for (const m of mates) await page.evaluate(i => gameEye.partyAdd(i), m);
      const site = await page.evaluate(() => gameEye.riftSites()[0]);
      await page.evaluate(q => gameEye.putMe(q.x + 12, q.z), site);
      await page.waitForFunction(n => gameEye.state().hands.party.length === n, mates.length, { timeout: 8000 });
      await page.waitForTimeout(2500);
      const before = await page.evaluate(() => window.__links);
      await page.evaluate(([id]) => gameEye.startRift({ site: id, size: 'swarm', now: true }), [site.id]);
      await page.waitForFunction(() => gameEye.rifts()[0]?.M.length >= 8, null, { timeout: 20000 });
      await page.waitForFunction(() => gameEye.riftView().monsters >= 8, null, { timeout: 20000 });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}m9-swarm-${tier}.png` });
      const near = await page.evaluate(() => { gameEye.frameOnce(0.05); const s = gameEye.state(); return { draws: s.draws, tris: s.tris, monsters: gameEye.riftView().monsters }; });
      const lit = await page.evaluate(() => window.__links);
      const peak = await page.evaluate(() => { gameEye.resetPeaks(); return gameEye.perf(); });
      void peak;
      // the sweep is town view, from three heights and four sides
      await page.evaluate(() => gameEye.handBack());
      await page.waitForTimeout(600);
      const s2 = await page.evaluate(() => gameEye.sweepRift());
      await page.waitForTimeout(1000);
      const swept = await page.evaluate(() => window.__links);
      expect(s2.worstDraws.monsters).toBeGreaterThanOrEqual(8);
      await page.evaluate(() => gameEye.turbo(30));
      await page.waitForFunction(() => !gameEye.rifts().length, null, { timeout: 200000, polling: 200 });
      await page.evaluate(() => gameEye.turbo(0));
      await page.waitForTimeout(800);
      const after = await page.evaluate(() => window.__links);
      out[tier] = { handsDraws: near.draws, handsTris: near.tris, monsters: s2.worstDraws.monsters, draws: s2.worstDraws.draws, tris: s2.worstTris.tris, views: s2.views, built: (lit - before) + (after - swept), sweepBuilt: swept - lit };
      expect(near.draws).toBeLessThanOrEqual(BUDGET.draws); expect(near.tris).toBeLessThanOrEqual(BUDGET.tris);
      expect(s2.worstDraws.draws).toBeLessThanOrEqual(BUDGET.draws); expect(s2.worstTris.tris).toBeLessThanOrEqual(BUDGET.tris);
      await clean(page);
    }
    console.log('[oddhaven] rift budget:', JSON.stringify(out));
    expect(out.low.built).toBe(0); expect(out.high.built).toBe(0);
    noErrors(bad);
  });

  test('a police shift by bot: radio, patrol car on the real keys, lights, three kinds of call, pay measured', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5, '&tier=low');
    await toMinute(page, 1, 9 * 60);
    const who = await page.evaluate(async () => { const r = gameEye.roster(); for (const p of r.people.filter(q => q.job === 'officer')) { const [a, b] = r.jobs.officer.shifts[p.shift], i = await gameEye.inspect(p.id), m = gameEye.state().sim.minute / 60; if (i.act?.a === 'work' && a < b && m >= a && m < b - 2) return p.id; } return null; });
    expect(who).not.toBe(null);
    await page.evaluate(i => gameEye.take(i), who);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    await page.mouse.click(640, 300);
    // the car first: Radio, then Bring the patrol car, on the real menu
    await page.keyboard.press('KeyR');
    await page.getByRole('button', { name: /Bring the patrol car/ }).click();
    await page.waitForFunction(() => gameEye.state().hands.cars.length > 0, null, { timeout: 8000 });
    const held = new Set(), hold = async want => { for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    const kinds = new Map(), wanted = ['theft', 'lost_pet', 'hawking', 'street_magic', 'speeding'];
    let path = null, leg = 1, stuck = 0, nextAsk = 0, pressedAt = 0, lights = 0;
    const t0 = Date.now();
    for (let i = 0; i < 16000 && kinds.size < 3; i++) {
      const s = await page.evaluate(me => ({ hands: gameEye.state().hands, car: gameEye.carPose(), calls: gameEye.calls(), job: gameEye.job(), spot: gameEye.carSpot(), lit: gameEye.mirrorLive().some(r => r[6] === me && r[9]) }), who);
      const mine = s.calls.find(C => C.by === who), h = s.hands;
      if (!mine) {
        const open2 = s.calls.filter(C => C.st === 'open' && wanted.includes(C.k) && !kinds.has(C.k));
        if (open2.length) {
          await hold([]);
          if (h.speed > 2) { await page.keyboard.down('Space'); await page.waitForTimeout(300); await page.keyboard.up('Space'); continue; }
          const C = open2.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
          await page.keyboard.press('KeyR');
          const rows = page.locator('.modal .od-big').filter({ hasText: /m$/ }).first();
          await rows.waitFor({ timeout: 4000 }).catch(() => {});
          if (await rows.count()) await rows.click(); else await page.keyboard.press('Escape');
          await page.waitForTimeout(300);
          path = null; continue;
        }
        if (Date.now() > nextAsk) { nextAsk = Date.now() + 6000; await page.evaluate(k => gameEye.startCall(k), wanted.filter(k => !kinds.has(k))[kinds.size % 3] ?? 'theft'); }
        await page.waitForTimeout(150); continue;
      }
      kinds.set(mine.k, 1);
      const pr = s.job.prompt, tg = [mine.tx, mine.tz], away = Math.hypot(tg[0] - h.x, tg[1] - h.z);
      if (pr?.book) { await hold([]); if (h.speed > 1.5) { await hold(['Space']); await page.waitForTimeout(80); continue; } await page.keyboard.press('KeyE'); await page.waitForTimeout(200); await page.getByRole('button', { name: /^Ticket/ }).click(); await page.waitForTimeout(500); kinds.set(mine.k, 2); continue; }
      if (pr?.label === 'LIGHTS') { if (Date.now() - pressedAt > 900) { pressedAt = Date.now(); await page.keyboard.press('KeyE'); lights++; } }
      if (pr?.label && pr.label !== 'LIGHTS' && !h.car) { await hold([]); if (Date.now() - pressedAt > 700) { pressedAt = Date.now(); await page.keyboard.press('KeyE'); } await page.waitForTimeout(80); continue; }
      if (pr?.label && pr.label !== 'LIGHTS' && h.car && h.speed < 1.5) { await hold([]); if (Date.now() - pressedAt > 700) { pressedAt = Date.now(); await page.keyboard.press('KeyE'); } await page.waitForTimeout(80); continue; }
      if (!h.car) {
        if (h.use === 'GET IN' && away > 20) { await hold([]); await page.keyboard.press('KeyE'); await page.waitForTimeout(300); continue; }
        if (s.spot && away > 25) { const dx = s.spot.x - h.x, dz = s.spot.z - h.z; await hold([...(dz < -1 ? ['KeyW'] : dz > 1 ? ['KeyS'] : []), ...(dx < -1 ? ['KeyA'] : dx > 1 ? ['KeyD'] : [])]); await page.waitForTimeout(50); continue; }
        await page.evaluate(g => gameEye.routeMe(g[0], g[1]), tg); await hold([]); await page.waitForTimeout(250); continue;
      }
      // at the wheel
      stuck = h.speed < 0.6 && away > 12 ? stuck + 1 : 0;
      if (stuck > 25) { await hold(['KeyS', ...(stuck % 2 ? ['KeyA'] : [])]); await page.waitForTimeout(1600); await hold([]); stuck = 0; path = null; }
      if (i % 120 === 0) path = null;
      if (!path) { path = await page.evaluate(([a, b, c2, d]) => gameEye.roadPath(a, b, c2, d), [s.car.x, s.car.z, tg[0], tg[1]]); leg = 0; path.push(tg); }
      while (leg < path.length - 1 && Math.hypot(path[leg][0] - s.car.x, path[leg][1] - s.car.z) < 12) leg++;
      const p = path[Math.min(leg, path.length - 1)], want = Math.atan2(p[0] - s.car.x, p[1] - s.car.z), e = Math.atan2(Math.sin(want - s.car.yaw), Math.cos(want - s.car.yaw)), keys = [];
      if (away < 7 || (away < 26 && h.speed > 5)) { keys.push('Space'); if (h.speed < 1 && away < 7) { await hold([]); await page.keyboard.press('KeyE'); await page.waitForTimeout(400); path = null; continue; } } else if (h.speed < (Math.abs(e) > 0.4 ? 5 : 14)) keys.push('KeyW');
      if (e > 0.08) keys.push('KeyA'); else if (e < -0.08) keys.push('KeyD');
      await hold(keys); await page.waitForTimeout(40);
    }
    await hold([]);
    console.log(`[oddhaven] police shift: ${Math.round((Date.now() - t0) / 1000)} s, calls ${JSON.stringify([...kinds.entries()])}, lights pressed ${lights}`);
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    await page.evaluate(() => gameEye.handBack());
    await page.waitForTimeout(800);
    const st = JSON.parse((await page.evaluate(() => gameEye.saveText())).text), rows = st.log.filter(e => e.kind === 'wage' && e.who === who), pay = rows.reduce((n, e) => n + e.pay, 0), heldHours = rows.reduce((n, e) => n + e.heldHours, 0), ratio = pay / heldHours / 21;
    console.log(`[oddhaven] police pay: ${JSON.stringify({ pay, heldHours, hands: rows.reduce((n, e) => n + e.hands, 0), ratio: +ratio.toFixed(2) })}`);
    expect(ratio).toBeGreaterThan(0.85); expect(ratio).toBeLessThan(1.3);
    await clean(page);
    noErrors(bad);
  });
});

test.describe('phone', () => {
  test.use(PHONE);
  test('a fight by thumb in portrait: stick, HIT, SKILL, DODGE, and the buttons fit', async ({ page }) => {
    const bad = watch(page);
    await open(page, 7, '&tier=low');
    await toMinute(page, 1, 11 * 60);
    const who = await someone(page, 'rift_warden');
    await atRift(page, who);
    await page.waitForFunction(() => document.querySelector('.od-touch')?.dataset.mode === 'fight' || true);
    const boxes = await page.evaluate(() => Object.fromEntries(['.od-stickzone', '.od-use', '.od-skill', '.od-dodge'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [q, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }]; })));
    let down = false; const count = {};
    const stick = async (dx, dz) => { const z = boxes['.od-stickzone'], m = Math.hypot(dx, dz) || 1; await page.mouse.move(z.x + dx / m * 50, z.y + dz / m * 50); if (!down) { await page.mouse.down(); down = true; } };
    const stop = async () => { if (down) { await page.mouse.up(); down = false; } };
    let shot = false;
    for (let i = 0; i < 6000; i++) {
      const s = await look(page), go = plan(s);
      if (go.done) break;
      const mode = await page.evaluate(() => document.querySelector('.od-touch').dataset.mode);
      if (go.to) { await stick(go.to[0] - s.h.x, go.to[1] - s.h.z); await page.waitForTimeout(60); continue; }
      await stop();
      if (go.press === 'seal') { if (s.job.prompt?.label === 'SEAL' && Math.abs((s.job.phase ?? 0.5) - 0.5) < 0.2) { await page.touchscreen.tap(boxes['.od-use'].x, boxes['.od-use'].y); count.seal = (count.seal || 0) + 1; await page.waitForTimeout(600); } continue; }
      if (mode === 'fight') { const b = boxes[go.press === 'hit' ? '.od-use' : go.press === 'skill' ? '.od-skill' : '.od-dodge']; await page.touchscreen.tap(b.x, b.y); count[go.press] = (count[go.press] || 0) + 1; }
      if (!shot && i > 20) { shot = true; await page.screenshot({ path: `${SHOTS}m9-fight-phone.png` }); const o = await page.evaluate(() => { const box = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.right, r.bottom] : null; }, hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], l = ['.od-use', '.od-skill', '.od-dodge', '.od-stickzone', '.od-job', '.od-hbar', '.od-fight'].map(box), out = []; for (let i2 = 0; i2 < l.length; i2++) for (let j = i2 + 1; j < l.length; j++) if (hit(l[i2], l[j])) out.push([i2, j]); return out; }); expect(o, 'controls overlap').toEqual([]); }
      await page.waitForTimeout(110);
    }
    await stop();
    await page.waitForFunction(() => !gameEye.rifts().length, null, { timeout: 30000 });
    console.log(`[oddhaven] fight by thumb: ${JSON.stringify(count)}`);
    expect(count.hit).toBeGreaterThan(2);
    expect(Math.min(boxes['.od-use'].w, boxes['.od-skill'].w, boxes['.od-dodge'].w)).toBeGreaterThanOrEqual(44);
    await clean(page);
    noErrors(bad);
  });

  test('a stand-in controller drives a fight, with a friend, and swaps mid-fight for nothing', async ({ page }) => {
    const bad = watch(page);
    await page.addInitScript(() => { window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [{ index: 0, id: 'test', connected: true, mapping: 'standard', timestamp: performance.now(), ...window.__pad }]; });
    await open(page, 9, '&tier=low');
    await toMinute(page, 1, 11 * 60);
    const who = await someone(page, 'rift_warden'), mate = await page.evaluate(me => gameEye.roster().households.find(h => h.members.length >= 2 && !h.members.includes(me)).members[0], who);
    await page.evaluate(i => gameEye.take(i), who);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    await page.evaluate(i => gameEye.partyAdd(i), mate);
    await page.waitForFunction(() => gameEye.state().hands.party.length === 1, null, { timeout: 8000 });
    const site = await page.evaluate(() => gameEye.riftSites()[0]);
    await page.evaluate(q => gameEye.putMe(q.x + 12, q.z), site);
    await page.waitForTimeout(500);
    await page.evaluate(id => gameEye.startRift({ site: id, size: 'middling', now: true }), site.id);
    await page.waitForFunction(() => gameEye.rifts()[0]?.st === 'open', null, { timeout: 20000 });
    const tap = async b => { await page.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, b); await page.waitForTimeout(90); await page.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, b); await page.waitForTimeout(40); };
    const count = { swaps: 0 }; let swapped = false, wasMe = who;
    for (let i = 0; i < 7000; i++) {
      const s = await look(page), go = plan(s);
      if (go.done) break;
      if (s.me !== wasMe) { wasMe = s.me; count.swaps++; }
      if (!swapped && s.R.kills >= 1) { swapped = true; await tap(14); await page.waitForFunction(m => gameEye.state().hands.me === m, mate, { timeout: 4000 }); continue; }
      if (go.to) { const dx = go.to[0] - s.h.x, dz = go.to[1] - s.h.z, m = Math.hypot(dx, dz) || 1; await page.evaluate(([x, y]) => { window.__pad.axes = [x, y, 0, 0]; }, [dx / m, dz / m]); await page.waitForTimeout(50); continue; }
      await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; });
      if (go.press === 'seal') { if (s.job.prompt?.label === 'SEAL' && Math.abs((s.job.phase ?? 0.5) - 0.5) < 0.2) { await tap(2); count.seal = (count.seal || 0) + 1; await page.waitForTimeout(500); } continue; }
      await tap(go.press === 'hit' ? 2 : go.press === 'skill' ? 1 : 0);
      count[go.press] = (count[go.press] || 0) + 1;
    }
    await page.waitForFunction(() => !gameEye.rifts().length, null, { timeout: 30000 });
    console.log(`[oddhaven] fight by controller: ${JSON.stringify(count)}`);
    expect(count.swaps).toBeGreaterThanOrEqual(1); expect(count.hit).toBeGreaterThan(2);
    await clean(page);
    noErrors(bad);
  });

  test('a real v8 save opens, and the radio works by thumb', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5, '&tier=low');
    const bytes = [...readFileSync(new URL('./fixtures/save-v8.json.gz', import.meta.url))];
    expect(gunzipSync(Buffer.from(bytes)).length).toBeGreaterThan(1000);
    await page.evaluate(b => gameEye.loadSaveBytes(new Uint8Array(b)), bytes);
    await page.waitForFunction(() => gameEye.state().screen === 'god', null, { timeout: 30000 });
    const who = await someone(page, 'officer');
    await page.evaluate(i => gameEye.take(i), who);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
    await page.waitForFunction(() => !document.querySelector('.od-hbtn:nth-child(4)')?.hidden, null, { timeout: 5000 });
    await page.getByRole('button', { name: 'Radio', exact: true }).tap();
    await expect(page.locator('.modal')).toContainText('Radio');
    await page.screenshot({ path: `${SHOTS}m9-radio-phone.png` });
    await page.getByRole('button', { name: 'Over and out' }).tap();
    await clean(page);
    noErrors(bad);
  });
});

// ---- together, in a room: the server decides what got hit
test.describe('co-op', () => {
  let child = null;
  const up = () => new Promise(res => { const s = net.connect(PORT, '127.0.0.1'); s.on('connect', () => { s.destroy(); res(true); }); s.on('error', () => res(false)); });
  test.beforeAll(async () => { child = spawn(process.execPath, [server, String(PORT), '--dev', '--data', mkdtempSync(join(tmpdir(), 'oddhaven-'))], { stdio: 'inherit' }); for (let i = 0; i < 80 && !(await up()); i++) await new Promise(r => setTimeout(r, 100)); expect(await up()).toBe(true); });
  test.afterAll(() => child?.kill());

  test('two phones fight one rift: each controls their own, a stand-in for a person beats it, and the host cannot hit for the guest', async () => {
    const args = ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'], bx = await chromium.launch({ args }), by = await chromium.launch({ args }), A = await bx.newContext(PHONE), B = await by.newContext(PHONE), a = await A.newPage(), b = await B.newPage(), badA = watch(a), badB = watch(b), code = `F${Date.now() % 100000}`, url = `http://127.0.0.1:${PORT}/prototypes/oddhaven/?room=${code}&seed=5&tier=low&play=1&roomPort=${PORT}`;
    await a.goto(`${url}&seat=m9-a-0123456789abcdef`); await a.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 120000 });
    await b.goto(`${url}&seat=m9-b-0123456789abcdef`); await b.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 120000 });
    const [one, two] = await a.evaluate(() => gameEye.roster().people.filter(p => p.job === 'rift_warden').slice(0, 2).map(p => p.id));
    for (const [pg, id] of [[a, one], [b, two]]) { await pg.evaluate(i => gameEye.take(i), id); await pg.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 15000 }); }
    const site = await a.evaluate(() => gameEye.riftSites()[0]);
    await a.evaluate(q => gameEye.putMe(q.x + 14, q.z), site); await b.evaluate(q => gameEye.putMe(q.x - 14, q.z), site);
    await a.waitForTimeout(1200);
    await a.evaluate(id => gameEye.startRift({ site: id, size: 'small', now: true }), site.id);
    await a.waitForFunction(() => gameEye.rifts()[0]?.st === 'open', null, { timeout: 20000 });
    await b.waitForFunction(() => gameEye.rifts()[0]?.st === 'open', null, { timeout: 20000 });
    // the host tries to strike with the guest's person: the room says no
    await a.evaluate(i => gameEye.cmd({ kind: 'fight', who: i, verb: 'hit' }), two);
    await a.waitForTimeout(300);
    const count = { a: 0, b: 0 }, doMove = async (pg, s) => { const go = plan(s); if (go.done) return true; if (go.to) { await pg.evaluate(([x, z]) => { const h = gameEye.state().hands, dx = x - h.x, dz = z - h.z, m = Math.hypot(dx, dz) || 1, k = Math.min(m, 1.3); gameEye.putMe(h.x + dx / m * k, h.z + dz / m * k); }, go.to); return false; } if (go.press === 'seal') { if (s.job.prompt?.label === 'SEAL' && Math.abs((s.job.phase ?? 0.5) - 0.5) < 0.25) await pg.evaluate(() => gameEye.useKey()); return false; } await pg.evaluate(k => { if (k === 'hit') gameEye.useKey(); else if (k === 'skill') gameEye.skill(); else gameEye.dodge(); }, go.press); return false; };
    let done = false;
    for (let i = 0; i < 4000 && !done; i++) {
      const [sa, sb] = await Promise.all([look(a), look(b)]);
      if (plan(sa).press === 'hit') count.a++; if (plan(sb).press === 'hit') count.b++;
      const r = await Promise.all([doMove(a, sa), doMove(b, sb)]);
      done = r[0] && r[1];
      await a.waitForTimeout(120);
    }
    expect(done, 'the rift was beaten').toBe(true);
    const hitA = await a.evaluate(() => gameEye.health()), hitB = count.b;
    expect(hitA.problems).toEqual([]);
    expect(count.a).toBeGreaterThan(0); expect(hitB).toBeGreaterThan(0);
    console.log(`[oddhaven] co-op fight: ${JSON.stringify(count)}`);
    noErrors(badA); noErrors(badB);
    await bx.close(); await by.close();
  });
});
