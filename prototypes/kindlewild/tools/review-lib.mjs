import { chromium } from 'playwright';
export const OUT = '/tmp/claude-1000/kw-review/';
export async function open(vp = { width: 402, height: 780 }, phone = true) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  await page.goto('http://localhost:8401/prototypes/kindlewild/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.gameEye, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const shot = (n) => page.screenshot({ path: OUT + n + '.png' });
  const tapSel = async (sel) => { const b = await page.locator(sel).first().boundingBox(); if (!b) throw new Error('no ' + sel); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400); };
  const st = () => page.evaluate(() => window.gameEye.state());
  const toScreen = (x, y) => page.evaluate(([x, y]) => { const p = window.gameEye.app.stage.toScreen(x, y); return Array.isArray(p) ? { x: p[0], y: p[1] } : p; }, [x, y]);
  const drag = async (pts, steps = 8) => { await page.mouse.move(pts[0].x, pts[0].y); await page.mouse.down(); for (let i = 1; i < pts.length; i++) await page.mouse.move(pts[i].x, pts[i].y, { steps }); await page.mouse.up(); };
  return { browser, ctx, page, errors, shot, tapSel, st, toScreen, drag };
}
export async function touchDrag(page, pts, perSeg = 12, hold = 150) {
  const cdp = await page.context().newCDPSession(page);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await tp('touchStart', pts[0].x, pts[0].y); await page.waitForTimeout(hold);
  for (let i = 1; i < pts.length; i++) for (let k = 1; k <= perSeg; k++) { await tp('touchMove', pts[i-1].x + (pts[i].x - pts[i-1].x) * k / perSeg, pts[i-1].y + (pts[i].y - pts[i-1].y) * k / perSeg); await page.waitForTimeout(25); }
  await tp('touchEnd');
}
export async function longPress(page, x, y, ms = 700) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
