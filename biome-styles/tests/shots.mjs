// Pictures of Biome Styles: every style × two biomes, desktop + phone, with zero console errors (lessons rule 37), the
// phone layout check (nothing wider than the screen, no title= tooltips) and each style's cost (fps, draw calls,
// triangles). Then the hero cameras: Third and First person in a few styles, the ranger walked with the real keys
// (W held), checks that the camera is above the ground and outside every trunk / rock, the ranger's feet and every large
// animal on the ground. LOOK at them.
//   node biome-styles/tests/shots.mjs [--base http://localhost:8401] [--styles cel,ink] [--biomes a,b] [--devices desktop,phone] [--view walk]
//        [--hero-styles plain,cel,pixel,ps1,watercolour] [--cams third,first] [--hero-biomes meadow] [--only hero|styles]
//   → biome-styles/shots/<device>-<biome>-<style>.png, <device>-<biome>-<cam>-<style>.png  (*.png are not committed) + shots/costs.json
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const styles = arg('styles', 'cel,ink,watercolour,lowpoly,pixel,ps1,storybook,moonlit,plain').split(',');
const biomes = arg('biomes', 'temperate_deciduous,mushroom_forest').split(',');
const devs = arg('devices', 'desktop,phone').split(',');
const view = arg('view', 'walk');
const heroStyles = arg('hero-styles', 'plain,cel,lowpoly,pixel,ps1,watercolour,moonlit').split(',');
const cams = arg('cams', 'third,first').split(',');
const heroBiomes = arg('hero-biomes', 'meadow,temperate_deciduous').split(',');
const only = arg('only', '');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], costs = {};
const ready = page => page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 });
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 820 } }], ['phone', { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 400)}`); });
  if (only !== 'hero') for (const biome of biomes) {
    let first = true;
    for (const style of styles) {
      const t0 = Date.now();
      if (first) {
        await page.goto(`${base}/biome-styles/?style=${style}&biome=${biome}&view=${view}`);
        first = false;
      } else await page.evaluate(s => window.__bs.set({ style: s }), style);
      await ready(page);
      await page.waitForTimeout(style === styles[0] ? 4000 : 1800);   // a few fps samples (longer after a page load: shaders compile)
      const name = `${dev}-${biome}-${style}`;
      await page.screenshot({ path: `${out}${name}.png`, fullPage: dev === 'phone' && style === styles[0] && biome === biomes[0] });
      const st = await page.evaluate(() => window.__bs.stats());
      costs[name] = { fps: Math.round(st.fps), calls: st.calls, triangles: st.triangles, passes: st.passes, picture: st.picture, animals: st.animals };
      console.log(name, `${((Date.now() - t0) / 1000).toFixed(1)}s`, JSON.stringify(costs[name]));
    }
  }
  // ---- the hero cameras: walk with the real keys, then check the camera and the feet
  if (only !== 'styles') for (const biome of heroBiomes) {
    await page.goto(`${base}/biome-styles/?style=${heroStyles[0]}&biome=${biome}&cam=${cams[0]}`);
    await ready(page);
    await page.waitForTimeout(2500);
    for (const cam of cams) {
      await page.evaluate(c => window.__bs.set({ cam: c }), cam);
      for (const style of heroStyles) {
        await page.evaluate(s => window.__bs.set({ style: s }), style);
        await ready(page);
        // stand 9 m from a large animal, facing it (so the picture shows one); else the usual spot
        const start = await page.evaluate(() => {
          const b = window.__bs.creatures()[0];
          if (!b) { window.__bs.place(2, 34, 0.15); return [2, 34]; }
          const x = b.x + 6, z = b.z + 7; window.__bs.place(x, z, Math.atan2(-(b.x - x), -(b.z - z)));
          const p = window.__bs.play().hero; return [p[0], p[2]];
        });
        // the real keys: hold W (forward) a moment, a touch of D, then stand (lessons rule 31)
        await page.mouse.move(500, 400);
        await page.keyboard.down('KeyW'); await page.waitForTimeout(1100);
        await page.keyboard.down('KeyD'); await page.waitForTimeout(350); await page.keyboard.up('KeyD');
        await page.keyboard.up('KeyW'); await page.waitForTimeout(700);
        const info = await page.evaluate(() => window.__bs.play());
        const beasts = await page.evaluate(() => window.__bs.creatures());
        const name = `${dev}-${biome}-${cam}-${style}`;
        await page.screenshot({ path: `${out}${name}.png` });
        const st = await page.evaluate(() => window.__bs.stats());
        costs[name] = { fps: Math.round(st.fps), calls: st.calls, triangles: st.triangles, passes: st.passes, picture: st.picture, animals: st.animals, large: st.large };
        const walked = Math.hypot(info.hero[0] - start[0], info.hero[2] - start[1]);
        console.log(name, JSON.stringify(costs[name]), 'walked', walked.toFixed(2), 'cam above ground', info.aboveGround.toFixed(2), 'boom', info.boom.toFixed(2));
        if (walked < 1) errors.push(`${name}: the ranger did not walk with W (${walked.toFixed(2)} m)`);
        if (info.aboveGround < 0.2) errors.push(`${name}: camera ${info.aboveGround.toFixed(2)} m above the ground`);
        if (info.insideCollider) errors.push(`${name}: camera inside a ${info.insideCollider}`);
        if (Math.abs(info.heroGround) > 0.1) errors.push(`${name}: ranger's feet ${info.heroGround.toFixed(2)} m off the ground`);
        for (const b of beasts) if (Math.abs(b.y - b.ground) > 0.05) errors.push(`${name}: ${b.kind} ${(b.y - b.ground).toFixed(2)} m off the ground`);
      }
    }
    // smoothness (the recurring jitter bug): walk straight on, sample the camera every frame; its speed must stay steady
    for (const cam of cams) {
      await page.evaluate(c => window.__bs.set({ cam: c, style: 'plain' }), cam);
      await ready(page);
      await page.evaluate(() => window.__bs.place(2, 34, 0.15));
      await page.waitForTimeout(1500);   // the boom eases out from close after a place: let it settle first
      await page.keyboard.down('KeyW'); await page.waitForTimeout(900);
      // each frame's own dt and positions, recorded inside the frame loop (camera speed = how far it moved / that frame's dt)
      const sm = await page.evaluate(() => new Promise(res => {
        const P = window.__bs.PLAY; P.trace = [];
        setTimeout(() => { const t = P.trace; P.trace = null; const v = [];
          for (let i = 1; i < t.length; i++) v.push(Math.hypot(t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]) / t[i][0]);
          res(v); }, 1200);
      }));
      await page.keyboard.up('KeyW');
      const mean = sm.reduce((a, b) => a + b, 0) / sm.length, worst = Math.max(...sm.map(v => Math.abs(v - mean)));
      console.log(`${dev}-${biome}-${cam} camera speed while walking: mean ${mean.toFixed(2)} m/s, worst frame off by ${worst.toFixed(2)} m/s (${sm.length} frames)`);
      if (mean < 0.8) errors.push(`${dev} ${cam}: camera hardly moved while walking (${mean.toFixed(2)} m/s)`);
      if (worst > mean * 0.1) errors.push(`${dev} ${cam}: camera speed jumps (worst ${worst.toFixed(2)} vs mean ${mean.toFixed(2)} m/s)`);
    }
    // the boom against a trunk: the ranger stands with a tree right behind him — the camera must come in, not go inside
    if (cams.includes('third')) {
      await page.evaluate(() => window.__bs.set({ cam: 'third', style: 'cel' }));
      await ready(page);
      const tree = await page.evaluate(() => {
        const cols = window.__bs.W.plan.colliders.filter(c => c.kind === 'tree' && c.r > 0.4 && Math.hypot(c.x, c.z) < 45);
        const t = cols[0]; if (!t) return null;
        const yaw = 0.6, d = t.r + 0.9;         // the camera sits toward (sin yaw, cos yaw) from him: put the trunk there
        window.__bs.place(t.x - Math.sin(yaw) * d, t.z - Math.cos(yaw) * d, yaw);
        return t;
      });
      if (tree) {
        await page.waitForTimeout(900);
        const info = await page.evaluate(() => window.__bs.play());
        await page.screenshot({ path: `${out}${dev}-${biome}-third-tree.png` });
        console.log(`${dev}-${biome} trunk behind the ranger: boom ${info.boom.toFixed(2)} m, inside ${info.insideCollider}, above ground ${info.aboveGround.toFixed(2)}`);
        if (info.insideCollider) errors.push(`${dev}: camera inside a trunk behind the ranger`);
        if (info.boom > 2.2) errors.push(`${dev}: the boom did not come in for a trunk behind the ranger (${info.boom.toFixed(2)} m)`);
      }
    }
    // creatures off: none built, no cost
    await page.evaluate(() => window.__bs.set({ creatures: false }));
    await page.waitForTimeout(700);
    const off = await page.evaluate(() => window.__bs.stats().creatures);
    console.log(`${dev} creatures off`, JSON.stringify(off));
    if (off.animals || off.groups) errors.push(`${dev}: creatures off still has ${off.animals} animals`);
    await page.evaluate(() => window.__bs.set({ creatures: true }));
    await ready(page);
  }
  if (dev === 'phone') {
    const lay = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, titles: document.querySelectorAll('[title]').length }));
    console.log('phone layout', JSON.stringify(lay));
    if (lay.wide || lay.titles) errors.push('phone layout: ' + JSON.stringify(lay));
  }
  await page.close();
}
writeFileSync(out + 'costs.json', JSON.stringify(costs, null, 1));
console.log('errors', errors.length, errors.slice(0, 20));
await browser.close();
process.exitCode = errors.length ? 1 : 0;
