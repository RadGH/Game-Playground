// M7 in the browser: the Town Board arrives with the HQ; houses, a farm, a well and a lamp go down through the same
// commands the ledger sends; settlers walk in from the edge of the map (drawn on the scope as people, interpolated
// like the porters); the board's needle, counters and lamps read the sim's numbers; the SETTLERS switch closes the
// road. Desktop and phone (touch), zero console errors, screenshots of the town by day and by night.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, eye } from './m2-helpers.js';

const shot = (name) => new URL(`../shots/m7/${name}.png`, import.meta.url).pathname;
const econ = (page) => page.evaluate(() => window.gameEye.act('econ'));
const centre = (page, x, y) => page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [x, y]);
const step = async (page, n) => { await page.evaluate((n) => window.gameEye.act('step', n), n); await page.waitForTimeout(400); };
const cmd = (page, c) => page.evaluate((c) => window.gameEye.act('cmd', c), c);
const townHud = async (page) => (await econ(page)).hud?.town;

/** Place `type` at the first spot round (cx, cy) the sim accepts (the same `build` command the ledger sends). */
async function placeNear(page, type, cx, cy, rMin, rMax) {
  const count = async () => (await econ(page)).buildings.filter((b) => b.type === type).length;
  const n0 = await count();
  for (let r = rMin; r <= rMax; r += 6) {
    const k = Math.max(6, Math.round(r / 3));
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      await page.evaluate(([t, x, y]) => window.gameEye.act('build', t, x, y), [type, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]);
    }
    await page.evaluate(() => window.gameEye.act('step', 1));
    await page.waitForTimeout(250);
    if (await count() > n0) return (await econ(page)).buildings.filter((b) => b.type === type).pop();
  }
  return null;
}

async function raiseTown(page) {
  const E = await econ(page);
  const hq = E.buildings.find((b) => b.type === 'hq');
  for (const [res, n] of [['timber', 600], ['stone', 200]]) await cmd(page, { t: 'dev.give', res, n });
  await step(page, 2);
  const cx = hq.fp.cx, cy = hq.fp.cy;
  const placed = {};
  placed.house1 = await placeNear(page, 'house', cx, cy + 40, 0, 30);
  placed.house2 = await placeNear(page, 'house', cx + 14, cy + 40, 0, 30);
  placed.house3 = await placeNear(page, 'house', cx - 14, cy + 40, 0, 30);
  placed.well = await placeNear(page, 'well', cx + 30, cy + 30, 0, 30);
  placed.farm = await placeNear(page, 'farm', cx + 60, cy + 10, 0, 50);
  placed.lamp = await placeNear(page, 'lamp_post', cx, cy + 52, 0, 20);
  return { hq, placed };
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('Town Board arrives; houses, farm, well; settlers walk in; needle and counters read the sim; SETTLERS switch', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    const s0 = await eye(page);
    expect(s0.machines, 'the Town Board crate arrived with the HQ').toContain('town');
    expect(s0.econ.town.pop).toBe(20);
    const { hq, placed } = await raiseTown(page);
    for (const k of ['house1', 'house2', 'well', 'farm']) expect(placed[k], `${k} was placed`).toBeTruthy();
    let t = await townHud(page);
    for (let i = 0; i < 20 && t.beds <= 20; i++) { await step(page, 400); t = await townHud(page); } // builders raise it all
    expect(t.beds).toBeGreaterThan(20);
    // settlers set out from the map edge and walk in: drawn on the scope as people (mover kind 3)
    let seenWalking = false, drawnSettlers = 0;
    for (let i = 0; i < 24 && !drawnSettlers; i++) {
      await step(page, 300);
      t = await townHud(page);
      if (t.walking > 0) {
        seenWalking = true;
        await page.waitForTimeout(300);
        drawnSettlers = (await page.evaluate(() => window.gameEye.act('movers'))).filter((m) => m[2] === 3).length;
      }
    }
    expect(seenWalking, 'a group of settlers was on the road').toBe(true);
    expect(drawnSettlers, 'the scope draws the walking settlers').toBeGreaterThan(0);
    // photograph a group once it walks into the scope's sight (within the HQ sensor circle)
    for (let i = 0; i < 120; i++) {
      const g = (await page.evaluate(() => window.gameEye.act('movers'))).find((m) => m[2] === 3 && Math.hypot(m[0] - hq.fp.cx, m[1] - hq.fp.cy) < 150);
      if (g) { await page.evaluate(() => window.gameEye.act('hour', 10)); await page.evaluate(() => window.gameEye.act('step', 20)); await page.click('[data-knob=range] .knob-detent[data-detent="4"]'); await page.waitForTimeout(400); const g2 = (await page.evaluate(() => window.gameEye.act('movers'))).find((m) => m[2] === 3) || g; await centre(page, g2[0], g2[1]); await page.waitForTimeout(900); await page.screenshot({ path: shot('desktop-settlers-walking') }); break; }
      await step(page, 30);
    }
    for (let i = 0; i < 30 && (await townHud(page)).pop <= 20; i++) await step(page, 400);
    t = await townHud(page);
    expect(t.pop, 'settlers moved in').toBeGreaterThan(20);
    expect(t.pop).toBeLessThanOrEqual(t.beds);
    // the board
    await page.click('.bay-slot[data-slot=town]');
    await page.waitForSelector('.drawer .machine-town');
    await step(page, 40);
    t = await townHud(page);
    const pop = await page.textContent('.machine-town [data-nx=pop]');
    expect(pop).toBe(`${t.pop}/${t.beds}`);
    expect(await page.textContent('.machine-town [data-nx=jobs]')).toBe(`${t.workers}/${t.jobs}`);
    const fac = await page.textContent('.machine-town .tw-factor');
    expect(Math.abs(parseFloat(fac.slice(1)) - t.factor)).toBeLessThan(0.011);
    // drawn == measured: the needle's angle is the factor on the engraved scale
    const ang = await page.evaluate(() => { const m = getComputedStyle(document.querySelector('.machine-town .tw-needle')).transform; const [a, b] = m.slice(7).split(',').map(Number); return Math.atan2(b, a) * 180 / Math.PI; });
    expect(Math.abs(ang - (-80 + 160 * (t.factor - t.low) / (t.high - t.low)))).toBeLessThan(2.5);
    // lamps: a lit lamp is a share of people > 0
    for (const k of ['food', 'water', 'commons', 'light', 'safety']) {
      const lit = await page.evaluate((k) => document.querySelector(`.machine-town [data-lamp=${k}]`).classList.contains('lit'), k);
      expect(lit, `${k} lamp`).toBe(t.lamps[k] > 0);
    }
    await page.waitForTimeout(1000);
    await page.screenshot({ path: shot('desktop-town-board') });
    // SETTLERS switch closes the road
    await page.click('.machine-town .tw-settlers');
    await step(page, 40);
    t = await townHud(page);
    expect(t.open).toBe(false);
    expect(t.why).toMatch(/closed/);
    await page.click('.machine-town .tw-settlers');
    await step(page, 40);
    expect((await townHud(page)).open).toBe(true);
    await page.click('.drawer-close');
    // the town on the scope by day and at night
    await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
    await centre(page, hq.fp.cx + 20, hq.fp.cy + 34);
    await page.waitForTimeout(900);
    await page.screenshot({ path: shot('desktop-town-day') });
    await page.evaluate(() => window.gameEye.act('hour', 22));
    await step(page, 30);
    await page.waitForTimeout(900);
    await page.screenshot({ path: shot('desktop-town-night') });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('desktop showcase', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('a living town: rows of houses, farms in crop, a Commons, lamps, chimney smoke, settlers on the road; day, dusk and night', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    const { hq } = await raiseTown(page);
    for (const [res, n] of [['timber', 900], ['stone', 400], ['copper_ore', 200], ['coal', 120]]) await cmd(page, { t: 'dev.give', res, n });
    const cx = hq.fp.cx, cy = hq.fp.cy;
    for (let i = 0; i < 9; i++) await placeNear(page, 'house', cx - 30 + (i % 5) * 13, cy + 52 + Math.floor(i / 5) * 12, 0, 16);
    await placeNear(page, 'farm', cx - 70, cy + 20, 0, 40);
    await placeNear(page, 'lamp_post', cx - 10, cy + 62, 0, 12);
    await placeNear(page, 'lamp_post', cx + 22, cy + 62, 0, 12);
    // run until the Town charter arrives (food made), then raise the Commons in the middle of the houses
    for (let i = 0; i < 40; i++) { await step(page, 600); const E = await econ(page); if (E.hud.unlocked.includes('commons')) break; }
    const c = await placeNear(page, 'commons', cx + 4, cy + 88, 0, 40);
    expect(c, 'the Commons went down once the Town charter arrived').toBeTruthy();
    await placeNear(page, 'farm', cx + 70, cy + 40, 0, 40);
    await placeNear(page, 'well', cx - 40, cy + 70, 0, 20);
    await placeNear(page, 'lamp_post', cx - 36, cy + 84, 0, 12);
    for (let i = 0; i < 10; i++) await step(page, 500);
    const t = await townHud(page);
    expect(t.pop).toBeGreaterThan(30);
    await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
    await centre(page, cx, cy + 62);
    await page.evaluate(() => window.gameEye.act('hour', 11));
    await step(page, 60);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: shot('desktop-living-town-day') });
    await page.evaluate(() => window.gameEye.act('hour', 18.6));
    await step(page, 40);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: shot('desktop-living-town-dusk') });
    await page.evaluate(() => window.gameEye.act('hour', 23));
    await step(page, 40);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: shot('desktop-living-town-night') });
    await page.click('.bay-slot[data-slot=town]');
    await page.waitForSelector('.drawer .machine-town');
    await page.waitForTimeout(900);
    await page.screenshot({ path: shot('desktop-living-town-board') });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('Town Board on the phone: fits its drawer, nothing scrolls, the switch is a real tap target', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    await raiseTown(page);
    await step(page, 1500);
    await page.tap('.handle[data-page=more]');
    await page.tap('.bay-slot[data-slot=town]');
    await page.waitForSelector('.drawer .machine-town');
    await step(page, 40);
    await page.waitForTimeout(900);
    const box = await page.evaluate(() => {
      const b = document.querySelector('.drawer .drawer-body'), m = document.querySelector('.drawer .machine-town');
      const sw = document.querySelector('.machine-town .tw-settlers').getBoundingClientRect();
      const r = m.getBoundingClientRect(), d = b.getBoundingClientRect();
      const out = [...m.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.right > d.right + 1 || q.bottom > d.bottom + 1 || q.left < d.left - 1); }).map((e) => e.className?.baseVal ?? e.className);
      return { scroll: b.scrollHeight - b.clientHeight, sw: [sw.width, sw.height], fits: r.bottom <= d.bottom + 1, out, docW: document.documentElement.scrollWidth };
    });
    expect(box.scroll, 'the drawer does not scroll').toBeLessThanOrEqual(1);
    expect(box.sw[0]).toBeGreaterThanOrEqual(44);
    expect(box.sw[1]).toBeGreaterThanOrEqual(44);
    expect(box.out, 'nothing spills out of the drawer').toEqual([]);
    expect(box.docW).toBeLessThanOrEqual(402);
    const t = await townHud(page);
    expect(await page.textContent('.machine-town [data-nx=pop]')).toBe(`${t.pop}/${t.beds}`);
    await page.screenshot({ path: shot('phone-town-board') });
    await page.tap('.machine-town .tw-settlers');
    await step(page, 40);
    expect((await townHud(page)).open).toBe(false);
    await page.tap('.drawer-close');
    await page.waitForTimeout(500);
    const E = await econ(page);
    const h = E.buildings.find((b) => b.type === 'house');
    if (h) await centre(page, h.fp.cx, h.fp.cy);
    await page.waitForTimeout(800);
    await page.screenshot({ path: shot('phone-town-scope') });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
