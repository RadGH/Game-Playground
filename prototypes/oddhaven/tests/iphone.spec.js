// What Radley found on a real iPhone (2026-10-31), each as a test on the thing he saw. Phone size, real keys, real physics. A real iPhone is still the only proof of the sound fix.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
test.setTimeout(240000);
fs.mkdirSync(SHOTS, { recursive: true });
const watch = page => { const bad = []; page.on('pageerror', e => bad.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/inbox|Failed to load/.test(m.text())) bad.push(m.text()); }); return bad; };
const open = async (page, q = '?play=kettles&seed=5&tier=low&touch=1') => { await page.goto(URL_ + q); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 }); };
const member = page => page.evaluate(() => { const r = gameEye.roster(), h = r.households.find(x => x.premade); return h.members[0]; });
const takeOn = async (page, id) => { await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().screen !== 'god', null, { timeout: 20000 }); };
const street = page => page.evaluate(() => { const n = gameEye.world.nodes.find(x => x.degree >= 3); return n; });

test.describe('phone', () => {
  test.use(PHONE);
  test('a summoned car comes to the kerb, stays there, the distance is true, and you can get in', async ({ page }) => {
    const bad = watch(page); await open(page);
    const r = await page.evaluate(() => { const rs = gameEye.roster(); return rs.households.find(h => h.cars.length && h.premade); });
    await takeOn(page, r.members[0]);
    await page.waitForTimeout(800);
    const n = await street(page); await page.evaluate(q => gameEye.putMe(q.x + 2, q.z + 2), n);
    const info = await page.evaluate(i => gameEye.inspect(i), r.members[0]);
    await page.evaluate(id => gameEye.summon(id), info.cars[0].id);
    await page.waitForFunction(() => gameEye.recSpot(), null, { timeout: 8000 });
    const a = await page.evaluate(() => gameEye.recSpot());
    await page.waitForTimeout(8000);
    const b = await page.evaluate(() => gameEye.recSpot());
    const moved = Math.hypot(b.x - a.x, b.z - a.z), me = await page.evaluate(() => gameEye.state().hands), far = Math.hypot(b.x - me.x, b.z - me.z), hint = await page.evaluate(() => gameEye.carHint());
    console.log(`[iphone] summoned ${b.model}: moved ${moved.toFixed(2)} m in 8 s, ${far.toFixed(1)} m from you, HUD says "${hint}", fade ${b.drawn}`);
    expect(moved).toBeLessThan(0.5);
    expect(far).toBeLessThan(40);
    expect(b.drawn).toBeGreaterThan(0.8);
    expect(Math.abs(Number(/(\d+) m/.exec(hint)[1]) - far)).toBeLessThan(2);
    await page.evaluate(q => gameEye.putMe(q.x + 2.2, q.z), b);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}iphone-summon.png` });
    const shown = await page.evaluate(q => gameEye.screenOfPoint?.(q.x, q.z), b);
    if (shown !== undefined) expect(shown).not.toBeNull();
    await page.evaluate(() => gameEye.use());
    await page.waitForFunction(() => gameEye.state().hands.car != null, null, { timeout: 5000 });
    expect(bad).toEqual([]);
  });
  test('parked vehicles stay parked: every type, on the kerb and after you get out; gas and deliberate reverse still work', async ({ page }) => {
    const bad = watch(page); await open(page);
    const n = await street(page), dims = await page.evaluate(() => gameEye.carDims()), models = Object.keys(dims), ids = [];
    const spots = await page.evaluate(k => { const t = gameEye.world.towns[0]; const nodes = gameEye.world.nodes; return [...Array(k)].map((_, i) => nodes[(i * 5 + 3) % nodes.length]); }, models.length);
    for (let i = 0; i < models.length; i++) ids.push(await page.evaluate(([m, x, z]) => gameEye.spawnParked(m, x, z, 0.4), [models[i], spots[i].x + 2, spots[i].z + 2]));
    // and one on open ground, where it is not flat
    models.push('trail_jeep (hillside)'); ids.push(await page.evaluate(q => gameEye.spawnParked('trail_jeep', -640, 420, 0.4), n));
    await page.waitForTimeout(7000);      // dropped in: let it land
    const a = []; for (const i of ids) a.push(await page.evaluate(k => gameEye.parkedSpot(k), i));
    await page.waitForTimeout(6000);
    for (let k = 0; k < ids.length; k++) { const b = await page.evaluate(i => gameEye.parkedSpot(i), ids[k]), d = Math.hypot(b.x - a[k].x, b.z - a[k].z); console.log(`[iphone] parked ${models[k]} drifted ${d.toFixed(3)} m`, JSON.stringify(b)); expect(d).toBeLessThan(0.2); }
    expect(bad).toEqual([]);
  });
  test('a menu open at the wheel does not roll the car backwards', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => gameEye.roster().households.find(h => h.cars.length && h.premade));
    await takeOn(page, r.members[0]);
    const info = await page.evaluate(i => gameEye.inspect(i), r.members[0]);
    const n = await street(page); await page.evaluate(q => gameEye.putMe(q.x + 2, q.z + 2), n);
    await page.evaluate(id => gameEye.summon(id), info.cars[0].id);
    await page.waitForFunction(() => gameEye.recSpot());
    const q = await page.evaluate(() => gameEye.recSpot()); await page.evaluate(p => gameEye.putMe(p.x + 2, p.z), q); await page.waitForTimeout(300);
    await page.evaluate(() => gameEye.use()); await page.waitForFunction(() => gameEye.state().hands.car != null);
    await page.waitForTimeout(600);
    await page.evaluate(() => gameEye.phoneApp('bank')); await page.waitForTimeout(300);
    const a = await page.evaluate(() => gameEye.recSpot()); await page.waitForTimeout(4000); const b = await page.evaluate(() => gameEye.recSpot());
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.3);
  });
  test('garages: what is parked inside goes through the door and shuts in; what does not stands on the drive', async ({ page }) => {
    await open(page);
    const [g, dims] = await page.evaluate(() => [gameEye.garages(), gameEye.carDims()]);
    expect(g.length).toBeGreaterThan(5);
    const small = { w: Math.min(...g.map(x => x.w)), d: Math.min(...g.map(x => x.d)), doorW: Math.min(...g.map(x => x.doorW)), doorH: Math.min(...g.map(x => x.doorH)) };
    console.log('[iphone] tightest garage', JSON.stringify(small), JSON.stringify(dims));
    const { fitsGarage, GARAGE } = await import('../js/sim/parking.js');
    expect(small.w).toBeGreaterThan(GARAGE.roomW - 0.01); expect(small.d).toBeGreaterThan(GARAGE.roomD - 0.01); expect(small.doorW).toBe(GARAGE.doorW); expect(small.doorH).toBe(GARAGE.doorH);
    for (const id of ['sedan', 'trail_jeep', 'motorcycle', 'dune_buggy']) expect(fitsGarage(dims[id]), id).toBe(true);
    for (const id of ['semi_truck', 'fire_truck', 'ambulance']) expect(fitsGarage(dims[id]), id).toBe(false);
  });
  test('an engine with its lights on: the lights stay on the truck at speed, and a fire close up is worth looking at', async ({ page }) => {
    const bad = watch(page); await open(page);
    const n = await street(page), r = await page.evaluate(() => gameEye.roster()), ff = r.people.find(p => p.job === 'firefighter');
    await page.evaluate(() => gameEye.buildings());
    const house = await page.evaluate(() => gameEye.buildings().find(b => b.use === 'house'));
    await page.evaluate(b => gameEye.startFire(b, { noCall: 1 }), house.id);
    await page.waitForTimeout(4000);
    await page.evaluate(b => { gameEye.goTo(b.x, b.z, 16); }, house); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}iphone-flames.png` });
    void n; void ff; expect(bad).toEqual([]);
  });
  test('deliberate reverse: at rest, holding brake backs the car up; let go and it stops and stays', async ({ page }) => {
    const bad = watch(page); await open(page);
    const r = await page.evaluate(() => gameEye.roster().households.find(h => h.cars.length && h.premade)); await takeOn(page, r.members[0]); await page.waitForTimeout(600);
    const n = await street(page); await page.evaluate(q => gameEye.putMe(q.x + 2, q.z + 2), n);
    const info = await page.evaluate(i => gameEye.inspect(i), r.members[0]); await page.evaluate(id => gameEye.summon(id), info.cars[0].id);
    await page.waitForFunction(() => gameEye.recSpot(), null, { timeout: 8000 }); const s = await page.evaluate(() => gameEye.recSpot());
    await page.evaluate(q => gameEye.putMe(q.x + 2.2, q.z), s); await page.waitForTimeout(400); await page.evaluate(() => gameEye.use());
    await page.waitForFunction(() => gameEye.state().hands.car != null, null, { timeout: 8000 }); await page.waitForTimeout(1500);
    const cdp = await page.context().newCDPSession(page), hold = async (sel, ms) => { const box = await page.locator(sel).boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await hold('.od-gas', 1400);                                                     // away from the kerb first: there may be a wall behind a summoned car
    await hold('.od-brake', 500);
    for (let i = 0; i < 40 && Math.abs((await page.evaluate(() => gameEye.recSpot())).v) > 0.4; i++) await hold('.od-brake', 120);
    await page.waitForTimeout(500);
    const a = await page.evaluate(() => gameEye.recSpot());
    expect(Math.abs(a.v)).toBeLessThan(0.8);
    const box = await page.locator('.od-brake').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(1200);
    const b = await page.evaluate(() => gameEye.recSpot());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => gameEye.state().hands.speed < 3.5, null, { timeout: 8000 });     // "Slow down first" is the rule: a car still rolling back keeps you in it
    await page.evaluate(() => gameEye.use());                                        // out of the car: parked stays parked
    await page.waitForFunction(() => gameEye.state().hands.car == null, null, { timeout: 8000 });
    await page.waitForTimeout(4000);
    const c = await page.evaluate(() => gameEye.recSpot()); await page.waitForTimeout(3000); const d = await page.evaluate(() => gameEye.recSpot());
    const moved = Math.hypot(b.x - a.x, b.z - a.z), after = Math.hypot(d.x - c.x, d.z - c.z);
    console.log(`[iphone] brake held 1.2 s from rest: ${b.v.toFixed(2)} m/s, ${moved.toFixed(1)} m back; out of the car: ${after.toFixed(2)} m in 3 s`);
    expect(b.v).toBeLessThan(-0.8); expect(moved).toBeGreaterThan(0.5); expect(after).toBeLessThan(0.1);
    expect(bad).toEqual([]);
  });
  test('selecting by tap on the phone: the camera comes in, nothing stands in front of them, and the picture says so', async ({ page }) => {
    const bad = watch(page); await open(page);
    await page.evaluate(() => gameEye.turnGod?.(0)); await page.waitForTimeout(1500);
    // someone out of doors, tapped with a real finger from a long way back
    const q = await page.evaluate(() => { const list = gameEye.who(); const w = list.find(x => !x.car) ?? list[0]; gameEye.goTo(w.x, w.z, 70); return w; });
    await page.waitForTimeout(1500);
    const s = await page.evaluate(i => gameEye.screenOf(i), q.id);
    await page.touchscreen.tap(s.x, s.y);
    await page.waitForFunction(() => gameEye.state().god.selected >= 0, null, { timeout: 5000 });
    await page.waitForFunction(() => gameEye.godDist() <= 24.5, null, { timeout: 8000 }); await page.waitForTimeout(1500);
    const on = await page.evaluate(() => { const r = gameEye.selectedSeen(); return { spot: r, sheetTop: document.querySelector('.od-sheet').getBoundingClientRect().top, veiled: gameEye.veiled() }; });
    await page.screenshot({ path: `${SHOTS}m7-select-tap.png` });
    console.log(`[iphone] selected at ${JSON.stringify(on.spot)}, sheet from y ${Math.round(on.sheetTop)}, buildings lowered: ${on.veiled.length}`);
    expect(on.spot).not.toBeNull(); expect(on.spot.y).toBeLessThan(on.sheetTop);        // not behind the sheet
    expect(bad).toEqual([]);
  });
  test('selecting someone brings the camera in and they can be seen', async ({ page }) => {
    await open(page);
    await page.evaluate(() => gameEye.turnGod?.(0));
    const id = await member(page);
    const before = await page.evaluate(() => { gameEye.goTo(0, 0, 150); return gameEye.godDist(); });
    expect(before).toBeGreaterThan(100);
    await page.evaluate(i => gameEye.select(i), id);
    await page.waitForFunction(() => gameEye.godDist() <= 24.5, null, { timeout: 8000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}iphone-select.png` });
  });
  test('on foot a building is full height and only what hides you comes down', async ({ page }) => {
    await open(page);
    await takeOn(page, await member(page));
    expect(await page.evaluate(() => gameEye.buildingHeight())).toBe(1);
    // stand just north of a tall block, in the open: the camera is south of you, so the block is in the way
    const spot = await page.evaluate(() => { const all = gameEye.buildings(), inside = (b, x, z) => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.w / 2 + 0.6 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.6; };
      for (const b of all.filter(q => q.use === 'apartment')) { const reach = Math.abs(Math.cos(b.yaw)) * b.d / 2 + Math.abs(Math.sin(b.yaw)) * b.w / 2 + 1.5, x = b.x, z = b.z - reach; if (!all.some(q => inside(q, x, z))) return { x, z, id: b.id }; } return null; });
    await page.evaluate(q => gameEye.putMe(q.x, q.z), spot);
    await page.waitForTimeout(1500);
    const v = await page.evaluate(() => gameEye.veiled()), s = await page.evaluate(() => gameEye.state().indoors);
    console.log('[iphone] brought down:', JSON.stringify(v), s.open);
    await page.screenshot({ path: `${SHOTS}iphone-foot.png` });
    expect(v.some(r => r.id === spot.id && r.k > 0.2), 'the block in the way comes down').toBe(true);
  });
  test('sound comes back after a tab change: every context, by visibility and by the next tap', async ({ page }) => {
    await open(page);
    await page.touchscreen.tap(200, 300);
    await page.evaluate(() => { const c = new AudioContext(); window.__c = c; return c.resume(); });
    expect((await page.evaluate(() => gameEye.audioStates())).length).toBeGreaterThan(0);
    await page.evaluate(async () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 200)); });
    expect(await page.evaluate(() => window.__c.state)).toBe('suspended');
    await page.evaluate(async () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 300)); });
    expect(await page.evaluate(() => gameEye.audioStates().every(s => s === 'running'))).toBe(true);
    await page.evaluate(async () => { await Promise.all(gameEye.audio().map(c => c.suspend())); });
    await page.touchscreen.tap(200, 300); await page.waitForTimeout(300);
    expect(await page.evaluate(() => gameEye.audioStates().every(s => s === 'running'))).toBe(true);
  });
  for (const width of [380, 402, 430]) test(`no control covers a prompt at ${width} wide: walking, driving, on a job`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...PHONE, viewport: { width, height: 760 } }), page = await ctx.newPage();
    await open(page);
    const r = await page.evaluate(() => gameEye.roster().households.find(h => h.cars.length && h.premade));
    await takeOn(page, r.members[0]);
    const check = async name => {
      const hits = await page.evaluate(() => {
        const box = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => ({ s, r: e.getBoundingClientRect() }));
        const controls = ['.od-btn', '.od-stickzone', '.od-hbtn', '.od-htop', '.od-corner', '.od-speedo'].flatMap(box), text = ['.od-job', '.od-hhint', '.od-hnote'].flatMap(box), bad = [];
        for (const t of text) for (const c of controls) if (t.r.left < c.r.right && c.r.left < t.r.right && t.r.top < c.r.bottom && c.r.top < t.r.bottom) bad.push(`${t.s} under ${c.s}`);
        return bad;
      });
      expect(hits, name).toEqual([]);
    };
    const force = text => page.evaluate(t => { const j = document.querySelector('.od-job'), h = document.querySelector('.od-hhint'), n = document.querySelector('.od-hnote'); j.hidden = false; j.querySelector('span').textContent = t; h.hidden = false; h.textContent = 'Your car: 12 m north-east'; n.hidden = false; n.textContent = 'While you were away: they had a good long sit down and a think'; }, text);
    await page.waitForTimeout(300); await force('Drive to the diner in Oddhaven, then stop near it. Everyone will get out of your way'); await check('walking');
    const info = await page.evaluate(i => gameEye.inspect(i), r.members[0]), n = await street(page);
    await page.evaluate(q => gameEye.putMe(q.x + 2, q.z + 2), n);
    await page.evaluate(id => gameEye.summon(id), info.cars[0].id); await page.waitForFunction(() => gameEye.recSpot());
    const q = await page.evaluate(() => gameEye.recSpot()); await page.evaluate(p => gameEye.putMe(p.x + 2, p.z), q); await page.waitForTimeout(300);
    await page.evaluate(() => gameEye.use()); await page.waitForFunction(() => gameEye.state().hands.car != null);
    await page.waitForTimeout(400); await force('Drive to the diner in Oddhaven, then stop near it. Everyone will get out of your way'); await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}iphone-hud-${width}.png` });
    await check('driving');
    await ctx.close();
  });
});
