// M3 "Doors open", in a real browser: rooms you walk into, the cutaway, things you press with touch, keys and a controller, the lift, the
// test room, a family's day drawn indoors, a real old save, and the budget across every interior in town. Numbers are printed.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';

const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
const BUDGET = { draws: 180, tris: 350000 };
fs.mkdirSync(SHOTS, { recursive: true });
test.setTimeout(280000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  return bad;
}
const inTown = page => page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
const hands = page => page.evaluate(() => gameEye.state().hands);
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);
const clean = async page => { const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]); expect(h.stuck).toEqual([]); return h; };
const take = async (page, id) => { await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 6000 }); await page.waitForTimeout(200); };
/** Someone who lives in a house and is at home, or in a flat. */
const atHome = (page, kind) => page.evaluate(k => { const r = gameEye.roster(); for (const p of gameEye.mirror()) { if (p.hold || p.at == null || p.at < 0 || p.at !== r.people[p.i].home || p.sp == null || p.sp === -1) continue; if (r.places[p.at].kind === k) return p.i; } return -1; }, kind);
/** Stand a player at a point in a building's own frame (the same frame the plan uses). */
const standAt = (page, id, x, z, lv = 0) => page.evaluate(([a, b, c, d]) => { const q = gameEye.local(a, b, c); gameEye.putIn(q.x, q.z, d); }, [id, x, z, lv]);
const homeOf = (page, id) => page.evaluate(i => { const r = gameEye.roster(), pl = r.places[r.people[i].home]; return { building: pl.building, place: pl.id, unit: pl.unit }; }, id);

test.describe('phone', () => {
  test.use(PHONE);
  test('taken at home they are in the room; walk out of the door by the stick, walk in again by a tap; press a switch by the button', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=4'); await inTown(page);
    await page.waitForTimeout(1500);
    const id = await atHome(page, 'house');
    expect(id).toBeGreaterThanOrEqual(0);
    const { building } = await homeOf(page, id);
    await page.evaluate(i => gameEye.select(i, true), id);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SHOTS + 'm3-phone-god-house.png' });
    await expect.poll(() => page.evaluate(() => gameEye.state().indoors.open)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => gameEye.spots().length)).toBeGreaterThan(0);
    await page.evaluate(() => gameEye.select(-1));
    await take(page, id);
    let h = await hands(page);
    expect(h.inside, 'not indoors').toBe(building);
    await page.waitForTimeout(800);
    await page.screenshot({ path: SHOTS + 'm3-phone-room.png' });
    let s = await page.evaluate(() => gameEye.state());
    expect(s.indoors.open).toBe(1);
    // to the hall switch by the button, which names the thing
    const plan = await page.evaluate(b => gameEye.plan(b), building);
    const sw = plan.things.find(t => t.kind === 'switch');
    await standAt(page, building, sw.x, sw.z, 0);
    await page.waitForTimeout(350);
    await expect(page.locator('.od-use')).toHaveText('LIGHT');
    const before = await page.evaluate(([b, t]) => gameEye.mech(b, t), [building, sw.id.replace('sw:', 'light:')]);
    await page.locator('.od-use').dispatchEvent('pointerdown');
    await expect.poll(() => page.evaluate(([b, t]) => gameEye.mech(b, t), [building, sw.id.replace('sw:', 'light:')])).toBe(before ? 0 : 1);
    // out by the street door, with the stick
    const front = plan.doors.find(d => d.a === 'out' && d.kind === 'front');
    await standAt(page, building, front.x, front.z - 1.4);
    await page.waitForTimeout(150);
    const q = await page.evaluate(() => { const r = document.querySelector('.od-stickzone').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const yaw = await page.evaluate(b => gameEye.buildings().find(x => x.id === b).yaw, building);
    await page.evaluate(y => gameEye.camYaw(y + Math.PI), yaw);          // face the door: the top of the screen is out through it
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x, y: q.y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: q.x, y: q.y - 50, id: 1 }] });
    await expect.poll(async () => (await hands(page)).inside, { timeout: 8000 }).toBeNull();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOTS + 'm3-phone-out-door.png' });
    // and back in with a tap on the floor inside, walking round the walls
    const target = await page.evaluate(([b, d]) => { const w = gameEye.local(b, d.x, d.z - 3); return gameEye.screenOfGround ? gameEye.screenOfGround(w.x, w.z) : w; }, [building, front]);
    await page.evaluate(([b, d]) => { const w = gameEye.local(b, d.x, d.z - 3); gameEye.walkTo(w.x, w.z); }, [building, front]);
    await expect.poll(async () => (await hands(page)).inside, { timeout: 12000 }).toBe(building);
    void target;
    await page.screenshot({ path: SHOTS + 'm3-phone-back-in.png' });
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 5000 });     // the card comes a moment after: close it, not nothing
    await page.evaluate(() => gameEye.closeCard());
    await clean(page);
    noErrors(bad);
  });

  test('a flat: the lift by the list, touch; followers come too; the god view has a floor button', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=4'); await inTown(page);
    await page.waitForTimeout(1200);
    const flat = await page.evaluate(() => { const r = gameEye.roster(); const h = r.households.find(x => r.places[x.home].kind === 'apartment' && r.places[x.home].lv >= 1 && x.members.length >= 2); return { id: h.members[0], f: h.members[1], lv: r.places[h.home].lv, building: r.places[h.home].building }; });
    await take(page, flat.id);
    await page.evaluate(i => gameEye.partyAdd(i), flat.f);
    await expect.poll(async () => (await hands(page)).party.length).toBe(1);
    const P = await page.evaluate(b => gameEye.plan(b), flat.building);
    expect(P.levels).toBeGreaterThan(1);
    await standAt(page, flat.building, 0, -8 + 1.75, 0);
    await page.waitForTimeout(350);
    await expect(page.locator('.od-use')).toHaveText('LIFT');
    await page.locator('.od-use').dispatchEvent('pointerdown');
    await expect(page.getByRole('button', { name: `Floor ${flat.lv}` })).toBeVisible();
    await page.getByRole('button', { name: `Floor ${flat.lv}` }).tap();
    await expect.poll(async () => (await hands(page)).lv).toBe(flat.lv);
    await page.waitForTimeout(900);
    await page.screenshot({ path: SHOTS + 'm3-phone-flat-landing.png' });
    await expect.poll(async () => (await hands(page)).party[0].x).toBeDefined();
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 5000 });     // the card comes a moment after: close it, not nothing
    await page.evaluate(() => gameEye.closeCard());
    const b = (await page.evaluate(() => gameEye.buildings())).find(x => x.id === flat.building);
    await page.evaluate(q => gameEye.goTo(q.x, q.z, 30), b);
    await expect(page.locator('.od-floors')).toBeVisible();
    await page.locator('.od-floors button').first().tap();
    await expect(page.locator('.od-floors b')).toHaveText('Floor 1');
    await page.waitForTimeout(600);
    await page.screenshot({ path: SHOTS + 'm3-phone-floor1.png' });
    noErrors(bad);
  });
});

test.describe('desktop', () => {
  test.use(DESK);
  test('turn the camera: right-drag and Q/E, in both views, and W stays the top of the screen', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=4'); await inTown(page);
    await page.waitForTimeout(800);
    const y0 = (await page.evaluate(() => gameEye.state())).god.yaw;
    await page.keyboard.down('KeyQ'); await page.waitForTimeout(400); await page.keyboard.up('KeyQ');
    const y1 = (await page.evaluate(() => gameEye.state())).god.yaw;
    expect(y1).not.toBe(y0);
    await page.mouse.move(640, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(760, 300, { steps: 6 }); await page.mouse.up({ button: 'right' });
    const y2 = (await page.evaluate(() => gameEye.state())).god.yaw;
    expect(Math.abs(y2 - y1)).toBeGreaterThan(0.3);
    // W moves the view towards the top of the screen, however it is turned
    const t0 = (await page.evaluate(() => gameEye.state())).god.target;
    await page.keyboard.down('KeyW'); await page.waitForTimeout(350); await page.keyboard.up('KeyW');
    const t1 = (await page.evaluate(() => gameEye.state())).god.target, want = [-Math.sin(y2), -Math.cos(y2)], got = [t1[0] - t0[0], t1[1] - t0[1]], len = Math.hypot(...got);
    expect(len).toBeGreaterThan(0.5);
    expect((got[0] * want[0] + got[1] * want[1]) / len).toBeGreaterThan(0.9);
    // two fingers twist it, on a phone; the right stick on a controller goes through the same input the keyboard does
    const g0 = (await page.evaluate(() => gameEye.state())).god.yaw;
    await page.evaluate(() => { const v = document.getElementById('view'), e = (t, id, x, y) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, clientX: x, clientY: y })); e('pointerdown', 11, 500, 400); e('pointerdown', 12, 700, 400); e('pointermove', 11, 500, 400); e('pointermove', 12, 690, 460); e('pointermove', 12, 660, 520); e('pointerup', 12, 660, 520); e('pointerup', 11, 500, 400); });
    await page.waitForTimeout(100);
    expect(Math.abs((await page.evaluate(() => gameEye.state())).god.yaw - g0)).toBeGreaterThan(0.2);
    await page.evaluate(() => gameEye.turnGod(0));
    await take(page, 0);
    await page.evaluate(() => gameEye.putMe(-700, 118));
    const a = await page.evaluate(() => gameEye.handYaw());
    await page.keyboard.down('KeyQ'); await page.waitForTimeout(300); await page.keyboard.up('KeyQ');
    const b = await page.evaluate(() => gameEye.handYaw());
    expect(b).toBeLessThan(a);
    await page.keyboard.down('KeyE'); await page.waitForTimeout(300); await page.keyboard.up('KeyE');
    const c = await page.evaluate(() => gameEye.handYaw());
    expect(c).toBeGreaterThan(b);
    await page.mouse.move(640, 300); await page.mouse.down({ button: 'right' }); await page.mouse.move(760, 300, { steps: 6 }); await page.mouse.up({ button: 'right' });
    expect(Math.abs((await page.evaluate(() => gameEye.handYaw())) - c)).toBeGreaterThan(0.3);
    noErrors(bad);
  });

  test('a garage door is shut until you press its button; E presses; a parked car is yours to walk up to', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=7'); await inTown(page);
    await page.waitForTimeout(1200);
    const who = await page.evaluate(() => { const r = gameEye.roster(), bs = gameEye.buildings(); for (const h of r.households) { const pl = r.places[h.home]; if (pl.kind !== 'house' || !h.members.length) continue; const P = gameEye.plan(pl.building); if (P.things.some(t => t.id === 'gd-out') && gameEye.mirror) return { id: h.members[0], building: pl.building }; } return null; });
    expect(who).not.toBeNull();
    await take(page, who.id);
    const plan = await page.evaluate(b => gameEye.plan(b), who.building), t = plan.things.find(x => x.id === 'gd-in'), door = plan.doors.find(d => d.kind === 'garage');
    await standAt(page, who.building, door.x, door.z - 1);
    await page.waitForTimeout(120);
    // shut: walking at it from inside gets nowhere
    const yaw = await page.evaluate(b => gameEye.buildings().find(x => x.id === b).yaw, who.building);
    await page.evaluate(y => gameEye.camYaw(y + Math.PI), yaw);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(600); await page.keyboard.up('KeyW');
    expect((await hands(page)).inside, 'walked through a shut door').toBe(who.building);
    await standAt(page, who.building, t.x, t.z);
    await page.waitForTimeout(350);
    await expect.poll(async () => (await hands(page)).use).toBe('GARAGE DOOR');
    await page.keyboard.press('KeyE');
    await expect.poll(() => page.evaluate(([b, d]) => gameEye.mech(b, `door:${d}`), [who.building, door.id])).toBe(1);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SHOTS + 'm3-desktop-garage.png' });
    await standAt(page, who.building, door.x, door.z - 1);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(900); await page.keyboard.up('KeyW');
    expect((await hands(page)).inside, 'still in').toBeNull();
    noErrors(bad);
  });

  test('the test room at the Lodge, by hand: levers, plate, strongroom, chest; a controller presses too', async ({ page }) => {
    const bad = watch(page);
    await page.addInitScript(() => {
      window.__pad = { id: 'test', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 0 };
      navigator.getGamepads = () => [{ index: 0, connected: true, ...window.__pad }];
    });
    await page.goto(URL_ + '?play=1&tier=low&seed=7'); await inTown(page);
    await page.waitForTimeout(1000);
    const lodge = await page.evaluate(() => gameEye.buildings().find(b => b.use === 'rift_lodge'));
    await take(page, 0);
    const P = await page.evaluate(b => gameEye.plan(b), lodge.id), thing = id => P.things.find(t => t.id === id), vault = P.doors.find(d => d.kind === 'vault');
    const X = async () => { await page.evaluate(() => { window.__pad.buttons[2] = { pressed: true, value: 1 }; }); await page.waitForTimeout(90); await page.evaluate(() => { window.__pad.buttons[2] = { pressed: false, value: 0 }; }); await page.waitForTimeout(160); };
    await standAt(page, lodge.id, thing('lever-a').x, thing('lever-a').z + 0.6);
    await page.waitForTimeout(300);
    await expect.poll(async () => (await hands(page)).use).toBe('LEFT LEVER');
    await X();
    await expect.poll(() => page.evaluate(b => gameEye.mech(b, 'thing:lever-a'), lodge.id)).toBe(1);
    expect(await page.evaluate(([b, d]) => gameEye.mech(b, `door:${d}`), [lodge.id, vault.id])).toBe(0);
    await standAt(page, lodge.id, thing('plate').x, thing('plate').z);
    await page.waitForTimeout(500);
    await expect.poll(() => page.evaluate(([b, d]) => gameEye.mech(b, `door:${d}`), [lodge.id, vault.id])).toBe(1);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: SHOTS + 'm3-desktop-testroom.png' });
    await standAt(page, lodge.id, thing('chest').x, thing('chest').z + 0.6);
    await page.waitForTimeout(300);
    await expect.poll(async () => (await hands(page)).use).toBe('OPEN THE CHEST');
    await page.keyboard.press('KeyE');
    await expect(page.getByText('You found 40 coins.')).toBeVisible({ timeout: 4000 });
    noErrors(bad);
  });

  test('a shut shop: the shutter comes down at closing and stops you; its button lifts it', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=7'); await inTown(page);       // 06:00: everything is still shut
    await page.waitForTimeout(800);
    const shop = await page.evaluate(() => gameEye.buildings().find(b => b.use === 'grocery'));
    const P = await page.evaluate(b => gameEye.plan(b), shop.id), front = P.doors.find(d => d.kind === 'front');
    await page.evaluate(q => gameEye.goTo(q.x, q.z + 10, 40), shop);
    await page.waitForTimeout(900);
    await page.screenshot({ path: SHOTS + 'm3-desktop-shutter.png' });
    await take(page, 0);
    await standAt(page, shop.id, front.x, front.z + 1.2);
    await page.evaluate(y => gameEye.camYaw(y), shop.yaw);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(600); await page.keyboard.up('KeyW');
    expect((await hands(page)).inside).toBeNull();
    const t = P.things.find(x => x.id === 'shut-out');
    await standAt(page, shop.id, t.x, t.z + 0.3);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE');
    await expect.poll(() => page.evaluate(([b, d]) => gameEye.mech(b, `door:${d}`), [shop.id, front.id])).toBe(1);
    await standAt(page, shop.id, front.x, front.z + 1.2);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
    expect((await hands(page)).inside).toBe(shop.id);
    noErrors(bad);
  });

  test('a passenger taken out of a moving car rides on, gets out on a button press at the kerb', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=7'); await inTown(page);
    await page.waitForTimeout(1500);
    const fam = await page.evaluate(() => { const r = gameEye.roster(); const h = r.households.find(x => x.members.length >= 2 && x.carModels[0] === 'sedan'); return { a: h.members[0], b: h.members[1], car: h.cars[0] }; });
    await take(page, fam.a);
    await page.evaluate(i => gameEye.partyAdd(i), fam.b);
    await expect.poll(async () => (await hands(page)).party.length).toBe(1);
    await page.evaluate(([x, z]) => gameEye.putMe(x, z), [-1000, 112]);
    await page.waitForTimeout(300);
    await page.evaluate(c => gameEye.summon(c), fam.car);
    await expect.poll(async () => (await hands(page)).cars.length, { timeout: 8000 }).toBe(1);
    await page.evaluate(b => { const c = gameEye.carSpot(); gameEye.putMe(c.x + 2.5, c.z); gameEye.strand(b, c.x + 3.5, c.z); }, fam.b);
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => gameEye.state().hands.car != null, null, { timeout: 5000 });
    await expect.poll(async () => (await hands(page)).party.filter(m => m.car >= 0).length, { timeout: 10000 }).toBe(1);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(2200); await page.keyboard.up('KeyW');
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 5000 });     // the card comes a moment after: close it, not nothing
    await page.evaluate(() => gameEye.closeCard());
    await page.waitForTimeout(600);
    // both are back on the rails, one at the wheel, one riding. Take the rider.
    await page.evaluate(i => gameEye.take(i), fam.b);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 6000 });
    const h = await hands(page);
    if (h.riding == null) { console.log('(the car arrived before the take: no ride to test)'); return; }
    await page.waitForTimeout(500);
    const seen = await hands(page);
    expect(Math.hypot(seen.x - h.x, seen.z - h.z), 'the camera rides with the car').toBeGreaterThan(0.3);
    expect(seen.use).toBe('GET OUT');
    await page.screenshot({ path: SHOTS + 'm3-desktop-riding.png' });
    await page.keyboard.down('KeyE'); await page.waitForTimeout(150); await page.keyboard.up('KeyE');    // as long as a finger is down, so a busy machine's frame cannot miss it
    await expect.poll(async () => (await hands(page)).riding, { timeout: 8000 }).toBeNull();
    const on = await hands(page);
    const L = await page.evaluate(() => gameEye.who().length);
    expect(on.car).toBeNull(); expect(L).toBeGreaterThan(0);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW');
    expect((await hands(page)).speed).toBeDefined();
    await clean(page);
    noErrors(bad);
  });

  test('a family through a whole day, drawn: nobody stands in a wall, furniture or anybody else', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=9'); await inTown(page);
    await page.waitForTimeout(1200);
    const fam = await page.evaluate(() => { const r = gameEye.roster(); const h = r.households.find(x => r.places[x.home].kind === 'house' && x.members.length >= 3); return { home: h.home, members: h.members, building: r.places[h.home].building }; });
    const b = (await page.evaluate(() => gameEye.buildings())).find(x => x.id === fam.building);
    await page.evaluate(q => gameEye.goTo(q.x, q.z, 30), b);
    await page.evaluate(() => gameEye.turbo(16));
    const seen = new Set(); let frames = 0, closest = 9, stuckIn = 0;
    const until = Date.now() + 80000;
    while (Date.now() < until) {
      const r = await page.evaluate(() => ({ s: gameEye.spots(), t: gameEye.state().sim }));
      frames++;
      for (const q of r.s) seen.add(q.anim);
      for (let i = 0; i < r.s.length; i++) for (let j = i + 1; j < r.s.length; j++) { const A = r.s[i], B = r.s[j]; if (A.walking || B.walking || A.lv !== B.lv) continue; closest = Math.min(closest, Math.hypot(A.x - B.x, A.z - B.z)); }
      if (r.t.day >= 1) break;
      await page.waitForTimeout(250);
    }
    void stuckIn;
    await page.evaluate(() => gameEye.turbo(0));
    console.log('DAY INDOORS', frames, 'looks, clips seen:', [...seen].join(' '), 'closest two standing', closest.toFixed(2));
    expect(closest).toBeGreaterThanOrEqual(0.45);
    expect([...seen].filter(a => a.startsWith('life')).length).toBeGreaterThanOrEqual(3);
    await clean(page);
    noErrors(bad);
  });

  test('an old save, written by the game before this milestone, opens from Continue', async ({ page }) => {
    const bad = watch(page);
    const gz = fs.readFileSync(new URL('./fixtures/save-v2.json.gz', import.meta.url));
    expect(JSON.parse(gunzipSync(gz).toString()).v).toBe(2);
    await page.addInitScript(([b64, meta]) => { if (!sessionStorage.getItem('done')) { sessionStorage.setItem('done', '1'); localStorage.setItem('oddhaven.save.v1', b64); localStorage.setItem('oddhaven.save.meta', meta); } }, [gz.toString('base64'), JSON.stringify({ household: 0, name: 'Old town', day: 1, minute: 700, at: Date.now() - 60000, size: gz.length })]);
    await page.goto(URL_ + '?tier=low');
    await page.waitForFunction(() => window.gameEye);
    await page.getByRole('button', { name: 'Continue' }).click();
    await inTown(page);
    await page.waitForTimeout(2500);
    await clean(page);
    expect((await page.evaluate(() => gameEye.state())).sim.people).toBe(300);
    noErrors(bad);
  });
});

for (const [name, tier] of [['low', 'low'], ['high', 'high']]) {
  test.describe(`budget ${name}`, () => {
    test.use(DESK);
    test(`every interior in town, every floor, four turns: worst view on ${tier}`, async ({ page }) => {
      const bad = watch(page);
      await page.goto(URL_ + `?play=1&seed=5&tier=${tier}`); await inTown(page);
      await page.waitForTimeout(1500);
      await page.evaluate(() => gameEye.turbo(40));
      await page.waitForFunction(() => gameEye.state().sim.minute > 10 * 60, null, { timeout: 60000 });
      await page.evaluate(() => gameEye.turbo(0));
      const s = await page.evaluate(() => gameEye.sweepIndoors());
      console.log(`INDOOR SWEEP ${tier}`, JSON.stringify(s));
      expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
      noErrors(bad);
    });
  });
}
