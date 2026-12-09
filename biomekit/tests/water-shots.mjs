// Water scenes (2026-12-08) on the Biome Styles page (Water card) and the Biome Kit page (Biomes → Water): every scene
// (river, pond, lake, sea shore, rain puddles) in four biome + style pairs — together every Biome Styles look — from
// the Shore and the Over-the-water cameras on desktop, one pair of each on a phone, then each scene on the Biome Kit
// page. Zero console errors, nothing wider than the screen, the scene really built. LOOK at the pictures.
//   node biomekit/tests/water-shots.mjs [--base http://localhost:8401] [--devices desktop,phone] [--scenes lake,sea] [--quick]
//   → biomekit/shots/water/<page>-<device>-<scene>-<biome>-<style>-<view>.png + report.json
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), devs = arg('devices', 'desktop,phone').split(','), quick = process.argv.includes('--quick');
const out = fileURLToPath(new URL('../shots/water/', import.meta.url)); mkdirSync(out, { recursive: true });
// [biome, style] pairs per scene; the first pair also goes on the phone
const PAIRS = {
  river: [['meadow', 'plain'], ['tundra', 'watercolour'], ['temperate_deciduous', 'pixel'], ['haunted_marsh', 'moonlit']],
  pond: [['meadow', 'cel'], ['mushroom_forest', 'storybook'], ['frostwood', 'plain'], ['temperate_deciduous', 'ink']],
  lake: [['temperate_deciduous', 'plain'], ['tundra', 'lowpoly'], ['spirit_wood', 'storybook'], ['meadow', 'ps1']],
  sea: [['meadow', 'plain'], ['tropical_rainforest', 'cel'], ['boreal_taiga', 'watercolour'], ['savanna', 'pixel']],
  puddles: [['meadow', 'plain'], ['temperate_deciduous', 'pixel'], ['mountain_rock', 'ink'], ['haunted_marsh', 'moonlit']],
};
const scenes = arg('scenes', Object.keys(PAIRS).join(',')).split(',');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
for (const [dev, cfg] of [['desktop', { viewport: { width: 1400, height: 840 } }], ['phone', { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  if (!devs.includes(dev)) continue;
  const page = await (await browser.newContext(cfg)).newPage();
  page.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
  // ---- Biome Styles
  for (const sc of scenes) for (const [biome, style] of (dev === 'phone' || quick ? PAIRS[sc].slice(0, 1) : PAIRS[sc])) {
    const wx = sc === 'puddles' ? '&weather=rain' : '';
    await page.goto(`${base}/biome-styles/?style=${style}&biome=${biome}&water=${sc}&view=shore&creatures=0${wx}`);
    try { await page.waitForFunction(() => window.__bs?.ready, null, { timeout: 240000 }); }
    catch { errors.push(`styles ${dev} ${sc} ${biome} ${style}: never ready — ${await page.evaluate(() => document.getElementById('loading')?.textContent).catch(() => '?')}`); await page.screenshot({ path: `${out}fail-styles-${dev}-${sc}.png` }); continue; }
    for (const view of dev === 'phone' ? ['shore'] : ['shore', 'over']) {
      if (view !== 'shore') { await page.evaluate(v => window.__bs.set({ view: v }), view); await page.waitForFunction(() => window.__bs.ready); }
      await page.waitForTimeout(1300);
      const name = `styles-${dev}-${sc}-${biome}-${style}-${view}`;
      await page.screenshot({ path: `${out}${name}.png` });
      const r = await page.evaluate(() => ({ built: window.__bs.W.built?.water, style: window.__bs.W.built?.waterStyle, look: window.__bs.W.water?.view?.lookOf?.(window.__bs.W.waterPlan?.kind)?.style ?? null, dressing: window.__bs.W.water?.plan?.counts, note: document.getElementById('water-style')?.textContent, fps: window.__bs.last?.fps, docW: document.documentElement.scrollWidth }));
      report[name] = r;
      if (r.built !== sc) errors.push(`${name}: the scene did not build (${r.built})`);
      if (r.docW > cfg.viewport.width + 1) errors.push(`${name}: page ${r.docW} px wide`);
    }
  }
  if (dev === 'phone') { await page.evaluate(() => document.querySelector('#waters').scrollIntoView()); await page.waitForTimeout(300); await page.screenshot({ path: `${out}styles-phone-card.png` }); }
  // ---- Biome Kit page (Biomes → Water)
  for (const sc of scenes) {
    const [biome] = PAIRS[sc][dev === 'phone' ? 0 : 2];
    await page.goto(`${base}/biomekit/?mode=biome&biome=${biome}&water=${sc}&wview=shore`);
    try { await page.waitForFunction(() => window.__bk?.ready, null, { timeout: 240000 }); }
    catch { errors.push(`kit ${dev} ${sc}: never ready`); await page.screenshot({ path: `${out}fail-kit-${dev}-${sc}.png` }); if (quick) break; continue; }
    await page.waitForTimeout(1300);
    const name = `kit-${dev}-${sc}-${biome}-shore`;
    await page.screenshot({ path: `${out}${name}.png` });
    const r = await page.evaluate(() => ({ water: window.__bk.state.water, built: window.__bk.water?.()?.scene?.id ?? null, docW: document.documentElement.scrollWidth }));
    report[name] = r;
    if (r.built !== sc) errors.push(`${name}: the scene did not build (${r.built})`);
    if (r.docW > cfg.viewport.width + 1) errors.push(`${name}: page ${r.docW} px wide`);
    if (quick) break;
  }
}
writeFileSync(out + 'report.json', JSON.stringify({ errors, report }, null, 1));
console.log('pictures', Object.keys(report).length, 'errors', errors.length, errors.slice(0, 10));
await browser.close();
process.exit(errors.length ? 1 : 0);
