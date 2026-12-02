// Larkfield L5 phone touch check (dev page): real CDP touches on a phone-sized page — the floating stick moves the
// farmer up the screen (north), a quick tap on the world walks there, holding the context button works along the row
// (act.row), and the button is what a finger at its centre hits. Run from the playground folder:
//   node prototypes/larkfield/dev/touch-check.mjs     → prints PASS / FAIL lines, exits 1 on a failure
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:8401/prototypes/larkfield/dev/render.html?people=0';
const browser = await chromium.launch();
let fail = 0;
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fail++; };
try {
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE);
    await page.waitForFunction(() => window.lfDev?.ready, null, { timeout: 120000 });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    const pos = () => page.evaluate(() => window.lfDev.pos);
    const tag = `${vp.width}×${vp.height}`;
    // 1. the stick: thumb down in the left-lower zone, pushed up
    const sx = vp.width * 0.2, sy = vp.height * 0.8;
    const p0 = await pos();
    await touch('touchStart', [[sx, sy]]);
    for (let k = 1; k <= 6; k++) { await touch('touchMove', [[sx, sy - k * 10]]); await page.waitForTimeout(16); }
    const mid = await page.evaluate(() => window.lfDev.input());
    await page.waitForTimeout(900);
    await touch('touchEnd', []);
    const p1 = await pos();
    check(mid.stick.active && mid.device === 'touch', `${tag}: stick drawn where the thumb landed`);
    check(p1[2] < p0[2] - 2 && Math.abs(p1[0] - p0[0]) < 0.5, `${tag}: stick up walks north (Δz ${(p1[2] - p0[2]).toFixed(2)}, Δx ${(p1[0] - p0[0]).toFixed(2)})`);
    // 2. tap-to-walk: a quick tap on the right side of the world
    await page.waitForTimeout(300);
    const before = await pos();
    const tx = vp.width * 0.75, ty = vp.height * 0.3;
    await touch('touchStart', [[tx, ty]]); await page.waitForTimeout(60); await touch('touchEnd', []);
    await page.waitForTimeout(1500);
    const after = await pos();
    check(after[0] > before[0] + 1 && after[2] < before[2], `${tag}: a tap on the world walks there (Δx ${(after[0] - before[0]).toFixed(2)}, Δz ${(after[2] - before[2]).toFixed(2)})`);
    // 3. the context button: what a finger at its centre hits; held = along the row
    const box = await page.locator('#actbtn').boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [cx, cy]);
    check(hit === 'actbtn', `${tag}: elementFromPoint at the button's centre = the button (${hit})`);
    await touch('touchStart', [[cx, cy]]); await page.waitForTimeout(600);
    const held = await page.evaluate(() => window.lfDev.input().act);
    await touch('touchEnd', []); await page.waitForTimeout(100);
    const freed = await page.evaluate(() => window.lfDev.input().act);
    check(held.down && held.row, `${tag}: holding the button works along the row (held ${held.held.toFixed(2)} s)`);
    check(!freed.down, `${tag}: letting go stops it`);
    check(!errors.length, `${tag}: no page errors ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
} finally { await browser.close(); }
process.exit(fail ? 1 : 0);
