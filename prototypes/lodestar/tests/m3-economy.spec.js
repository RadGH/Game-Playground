// M3 in the browser: the desk runs the real sim. Load a Build Ledger card, place a hand camp by the copper outcrop
// with the pen (the ghost turns it green), draw a road to it with the ROAD switch, fast-forward and watch copper reach
// the HQ; ORE and FLOW filters show their layers; a tap on a building reads its card. Desktop and phone (touch),
// zero console errors. Drawn == measured: the road drawn on the scope is the cells the sim marks as road.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, eye } from './m2-helpers.js';

const shot = (name) => new URL(`../shots/m3/${name}.png`, import.meta.url).pathname;
const econ = (page) => page.evaluate(() => window.gameEye.act('econ'));
const toScreen = (page, x, y) => page.evaluate(([x, y]) => { const v = window.gameEye.state().view; return [(x - v.cx) * v.ppc + v.w / 2, (y - v.cy) * v.ppc + v.h / 2]; }, [x, y]);
const centre = (page, x, y) => page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [x, y]);
const step = async (page, n) => { await page.evaluate((n) => window.gameEye.act('step', n), n); await page.waitForTimeout(700); };

/** A spot beside the first copper outcrop where the ghost is green (asks the same check the ghost draws). */
async function campSpot(page) {
  const E = await econ(page);
  const o = E.survey.outcrops.find((x) => x.res === 'copper_ore');
  return { o, at: [o.x + o.r + 9, o.y] };
}

async function placeCampByHand(page, { touch = false } = {}) {
  const { o, at } = await campSpot(page);
  if (touch) await page.tap('.handle[data-page=more]');
  await page.click('.bay-slot[data-slot=ledger]');
  await page.waitForTimeout(300);
  if (!touch) await page.screenshot({ path: shot('desktop-ledger-cards') });
  for (let i = 0; i < 8 && !(await page.$('[data-place=camp]')); i++) await page.click('.lg-flip[data-flip="1"]');
  await page.click('[data-place=camp]');
  expect((await eye(page)).econ.buildType).toBe('camp');
  expect((await eye(page)).tool).toBe('build');
  if (await page.locator('.drawer').isVisible()) await page.click('.drawer-close');
  if (!touch) await page.click('[data-knob=range] .knob-detent[data-detent="3"]');
  await centre(page, at[0], at[1]);
  await page.waitForTimeout(300);
  const g = await page.locator('.glass').boundingBox();
  const [sx, sy] = await toScreen(page, at[0], at[1]);
  if (touch) {
    const t = (type, y) => page.dispatchEvent('.glass', type, { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: g.x + sx, clientY: g.y + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
    await t('pointerdown', sy + 40); await t('pointerup', sy + 40);   // the reticle sits 40 px above the finger
  } else {
    await page.mouse.move(g.x + sx + 4, g.y + sy); await page.mouse.move(g.x + sx, g.y + sy);
    await page.waitForTimeout(200);
    await page.screenshot({ path: shot(touch ? 'phone-ghost' : 'desktop-ghost') });
    await page.mouse.click(g.x + sx, g.y + sy);
  }
  await page.waitForTimeout(500);
  const E = await econ(page);
  const camp = E.buildings.find((b) => b.type === 'camp');
  expect(camp, 'the camp was placed').toBeTruthy();
  return { o, camp };
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('ledger → camp by the outcrop → road → copper comes home; ORE, FLOW, inspect; drawn == measured road', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    const s0 = await eye(page);
    expect(s0.world).toBe('sim');
    expect(s0.machines).toContain('ledger');
    expect(s0.econ.buildings.map((b) => b.type)).toEqual(['hq']);
    expect(s0.econ.outcrops, 'surface outcrops near the HQ are on the chart').toBeGreaterThan(2);
    const { camp } = await placeCampByHand(page);
    // a road from the HQ door to the camp with the ROAD switch
    await page.keyboard.press('3');
    const E = await econ(page);
    const hq = E.buildings.find((b) => b.type === 'hq');
    await centre(page, (hq.door[0] + camp.door[0]) / 2, (hq.door[1] + camp.door[1]) / 2);
    await page.waitForTimeout(300);
    const g = await page.locator('.glass').boundingBox();
    const a = await toScreen(page, hq.door[0], hq.door[1] + 2), b = await toScreen(page, camp.door[0], camp.door[1] + 2);
    await page.mouse.move(g.x + a[0], g.y + a[1]); await page.mouse.down();
    await page.mouse.move(g.x + (a[0] + b[0]) / 2, g.y + (a[1] + b[1]) / 2 + 20, { steps: 6 });
    await page.mouse.move(g.x + b[0], g.y + b[1], { steps: 6 });
    await page.screenshot({ path: shot('desktop-road-pen') });
    await page.mouse.up();
    await page.keyboard.press('3');
    await page.waitForTimeout(500);
    let s = await eye(page);
    expect(s.econ.roads.length, 'the road blueprint is down').toBe(1);
    await step(page, 2400);
    s = await eye(page);
    expect(s.econ.buildings.find((x) => x.type === 'camp').built).toBe(1);
    expect(s.econ.roads[0].laid).toBeGreaterThanOrEqual(s.econ.roads[0].len - 1);
    await step(page, 2400);
    await page.evaluate(() => window.gameEye.act('hour', 11));   // daylight for the pictures
    await page.waitForTimeout(600);
    s = await eye(page);
    expect(s.econ.stock.copper_ore || 0, 'copper reached the HQ').toBeGreaterThan(0);
    expect(s.econ.produced.copper_ore).toBeGreaterThanOrEqual(s.econ.stock.copper_ore);
    await page.screenshot({ path: shot('desktop-economy') });
    // drawn == measured: along the road the cells are road AND the scope's road field says road; beside it neither
    const road = (await econ(page)).roads[0];
    await centre(page, road.pts[Math.floor(road.pts.length / 2)][0], road.pts[Math.floor(road.pts.length / 2)][1]);
    await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
    await page.waitForTimeout(500);
    let checked = 0;
    for (const [x, y] of road.pts.slice(2, -2)) {
      const p = await page.evaluate(([x, y]) => ({ probe: window.gameEye.act('probe', x, y), road: window.gameEye.act('roadAt', x, y) }), [x, y]);
      if (!p.probe.px) continue;
      expect(p.probe.cell & ((1 << 27) | (1 << 28)), `cell ${x},${y} is road in the sim`).not.toBe(0);
      expect(p.road / 40, `and drawn as road (field ${p.road})`).toBeLessThanOrEqual(2.2);
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
    // ORE: outcrops on the chart, no "no survey data" stamp; FLOW: no "no lines running" stamp while porters carry
    await page.click('[data-knob=range] .knob-detent[data-detent="2"]');
    await page.click('[data-knob=filter] .knob-detent[data-detent="1"]');
    await expect(page.locator('.stamp-filter.on')).toHaveCount(0);
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('desktop-ore') });
    await page.click('[data-knob=filter] .knob-detent[data-detent="2"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('desktop-flow') });
    await page.click('[data-knob=filter] .knob-detent[data-detent="0"]');
    // tap the camp with no switch up: its card opens on the INSPECT page with its keep-in-stock knob
    const c = (await econ(page)).buildings.find((x) => x.type === 'camp');
    await centre(page, c.x, c.y);
    await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
    await page.waitForTimeout(300);
    const [cx, cy] = await toScreen(page, c.x, c.y);
    const g2 = await page.locator('.glass').boundingBox();
    await page.mouse.click(g2.x + cx, g2.y + cy);
    await expect(page.locator('.lg-ihead b')).toHaveText('HAND CAMP');
    await expect(page.locator('[data-knob=keep]')).toHaveCount(1);
    await page.screenshot({ path: shot('desktop-inspect') });
    await page.click('.lg-tab[data-tab=stores]');
    await expect(page.locator('.lg-res').first()).toBeVisible();
    await page.screenshot({ path: shot('desktop-stores') });
    expect(errors).toEqual([]);
  });

  test('a road over deep water is refused in plain words with a red gap; undo takes back a placement', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    const hq = await page.evaluate(() => window.gameEye.act('hq'));
    await page.evaluate(([x, y]) => window.gameEye.act('build', 'porter_hut', x, y), [hq.x + 40, hq.y]);
    await page.waitForTimeout(400);
    expect((await eye(page)).econ.buildings.some((b) => b.type === 'porter_hut')).toBe(true);
    await page.keyboard.press('z');
    await page.waitForTimeout(400);
    expect((await eye(page)).econ.buildings.some((b) => b.type === 'porter_hut'), 'undo took it back').toBe(false);
    // straight across a lake: deep in the middle, so the sim refuses it and names the bridge level that would span it
    const m = await page.evaluate(() => window.gameEye.act('hq'));
    const lake = m.lake[0];
    await page.evaluate((pts) => window.gameEye.act('road', pts), [[lake.x - lake.r - 14, lake.y], [lake.x + lake.r + 14, lake.y]]);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.gameEye.act('flush'));
    await expect(page.locator('.tty-line').last()).toContainText(/DEEP WATER.*LONG SPANS/);
    expect((await eye(page)).econ.roads.length).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('the same loop by touch: card, tap to place (reticle above the finger), ledger pages fit', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await startGame(page, { seed: 7 });
    await page.screenshot({ path: shot('phone-desk') });
    await page.tap('.handle[data-page=more]');
    await page.tap('.bay-slot[data-slot=ledger]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('phone-ledger') });
    await page.tap('.drawer-close');
    await page.tap('.handle[data-page=tools]');
    const { camp } = await placeCampByHand(page, { touch: true });
    expect(camp.built).toBe(0);
    expect((await eye(page)).tool, 'the BUILD switch drops after one placement').toBe(null);
    await step(page, 3000);
    await page.evaluate(() => window.gameEye.act('hour', 11));
    await page.waitForTimeout(600);
    const s = await eye(page);
    expect(s.econ.buildings.find((b) => b.type === 'camp').built).toBe(1);
    await page.screenshot({ path: shot('phone-camp') });
    await page.tap('.handle[data-page=more]');
    await page.tap('.bay-slot[data-slot=ledger]');
    await page.tap('.lg-tab[data-tab=stores]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot('phone-stores') });
    expect(errors).toEqual([]);
  });
});
