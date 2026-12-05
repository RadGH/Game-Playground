// O9 Crisp textures check (2026-12-05): before / after close-ups and the far-away shimmer measure.
//   node avatar-3d/tabard/tests/crisp-shots.mjs [port=8401]
// → avatar-3d/tabard/shots/crisp/<desktop|phone>_<character|armour|house|rock>_<crisp|smooth>.png, a side-by-side
//   sheet per view (<view>_sheet.png) and shimmer.json. The browser waits for the machine-wide lock (browser-guard).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const [port = '8401'] = process.argv.slice(2);
const OUT = new URL('../shots/crisp/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const URL0 = mode => `http://localhost:${port}/avatar-3d/tabard/tests/crisp-scene.html?tex=${mode}`;
const VIEWS = { desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const SUBJECTS = ['character', 'armour', 'house', 'rock'];
const browser = await chromium.launch();
const errors = [], report = { at: new Date().toISOString(), shimmer: null, filters: {} };
for (const [vname, vopts] of Object.entries(VIEWS)) {
  const ctx = await browser.newContext(vopts); const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${vname}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${vname} console: ${m.text()}`); });
  const tiles = [];
  for (const mode of ['smooth', 'crisp']) {
    await page.goto(URL0(mode));
    await page.waitForFunction(() => window.__crisp?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(800);
    report.filters[`${vname}_${mode}`] = await page.evaluate(() => window.__crisp.sample());
    for (const s of SUBJECTS) {
      await page.evaluate(n => window.__crisp.shot(n), s); await page.waitForTimeout(150);
      const buf = await page.screenshot({ path: new URL(`${vname}_${s}_${mode}.png`, OUT).pathname.replace(/^\/(\w:)/, '$1') });
      tiles.push({ s, mode, b64: buf.toString('base64') });
    }
    if (vname === 'desktop' && mode === 'crisp') {
      // the shimmer check: the same slow pan in Smooth, Crisp (far = blended mips, what ships) and Crisp with nearest mips
      const pan = () => page.evaluate(() => window.__crisp.panMeasure(-1, 1, 60));
      const crisp = await pan();
      await page.evaluate(() => window.__crisp.forceMin(1005)); const crispNearestMip = await pan();   // NearestMipmapLinear
      await page.evaluate(() => window.__crisp.forceMin(1008));
      await page.evaluate(() => window.__crisp.set('smooth')); const smooth = await pan();
      report.shimmer = { pan: '2 m sideways in 60 steps (a slow walk past), looking 70 m away at a row of houses and rocks (480 px wide reads)', smooth, crisp, crispNearestMip,
        note: 'd1 = mean change per frame (0-255); d2 = mean jump off the straight line between neighbouring frames (sparkle)' };
    }
  }
  // the sheet: smooth over crisp, one column per subject
  const w = vname === 'phone' ? 260 : 420;
  await page.setContent(`<body style="margin:0;background:#111;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(4,${w}px);gap:3px">${['smooth', 'crisp'].flatMap(m => SUBJECTS.map(s => { const t = tiles.find(x => x.s === s && x.mode === m); return `<div style="position:relative"><img src="data:image/png;base64,${t.b64}" style="width:${w}px;display:block"><span style="position:absolute;left:6px;top:4px;background:#000b;padding:2px 6px">${s} · ${m === 'crisp' ? 'Crisp' : 'Smooth'}</span></div>`; })).join('')}</div></body>`);
  await page.screenshot({ path: new URL(`${vname}_sheet.png`, OUT).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true });
  await ctx.close();
}
report.errors = errors;
writeFileSync(new URL('shimmer.json', OUT), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.shimmer, null, 1));
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no page errors');
await browser.close();
