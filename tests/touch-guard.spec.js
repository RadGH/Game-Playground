// Touch guard (shared/touch-guard.js) on every live game with touch play — lessons rule 30.
//
// Owner, Deepmark on an iPhone (2026-12-06): a long press turned the whole page blue (a text selection with handles on
// the XP bar), opened the copy menu and stopped the hero; a double tap zoomed the page and it stayed zoomed.
//
// Real touches, not page.tap (rule 30): CDP `Input.dispatchTouchEvent` start → hold 800 ms → end on the HUD and the
// floor, then the stick still walks the hero (Deepmark in play). A desktop browser never turns a long press into a
// selection or menu itself (on phones the browser shell does that — checked: CDP touches and synthesizeTapGesture both
// select nothing on a bare page), and it clamps zoom to maximum-scale where iOS doesn't. So the iPhone's part is
// played in the page exactly as Safari does it after a long press — a selection over the whole page (the owner's
// screenshot), a contextmenu event under the finger — and a zoomed visualViewport, and the guard must undo each:
// selection cleared, menu refused, zoom reset. WebKit with the iPhone profile (Safari's engine) checks the -webkit-
// properties Safari actually reads — the games' own `user-select: none` alone did nothing there. Desktop:
// right-click on the game doesn't open the browser menu.
//
//   npx playwright test tests/touch-guard.spec.js                 (one browser at a time — the heavy-job lock)
import { test, expect, chromium, webkit, devices } from '@playwright/test';

const BASE = 'http://localhost:8401/';
// Every game in rads-game-server/games.json that lives in this repo and plays by touch.
// Not here: Larkfield and Oddhaven (on hold / not to be changed now), Hullforge (desktop only — it links the guard
// for zoom, nothing to press), and the old static demos outside this repo. tinyrts is its own repo with a copy.
const GAMES = ['tinyrts', 'deepmark', 'oathwild', 'wyrmroad', 'fellhost', 'tumblefair', 'knockabout', 'thousandvale', 'rogueloot',
  'roverlands', 'voidwright', 'spirehold', 'stoneward', 'kindlewild', 'emberveil', 'grimring', 'frontier-foundry', 'lanternfall',
  'lodestar', 'arcline', 'overdrive-frame', 'farhold', 'bannerline'];

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// Watch selections and browser menus from the moment the page starts.
const WATCH = () => {
  window.__tg = { menus: 0, menusAllowed: 0, maxSel: '' };
  window.addEventListener('contextmenu', e => { window.__tg.menus++; if (!e.defaultPrevented) window.__tg.menusAllowed++; });
  document.addEventListener('selectionchange', () => {
    const s = String(getSelection() || '');
    if (s.length > window.__tg.maxSel.length) window.__tg.maxSel = s;
  });
};

async function longPress(page, cdp, x, y, ms = 800) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
}
async function doubleTap(page, cdp, x, y) {
  for (let i = 0; i < 2; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(40);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(500);
}
// What Safari does after a long press on (x, y): select across the page and fire contextmenu at the element there.
const iosLongPress = (page, x, y) => page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y) || document.body, rg = document.createRange();
  rg.selectNodeContents(document.body); getSelection().removeAllRanges(); getSelection().addRange(rg);
  const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y });
  el.dispatchEvent(ev);
  return { prevented: ev.defaultPrevented, at: el.nodeName + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') };
}, [x, y]);
// A page stuck zoomed in (iOS): the guard must rewrite the viewport to snap it back.
const fakeZoom = async page => {
  const before = await page.evaluate(() => document.__touchGuard.resets);
  await page.evaluate(() => { Object.defineProperty(visualViewport, 'scale', { configurable: true, get: () => 2.4 }); visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => { const r = document.__touchGuard.resets; delete visualViewport.scale; return r; });
  return after - before;
};
const seen = page => page.evaluate(() => ({ sel: String(getSelection() || ''), ...window.__tg, scale: visualViewport.scale, guard: !!document.__touchGuard }));

test.describe.configure({ timeout: 20 * 60_000 });   // long: the heavy-job lock may make a launch wait for another helper

test.describe('phone (Chromium, real CDP touches)', () => {
  let browser, ctx;
  test.beforeAll(async () => { test.setTimeout(20 * 60_000); browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] }); ctx = await browser.newContext(PHONE); await ctx.addInitScript(WATCH); });
  test.afterAll(async () => { await browser?.close(); });

  for (const g of GAMES) {
    test(`${g}: long press selects nothing, no browser menu, double tap doesn't zoom`, async () => {
      const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
      await page.goto(`${BASE}prototypes/${g}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!document.__touchGuard, null, { timeout: 15000 });
      await page.waitForTimeout(1500);
      const style = await page.evaluate(() => {
        const t = [...document.querySelectorAll('body *')].find(e => e.offsetParent && /\S/.test(e.textContent) && !e.closest('input,textarea,select,[contenteditable],.selectable,[data-selectable]') && !e.children.length);
        const inp = document.body.appendChild(Object.assign(document.createElement('input'), { value: 'name' }));
        const r = { body: getComputedStyle(document.body).webkitUserSelect, text: t ? getComputedStyle(t).webkitUserSelect : 'none', input: getComputedStyle(inp).webkitUserSelect };
        inp.remove(); return r;
      });
      expect(style.body).toBe('none'); expect(style.text).toBe('none'); expect(style.input).not.toBe('none');
      for (const [x, y] of [[195, 422], [195, 790], [60, 60], [330, 600]]) await longPress(page, cdp, x, y);
      let s = await seen(page);
      expect(s.sel, 'no selection left').toBe('');
      expect(s.maxSel, 'no selection ever started').toBe('');
      expect(s.menusAllowed, 'no browser menu allowed').toBe(0);
      for (const [x, y] of [[195, 422], [195, 790]]) {
        const r = await iosLongPress(page, x, y);
        expect(r.prevented, `browser menu refused on ${r.at}`).toBe(true);
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => String(getSelection() || '')), `whole-page selection cleared (${r.at})`).toBe('');
      }
      await doubleTap(page, cdp, 195, 422);
      s = await seen(page);
      expect(s.scale, 'double tap: not zoomed').toBe(1);
      expect(await page.evaluate(() => document.querySelector('meta[name=viewport]').content)).toMatch(/maximum-scale=1.*user-scalable=no/);
      expect(await fakeZoom(page), 'a zoomed page is put back').toBe(1);
      await page.close();
    });
  }

  test('deepmark in play: long press on the XP bar, hotbar and floor, then the stick still walks the hero', async () => {
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await page.goto(`${BASE}prototypes/deepmark/index.html?go=town&cls=warrior&town=7`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
    // a first touch makes the game switch to its touch controls
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 300, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600);
    const box = sel => page.locator(sel).first().boundingBox();
    const spots = [await box('.dm-xp'), await box('.dm-slot'), await box('.dm-stick-r span'), { x: 150, y: 330, width: 40, height: 40 }];
    for (const b of spots) {
      expect(b).toBeTruthy();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await longPress(page, cdp, x, y);
      const r = await iosLongPress(page, x, y);
      expect(r.prevented, `menu refused on ${r.at}`).toBe(true);
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => String(getSelection() || '')), `selection cleared on ${r.at}`).toBe('');
    }
    let s = await seen(page);
    expect(s.menusAllowed).toBe(0);
    // the stick right after: hold it up for a second and the hero walks
    const st = await box('.dm-stick-l'), cx = st.x + st.width / 2, cy = st.y + st.height / 2;
    // (a wall may stand one way in town, so up, then right, then down: the stick must walk the hero somewhere)
    const pos = () => page.evaluate(() => { const h = window.deepmark.play.hero; return [h.x, h.z]; });
    let walked = 0;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const at0 = await pos();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
      for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + dx * i * 9, y: cy + dy * i * 9, id: 1 }] }); await page.waitForTimeout(30); }
      await page.waitForTimeout(1200);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(200);
      const at1 = await pos();
      walked = Math.max(walked, Math.hypot(at1[0] - at0[0], at1[1] - at0[1]));
      if (walked > 1) break;
    }
    expect(walked, 'hero walked after the long presses').toBeGreaterThan(1);
    s = await seen(page);
    expect(s.scale).toBe(1);
    await page.close();
  });
});

test.describe('iPhone (WebKit, Safari engine)', () => {
  let browser, ctx;
  test.beforeAll(async () => {
    test.setTimeout(20 * 60_000);
    browser = await webkit.launch();
    const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
    try { ctx = await browser.newContext(iphone); } catch { ctx = await browser.newContext({ ...PHONE, userAgent: iphone.userAgent }); }
    await ctx.addInitScript(WATCH);
  });
  test.afterAll(async () => { await browser?.close(); });

  for (const g of ['deepmark', 'oathwild', 'wyrmroad', 'fellhost', 'tumblefair', 'knockabout']) {
    test(`${g}: Safari reads -webkit-user-select / -webkit-touch-callout: none; a select-all is cleared; a double tap doesn't zoom`, async () => {
      const page = await ctx.newPage();
      await page.goto(`${BASE}prototypes/${g}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!document.__touchGuard, null, { timeout: 20000 });
      await page.waitForTimeout(1200);
      const r = await page.evaluate(() => {
        const cs = getComputedStyle(document.body);
        const t = [...document.querySelectorAll('body *')].find(e => e.offsetParent && /\S/.test(e.textContent) && !e.children.length);
        return { sel: cs.webkitUserSelect, callout: cs.webkitTouchCallout ?? cs.getPropertyValue('-webkit-touch-callout'), text: t ? getComputedStyle(t).webkitUserSelect : 'none' };
      });
      expect(r.sel).toBe('none'); expect(r.text).toBe('none');
      if (r.callout) expect(r.callout).toBe('none');
      // the "whole page selected" of the owner's screenshot + the menu: the guard clears / refuses them
      expect((await iosLongPress(page, 195, 420)).prevented).toBe(true);
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => String(getSelection() || ''))).toBe('');
      await page.touchscreen.tap(195, 420); await page.waitForTimeout(80); await page.touchscreen.tap(195, 420);
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
      await page.close();
    });
  }
});

test.describe('desktop', () => {
  let browser, ctx;
  test.beforeAll(async () => { test.setTimeout(20 * 60_000); browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] }); ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.addInitScript(WATCH); });
  test.afterAll(async () => { await browser?.close(); });
  for (const g of ['deepmark', 'oathwild', 'wyrmroad', 'fellhost']) {
    test(`${g}: right-click on the game doesn't open the browser menu`, async () => {
      const page = await ctx.newPage();
      await page.goto(`${BASE}prototypes/${g}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!document.__touchGuard, null, { timeout: 15000 });
      await page.waitForTimeout(800);
      await page.mouse.click(640, 400, { button: 'right' });
      await page.waitForTimeout(150);
      const s = await page.evaluate(() => window.__tg);
      expect(s.menus).toBeGreaterThan(0);
      expect(s.menusAllowed).toBe(0);
      await page.close();
    });
  }
});
