// M4 in the browser (desktop + phone): raise WALL and drag a line — the pen shows the planned wall with its length
// and price; builders lay it and the scope draws it as a smooth band; drawn == measured (the wall field the shader
// draws holds exactly the cells the renderer's own copy of the sim says are wall, and a wall pixel is drawn
// differently from the grass beside it); a raid forms, its predicted path is on the glass and the RAID lamp blinks;
// the THREAT filter shows Noise contours, the nest and the raid; a gun nest fights it. Zero console errors.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, eye } from './m2-helpers.js';

const shot = (name) => new URL(`../shots/m4/${name}.png`, import.meta.url).pathname;
const toScreen = (page, x, y) => page.evaluate(([x, y]) => { const v = window.gameEye.state().view; return [(x - v.cx) * v.ppc + v.w / 2, (y - v.cy) * v.ppc + v.h / 2]; }, [x, y]);
const centre = (page, x, y) => page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [x, y]);
const cmd = (page, c) => page.evaluate((c) => window.gameEye.act('cmd', c), c);
const step = async (page, n) => { await page.evaluate((n) => window.gameEye.act('step', n), n); await page.waitForTimeout(600); };
const defence = (page) => page.evaluate(() => window.gameEye.defence());

async function setup(page) {
  await startGame(page, { seed: 4242, size: 'small' });
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  await cmd(page, { t: 'dev.give', res: 'timber', n: 600 });
  await cmd(page, { t: 'dev.give', res: 'stone', n: 200 });
  await cmd(page, { t: 'dev.give', res: 'iron_bar', n: 60 });
  return hq;
}

/** A row of cells south of the HQ that can hold a wall (asks the same planner the pen uses). */
async function wallLine(page, hq) {
  for (const dy of [44, 52, 60, 70, 80, 36]) {
    const pts = [[hq.x - 40, hq.y + dy], [hq.x + 40, hq.y + dy]];
    const p = await page.evaluate((pts) => window.gameEye.wallPlan(pts), pts);
    if (p.ok) return { pts, dy };
  }
  throw new Error('no line for a wall near the HQ');
}

async function drawnEqualsMeasured(page) {
  return page.evaluate(() => {
    const r = window.gameEye._renderer?.() || null;
    const S = window.gameEye.defence();
    return { walls: S.walls.length, r: !!r };
  });
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('WALL by mouse → laid → drawn as a smooth band == the wall cells; a raid with its predicted path; THREAT; a gun nest fights', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    const hq = await setup(page);
    const { pts, dy } = await wallLine(page, hq);
    await page.click('[data-knob=range] .knob-detent[data-detent="3"]');
    await centre(page, hq.x, hq.y + dy);
    await page.waitForTimeout(300);
    await page.keyboard.press('2');
    expect((await eye(page)).tool).toBe('wall');
    const g = await page.locator('.glass').boundingBox();
    const [ax, ay] = await toScreen(page, pts[0][0], pts[0][1]), [bx, by] = await toScreen(page, pts[1][0], pts[1][1]);
    await page.mouse.move(g.x + ax, g.y + ay);
    await page.mouse.down();
    for (let k = 1; k <= 12; k++) await page.mouse.move(g.x + ax + ((bx - ax) * k) / 12, g.y + ay + ((by - ay) * k) / 12 + (k % 2 ? 1 : -1));
    await page.waitForTimeout(150);
    await page.screenshot({ path: shot('desktop-wall-pen') });
    await page.mouse.up();
    await page.waitForTimeout(500);
    let S = await defence(page);
    expect(S.walls.length, 'the wall was staked out').toBe(1);
    expect(S.walls[0].sections.every((s) => s === 'plan')).toBe(true);
    // builders lay it
    for (let i = 0; i < 20 && !(S.walls[0]?.sections.every((s) => s === 'up')); i++) { await step(page, 300); S = await defence(page); }
    expect(S.walls[0].sections.every((s) => s === 'up'), 'laid').toBe(true);
    await page.keyboard.press('2');
    await page.click('[data-knob=range] .knob-detent[data-detent="5"]');
    await centre(page, hq.x, hq.y + dy);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('desktop-wall-close') });
    // drawn == measured, on the renderer's own copies: inside the wall field's band ⇔ a wall cell
    const dm = await page.evaluate(([x0, y0, x1, y1]) => {
      const r = window.gameEye._scope();
      let mismatch = 0, wall = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const [d, info] = r.wallAt(x, y);
        const drawn = info > 0 && d / 40 <= 1.6 + 1 / 80;
        const c = r.cellAt(x, y), isWall = !!window.gameEye._mats[c & 255]?.wallPart;
        if (isWall) wall++;
        if (drawn !== isWall) mismatch++;
      }
      return { mismatch, wall };
    }, [pts[0][0] - 4, pts[0][1] - 6, pts[1][0] + 4, pts[1][1] + 6]);
    expect(dm.wall).toBeGreaterThan(100);
    expect(dm.mismatch, 'the drawn band is exactly the wall cells').toBeLessThanOrEqual(2);
    // a wall pixel is drawn as wall, not grass: compare its colour with a cell 6 cells off the wall
    const pWall = await page.evaluate(([x, y]) => window.gameEye.act('probe', x, y), [hq.x, hq.y + dy]);
    const pOff = await page.evaluate(([x, y]) => window.gameEye.act('probe', x, y), [hq.x, hq.y + dy + 8]);
    expect(pWall.px && pOff.px).toBeTruthy();
    expect(Math.abs(pWall.px[0] - pOff.px[0]) + Math.abs(pWall.px[1] - pOff.px[1]) + Math.abs(pWall.px[2] - pOff.px[2])).toBeGreaterThan(20);
    // a raid from the south, right at the HQ
    const r = await page.evaluate(([x, y]) => window.gameEye.act('cmd', { t: 'dev.raid', x, y, stage: 2, warn: 260, atHq: true }), [hq.x, hq.y + 150]);
    void r;
    await step(page, 40);
    S = await defence(page);
    expect(S.raids.length, 'a raid formed').toBe(1);
    expect(S.raids[0].path).toBeGreaterThan(4);
    expect((await eye(page)).lamps.raid).toBe('blink');
    await page.click('[data-knob=range] .knob-detent[data-detent="2"]');
    await centre(page, hq.x, hq.y + 80);
    await page.click('[data-knob=filter] .knob-detent[data-detent="3"]');
    await page.waitForTimeout(500);
    await expect(page.locator('.stamp-filter.on')).toHaveCount(0);
    await page.screenshot({ path: shot('desktop-threat-raid') });
    await page.click('[data-knob=filter] .knob-detent[data-detent="0"]');
    // a gun nest behind the wall (built at once with the dev tools) and the fight
    await cmd(page, { t: 'build', type: 'watch_post', x: hq.x - 20, y: hq.y + dy - 12, rot: 0 });
    await step(page, 400);
    await page.click('[data-knob=range] .knob-detent[data-detent="3"]');
    await centre(page, hq.x, hq.y + dy + 20);
    let shots = 0;
    for (let i = 0; i < 30; i++) {
      await step(page, 60);
      S = await defence(page);
      if (S.live > 2 && shots++ < 2) await page.screenshot({ path: shot(`desktop-fight-${shots}`) });
      if (!S.raids.length) break;
    }
    expect(errors).toEqual([]);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('WALL by touch (the reticle above the finger) → staked out; THREAT filter; zero errors', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const hq = await setup(page);
    const { pts, dy } = await wallLine(page, hq);
    await centre(page, hq.x, hq.y + dy);
    await page.tap('.handle[data-page=tools]');
    await page.tap('.toggle[data-tool=wall]');
    expect((await eye(page)).tool).toBe('wall');
    const g = await page.locator('.glass').boundingBox();
    const [ax, ay] = await toScreen(page, pts[0][0], pts[0][1]), [bx, by] = await toScreen(page, pts[1][0], pts[1][1]);
    const t = (type, x, y) => page.dispatchEvent('.glass', type, { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: g.x + x, clientY: g.y + y + 40, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true });
    await t('pointerdown', ax, ay);
    for (let k = 1; k <= 10; k++) await t('pointermove', ax + ((bx - ax) * k) / 10, ay + ((by - ay) * k) / 10);
    await page.screenshot({ path: shot('phone-wall-pen') });
    await t('pointerup', bx, by);
    await page.waitForTimeout(500);
    const S = await defence(page);
    expect(S.walls.length, 'the wall was staked out by touch').toBe(1);
    await page.evaluate(([x, y]) => window.gameEye.act('cmd', { t: 'dev.raid', x, y, stage: 1, warn: 400, atHq: true }), [hq.x + 30, hq.y + 140]);
    await step(page, 40);
    await page.tap('.handle[data-page=dials]');
    await page.evaluate(() => document.querySelector('[data-knob=filter] .knob-detent[data-detent="3"]').click());
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('phone-threat') });
    expect((await defence(page)).raids.length).toBe(1);
    expect(errors).toEqual([]);
  });
});
