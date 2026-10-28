// M2 scope rules, drawn == measured: the fog field and the drawn pixel are read together. A cell outside the sensor
// radius is never drawn live; smoke over a lit cell hides it; at night only lit cells are live. W / up pans north.
// The console grows: a delivered machine arrives by crate. Settings persist.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, eye } from './m2-helpers.js';

const spread = px => Math.max(px[0], px[1], px[2]) - Math.min(px[0], px[1], px[2]);
const probe = (page, x, y) => page.evaluate(([x, y]) => window.gameEye.act('probe', x, y), [Math.round(x), Math.round(y)]);
const RADIUS = 160;

test.use({ viewport: { width: 1280, height: 800 } });

test('fog: never live outside the sensor radius, live and in colour inside it (by day)', async ({ page }) => {
  const errors = watchErrors(page);
  await startGame(page, { seed: 4242 });
  await page.click('[data-knob=range] .knob-detent[data-detent="2"]');     // 1 px per cell: the whole circle and beyond
  await page.waitForTimeout(500);
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  let outside = 0, inside = 0;
  for (let a = 0; a < 360; a += 9) {
    for (const r of [RADIUS + 14, RADIUS + 60, RADIUS + 120]) {
      const x = hq.x + Math.cos(a * Math.PI / 180) * r, y = hq.y + Math.sin(a * Math.PI / 180) * r;
      const p = await probe(page, x, y);
      if (!p.px || p.sx < 30 || p.sy < 30 || p.sx > 700 || p.sy > 490) continue;
      outside++;
      expect(p.fog, `fog at ${x | 0},${y | 0}`).not.toBe(2);
      expect(spread(p.px), `drawn pixel at ${x | 0},${y | 0} should be grey (not live) ${p.px}`).toBeLessThanOrEqual(14);
    }
    for (const r of [50, 90, 130]) {
      const x = hq.x + Math.cos(a * Math.PI / 180) * r, y = hq.y + Math.sin(a * Math.PI / 180) * r;
      const p = await probe(page, x, y);
      if (!p.px || p.fog !== 2 || p.gas > 4 || (p.cell & (1 << 24))) continue;
      const mat = p.cell & 0xff;
      if (![0, 1, 2, 4].includes(mat)) continue;              // soil, grass, dry grass, shrub: colourful ground (M3: the real
                                                              // renderer shades deep forest canopy almost black, so trees are left out)
      inside++;
      expect(spread(p.px), `live pixel at ${x | 0},${y | 0} should be in colour ${p.px}`).toBeGreaterThan(20);
    }
  }
  expect(outside).toBeGreaterThan(40); expect(inside).toBeGreaterThan(40);
  expect(errors).toEqual([]);
});

test('fog: smoke over a lit cell hides it; at night only the lit spots stay live', async ({ page }) => {
  const errors = watchErrors(page);
  await startGame(page, { seed: 4242 });
  await page.click('[data-knob=range] .knob-detent[data-detent="4"]');     // 4 px per cell: close in on the HQ
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  // M3: the HQ is a real building now — sample lamp-lit grass just outside its footprint (its lamps are at the corners)
  const lit = [hq.x + 27, hq.y + 20];
  const before = await probe(page, ...lit);
  expect(before.fog).toBe(2); expect(before.light).toBeGreaterThan(70); expect(spread(before.px)).toBeGreaterThan(20);
  await page.evaluate(([x, y]) => window.gameEye.act('smoke', x, y), lit);
  await page.waitForTimeout(1600);
  const smoked = await probe(page, ...lit);
  expect(smoked.gas).toBeGreaterThanOrEqual(90);
  expect(smoked.fog, 'smoke hides it').not.toBe(2);
  expect(spread(smoked.px), `drawn grey under smoke ${smoked.px}`).toBeLessThanOrEqual(14);
  // night
  await page.evaluate(() => window.gameEye.act('hour', 23));
  await page.click('[data-knob=range] .knob-detent[data-detent="2"]');
  await page.waitForTimeout(900);
  const s = await eye(page);
  expect(s.needles.daylight).toBeLessThan(70);
  const near = await probe(page, hq.x - 27, hq.y - 20), far = await probe(page, hq.x - 110, hq.y + 20);
  expect(near.fog, 'lamp-lit ground by the HQ is live at night').toBe(2);
  expect(spread(near.px)).toBeGreaterThan(14);
  expect(far.fog, 'dark ground inside the sensor circle is not').not.toBe(2);
  expect(spread(far.px)).toBeLessThanOrEqual(14);
  expect(errors).toEqual([]);
});

test('W and up pan north (the picture slides down); S, A, D the other ways; wheel on the glass is the Range knob', async ({ page }) => {
  const errors = watchErrors(page);
  await startGame(page);
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  const v0 = (await eye(page)).view, p0 = await probe(page, hq.x, hq.y);
  await page.keyboard.down('w'); await page.waitForTimeout(300); await page.keyboard.up('w');
  const v1 = (await eye(page)).view, p1 = await probe(page, hq.x, hq.y);
  expect(v1.cy).toBeLessThan(v0.cy - 10); expect(v1.cx).toBeCloseTo(v0.cx, 5);
  expect(p1.sy, 'the HQ slid down the screen').toBeGreaterThan(p0.sy + 10);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(200); await page.keyboard.up('ArrowUp');
  expect((await eye(page)).view.cy).toBeLessThan(v1.cy - 5);
  await page.keyboard.down('d'); await page.waitForTimeout(200); await page.keyboard.up('d');
  expect((await eye(page)).view.cx).toBeGreaterThan(v0.cx + 5);
  const glass = await page.locator('.glass').boundingBox();
  await page.mouse.move(glass.x + glass.width / 2, glass.y + glass.height / 2);
  const r0 = (await eye(page)).range.index;
  await page.mouse.wheel(0, -100); await page.waitForTimeout(60);
  expect((await eye(page)).range.index).toBe(r0 + 1);
  expect(await page.$eval('[data-knob=range]', el => +el.dataset.index), 'the knob on the desk turned with it').toBe(r0 + 1);
  // chart view below 1 px per cell
  await page.click('[data-knob=range] .knob-detent[data-detent="0"]');
  expect((await eye(page)).range.chart).toBe(true);
  await expect(page.locator('.machine-scope.chart')).toHaveCount(1);
  // filters: the empty layers say so
  await page.click('[data-knob=filter] .knob-detent[data-detent="3"]');
  await expect(page.locator('.stamp-filter')).toHaveText('NO CONTACTS');
  expect(errors).toEqual([]);
});

test('the console grows: reserved plates, then a crate delivers a machine into its bay', async ({ page }) => {
  const errors = watchErrors(page);
  await startGame(page);
  // M3: the Build Ledger arrives by crate the moment the HQ is raised (tick 0), so FRONT holds one reserved plate
  await expect(page.locator('.bay-slot.live[data-slot=ledger]')).toHaveCount(1, { timeout: 4000 });
  await expect(page.locator('.bay-slot.reserved')).toHaveCount(1);           // FRONT: Garrison
  await page.click('.bay-tab[data-group=space]');
  await expect(page.locator('.bay-slot.reserved')).toHaveCount(3);
  await page.click('.bay-tab[data-group=front]');
  await page.evaluate(() => window.gameEye.act('unlock', 'garrison'));
  await expect(page.locator('.crate')).toHaveCount(1, { timeout: 3000 });
  await expect(page.locator('.bay-slot.live[data-slot=garrison]')).toHaveCount(1, { timeout: 4000 });
  expect((await eye(page)).machines).toContain('garrison');
  await page.evaluate(() => window.gameEye.act('flush'));
  await expect(page.locator('.tty-line').last()).toContainText('GARRISON BOARD');
  await page.click('.bay-slot[data-slot=garrison]');
  await expect(page.locator('.drawer [data-machine=garrison]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('tool bank: one switch up at a time, keys 1–6, RAIL capped; settings persist across a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await startGame(page);
  await page.click('.toggle[data-tool=wall]'); expect((await eye(page)).tool).toBe('wall');
  await page.click('.toggle[data-tool=road]'); expect((await eye(page)).tool).toBe('road');
  await expect(page.locator('.toggle.up')).toHaveCount(1);
  await page.click('.toggle[data-tool=road]'); expect((await eye(page)).tool).toBe(null);
  await page.keyboard.press('6'); expect((await eye(page)).tool).toBe('clear');
  await page.click('.toggle[data-tool=rail]'); expect((await eye(page)).tool).toBe('clear');
  // draw a road with the mouse: a blueprint, refused in plain words by the world (no crews yet)
  await page.keyboard.press('3');
  const g = await page.locator('.glass').boundingBox();
  await page.mouse.move(g.x + 200, g.y + 200); await page.mouse.down();
  await page.mouse.move(g.x + 320, g.y + 260, { steps: 6 }); await page.mouse.up();
  await page.evaluate(() => window.gameEye.act('flush'));
  await expect(page.locator('.tty-line').last()).toContainText(/road/i);
  // settings: CRT off sticks after a reload
  await page.click('.menu-btn'); await page.click('.menu-modal [data-act=settings]');
  await page.click('.settings-modal .toggle.single[aria-label="CRT GLASS"]');
  expect(await page.evaluate(() => document.body.classList.contains('no-crt'))).toBe(true);
  await page.reload(); await page.waitForSelector('.title [data-act=new]');
  expect(await page.evaluate(() => document.body.classList.contains('no-crt'))).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lodestar.settings')).crt)).toBe(false);
  await expect(page.locator('[data-act=continue]')).toBeEnabled();
  expect(errors).toEqual([]);
});

test.describe('touch light pen', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('the reticle sits 40 px above the finger, a held tool draws, no tool pans', async ({ page }) => {
    const errors = watchErrors(page);
    await startGame(page);
    const g = await page.locator('.glass').boundingBox();
    const touch = (type, x, y) => page.dispatchEvent('.glass', type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: g.x + x, clientY: g.y + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
    // no tool: one finger drags the picture
    const v0 = (await eye(page)).view;
    await touch('pointerdown', 200, 200); await touch('pointermove', 200, 260); await touch('pointerup', 200, 260);
    const v1 = (await eye(page)).view;
    expect(v1.cy).toBeLessThan(v0.cy - 5);             // finger down = the picture follows it down = view moves north
    // WALL up: the reticle is drawn above the finger and the stroke follows it
    await page.tap('.toggle[data-tool=wall]');
    await touch('pointerdown', 150, 220);
    const s = await eye(page);
    expect(s.pen.src).toBe('touch');
    expect(s.pen.sx).toBe(150); expect(s.pen.sy).toBe(180);
    await touch('pointermove', 220, 240); await touch('pointermove', 260, 260); await touch('pointerup', 260, 260);
    await page.evaluate(() => window.gameEye.act('flush'));
    await expect(page.locator('.handle[data-page=log]')).toBeVisible();
    await page.tap('.handle[data-page=log]');
    await expect(page.locator('.tty-line').last()).toContainText(/wall/i);
    expect(errors).toEqual([]);
  });
});
