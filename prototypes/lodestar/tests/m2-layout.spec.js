// M2 layout rules on every screen size: nothing overlaps anything else (bounding boxes), every tap target is at least
// 44 px both ways, nothing scrolls (no scrolling panel inside the page — game standards §1), and everything is on
// screen. Checked for the title, its windows, the desk and every phone drawer page. Zero console errors.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors, URL_GAME } from './m2-helpers.js';

const audit = page => page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; let e = el; while (e) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; e = e.parentElement; } return true; };
  const top = [...document.querySelectorAll('.modal')].pop();
  const scope = top || document;
  const problems = [];
  const name = el => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}[${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18)}]`;
  const overlap = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 1 && y > 1; };
  const targets = [...scope.querySelectorAll('button, [role=slider], input, select, a[href], [data-pad]')].filter(vis);
  const rects = targets.map(t => t.getBoundingClientRect());
  targets.forEach((t, i) => {
    const r = rects[i];
    if (r.width < 43.5 || r.height < 43.5) problems.push(`small tap target ${name(t)} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) problems.push(`off screen ${name(t)}`);
    for (let j = i + 1; j < targets.length; j++) {
      const u = targets[j]; if (t.contains(u) || u.contains(t)) continue;
      if (!overlap(r, rects[j])) continue;
      // a knob cap is round: test its circle against the detent buttons around it, not its square box
      const cap = t.classList.contains('knob-cap') ? [t, rects[j]] : u.classList.contains('knob-cap') ? [u, r] : null;
      if (cap && cap[0].closest('.knob') === (cap[0] === t ? u : t).closest('.knob')) {
        const c = cap[0].getBoundingClientRect(), cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2, rad = c.width / 2, b = cap[1];
        const nx = Math.max(b.left, Math.min(cx, b.right)), ny = Math.max(b.top, Math.min(cy, b.bottom));
        if (Math.hypot(nx - cx, ny - cy) >= rad - 0.5) continue;
      }
      problems.push(`overlap ${name(t)} × ${name(u)}`);
    }
  });
  if (!top) {
    const blocks = [...document.querySelectorAll('.desk > .machine, .desk > .page > .machine, .desk > .topright > *, .desk > .strip, .desk > .handles, .title-panel, .hatch')].filter(vis);
    const br = blocks.map(b => b.getBoundingClientRect());
    blocks.forEach((b, i) => { for (let j = i + 1; j < blocks.length; j++) if (!b.contains(blocks[j]) && !blocks[j].contains(b) && overlap(br[i], br[j])) problems.push(`overlap ${name(b)} × ${name(blocks[j])}`); });
  }
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) problems.push(`scrolls ${name(el)}`);
  }
  const d = document.scrollingElement;
  if (d.scrollHeight > innerHeight + 1 || d.scrollWidth > innerWidth + 1) problems.push('the page itself scrolls');
  return problems;
});

const SIZES = [
  { name: 'phone portrait', viewport: { width: 402, height: 780 }, phone: true },
  { name: 'small phone', viewport: { width: 375, height: 667 }, phone: true },
  { name: 'phone landscape', viewport: { width: 780, height: 402 }, phone: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'big desktop', viewport: { width: 1920, height: 1080 } },
];

for (const S of SIZES) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.phone, isMobile: !!S.phone && S.viewport.width < S.viewport.height, deviceScaleFactor: S.phone ? 2 : 1 });
    test('title, its windows, the desk and every drawer page: no overlaps, 44 px targets, nothing scrolls', async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      await page.goto(URL_GAME);
      await page.waitForSelector('.title [data-act=new]');
      expect(await audit(page), 'title').toEqual([]);
      for (const act of ['settings', 'news', 'new']) {
        await page.click(`.title [data-act=${act}]`);
        await page.waitForSelector('.modal');
        await page.waitForTimeout(250);
        expect(await audit(page), `title → ${act}`).toEqual([]);
        if (act !== 'new') { await page.click('.modal [data-close], .modal .wn-x'); await expect(page.locator('.modal')).toHaveCount(0); }
      }
      await page.click('[data-knob=ng-size] .knob-detent[data-detent="0"]');
      await page.click('[data-act=start]');
      await page.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().tick > 25, null, { timeout: 30000 });
      await page.waitForTimeout(900);
      expect(await audit(page), 'desk').toEqual([]);
      if (S.phone) {
        for (const p of ['dials', 'time', 'log', 'more', 'tools']) {
          await page.click(`.handle[data-page=${p}]`); await page.waitForTimeout(200);
          expect(await audit(page), `drawer ${p}`).toEqual([]);
        }
        await page.click('.handle[data-page=more]');
      }
      await page.click('.bay-slot[data-slot=ledger]'); await page.waitForTimeout(300);
      expect(await audit(page), 'open drawer').toEqual([]);
      await page.click('.drawer-close');
      await page.click('.menu-btn'); await page.waitForSelector('.menu-modal'); await page.waitForTimeout(250);
      expect(await audit(page), 'menu').toEqual([]);
      await page.click('.menu-modal [data-act=settings]'); await page.waitForSelector('.settings-modal'); await page.waitForTimeout(250);
      expect(await audit(page), 'settings').toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}
