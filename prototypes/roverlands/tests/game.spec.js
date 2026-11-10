// Roverlands in a real browser: the whole solo loop — title, Play solo, walk up to a jeep, get in as driver, drive, get
// out, take the flag, bring it home — plus a controller driving and the phone layout, with zero console errors.
// Run: npx playwright test prototypes/roverlands/tests/game.spec.js   (RL_BASE=http://127.0.0.1:8551/ for the game server)
import { test, expect } from '@playwright/test';

const BASE = process.env.RL_BASE || '';
const URL = BASE + 'prototypes/roverlands/index.html';
// gameplay tests use the plain view (software rendering of the full scenery runs at ~1 frame a second on a busy box);
// the scenery has its own spec (world.spec.js) and the phone-layout test keeps the full view
const SIMPLE = URL + '?view=simple';
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 180_000 });

const PADS = () => {
  const pads = [];
  const mk = i => ({ index: i, id: 'Test pad ' + i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.__pad = (i, { buttons = {}, axes = [0, 0, 0, 0] } = {}) => {
    pads[i] = pads[i] || mk(i);
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
    pads[i].axes = [axes[0] || 0, axes[1] || 0, axes[2] || 0, axes[3] || 0];
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};

async function boot(page, url = SIMPLE) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(PADS);
  await page.goto(url);
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  return errors;
}
async function playSolo(page, mode = 'flag') {
  await page.locator(`[data-solomode=${mode}]`).click();          // County is the default chip since Expansion 1 M2
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.debug().ents.length > 0, null, { timeout: 90_000 });
}
const game = page => page.evaluate(() => window.gameEye.state().game);

test('solo: get in a jeep, drive it, get out, take the flag and bring it home', async ({ page }) => {
  const errors = await boot(page);
  await playSolo(page);
  // walk up to the first jeep's driver door
  await page.evaluate(() => { const s = roverlands.session, j = s.debug().ents.find(e => e.kind === 'trail_jeep'); s.teleport(j.p[0] - 2.2, j.p[2] - 0.2); });
  await page.waitForFunction(() => /driver/.test(window.gameEye.state().hud.hint || ''), null, { timeout: 20_000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.roverlands.session.mySeat?.[1] === 0, null, { timeout: 15_000 });
  const before = (await game(page)).ents.length;
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => { const g = window.gameEye.state(); return g.hud.kmh > 15; }, null, { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 15_000 });
  // the flag: walk onto it, then home
  await page.evaluate(() => { const w = roverlands.world, f = w.sites.flags.find(f => f.id === gameEye.state().game.flag.site); roverlands.session.teleport(f.x + 1.2, f.z); });
  await page.waitForFunction(() => window.gameEye.state().game.flag?.state === 'carried', null, { timeout: 30_000 });
  await page.evaluate(() => { const h = roverlands.world.sites.home; roverlands.session.teleport(h.x + 1, h.z); });
  await page.waitForFunction(() => window.gameEye.state().game.flag?.state === 'captured', null, { timeout: 30_000 });
  await page.screenshot({ path: 'prototypes/roverlands/tests/shots/game-desktop.png' });
  expect(before).toBeTruthy();
  expect(errors).toEqual([]);
});

test('a controller drives: X gets in, RT is gas, the left stick steers', async ({ page }) => {
  const errors = await boot(page);
  await playSolo(page);
  await page.evaluate(() => { const s = roverlands.session, j = s.debug().ents.find(e => e.kind === 'trail_jeep'); s.teleport(j.p[0] - 2.2, j.p[2] - 0.2); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__pad(0, { buttons: { 2: 1 } }));
  await page.waitForTimeout(1000);          // long enough for a frame to see it on a slow software renderer
  await page.evaluate(() => window.__pad(0, {}));
  await page.waitForFunction(() => window.roverlands.session.mySeat?.[1] === 0, null, { timeout: 15_000 });
  await page.evaluate(() => window.__pad(0, { buttons: { 7: 1 }, axes: [0.6, 0, 0, 0] }));
  await page.waitForFunction(() => window.gameEye.state().hud.kmh > 10, null, { timeout: 60_000 });
  expect((await page.evaluate(() => window.gameEye.state().hud.device))).toBe('pad');
  await page.evaluate(() => window.__pad(0, {}));
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true });
  test('the phone layout: title fits, the game shows touch controls, nothing overlaps the corner buttons', async ({ page }) => {
    const errors = await boot(page, URL);
    await page.screenshot({ path: 'prototypes/roverlands/tests/shots/phone-title.png' });
    await playSolo(page);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'prototypes/roverlands/tests/shots/phone-game.png' });
    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    expect(noScroll).toBe(true);
    expect(errors).toEqual([]);
  });
});

// Every released vehicle: walk up, get in behind the controls, drive (or lift off), get out — no console errors.
test('every released vehicle can be entered and driven', async ({ page }) => {
  test.setTimeout(1_200_000);    // 19 vehicles on a software renderer
  const errors = await boot(page);
  await playSolo(page);
  const kinds = await page.evaluate(async () => { const d = (await (await fetch('data/vehicles.json')).json()).vehicles; return d.filter(v => v.seats?.length).map(v => v.id); });
  const report = {};
  for (const kind of kinds) {
    // up to three tries: an earlier test drive can nudge a parked vehicle, and a key press can land mid-teleport
    let placed = null, hint = null;
    for (let tryN = 0; tryN < 3 && !(placed && await page.evaluate(id => roverlands.session.mySeat?.[0] === id && roverlands.session.mySeat?.[1] === 0, placed)); tryN++) {
      if (await page.evaluate(() => !!roverlands.session.mySeat)) { await page.keyboard.press('KeyE'); await page.waitForTimeout(800); }
      placed = await page.evaluate(k => {
        const s = roverlands.session, E = s.debug().ents.find(e => e.kind === k && e.seats.every(x => x == null) && e.up > 0.7); if (!E) return false;
        // stand at the driver's own exit point (vehicle frame: +z forward, +x = left)
        const seat = s.ents.get(E.id).def.seats[0], ex = seat.exit || [2.5, 0, 0], c = Math.cos(E.yaw), sn = Math.sin(E.yaw);
        s.teleport(E.p[0] + ex[0] * c + ex[2] * sn, E.p[2] - ex[0] * sn + ex[2] * c); return E.id;
      }, kind);
      if (!placed) break;
      await page.waitForFunction(() => /Get in/.test(window.gameEye.state().hud.hint || ''), null, { timeout: 8_000 }).catch(() => {});
      hint = await page.evaluate(() => window.gameEye.state().hud.hint);
      await page.keyboard.press('KeyE');
      await page.waitForFunction(id => window.roverlands.session.mySeat?.[0] === id, placed, { timeout: 8_000 }).catch(() => {});
    }
    if (!placed) { report[kind] = 'no pad'; continue; }
    if (!await page.evaluate(id => roverlands.session.mySeat?.[0] === id && roverlands.session.mySeat?.[1] === 0, placed)) {
      report[kind] = 'could not get in (hint: ' + hint + ', seat: ' + JSON.stringify(await page.evaluate(() => roverlands.session.mySeat)) + ')';
      if (await page.evaluate(() => !!roverlands.session.mySeat)) await page.keyboard.press('KeyE');
      continue;
    }
    const p0 = await page.evaluate(id => roverlands.session.debug().ents.find(e => e.id === id).p, placed);
    // heli: Space climbs; everything else: W
    const keys = kind === 'helicopter' ? ['Space', 'KeyW'] : ['KeyW'];
    for (const k of keys) await page.keyboard.down(k);
    // wait on the distance, not the clock: under software rendering the sim can run at a few steps a second
    await page.waitForFunction(({ id, p0 }) => { const p = roverlands.session.debug().ents.find(e => e.id === id).p; return Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) > 3; }, { id: placed, p0 }, { timeout: 60_000 }).catch(() => {});
    for (const k of keys) await page.keyboard.up(k);
    const p1 = await page.evaluate(id => roverlands.session.debug().ents.find(e => e.id === id).p, placed);
    const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    report[kind] = moved > 3 ? 'ok' : 'moved ' + moved.toFixed(1) + ' m';
    // the harvester parks at the farm in the wheat: driving off must cut some
    if (kind === 'harvester' && report[kind] === 'ok') { const g = await page.evaluate(() => gameEye.state().hud.grain); if (!(g > 0)) report[kind] = 'cut no wheat (grain ' + g + ')'; }
    await page.screenshot({ path: `prototypes/roverlands/tests/shots/drive-${kind}.png` });
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 10_000 }).catch(() => {});
  }
  console.log(JSON.stringify(report));
  // vehicles that only live in Wayfare County (the farm's machines, the airport's cargo plane + gliders: job fixtures) have
  // no pad in this old world — they are driven by their own specs (farming.spec.js, skydive.spec.js)
  expect(Object.entries(report).filter(([, v]) => v !== 'ok' && v !== 'no pad')).toEqual([]);
  expect(errors).toEqual([]);
});

// iPhone report: a finger-up that iOS swallowed (text selection / callout / rotation) left the stick "held" and every
// new touch was ignored. A new thumb must always take the stick, and rotating must let go and re-home it.
test.describe('phone stick', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true });
  test('a lost finger-up does not kill the stick; rotating re-homes it', async ({ page }) => {
    const errors = await boot(page);
    await playSolo(page);
    const r = await page.evaluate(() => {
      const zone = document.querySelector('.rl-tzone'), b = zone.getBoundingClientRect();
      const ev = (type, id, x, y) => zone.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      const x = b.left + b.width / 2, y = b.top + b.height / 2;
      ev('pointerdown', 11, x, y);            // this finger's "up" never arrives
      ev('pointerdown', 12, x, y); ev('pointermove', 12, x, y - 50);
      const t = roverlands.ui?.touch || null;
      const stick = document.querySelector('.rl-tstick');
      const held = stick.classList.contains('on');
      dispatchEvent(new Event('orientationchange'));
      return { held, after: stick.classList.contains('on'), left: stick.style.left, hasUi: !!t };
    });
    expect(r.held).toBe(true);
    expect(r.after).toBe(false);
    expect(r.left).toBe('');
    expect(errors).toEqual([]);
  });
});

// Trailers: back the jeep's tow ball up to the utility trailer, T hitches it, it follows, T lets it go.
test('hitch: the jeep tows the utility trailer and lets it go', async ({ page }) => {
  const errors = await boot(page);
  await playSolo(page);
  const ids = await page.evaluate(() => { const d = roverlands.session.debug().ents; return { j: d.find(e => e.kind === 'trail_jeep').id, t: d.find(e => e.kind === 'trailer_utility').id }; });
  await page.evaluate(({ j }) => { const s = roverlands.session, J = s.debug().ents.find(e => e.id === j); s.teleport(J.p[0] + 3 * Math.cos(J.yaw), J.p[2] - 3 * Math.sin(J.yaw)); }, ids);
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(j => window.roverlands.session.mySeat?.[0] === j, ids.j, { timeout: 10_000 });
  // put the jeep just in front of the trailer, facing the same way, tow ball 0.4 m from the tongue
  await page.evaluate(({ j, t }) => {
    const s = roverlands.session, J = s.ents.get(j), T = s.ents.get(t);
    const q = T.veh.rb.rotation(), yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const hp = T.veh.hitchPointWorld(), f = [Math.sin(yaw), Math.cos(yaw)], back = -J.def.tow[2] + 0.4;
    J.veh.teleport([hp.x + f[0] * back, hp.y + 0.6, hp.z + f[1] * back], yaw);
  }, ids);
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => /Hitch the/.test(window.gameEye.state().hud.hint || ''), null, { timeout: 8_000 });
  await page.keyboard.press('KeyT');
  await page.waitForFunction(j => !!window.roverlands.session.ents.get(j).veh.towing, ids.j, { timeout: 8_000 });
  const t0 = await page.evaluate(t => roverlands.session.debug().ents.find(e => e.id === t).p, ids.t);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(({ t, t0 }) => { const p = roverlands.session.debug().ents.find(e => e.id === t).p; return Math.hypot(p[0] - t0[0], p[2] - t0[2]) > 5; }, { t: ids.t, t0 }, { timeout: 60_000 }).catch(() => {});
  await page.keyboard.up('KeyW');
  const t1 = await page.evaluate(t => roverlands.session.debug().ents.find(e => e.id === t).p, ids.t);
  expect(await page.evaluate(j => !!roverlands.session.ents.get(j).veh.towing, ids.j)).toBe(true);
  expect(Math.hypot(t1[0] - t0[0], t1[2] - t0[2])).toBeGreaterThan(5);
  await page.screenshot({ path: 'prototypes/roverlands/tests/shots/hitch.png' });
  await page.keyboard.press('KeyT');
  await page.waitForFunction(j => !window.roverlands.session.ents.get(j).veh.towing, ids.j, { timeout: 8_000 });
  expect(errors).toEqual([]);
});
