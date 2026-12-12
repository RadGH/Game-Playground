// Farhaul H5 — roads in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed 4242, ?debug=1
// for the grant command); the Builder's Roads group; a start set through the crosshair (Use), the ghost green with its
// length, grade and cost, and red "Too steep" for paved on the same line; 300 m of dirt road laid in three segments over
// a rise (the road tool's own aim → Use, each command with its probe) and walked end to end on foot (the walker on the
// road's profile); a dirt, a gravel and a paved stretch (the gravel one an upgrade of dirt, paying the difference); a
// road taken up (75 % back); a refused road over water and through the Landing say why; a foundation on a slope with its
// pad (no grass through it); the full map with the roads; Save → reload → Continue brings every road back; 0 errors.
//   node prototypes/farhaul/tools/h5-check.mjs [--phone] [--seed 4242]
// → prototypes/farhaul/shots/h5/<device>-{ghost-ok,ghost-steep,walk,dirt,gravel,paved,surfaces,foundation-slope,map,reload}.png
//   + h5-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h5';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h5-${tag}`;
rmSync(profile, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(profile, phone
  ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1366, height: 860 } });
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const S = () => page.evaluate(() => window.gameEye.state());
const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const send = (type, fields = {}) => page.evaluate(([t, f]) => window.gameEye.app.link.send(t, f), [type, fields]);
const use = async () => { if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF'); await page.waitForTimeout(700); };
const settle = async (ms = 1500) => {
  for (let k = 0; k < 160; k++) { if (await page.evaluate(() => { const w = window.gameEye.app.world; return w.settled && !w.editLayer.busy && w.ground.settled && w.trees.settled; })) break; await page.waitForTimeout(250); }
  await page.waitForTimeout(ms);
};
/** The settler at (x, z) facing (fx, fz), the camera behind looking down by pitch. */
const stand = (x, z, f, pitch = null, dist = null) => page.evaluate(([x, z, f, pitch, dist]) => {
  const w = window.gameEye.app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: f });
  if (pitch != null) w.ctl.walker.camPitch = pitch; if (dist != null) w.ctl.walker.camDist = dist;
}, [x, z, f, pitch, dist]);
/** The road tool's own aim at a ground point, then its Use (the page's code path, minus the crosshair). */
const toolAt = (x, z, surface) => page.evaluate(async ([x, z, surface]) => {
  const app = window.gameEye.app, R = app.world.realm, T = app.builder.roads;
  const aim = T.aimAt({ point: { x, y: R.groundAt(x, z), z } }, surface);
  const ok = aim?.ok, reason = aim?.reason, mode = aim?.mode;
  const done = ok ? await T.use() : false;
  return { ok, reason, mode, done, okText: aim?.okText, cost: aim?.cost };
}, [x, z, surface]);
const bagCount = g => page.evaluate(g => window.gameEye.app.link.view.me.bag.reduce((n, s) => n + (s?.item === g ? s.n : 0), 0), g);

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await page.locator('.fa-new input').fill(seed);
  await tap('[data-act=start]');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 500 });
  for (let k = 0; k < 40 && !(await S()).settled; k++) await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
  log('playing');
  for (const [item, n] of [['stone', 150], ['gravel', 200], ['asphalt', 100], ['plank', 60]]) await send('grant', { item, n });

  // ---------------------------------------------------------------- a 300 m line over a rise near the Landing (dirt fits; paved too steep somewhere)
  const route = await page.evaluate(async () => {
    const app = window.gameEye.app, R = app.world.realm, L = app.world.landing();
    const { planRoad } = await import('/realmkit/js/groundedits.js');
    const { checkRoad, surfaceOf } = await import('/prototypes/farhaul/js/sim/roads.js');
    const { realmGround } = await import('/prototypes/farhaul/js/roadground.js');
    const g = realmGround(R, app.builder.roads.lots), D = surfaceOf(app.data, 'dirt'), P = surfaceOf(app.data, 'paved');
    let best = null;
    for (let r = 40; r < 700; r += 30) for (let k = 0; k < 24; k++) {
      const a0 = k / 24 * 6.283 + r * 0.017, A = [L[0] + Math.cos(a0) * r, L[2] + Math.sin(a0) * r];
      for (let q = 0; q < 8; q++) {
        const a = q / 8 * 6.283, u = [Math.cos(a), Math.sin(a)], pt = s => [A[0] + u[0] * s, A[1] + u[1] * s];
        const legs = [[pt(0), pt(100)], [pt(100), pt(200)], [pt(200), pt(300)]];
        let ok = true; const plans = [];
        for (const leg of legs) { const p = planRoad(R, { pts: leg, w: D.width, grade: D.grade }); if (!p.ok || !checkRoad({}, app.data, { surface: 'dirt', w: D.width, pts: p.rec.pts }, g).ok) { ok = false; break; } plans.push(p); }
        if (!ok) continue;
        let top = -1e9; for (let s = 0; s <= 300; s += 5) top = Math.max(top, R.heightAt(...pt(s)));
        const rise = top - Math.max(R.heightAt(...pt(0)), R.heightAt(...pt(300)));
        const steep = [30, 45, 60, 75, 90].find(s => checkRoad({}, app.data, { surface: 'paved', w: P.width, pts: planRoad(R, { pts: [pt(0), pt(s)], w: P.width, grade: P.grade }).rec.pts }, g).reason === 'roadSteep');
        if (rise < 4 || !steep) continue;
        let clear = true; for (let s = -10; s <= 310 && clear; s += 5) { const n = R.netAt?.(...pt(s)); if (n && (n.road < 14 || n.trail < 8)) clear = false; }
        if (!clear) continue;
        // open ground, so the ghost and the road can be seen (few trees a hectare along it)
        const so = R.newSurfaceOut(); let trees = 0; for (let s = 0; s <= 300; s += 20) { R.surfaceAt(...pt(s), R.heightAt(...pt(s)), 0, so); trees += so.trees; }
        if (trees / 16 > 15) continue;
        if (!best || rise > best.rise) best = { A, u, rise: +rise.toFixed(1), steepAt: steep, grades: plans.map(p => p.grade) };
      }
      if (best && best.rise > 8) return best;
    }
    return best;
  });
  check('a 300 m line over a rise near the Landing (dirt fits, paved too steep in it)', !!route, JSON.stringify(route));
  numbers.route = route;
  const { A, u } = route;
  const at = s => [A[0] + u[0] * s, A[1] + u[1] * s];

  // ---------------------------------------------------------------- the Builder's Roads group, a start by the crosshair
  if (phone) await tap('.fa-hot[data-belt=builder]'); else await page.keyboard.press('Digit4');
  await page.waitForTimeout(400);
  await page.waitForSelector('.fa-buildbar:not([hidden])', { timeout: 5000 });
  await tap('.fa-buildbar [data-group=roads]');
  await page.waitForTimeout(400);
  check('the Roads group: Dirt, Gravel, Paved', (await page.evaluate(() => [...document.querySelectorAll('.fa-buildbar .fa-bb-i')].map(b => b.textContent).join(','))) === 'Dirt,Gravel,Paved');
  await stand(...at(-9), at(10), 0.1, 5);
  let a = null;
  for (let k = 0; k < 24; k++) {
    await page.evaluate(k => { window.gameEye.app.world.ctl.walker.camPitch = 0.05 - k * 0.04; }, k);
    await page.waitForTimeout(200);
    a = (await S()).aim; if (a?.ok && a.mode === 'start') break;
  }
  check('aiming at open ground: "start a road here"', a?.ok && a.mode === 'start', JSON.stringify(a));
  await use();
  const st0 = await S();
  check('Use sets the start (a post on the ground)', !!st0.roadStart, JSON.stringify(st0.roadStart));
  // the ghost to a point ahead: green, with its length, grade and cost (dirt) — stand 30 m on, look ahead and down
  // (the crosshair sits a little off the settler's line: a few spots and pitches until the ghost lies on the gentle part)
  find: for (const back of [12, 20, 30, 6]) for (let k = 0; k < 22; k++) {
    if (k === 0) await stand(...at(back), at(back + 40), -0.1, 9);
    await page.evaluate(k => { window.gameEye.app.world.ctl.walker.camPitch = 0.1 - k * 0.035; }, k);
    await page.waitForTimeout(200);
    a = (await S()).aim; if (a?.ok && a.mode === 'end' && a.length > 15) break find;
  }
  // the picture: the end held 60 m on (roads.pin stands in for the crosshair), the camera up and back to see the line
  // (the crosshair's start lies wherever it hit: the pictures start exactly at the route's start)
  await page.evaluate(([x, z]) => { window.gameEye.app.builder.roads.start = { x, z, what: null }; }, at(0));
  await page.evaluate(([x, z]) => { window.gameEye.app.builder.roads.pin = { x, z }; }, at(60));
  await stand(...at(-10), at(40), -0.5, 14);
  await page.waitForTimeout(1500);
  const okPin = (await S()).aim;
  const card = await page.evaluate(() => document.querySelector('.fa-buildbar .fa-bb-card')?.innerText || '');
  check('the card shows the cost (stone) and the grade', /Stone/.test(card) && /steepest/.test(card), card.replace(/[ \n\t]+/g, ' '));
  await shot('ghost-ok');
  await page.evaluate(() => { window.gameEye.app.builder.roads.pin = null; });
  check('the pictured ghost (60 m on) fits too', okPin?.ok && okPin.mode === 'end', JSON.stringify(okPin));
  check('the ghost fits: green, its length, steepest grade and cost', a?.ok && a.mode === 'end' && /m · steepest \d+ % \(18 % allowed\)/.test(a.okText || ''), JSON.stringify(a));
  // paved on the same line: red, "Too steep: N % here, 10 % allowed"
  await page.evaluate(() => window.gameEye.app.builder.pick('road-paved'));
  // the end where paved is too steep (found with the route)
  const steepEnd = at(route.steepAt);
  let steepAim = null;
  for (let k = 0; k < 30; k++) {
    await page.evaluate(k => { window.gameEye.app.world.ctl.walker.camPitch = 0.12 - k * 0.03; }, k);
    await page.waitForTimeout(200);
    steepAim = (await S()).aim; if (steepAim && !steepAim.ok && /Too steep/.test(steepAim.reason || '') && steepAim.length > 20) break;
  }
  if (!(steepAim && /Too steep/.test(steepAim.reason || ''))) {
    // stand where the crosshair can reach the steep end, looking at it
    await stand(...at(Math.max(4, route.steepAt - 22)), steepEnd, -0.3, 9);
    for (let k = 0; k < 30; k++) {
      await page.evaluate(k => { window.gameEye.app.world.ctl.walker.camPitch = 0.12 - k * 0.03; }, k);
      await page.waitForTimeout(200);
      steepAim = (await S()).aim; if (steepAim && !steepAim.ok && /Too steep/.test(steepAim.reason || '') && steepAim.length > 20) break;
    }
  }
  // the picture: paved held to where the line is too steep for it, the camera up and back
  await page.evaluate(([x, z]) => { window.gameEye.app.builder.roads.pin = { x, z }; }, steepEnd);
  await stand(...at(-10), at(40), -0.5, 14);
  await page.waitForTimeout(1500);
  const steepPin = (await S()).aim;
  await shot('ghost-steep');
  await page.evaluate(() => { window.gameEye.app.builder.roads.pin = null; });
  check('the pictured paved ghost is red: too steep for paved', steepPin && !steepPin.ok && /Too steep: [0-9]+ % here, 10 % allowed/.test(steepPin.reason), JSON.stringify(steepPin));
  check('paved on the same rise: red, "Too steep: N % here, 10 % allowed"', steepAim && !steepAim.ok && /Too steep: \d+ % here, 10 % allowed/.test(steepAim.reason), JSON.stringify(steepAim));
  // Turn (T) stops: the start is dropped
  if (phone) await tap('.fa-buildbar [data-act=turn]'); else await page.keyboard.press('KeyT');
  await page.waitForTimeout(300);
  check('Turn / Stop drops the start', !(await S()).roadStart);
  await page.evaluate(() => window.gameEye.app.builder.pick('road-dirt'));

  // ---------------------------------------------------------------- 300 m of dirt road over the rise, three segments
  const stone0 = await bagCount('stone');
  const laid = [];
  await stand(...at(2), at(50));
  await page.evaluate(([x, z]) => { window.gameEye.app.builder.roads.start = { x, z, what: null }; }, at(0));
  for (let k = 1; k <= 3; k++) {
    await stand(...at(k * 100 - 50), at(k * 100));
    const r = await toolAt(...at(k * 100), 'dirt');
    laid.push(r);
  }
  await settle();
  const st1 = await S();
  const total = st1.roads.reduce((s, r) => s + r.length, 0);
  numbers.laid = { segments: st1.roads.length, metres: +total.toFixed(1), stoneUsed: stone0 - await bagCount('stone'), results: laid };
  check('three dirt segments laid, end to end (each starts where the last ended): ~300 m', st1.roads.length === 3 && total > 295 && total < 305 && laid.every(r => r.done), JSON.stringify(numbers.laid));
  check('they cost 1 stone per 10 m (30 stone)', numbers.laid.stoneUsed === 30, String(numbers.laid.stoneUsed));
  const edits = await page.evaluate(() => ({ n: window.gameEye.app.world.realm.edits.count, kinds: window.gameEye.app.world.realm.edits.list().map(r => r.meta?.surface) }));
  check('the sim\'s roads are in Realm Kit\'s edits (the ground)', edits.n === 3 && edits.kinds.every(k => k === 'dirt'), JSON.stringify(edits));
  // the road on the rise: the walked ground on the profile, grade within 18 % (every 2 m along the middle)
  const prof = await page.evaluate(() => {
    const app = window.gameEye.app, R = app.world.realm; let worst = 0, steep = 0, n = 0;
    for (const e of Object.values(app.link.view.edits).filter(e => e.kind === 'road')) {
      const p = e.pts; let prev = null;
      for (let i = 0; i + 5 < p.length; i += 3) for (let t = 0; t < 1; t += 0.5) {
        const x = p[i] + (p[i + 3] - p[i]) * t, z = p[i + 1] + (p[i + 4] - p[i + 1]) * t, y = p[i + 2] + (p[i + 5] - p[i + 2]) * t;
        const g = R.groundAt(x, z); worst = Math.max(worst, Math.abs(g - y)); n++;
        if (prev) { const d = Math.hypot(x - prev[0], z - prev[1]); if (d > 1) steep = Math.max(steep, Math.abs(g - prev[2]) / d); }
        prev = [x, z, g];
      }
    }
    return { points: n, worstOffProfileM: +worst.toFixed(3), steepestWalked: +steep.toFixed(3) };
  });
  numbers.profile = prof;
  check('the walked ground is the road\'s profile (within 15 cm: the 2 m triangles) and never over 18 % (+1 %)', prof.worstOffProfileM < 0.15 && prof.steepestWalked <= 0.19, JSON.stringify(prof));

  // ---------------------------------------------------------------- walk it, end to end
  await page.evaluate(() => window.gameEye.app.selectBelt('axe'));
  await stand(...at(1), at(300), -0.18, 6.5);
  await page.waitForTimeout(800);
  await page.keyboard.down('KeyW');
  const walk = { maxOff: 0, maxDy: 0, reached: 0, samples: 0, shot: false };
  const tw = Date.now();
  while (Date.now() - tw < 80000) {
    await page.waitForTimeout(400);
    const s = await page.evaluate(([A, u]) => {
      const w = window.gameEye.app.world, W = w.ctl.walker, dx = W.x - A[0], dz = W.z - A[1];
      // keep facing along the road (the walker runs where the camera looks)
      const tx = A[0] + u[0] * 305, tz = A[1] + u[1] * 305; W.camYaw = Math.atan2(-(tx - W.x), -(tz - W.z));
      return { along: dx * u[0] + dz * u[1], off: Math.abs(-dx * u[1] + dz * u[0]), dy: W.grounded ? Math.abs(W.y - w.realm.groundAt(W.x, W.z)) : 0 };
    }, [A, u]);
    walk.samples++; walk.maxOff = Math.max(walk.maxOff, s.off); walk.maxDy = Math.max(walk.maxDy, s.dy); walk.reached = Math.max(walk.reached, s.along);
    if (!walk.shot && s.along > 140) { walk.shot = true; await page.evaluate(() => { window.gameEye.app.world.ctl.walker.camPitch = -0.22; }); await page.waitForTimeout(300); await shot('walk'); }
    if (s.along > 297) break;
  }
  await page.keyboard.up('KeyW');
  walk.seconds = +((Date.now() - tw) / 1000).toFixed(1);
  for (const k of ['maxOff', 'maxDy', 'reached']) walk[k] = +walk[k].toFixed(2);
  numbers.walk = walk;
  check('walked the 300 m road end to end on foot, on the road all the way', walk.reached > 296 && walk.maxOff < 2, JSON.stringify(walk));

  // ---------------------------------------------------------------- a dirt, a gravel (an upgrade) and a paved stretch on open ground
  if (phone) await tap('.fa-hot[data-belt=builder]'); else await page.keyboard.press('Digit4');
  await page.waitForTimeout(300);
  const flat = await page.evaluate(async ([A, u]) => {
    const app = window.gameEye.app, R = app.world.realm, L = app.world.landing();
    const { planRoad } = await import('/realmkit/js/groundedits.js');
    const { checkRoad, surfaceOf } = await import('/prototypes/farhaul/js/sim/roads.js');
    const { realmGround } = await import('/prototypes/farhaul/js/roadground.js');
    const g = realmGround(R, app.builder.roads.lots), mine = Object.values(app.link.view.edits);
    const away = (x, z) => mine.every(e => e.kind !== 'road' || e.pts.every((v, i) => i % 3 || Math.hypot(e.pts[i] - x, e.pts[i + 1] - z) > 40));
    for (let r = 60; r < 800; r += 25) for (let k = 0; k < 20; k++) {
      const a = k / 20 * 6.283 + r * 0.011, cx = L[0] + Math.cos(a) * r, cz = L[2] + Math.sin(a) * r;
      if (!away(cx, cz)) continue;
      let clear = true; for (let i = -40; i <= 40 && clear; i += 8) for (const o of [-24, 0, 24]) { const n = R.netAt?.(cx + i, cz + o); if (n && (n.road < 14 || n.trail < 8)) clear = false; }
      if (!clear) continue;
      let ok = true;
      for (const [off, s] of [[-16, 'dirt'], [0, 'gravel'], [16, 'paved']]) {
        const S = surfaceOf(app.data, s), p = planRoad(R, { pts: [[cx - 30, cz + off], [cx + 30, cz + off]], w: S.width, grade: S.grade });
        if (!p.ok || !checkRoad({}, app.data, { surface: s, w: S.width, pts: p.rec.pts }, g).ok || p.cut > 1 || p.fill > 1) { ok = false; break; }
      }
      if (ok) return [cx, cz];
    }
    return null;
  }, [A, u]);
  check('an open, gentle place for three side-by-side stretches', !!flat, JSON.stringify(flat));
  const [fx, fz] = flat;
  const lay = async (off, s) => {
    await stand(fx, fz + off + 5, [fx + 10, fz + off]);
    await page.evaluate(([x, z]) => { window.gameEye.app.builder.roads.start = { x, z, what: null }; }, [fx - 30, fz + off]);
    const r = await toolAt(fx + 30, fz + off, s);
    await page.evaluate(() => window.gameEye.app.builder.roads.cancel());
    return r;
  };
  const rd = await lay(-16, 'dirt'), rg0 = await lay(0, 'dirt'), rp = await lay(16, 'paved');
  check('a dirt and a paved stretch laid', rd.done && rp.done, JSON.stringify([rd, rp]));
  // the middle one: dirt, upgraded to gravel in place (aim at its middle with Gravel chosen → Use)
  const g0 = await bagCount('gravel');
  await stand(fx, fz + 5, [fx + 10, fz]);
  const up = await page.evaluate(async ([x, z]) => {
    const app = window.gameEye.app, R = app.world.realm, T = app.builder.roads;
    const aim = T.aimAt({ point: { x, y: R.groundAt(x, z), z } }, 'gravel');
    const r = { mode: aim?.mode, ok: aim?.ok, cost: aim?.cost, label: aim?.label };
    if (aim?.ok) r.done = await T.use();
    return r;
  }, [fx + 4, fz]);
  const gUsed = g0 - await bagCount('gravel');
  check('aiming at a dirt road with Gravel chosen upgrades it, paying the difference (24 gravel for 60 m)', rg0.done && up.mode === 'upgrade' && up.done && gUsed === 24, JSON.stringify({ rg0, up, gUsed }));
  numbers.upgrade = { aim: up, gravelPaid: gUsed };
  await settle(2500);
  const surf = await page.evaluate(([x, z]) => [-16, 0, 16].map(o => window.gameEye.app.world.realm.edits.surfaceAt(x, z + o)), [fx, fz]);
  check('surfaceAt reads dirt, gravel, paved across them', surf.join() === 'dirt,gravel,paved', surf.join());
  await page.evaluate(() => window.gameEye.app.selectBelt('axe'));
  for (const [off, name] of [[-16, 'dirt'], [0, 'gravel'], [16, 'paved']]) {
    await stand(fx - 26, fz + off, [fx + 10, fz + off], -0.2, 5.5);
    await page.waitForTimeout(1500);
    await shot(name);
  }
  await stand(fx - 48, fz + 2, [fx, fz], -0.45, 11);
  await page.waitForTimeout(1500);
  await shot('surfaces');
  // take a road up: 75 % back (a fresh 50 m dirt stretch: 5 stone → 3 back)
  const s0 = await bagCount('stone');
  const rx = await lay(-34, 'dirt');
  const s1 = await bagCount('stone');
  const taken = await page.evaluate(async ([x, z]) => { const app = window.gameEye.app, R = app.world.realm; return app.builder.roads.remove({ point: { x, y: R.groundAt(x, z), z } }); }, [fx, fz - 34]);
  await page.waitForTimeout(500);
  const s2 = await bagCount('stone');
  check('Take up a road: 75 % back (6 stone paid, 4 back)', rx.done && taken && s0 - s1 === 6 && s2 - s1 === 4, JSON.stringify({ paid: s0 - s1, back: s2 - s1 }));

  // ---------------------------------------------------------------- refused: through the Landing, across water — with their reasons
  const refusals = await page.evaluate(async () => {
    const app = window.gameEye.app, R = app.world.realm, T = app.builder.roads, t = R.startTown(), L = app.world.landing(), out = {};
    T.start = { x: L[0], z: L[2], what: null };
    const into = T.aimAt({ point: { x: t.x, y: R.groundAt(t.x, t.z), z: t.z } }, 'dirt');
    out.town = { ok: into?.ok, reason: into?.reason };
    // the nearest water with dry land 40 m either side
    let wet = null;
    for (let r = 30; r < 3200 && !wet; r += 20) for (let a = 0; a < 6.283 && !wet; a += 0.25) {
      const x = L[0] + Math.cos(a) * r, z = L[2] + Math.sin(a) * r, h = R.heightAt(x, z), wl = R.waterAt(x, z);
      if (wl == null || wl < h + 0.3) continue;
      for (const b of [0, 0.8, 1.6, 2.4]) for (const d of [25, 40, 55]) { const p0 = [x - Math.cos(b) * d, z - Math.sin(b) * d], p1 = [x + Math.cos(b) * d, z + Math.sin(b) * d]; if (!wet && R.waterAt(...p0) == null && R.waterAt(...p1) == null && R.netAt?.(x, z)?.town < 0.1) wet = [p0, p1]; }
    }
    if (wet) { T.start = { x: wet[0][0], z: wet[0][1], what: null }; const w = T.aimAt({ point: { x: wet[1][0], y: 0, z: wet[1][1] } }, 'dirt'); out.water = { ok: w?.ok, reason: w?.reason }; }
    T.cancel(); T.hide();
    return out;
  });
  numbers.refusals = refusals;
  check('a road into the Landing is refused: "Town land…"', refusals.town && !refusals.town.ok && /Town land/.test(refusals.town.reason), JSON.stringify(refusals.town));
  check('a road across water is refused: "Water in the way…"', refusals.water && !refusals.water.ok && /Water in the way/.test(refusals.water.reason), JSON.stringify(refusals.water));

  // ---------------------------------------------------------------- a foundation on a slope: its pad, no grass through it
  const slope = await page.evaluate(() => {
    const app = window.gameEye.app, w = app.world, R = w.realm, L = w.landing(), t = R.startTown();
    for (let r = 40; r < 500; r += 8) for (let k = 0; k < 24; k++) {
      const x = L[0] + Math.cos(k / 24 * 6.283 + r) * r, z = L[2] + Math.sin(k / 24 * 6.283 + r) * r;
      if (Math.hypot(x - t.x, z - t.z) < t.R + 25 || R.waterAt(x, z) !== null) continue;
      const n = R.netAt?.(x, z); if (n && (n.road < 10 || n.trail < 5)) continue;
      let lo = Infinity, hi = -Infinity; for (const a of [-2, 0, 2]) for (const b of [-2, 0, 2]) { const h = R.groundAt(x + a, z + b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi - lo < 0.7 || hi - lo > 1.3) continue;
      if ([...w.trees.colliders(x, z, 6), ...(w.detail?.colliders(x, z, 6) || [])].length) continue;
      if (Object.values(app.link.view.edits).some(e => e.kind === 'road' && e.pts.some((v, i) => i % 3 === 0 && Math.hypot(v - x, e.pts[i + 1] - z) < 30))) continue;
      return { x, z, lo, hi };
    }
    return null;
  });
  check('a slope near the Landing (0.7-1.3 m across a 4 m square)', !!slope, JSON.stringify(slope));
  await stand(slope.x + 6, slope.z + 5, [slope.x, slope.z]);
  const fnd = await page.evaluate(async ([x, z, lo, hi]) => {
    const app = window.gameEye.app, B = app.builder, W = app.world.ctl.walker;
    await app.link.send('move', { at: [W.x, W.y, W.z] });
    const floor = Math.round(Math.max(lo + 1.5, hi) * 1000) / 1000;
    const ev = await app.link.send('build', { at: [x, floor, z], yaw: 0, row: [0, 0, 0, 0, 'foundation-mid', 'timber'], patch: B.patchAt(x, z) });
    const pad = ev.find(e => e.type === 'padLaid'), rf = ev.find(e => e.type === 'refused');
    return { pad: pad?.pad ?? null, refused: rf ? (rf.text || rf.reason) : null, floor };
  }, [slope.x, slope.z, slope.lo, slope.hi]);
  await settle(2500);
  const under = await page.evaluate(([x, z, id]) => {
    const R = window.gameEye.app.world.realm, so = R.newSurfaceOut(), rec = R.edits.get(id);
    const pts = [[0, 0], [1.8, 1.8], [-1.8, 1.8], [1.8, -1.8], [-1.8, -1.8]].map(([a, b]) => { const h = R.heightAt(x + a, z + b); R.surfaceAt(x + a, z + b, h, 0, so); return { h: +h.toFixed(3), bare: so.bare, edit: so.edit }; });
    return { rec, pts };
  }, [slope.x, slope.z, fnd.pad]);
  numbers.foundation = { ...fnd, under };
  check('the foundation lays a pad: the ground (the one height) flat under it, no grass there (an edit)', fnd.pad && under.rec?.kind === 'pad' && under.pts.every(p => Math.abs(p.h - under.rec.y) < 0.02 && p.bare === 1 && p.edit === fnd.pad), JSON.stringify(numbers.foundation));
  await stand(slope.x + 4.5, slope.z + 3.5, [slope.x, slope.z], -0.12, 3.2);
  await page.waitForTimeout(2000);
  await shot('foundation-slope');

  // ---------------------------------------------------------------- the full map shows the roads
  if (phone) await tap('[data-act=map]'); else await page.keyboard.press('KeyM');
  await page.waitForTimeout(600);
  await page.evaluate(([x, z, mpp]) => window.gameEye.app.world.maps.full.open({ x, z, mpp }), [A[0] + u[0] * 150, A[1] + u[1] * 150, phone ? 1.1 : 0.7]);
  await page.waitForTimeout(3500);
  await shot('map');
  check('the full map is open over the roads', await page.evaluate(() => window.gameEye.app.world.maps.full.isOpen));
  if (phone) await page.keyboard.press('Escape'); else await page.keyboard.press('KeyM');
  await page.waitForTimeout(600);
  if (await page.evaluate(() => window.gameEye.app.world.maps.full.isOpen)) await page.evaluate(() => window.gameEye.app.toggleMap());

  // ---------------------------------------------------------------- save, reload, continue: every road and pad back
  const before = await page.evaluate(() => ({ roads: window.gameEye.state().roads.length, edits: JSON.stringify(window.gameEye.app.world.realm.edits.toJSON()) }));
  await page.evaluate(() => window.gameEye.saveNow());
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1&continue=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 500 });
  for (let k = 0; k < 40 && !(await S()).settled; k++) await page.waitForTimeout(500);
  await settle(1500);
  const after = await page.evaluate(([A, u]) => {
    const app = window.gameEye.app, R = app.world.realm, e = Object.values(app.link.view.edits).find(r => r.kind === 'road');
    const i = Math.floor(e.pts.length / 6) * 3;
    return { roads: window.gameEye.state().roads.length, edits: JSON.stringify(R.edits.toJSON()), midOff: +(R.groundAt(e.pts[i], e.pts[i + 1]) - e.pts[i + 2]).toFixed(3) };
  }, [A, u]);
  numbers.reload = { before: before.roads, after: after.roads, same: before.edits === after.edits, midOff: after.midOff };
  check('Save → reload → Continue: every road and pad back in the ground, the road on its profile', after.roads === before.roads && before.edits === after.edits && Math.abs(after.midOff) < 0.05, JSON.stringify(numbers.reload));
  await stand(...at(90), at(160), -0.25, 7);
  await page.waitForTimeout(2000);
  await shot('reload');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('no sideways scroll', wide <= 0, String(wide));
} catch (e) {
  log('FAILED', e.stack || e.message);
  results.push({ name: 'run finished', ok: false, detail: e.message });
  await shot('failed').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await ctx.close();
writeFileSync(`${out}/h5-${tag}.json`, JSON.stringify({ tag, seed, results, numbers, errors }, null, 1));
const bad = results.filter(r => !r.ok).length;
log(`${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
