// R10.3 — what the phone-frame work changed, as pictures: the same held fight before (stable, 8400) and after (dev,
// 8401), on a phone at Low (390×844) and a desktop at High (1280×720), plus zoomed views of a foe's hands and a hero.
// The zoom narrows the lens from the game's own camera position (it does not move the camera), so the Tabard far model
// and the folded fingers are shown exactly as the fight draws them — only bigger.
//   node prototypes/wyrmroad/tests/r10-shots.mjs [--before http://localhost:8400] [--after http://localhost:8401]
//        [--ch thornwood] [--out r3-r10/frame] [--part frame,fire]
// --part fire: Ossmara's fire through the road in the Siege of Halvenhold, live (the warning strip, the flames — R10
// draws them as one instanced mesh each), three moments, before + after.
// Pictures: tests/shots/<out>/<before|after>-<phone|desktop>-{fight,zoom-foe,zoom-hero}.png + report.json (console
// errors, draw calls). Takes the machine-wide heavy lock through the Playwright hook (browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASES = { before: flag('--before', 'http://localhost:8400'), after: flag('--after', 'http://localhost:8401') };
const CH = flag('--ch', 'thornwood'), OUT = flag('--out', 'r3-r10/frame'), PARTS = flag('--part', 'frame,fire').split(',');
const dir = fileURLToPath(new URL(`./shots/${OUT}/`, import.meta.url)); mkdirSync(dir, { recursive: true });
const DEVICES = { phone: { w: 390, h: 844, q: 'low', mobile: true }, desktop: { w: 1280, h: 720, q: 'high', mobile: false } };

const browser = await chromium.launch();
const report = [];
try {
  for (const [when, base] of Object.entries(BASES)) {
    for (const [dev, D] of Object.entries(DEVICES)) {
      if (!PARTS.includes('frame')) break;
      const ctx = await browser.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.mobile, hasTouch: D.mobile, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${base}/prototypes/wyrmroad/tests/render-demo.html?ch=${CH}&n=4&skip=8&foes=12&q=${D.q}&pause=1&exact=1&seed=3`);
      await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 });
      await page.waitForFunction(() => { const a = [...window.demo.view.actors.actors.values()]; return a.length > 0 && a.every(x => x.body && x.body.kind !== 'stand'); }, null, { timeout: 300000 });
      await page.waitForTimeout(3500);
      // a lens hook: zoom toward a point from where the camera stands (LOD and everything else as in play)
      await page.evaluate(() => {
        const R = window.demo.view.renderer, orig = R.render.bind(R);
        window.__zoom = null;
        R.render = (s, c) => {
          const z = window.__zoom;
          if (!z) return orig(s, c);
          const keep = { zoom: c.zoom, q: c.quaternion.clone() };
          c.zoom = z.k; c.lookAt(z.at[0], z.at[1], z.at[2]); c.updateProjectionMatrix(); c.updateMatrixWorld();
          orig(s, c);
          c.zoom = keep.zoom; c.quaternion.copy(keep.q); c.updateProjectionMatrix(); c.updateMatrixWorld();
        };
      });
      const shot = async name => { await page.waitForTimeout(400); await page.screenshot({ path: `${dir}${when}-${dev}-${name}.png` }); };
      await shot('fight');
      const calls = await page.evaluate(() => window.demo.view.stats().calls);
      // a foe holding a weapon (its fist), then the first hero
      await page.evaluate(() => {
        const A = [...window.demo.view.actors.actors.values()];
        const f = A.find(a => !a.hero && /thug|knifer|guard|zealot/.test(a.kind || '')) || A.find(a => !a.hero);
        const p = f.group.position; window.__zoom = { k: 6, at: [p.x, f.height * 0.55, p.z] };
      });
      await shot('zoom-foe');
      await page.evaluate(() => {
        const h = [...window.demo.view.actors.actors.values()].find(a => a.hero);
        const p = h.group.position; window.__zoom = { k: 4, at: [p.x, 0.95, p.z] };
      });
      await shot('zoom-hero');
      const heroLod = await page.evaluate(() => [...window.demo.view.actors.actors.values()].filter(a => a.hero).map(a => a.body?.tabard?.lodLevel || 'near'));
      report.push({ when, dev, base, calls, heroLod, errors: errors.slice(0, 8) });
      console.log(when, dev, 'calls', calls, 'heroes', heroLod.join(' '), 'errors', errors.length);
      await ctx.close();
    }
  }
  if (PARTS.includes('fire')) for (const [when, base] of Object.entries(BASES)) for (const [dev, D] of Object.entries(DEVICES)) {
    const ctx = await browser.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.mobile, hasTouch: D.mobile, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}/prototypes/wyrmroad/tests/render-demo.html?ch=siege&n=4&skip=8&foes=12&q=${D.q}&tough=1&exact=1&seed=3&sky=4`);
    await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 });
    await page.waitForFunction(() => window.demo.skyAt, null, { timeout: 120000 });
    for (const [i, ms] of [700, 1500, 2300].entries()) {
      await page.waitForFunction(t => performance.now() - window.demo.skyAt > t, ms, { timeout: 30000 });
      await page.screenshot({ path: `${dir}${when}-${dev}-fire-${i + 1}.png` });
    }
    report.push({ when, dev, part: 'fire', errors: errors.slice(0, 8) });
    console.log(when, dev, 'fire', 'errors', errors.length);
    await ctx.close();
  }
} finally {
  writeFileSync(`${dir}report.json`, JSON.stringify(report, null, 1));
  await browser.close();
}
