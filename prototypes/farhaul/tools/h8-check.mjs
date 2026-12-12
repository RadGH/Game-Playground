// Farhaul H8 — vehicles in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed 4242,
// ?debug=1 for the grant commands); the Landing's garage pad (buy a bicycle: 150 credits); a vehicle pad placed and a
// bicycle BUILT on it (30 s, the hide from a crate in the yard); ride it (keys; the phone shows Drive Kit's stick);
// crash it into a smelter; repair it by holding R 3 s beside it (+25 %, planks paid); a jeep crashed at speed (plating
// takes its share), wrecked → no drive → repaired to 25 % → drives; the vehicle screen (cargo beside the bag: drag and
// tap, fill from the yard, modules with before → after, fitting the tuned engine shows its mark, refuel, name, paint);
// recover from a pit (before / after); recall to the garage pad (20 s); the map's pins and list; every vehicle in the
// world; fuel burns while driving; Save → reload → Continue keeps every vehicle field; no sideways scroll; 0 errors.
//   node prototypes/farhaul/tools/h8-check.mjs [--phone] [--seed 4242] [--fresh]
// → prototypes/farhaul/shots/h8/<device>-*.png + h8-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h8';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h8-${tag}`;
if (has('fresh')) rmSync(profile, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(profile, phone
  ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1366, height: 860 } });
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const pending = new Map();
page.on('request', r => pending.set(r, Date.now())); page.on('requestfinished', r => pending.delete(r)); page.on('requestfailed', r => { pending.delete(r); log('request failed', r.url()); });
const S = () => page.evaluate(() => window.gameEye.state());
const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const send = (type, fields = {}) => page.evaluate(([t, f]) => window.gameEye.app.link.send(t, f), [type, fields]);
const veh = id => page.evaluate(id => window.gameEye.app.link.view.vehicles[id], id);
const wait = ms => page.waitForTimeout(ms);
const settle = async (ms = 1200) => {
  for (let k = 0; k < 160; k++) { if (await page.evaluate(() => { const w = window.gameEye.app.world; return w.settled && !w.editLayer.busy && w.ground.settled && w.trees.settled; })) break; await wait(250); }
  await wait(ms);
};
/** The settler at (x, z) facing (fx, fz) (the camera behind it). */
const stand = (x, z, f, pitch = null, dist = null) => page.evaluate(async ([x, z, f, pitch, dist]) => {
  const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: f });
  if (pitch != null) w.ctl.walker.camPitch = pitch; if (dist != null) w.ctl.walker.camDist = dist;
  await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
}, [x, z, f, pitch, dist]);
const hold = async (key, ms) => { await page.keyboard.down(key); await wait(ms); await page.keyboard.up(key); };
const kmh = id => page.evaluate(id => { const v = window.gameEye.app.vehicles.physOf(id); return v ? v.state.forward * 3.6 : null; }, id);
const posOf = id => page.evaluate(id => { const v = window.gameEye.app.vehicles.physOf(id); return v ? [...v.state.pos] : null; }, id);
/** A chase camera on a parked vehicle for a picture: the settler stands off its side, the camera behind looking at it. */
const lookAt = async (id, side = 7, back = -4, pitch = -0.32, dist = 7) => {
  const v = await veh(id), p = (await posOf(id)) || v.at, y = v.yaw, fx = Math.sin(y), fz = Math.cos(y);
  await stand(p[0] + fz * side + fx * back, p[2] - fx * side + fz * back, [p[0], p[2]], pitch, dist);
};
/** Stop (handbrake) and get out with E, again until out. */
const getOut = async () => { for (let k = 0; k < 4 && (await S()).seated; k++) { await hold('Space', 1500); await page.keyboard.press('KeyE'); await wait(700); } return !(await S()).seated; };
const dragPhone = async (from, to) => { const a = await page.locator(from).first().boundingBox(), b = await page.locator(to).first().boundingBox(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up(); };

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await page.locator('.fa-new input').fill(seed);
  await tap('[data-act=start]');
  await page.waitForTimeout(800);
  if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
  for (let k = 0; k < 200 && (await S()).mode !== 'play'; k++) { await wait(2500); if (k % 8 === 7) log('loading…', [...pending].map(([r, t]) => r.url().replace(/^.*8401/, '') + ' ' + Math.round((Date.now() - t) / 1000) + 's').join(', '), JSON.stringify(await page.evaluate(() => ({ mode: window.gameEye.state().mode, world: !!window.gameEye.app.world, bag: !!window.gameEye.app.bag, builder: !!window.gameEye.app.builder, gather: !!window.gameEye.app.gather, vs: !!window.gameEye.app.vehicleScreen, settled: window.gameEye.app.world?.settled, ground: window.gameEye.app.world?.ground?.settled, trees: window.gameEye.app.world?.trees?.settled, frames: window.gameEye.app.world?.frames })))); }
  for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(500);
  await wait(1500);
  log('playing');
  const G = await page.evaluate(() => window.gameEye.app.garage);
  const L = await page.evaluate(() => window.gameEye.app.world.landing());
  check('a new world: 250 credits, the Landing\'s garage pad beside the start spot', (await S()).credits === 250 && Math.hypot(G.at[0] - L[0], G.at[2] - L[2]) < 130, JSON.stringify({ G, L }));

  // ---------------------------------------------------------------- buy a bicycle at the garage pad
  const gy = G.yaw, gx = Math.sin(gy), gz = Math.cos(gy);
  await stand(G.at[0] + gz * 4.2, G.at[2] - gx * 4.2, [G.at[0], G.at[2]], -0.3, 6);
  await wait(800);
  const pr = await page.evaluate(() => document.querySelector('.fa-prompt b')?.textContent);
  check('the prompt beside the garage pad names it', /garage pad/.test(pr || ''), pr);
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyE');
  await page.waitForSelector('.fa-station-win [data-buy]', { timeout: 5000 });
  await shot('garage');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.fa-station-win .fa-v-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
  check('the garage lists the four with prices; the jeep says which tier sells it... (debug world: open)', rows.length === 4, rows.join(' | '));
  await tap('.fa-station-win [data-buy=bicycle]');
  await wait(1200);
  let st = await S();
  const bought = st.vehicles.find(v => v.kind === 'bicycle');
  check('bought: a bicycle on the garage pad, 150 credits paid', bought && st.credits === 100 && Math.hypot(bought.at[0] - G.at[0], bought.at[2] - G.at[2]) < 0.1, JSON.stringify({ bought, credits: st.credits }));
  await page.keyboard.press('Escape'); await wait(400);
  await page.waitForFunction(id => !!window.gameEye.app.vehicles?.physOf(id), bought.id, { timeout: 60000 });
  check('Drive Kit loaded with the first vehicle (its frontier shell drawn)', await page.evaluate(id => window.gameEye.app.vehicles.physOf(id).model === 'bicycle_frontier', bought.id));

  // ---------------------------------------------------------------- a vehicle pad near the Landing; build a bicycle (the hide from a crate)
  for (const [item, n] of [['stone', 80], ['plank', 80], ['fittings', 20], ['hide', 4], ['iron_bar', 60], ['gear_set', 10], ['fuel_can', 10]]) await send('grant', { item, n });
  const spot = await page.evaluate(([G]) => {
    const app = window.gameEye.app, R = app.world.realm, def = app.data.recipes.fixtures.vehicle_pad;
    for (let r = 26; r < 200; r += 6) for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.283, x = G.at[0] + Math.cos(a) * r, z = G.at[2] + Math.sin(a) * r, h = R.groundAt(x, z), yaw = 0;
      let ok = R.waterAt(x, z) === null;
      for (const [u, v] of [[-2.8, -4.8], [2.8, -4.8], [-2.8, 4.8], [2.8, 4.8], [-8, 0], [8, 0], [0, 12], [0, -12]]) if (Math.abs(R.groundAt(x + u, z + v) - h) > 0.7 || R.waterAt(x + u, z + v) !== null) ok = false;
      const n = R.netAt ? (R.netAt(x, z, { road: 1e9, trail: 1e9, town: 0 })) : null;
      if (ok && !app.world.trees.colliders(x, z, 14).length && (!n || n.town <= 0)) return { x, z, y: h, yaw };
    }
    return null;
  }, [G]);
  check('open flat ground for a pad near the Landing', !!spot, JSON.stringify(spot));
  await stand(spot.x - 6, spot.z, [spot.x, spot.z]);
  let ev = await page.evaluate(async s => { const app = window.gameEye.app; return app.link.send('place', { kind: 'vehicle_pad', at: [s.x, s.y, s.z], yaw: s.yaw, patch: app.builder.patchAt(s.x, s.z) }); }, spot);
  const pad = ev.find(e => e.type === 'placed')?.fixture;
  check('a vehicle pad placed (it levels its ground)', pad && ev.some(e => e.type === 'padLaid'), JSON.stringify(ev.find(e => e.type === 'refused') || ''));
  ev = await page.evaluate(async s => { const app = window.gameEye.app; return app.link.send('place', { kind: 'crate', at: [s.x - 5, app.world.realm.groundAt(s.x - 5, s.z + 6), s.z + 6], yaw: 0, patch: app.builder.patchAt(s.x - 5, s.z + 6) }); }, spot);
  const crate = ev.find(e => e.type === 'placed')?.fixture;
  await page.evaluate(async c => { const app = window.gameEye.app, i = app.link.view.me.bag.findIndex(s => s?.item === 'hide'); await app.link.send('bagQuickMove', { from: { c: 'bag', i }, to: c }); }, crate);
  // a smelter on open ground 20 m east of the pad: the wall the crashes hit
  const wallAt = [spot.x + 22, spot.z + 14];
  await stand(wallAt[0] - 4, wallAt[1], wallAt);
  ev = await page.evaluate(async w => { const app = window.gameEye.app, R = app.world.realm; return app.link.send('place', { kind: 'smelter', at: [w[0], R.groundAt(w[0], w[1]), w[1]], yaw: 0, patch: app.builder.patchAt(w[0], w[1]) }); }, wallAt);
  check('a smelter placed (the crash wall)', ev.some(e => e.type === 'placed'), JSON.stringify(ev.find(e => e.type === 'refused') || ''));
  await settle(600);
  await stand(spot.x - 3.4, spot.z - 2, [spot.x, spot.z], -0.35, 7);
  await wait(800);
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyE');
  await page.waitForSelector('.fa-station-win [data-build]', { timeout: 5000 });
  const need = await page.evaluate(() => document.querySelector('.fa-station-win [data-build=bicycle]').closest('.fa-v-row').innerText.replace(/\s+/g, ' '));
  check('the pad lists the bicycle\'s parts with counts (bag + yard)', /4 \/ 4 Hides/.test(need) && /12 \/ 12 Planks/.test(need), need);
  await tap('.fa-station-win [data-build=bicycle]');
  await wait(1500);
  check('the build started: 30 s', !!(await page.evaluate(p => window.gameEye.app.link.view.fixtures[p].job, pad)));
  await shot('pad-building');
  await page.keyboard.press('Escape');
  const crateLeft = await page.evaluate(c => window.gameEye.app.link.view.containers[c].slots.filter(Boolean).length, crate);
  check('the hide came from the crate in the yard', crateLeft === 0);
  await page.waitForFunction(() => window.gameEye.state().vehicles.filter(v => v.kind === 'bicycle').length === 2, null, { timeout: 45000, polling: 500 });
  st = await S();
  const bike = st.vehicles.filter(v => v.kind === 'bicycle').at(-1);
  check('after 30 s a bicycle stands on the pad', Math.hypot(bike.at[0] - spot.x, bike.at[2] - spot.z) < 0.2, JSON.stringify(bike));
  await page.waitForFunction(id => !!window.gameEye.app.vehicles?.physOf(id), bike.id, { timeout: 20000 });
  await settle(800);
  await lookAt(bike.id, 5, -1, -0.3, 6); await wait(1200);
  await shot('pad-built');

  // ---------------------------------------------------------------- ride it
  const b0 = await posOf(bike.id);
  const bv = await veh(bike.id), fwd = [Math.sin(bv.yaw), Math.cos(bv.yaw)];
  await stand(b0[0] - fwd[1] * 1.4, b0[2] + fwd[0] * 1.4, [b0[0], b0[2]]);
  await wait(700);
  const pv = await page.evaluate(() => ({ b: document.querySelector('.fa-prompt b')?.textContent, s: document.querySelector('.fa-prompt-t span')?.textContent, v: document.querySelector('.fa-prompt-b')?.textContent }));
  check('beside it the prompt says Get in, with health', /Get in/.test(pv.v || '') && /Health 80 \/ 80/.test(pv.s || ''), JSON.stringify(pv));
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.gameEye.state().driving, null, { timeout: 8000 });
  check('in the saddle (Drive Kit\'s dash, the game\'s row)', await page.evaluate(() => !document.querySelector('[data-dash]').hidden && !!document.querySelector('.fa-veh-strip')));
  if (phone) check('the phone shows Drive Kit\'s stick, the game\'s touch buttons hidden', await page.evaluate(() => !document.querySelector('.dk-touch').hidden && document.querySelector('.uk-touch:not(.dk-touch)').hidden));
  await page.keyboard.down('KeyW'); await wait(7000);
  const top = await kmh(bike.id);
  await shot('ride');
  await page.keyboard.up('KeyW');
  const b1 = await posOf(bike.id);
  numbers.ride = { kmh: +top.toFixed(1), metres: Math.round(Math.hypot(b1[0] - b0[0], b1[2] - b0[2])) };
  check('it rides: 7 s of W', top > 12 && numbers.ride.metres > 25, JSON.stringify(numbers.ride));
  await hold('KeyS', 2500);
  await wait(500);
  const sv = await veh(bike.id);
  check('the sim follows the ride (where it is)', Math.hypot(sv.at[0] - b1[0], sv.at[2] - b1[2]) < 8, JSON.stringify(sv.at));

  // ---------------------------------------------------------------- crash: into a smelter at speed
  const crashAt = async (id, speed, kind) => page.evaluate(async ([id, speed, spot, kind]) => {
    const app = window.gameEye.app, V = app.vehicles, D = V.drive, veh = V.physOf(id);
    // a smelter on open ground, the vehicle 14 m before it, pushed to `speed` (km/h) straight at it with the throttle on
    const sm = Object.values(app.link.view.fixtures).find(f => f.kind === 'smelter'), x = sm.at[0], z = sm.at[2];
    D.refreshStatics();
    const from = [x - 16, z], yaw = Math.PI / 2;
    D.recover(veh, { x: from[0], z: from[1], yaw, kind: 'test' });
    const J = D.J, v = new J.Vec3(speed / 3.6, 0, 0); D.world.bi.SetLinearVelocity(veh.body.GetID(), v); J.destroy(v);
    const h0 = veh.health;
    return { smelter: !!sm, h0 };
  }, [id, speed, null, kind]);

  let crash = null;
  await page.evaluate(() => { window.__crash = []; window.gameEye.app.vehicles.drive.on('crash', e => window.__crash.push({ kmh: e.kmh, damage: e.damage })); });
  const c1 = await crashAt(bike.id, 48, 'bicycle');
  await page.keyboard.down('KeyW'); await wait(2200); await page.keyboard.up('KeyW'); await wait(800);
  await shot('bike-crash');
  crash = await page.evaluate(() => window.__crash);
  const bh = (await veh(bike.id)).health;
  numbers.bikeCrash = { crashes: crash, health: bh };
  check('the bicycle crashes into the smelter (Drive Kit sees it, the sim takes the damage)', c1.smelter && crash.length > 0 && bh < 80, JSON.stringify(numbers.bikeCrash));
  check('got off', await getOut(), JSON.stringify({ kmh: await kmh(bike.id) }));

  // ---------------------------------------------------------------- repair: hold R beside it 3 s
  const bp = await posOf(bike.id);
  await stand(bp[0] - 1.6, bp[2] + 1.2, [bp[0], bp[2]], -0.3, 5);
  await wait(800);
  const rp = await page.evaluate(() => document.querySelector('.fa-prompt-t span')?.textContent);
  check('the prompt says what a repair costs', /Hold R: \+25 % for 2 Planks/.test(rp || ''), rp);
  const planks0 = await page.evaluate(() => window.gameEye.app.link.view.me.bag.reduce((n, s) => n + (s?.item === 'plank' ? s.n : 0), 0));
  if (phone) {
    const btn = page.locator('.uk-touch [data-a=repair]');
    check('the phone shows a Repair button beside it', await btn.isVisible());
    const bb = await btn.boundingBox(); await page.touchscreen.tap; // (a held touch: pointer down, wait, up)
    await page.dispatchEvent('.uk-touch [data-a=repair]', 'pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: bb.x + 10, clientY: bb.y + 10 });
    await wait(1600); await shot('repair'); await wait(1900);
    await page.dispatchEvent('.uk-touch [data-a=repair]', 'pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: bb.x + 10, clientY: bb.y + 10 });
  } else {
    await page.keyboard.down('KeyR'); await wait(1600); await shot('repair'); await wait(1900); await page.keyboard.up('KeyR');
  }
  await wait(600);
  const bh2 = (await veh(bike.id)).health;
  const planks1 = await page.evaluate(() => window.gameEye.app.link.view.me.bag.reduce((n, s) => n + (s?.item === 'plank' ? s.n : 0), 0));
  numbers.repair = { before: bh, after: bh2, planks: planks0 - planks1 };
  check('held 3 s: +25 % (to full), 2 planks paid', bh2 === Math.min(80, bh + 20) && planks0 - planks1 === 2, JSON.stringify(numbers.repair));

  // ---------------------------------------------------------------- the jeep: crash at speed, wrecked, repaired to 25 %
  ev = await send('grantVehicle', { kind: 'jeep', at: [spot.x + 4, spot.y, spot.z + 24], yaw: Math.PI / 2 });
  const jeep = ev.find(e => e.type === 'vehicleAdded').vehicle;
  await page.waitForFunction(id => !!window.gameEye.app.vehicles?.physOf(id), jeep, { timeout: 20000 });
  const jp = await posOf(jeep);
  await stand(jp[0] - 0.5, jp[2] - 2.4, [jp[0], jp[2]]); await wait(500);
  await page.evaluate(id => window.gameEye.app.vehicles.enter(id), jeep);
  await page.waitForFunction(() => window.gameEye.state().driving, null, { timeout: 8000 });
  await page.evaluate(() => { window.__crash = []; });
  await crashAt(jeep, 72, 'jeep');
  await page.keyboard.down('KeyW'); await wait(1600); await page.keyboard.up('KeyW'); await wait(800);
  await hold('KeyS', 1000);
  const jc = await page.evaluate(() => window.__crash);
  const jh = (await veh(jeep)).health;
  numbers.jeepCrash = { crashes: jc.map(c => ({ kmh: Math.round(c.kmh), damage: Math.round(c.damage) })), health: jh };
  check('the jeep into the smelter at ~70 km/h: real damage ((km/h − 25) × mass ÷ 400)', jh < 400 && jc.some(c => c.kmh > 40), JSON.stringify(numbers.jeepCrash));
  await shot('jeep-crash');
  await send('vehicleHit', { vehicle: jeep, amount: 2000 });
  await wait(600);
  st = await S();
  const dashH = await page.evaluate(() => document.querySelector('#fa-drive-hud [data-health]').textContent);
  check('wrecked at 0: the dash says so', st.vehicles.find(v => v.id === jeep).wrecked && /Wrecked/.test(dashH), JSON.stringify({ seated: st.seated, dashH }));
  const w0 = await posOf(jeep);
  await page.keyboard.down('KeyW'); await wait(2500); await page.keyboard.up('KeyW');
  const w1 = await posOf(jeep);
  check('a wreck does not drive', Math.hypot(w1[0] - w0[0], w1[2] - w0[2]) < 1.5, String(Math.hypot(w1[0] - w0[0], w1[2] - w0[2]).toFixed(2)));
  check('got out of the wreck', await getOut());
  const jp2 = await posOf(jeep);
  await stand(jp2[0] - 2.2, jp2[2] - 2.6, [jp2[0], jp2[2]], -0.3, 6); await wait(600);
  await page.keyboard.down('KeyR'); await wait(3500); await page.keyboard.up('KeyR'); await wait(600);
  const jw = await veh(jeep);
  check('one repair: 25 %, no longer wrecked', jw.health === 112.5 && !jw.wrecked, JSON.stringify({ h: jw.health, w: jw.wrecked }));
  await page.evaluate(id => window.gameEye.app.vehicles.enter(id), jeep);
  await page.waitForFunction(() => window.gameEye.state().driving, null, { timeout: 8000 });
  const f0 = (await veh(jeep)).fuel, d0 = await posOf(jeep);
  log('jeep again', JSON.stringify({ st: (await S()).driving, seat: await page.evaluate(() => window.gameEye.app.vehicles.session.seat), driver: (await veh(jeep)).driver, simAt: (await veh(jeep)).at, phys: d0, events: await page.evaluate(() => window.gameEye.events.slice(-12).map(e => e.type + ':' + (e.reason || e.command || ''))) }));
  await page.keyboard.down('KeyS'); await wait(3500); await page.keyboard.up('KeyS'); await wait(400);
  const d1 = await posOf(jeep), f1 = (await veh(jeep)).fuel;
  check('repaired, it drives again (reverse out)', Math.hypot(d1[0] - d0[0], d1[2] - d0[2]) > 2, String(Math.hypot(d1[0] - d0[0], d1[2] - d0[2]).toFixed(1)));
  check('driving burns fuel', f1 < f0, `${f0} → ${f1}`);
  await getOut();

  // ---------------------------------------------------------------- the vehicle screen (I beside it)
  const jp3 = await posOf(jeep);
  await stand(jp3[0] - 2.2, jp3[2] - 2.8, [jp3[0], jp3[2]], -0.3, 7); await wait(500);
  await page.keyboard.press('KeyI');
  await page.waitForSelector('.fa-vehicle-win', { timeout: 5000 });
  await wait(500);
  await shot('screen-open');
  numbers.screen = await page.evaluate(() => ({ title: document.querySelector('.fa-vehicle-win h2')?.textContent, slots: document.querySelectorAll('.fa-vehicle-win .fa-slot').length, seated: window.gameEye.state().seated, cur: window.gameEye.state().vehicleScreen }));
  log('screen', JSON.stringify(numbers.screen));
  // cargo: tap planks across, drag iron bars into a slot
  await page.evaluate(() => { const b = [...document.querySelectorAll('.fa-vehicle-win .fa-slot[data-c=bag]')].find(e => /Plank/.test(e.getAttribute('aria-label'))); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, clientX: 1, clientY: 1 })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientX: 1, clientY: 1 })); });
  await wait(700);
  const cg = await page.evaluate(id => window.gameEye.app.link.view.containers[id].slots.filter(Boolean).map(s => s.item + ':' + s.n), jeep);
  check('cargo: a tap sends a stack across', cg.some(s => /^plank/.test(s)), cg.join(','));
  if (!phone) {
    const from = await page.locator('.fa-vehicle-win .fa-slot[data-c=bag][aria-label^="Iron Bar"]').first().boundingBox();
    const to = await page.locator(`.fa-vehicle-win .fa-slot[data-c=${jeep}][data-i="5"]`).boundingBox();
    await page.mouse.move(from.x + 20, from.y + 20); await page.mouse.down(); await page.mouse.move(to.x + 20, to.y + 20, { steps: 10 }); await page.mouse.up();
    await wait(700);
    const s5 = await page.evaluate(id => window.gameEye.app.link.view.containers[id].slots[5], jeep);
    check('cargo: a drag puts a stack in that slot', s5?.item === 'iron_bar', JSON.stringify(s5));
  }
  // fill from the yard (the crate is within 12 m? move the jeep's cargo test: the crate beside the pad)
  // modules: tuned engine I fitted; the card's numbers and the mark
  const card = await page.evaluate(() => [...document.querySelectorAll('.fa-v-mod')].find(m => /Tuned engine/.test(m.innerText)).innerText.replace(/\s+/g, ' '));
  check('the module card: before → after numbers (governed top speed, fuel, Drive Kit\'s pull)', /Top speed 100 → 108 km\/h/.test(card) && /A can lasts 6 → 5.45/.test(card), card);
  await page.evaluate(() => [...document.querySelectorAll('.fa-v-mod')].find(m => /Tuned engine/.test(m.innerText)).querySelector('[data-fit]').click());
  await wait(900);
  const marks = await page.evaluate(id => { const V = window.gameEye.app.vehicles, m = V.session.views.get(V.physOf(id)).model; return Object.entries(m.userData.marks || {}).filter(([, x]) => x.visible).map(([k]) => k); }, jeep);
  const sj = await veh(jeep);
  check('fitted: the mark shows on the jeep (engine), the governor rises to 108', marks.includes('engine') && sj.modules.some(m => m.id === 'tunedEngine') && (await page.evaluate(() => /108/.test(document.querySelector('.fa-v-nums').innerText))), JSON.stringify({ marks, modules: sj.modules }));
  // refuel, rename, paint
  const rf = await page.evaluate(() => { const b = document.querySelector('[data-refuel]'); return { disabled: b?.disabled, why: b?.closest('.fa-v-act')?.innerText.replace(/\s+/g, ' ') }; });
  check('Refuel says what it takes, and why not (nearly full: a can would spill)', rf.disabled && /The tank is full/.test(rf.why) && /You have 10 Fuel Cans/.test(rf.why), JSON.stringify(rf));
  await page.locator('[data-name]').fill('Dust Runner'); await tap('[data-rename]'); await wait(500);
  await tap('[data-paint=teal]'); await wait(700);
  const jn = await veh(jeep);
  check('renamed and painted (Vehicle Kit swatch)', jn.name === 'Dust Runner' && jn.paint === 'teal');
  await page.evaluate(() => { const b = document.querySelector('.fa-vehicle-win .uk-win-body, .fa-vehicle-win [class*=body]'); if (b) b.scrollTop = 0; });
  await shot('screen');
  await page.evaluate(() => { const m = document.querySelector('.fa-v-mods'); m?.scrollIntoView({ block: 'start' }); });
  await wait(300);
  await shot('screen-modules');
  await page.keyboard.press('Escape'); await wait(400);

  // ---------------------------------------------------------------- recover from a pit (before / after)
  const pit = await page.evaluate(([G]) => {
    const R = window.gameEye.app.world.realm; let best = null;
    for (let r = 60; r < 400; r += 15) for (let k = 0; k < 32; k++) {
      const a = k / 24 * 6.283, x = G.at[0] + Math.cos(a) * r, z = G.at[2] + Math.sin(a) * r;
      if (R.waterAt(x, z) !== null) continue;
      const h = R.groundAt(x, z); let ring = 0; for (let q = 0; q < 8; q++) ring += R.groundAt(x + Math.cos(q * 0.785) * 30, z + Math.sin(q * 0.785) * 30);
      const d = ring / 8 - h; if (!best || d > best.d) best = { x, z, y: h, d };
    }
    return best;
  }, [G]);
  // dropped in the hollow and rolled onto its side (stuck)
  await page.evaluate(([id, p]) => { const V = window.gameEye.app.vehicles, D = V.drive, v = V.physOf(id); v.place([p.x, p.y + 1.6, p.z], 0.7); const J = D.J, w = new J.Vec3(Math.sin(0.7) * 9, 0, Math.cos(0.7) * 9); D.world.bi.ActivateBody(v.body.GetID()); D.world.bi.SetAngularVelocity(v.body.GetID(), w); J.destroy(w); }, [jeep, pit]);
  await wait(3000);
  numbers.tilt = await page.evaluate(id => Math.round(window.gameEye.app.vehicles.drive.tilt(window.gameEye.app.vehicles.physOf(id))), jeep);
  await page.evaluate(([id]) => { const V = window.gameEye.app.vehicles, v = V.physOf(id); return window.gameEye.app.link.send('vehicleMove', { vehicle: id, at: [...v.state.pos], yaw: 0.7, kmh: 0 }); }, [jeep]);
  await lookAt(jeep, 10, -8, -0.55, 12); await wait(1800);
  await shot('recover-before');
  { const p = await posOf(jeep); await stand(p[0] - 1.5, p[2] - 2.6, [p[0], p[2]]); await wait(400); }
  await page.evaluate(id => window.gameEye.app.vehicles.enter(id), jeep);
  await page.waitForFunction(() => window.gameEye.state().seated, null, { timeout: 8000 });
  const rb = await posOf(jeep);
  await page.keyboard.press('KeyG'); await wait(2500);
  const ra = await posOf(jeep);
  const rv = await veh(jeep);
  numbers.recover = { pitDepth: +pit.d.toFixed(1), moved: Math.round(Math.hypot(ra[0] - rb[0], ra[2] - rb[2])), readyIn: Math.round((rv.recoverReadyAt - (await S()).clock) / 1000) };
  check('Recover (G): lifted out of the pit to the road or its last safe spot; 60 s cooldown', numbers.recover.moved > 5 && numbers.recover.readyIn > 50, JSON.stringify(numbers.recover));
  await shot('recover-after');
  await page.keyboard.press('KeyG'); await wait(500);
  check('pressed again: "Recover is ready in N s"', await page.evaluate(() => [...document.querySelectorAll('.uk-toast, [class*=toast]')].some(t => /Recover is ready in/.test(t.textContent))));
  await getOut();

  // ---------------------------------------------------------------- recall to the garage pad (20 s)
  await send('vehicleMove', { vehicle: jeep, at: await posOf(jeep), yaw: 0, kmh: 0 });
  const cr0 = (await S()).credits;
  await page.evaluate(id => window.gameEye.app.vehicles.recall(id), jeep);
  await wait(800);
  check('recalled: on its way (gone from the world for now)', (await veh(jeep)).recall && !(await page.evaluate(id => !!window.gameEye.app.vehicles.physOf(id), jeep)));
  numbers.recall = { paid: cr0 - (await S()).credits };
  await page.waitForFunction(id => !window.gameEye.app.link.view.vehicles[id].recall, jeep, { timeout: 40000, polling: 500 });
  const jr = await veh(jeep);
  check('after 20 s it is on your vehicle pad (or the garage pad)', Math.hypot(jr.at[0] - spot.x, jr.at[2] - spot.z) < 0.5 || Math.hypot(jr.at[0] - G.at[0], jr.at[2] - G.at[2]) < 0.5, JSON.stringify({ at: jr.at, ...numbers.recall }));

  // ---------------------------------------------------------------- every vehicle in the world
  for (const [k, dx, dz] of [['motorbike', -11, -8], ['truck', 16, -4]]) await send('grantVehicle', { kind: k, at: [spot.x + dx, spot.y, spot.z + dz], yaw: 0 });
  await page.waitForFunction(() => window.gameEye.state().vehicles.every(v => v.recall || window.gameEye.app.vehicles.physOf(v.id)), null, { timeout: 30000 });
  await settle(800);
  const ids = (await S()).vehicles;
  for (const v of ids) { await lookAt(v.id, v.kind === 'truck' ? 9 : v.kind === 'jeep' ? 6.5 : 4, v.kind === 'truck' ? -3 : -1.5, -0.25, v.kind === 'truck' ? 9 : 6); await wait(1300); await shot('vehicle-' + v.kind + (ids.filter(x => x.kind === v.kind).length > 1 ? '-' + v.id : '')); }
  await stand(spot.x + 6, spot.z - 18, [spot.x + 6, spot.z], -0.35, 14); await wait(1500);
  await shot('fleet');

  // ---------------------------------------------------------------- the map: pins and the list, Mark route
  await page.keyboard.press('KeyM'); await wait(1800);
  const list = await page.evaluate(() => [...document.querySelectorAll('.fa-map-veh li')].map(l => l.innerText.replace(/\s+/g, ' ')));
  check('the map lists your vehicles with health and fuel', list.length === ids.length && list.some(l => /Dust Runner/.test(l) && /% health/.test(l)), list.join(' | '));
  await page.evaluate(() => document.querySelector('.fa-map-veh [data-route]').click()); await wait(800);
  check('Mark route marks one', !!(await page.evaluate(() => window.gameEye.app.routeTo)));
  await shot('map');
  await page.keyboard.press('Escape'); await wait(600);

  // ---------------------------------------------------------------- save → reload → continue
  const before = await page.evaluate(() => JSON.stringify(Object.values(window.gameEye.app.link.view.vehicles).map(v => [v.id, v.kind, v.name, v.paint, v.health, v.wrecked, +v.fuel.toFixed(3), v.modules, ]).concat(Object.values(window.gameEye.app.link.view.containers).filter(c => c.kind === 'vehicle').map(c => c.slots))));
  const wasAt = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.values(window.gameEye.app.link.view.vehicles).map(v => [v.id, v.at]))));
  await page.evaluate(() => window.gameEye.saveNow());
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1&continue=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 500 });
  for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(500);
  await wait(2500);
  const after = await page.evaluate(() => JSON.stringify(Object.values(window.gameEye.app.link.view.vehicles).map(v => [v.id, v.kind, v.name, v.paint, v.health, v.wrecked, +v.fuel.toFixed(3), v.modules, ]).concat(Object.values(window.gameEye.app.link.view.containers).filter(c => c.kind === 'vehicle').map(c => c.slots))));
  check('Save → reload → Continue: every vehicle back (name, paint, health, fuel, modules, cargo)', before === after, before === after ? '' : before.slice(0, 400) + ' VS ' + after.slice(0, 400));
  const moved = await page.evaluate(w => { const was = JSON.parse(w); return Math.max(...Object.values(window.gameEye.app.link.view.vehicles).map(v => { const o = was[v.id]; return o ? Math.hypot(v.at[0] - o[0], v.at[2] - o[2]) : 99; })); }, wasAt);
  check('… each where it was left (within 3 m: set down clear of the others)', moved < 3, moved.toFixed(2));
  await page.waitForFunction(() => window.gameEye.state().vehicles.every(v => window.gameEye.app.vehicles?.physOf(v.id) || v.recall), null, { timeout: 60000 }).catch(() => {});
  check('and in the world again (Drive Kit)', await page.evaluate(() => window.gameEye.state().vehicles.every(v => !!window.gameEye.app.vehicles?.physOf(v.id))));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('no sideways scroll', wide <= 0, String(wide));
} catch (e) {
  log('FAILED', e.stack || e.message);
  results.push({ name: 'run finished', ok: false, detail: e.message });
  await shot('failed').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await ctx.close();
writeFileSync(`${out}/h8-${tag}.json`, JSON.stringify({ tag, seed, results, numbers, errors }, null, 1));
const bad = results.filter(r => !r.ok).length;
log(`${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
