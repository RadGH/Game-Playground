// House Kit — Crownmarch R9 (2026-12-18) pictures: every late-age building close up (3/4) and from a strategy camera,
// a building site's stages, the glow at night, every weapon top close up on a grid tower, the wall tiers 1-5 and their
// gates, the era looks. Review page (dev server 8401, ?mode=late). Pictures: prototypes/crownmarch/tests/shots/r9/hk-*.png
//   node housekit/tests/late-shots.mjs [--only buildings,stages,night,tops,walls,era]
// (Playwright's browser goes through tools/browser-guard.cjs: the machine-wide heavy-job lock, the GPU.)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.HK_BASE || 'http://localhost:8401/housekit/';
const OUT = new URL('../../prototypes/crownmarch/tests/shots/r9/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const arg = k => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const only = (arg('--only') || 'buildings,stages,night,tops,walls,era').split(',');
const IDS = ['factory', 'advlab', 'sparkworks', 'bombworks', 'helipad', 'robotworks', 'lighttower', 'atomplant', 'sunplant', 'starfurnace', 'startower', 'riftengine', 'plantyard'];
const TOPS = ['gatling', 'machinegun', 'whirlwind', 'cannon', 'rocket', 'laser', 'implosion', 'concussion', 'concussion2', 'coil1', 'coil2', 'coil3', 'flak1', 'flak2', 'flak3'];
const at = i => [(i % 5 - 2) * 18, Math.floor(i / 5) * 18];             // page-late.js lineup spots
const jobs = [];
if (only.includes('buildings')) {
  jobs.push({ q: 'mode=late&lview=lineup', vp: [1366, 860], cams: [{ name: 'hk-buildings-strategy', t: [0, 0, 24], p: [-40, 95, -60] }] });
  jobs.push({ q: 'mode=late&lview=lineup', vp: [900, 640], cams: IDS.flatMap((id, i) => { const [x, z] = at(i), tall = id === 'lighttower' || id === 'startower' || id === 'riftengine' || id === 'factory'; return [
    { name: `hk-b-${id}-34`, t: [x, tall ? 6 : 3.5, z], p: [x - 13, tall ? 13 : 10, z - 19] },
    { name: `hk-b-${id}-strategy`, t: [x, 2, z], p: [x - 22, 48, z - 34] }]; }) });
}
if (only.includes('stages')) for (const s of [1, 2, 3, 4]) jobs.push({ q: `mode=late&lview=building&lb=factory&lstage=${s}`, vp: [900, 640], cams: [{ name: `hk-site-factory-stage${s}`, t: [0, 4, 0], p: [-16, 14, -20] }] });
if (only.includes('stages')) jobs.push({ q: 'mode=late&lview=building&lb=riftengine&lstage=3&lboxes=1', vp: [900, 640], cams: [{ name: 'hk-site-riftengine-stage3-colliders', t: [0, 4, 0], p: [-16, 14, -20] }] });
if (only.includes('night')) jobs.push({ q: 'mode=late&lview=lineup&light=night', vp: [1366, 860], cams: [
  { name: 'hk-night-glow', t: [0, 4, 30], p: [-30, 40, -20] },
  ...['lighttower', 'riftengine', 'starfurnace'].map(id => { const [x, z] = at(IDS.indexOf(id)); return { name: `hk-night-${id}`, t: [x, 6, z], p: [x - 13, 13, z - 19] }; })] });
if (only.includes('tops')) for (const body of ['steel', 'energy']) {
  const ts = TOPS.map((top, i) => { const cx = -30 + ((i % 5) * 3 + 0.5) * 4, cz = -18 + (Math.floor(i / 5) * 3 + 0.5) * 4; return { top, cx, cz }; });
  jobs.push({ q: `mode=late&lview=towers&lbody=${body}`, vp: [1366, 860], cams: [{ name: `hk-tops-${body}-strategy`, t: [-4, 6, -4], p: [-26, 62, -62] }] });
  if (body === 'steel') jobs.push({ q: `mode=late&lview=towers&lbody=${body}`, vp: [640, 520], cams: ts.map(({ top, cx, cz }) => ({ name: `hk-top-${top}`, t: [cx, 11.5, cz], p: [cx - 4.5, 15.5, cz - 6.5] })) });
}
if (only.includes('tops')) jobs.push({ q: 'mode=late&lview=towers&lbody=castle', vp: [900, 640], cams: [{ name: 'hk-tops-castle-body', t: [-18, 9, -12], p: [-34, 24, -34] }] });
if (only.includes('walls')) jobs.push({ q: 'mode=late&lview=walls', vp: [1366, 860], cams: [
  { name: 'hk-walls-tiers-strategy', t: [0, 3, 0], p: [-10, 62, -78] },
  { name: 'hk-walls-steel-34', t: [-60 + 3 * 24 + 10, 4, -8], p: [-60 + 3 * 24 - 2, 13, -26] },
  { name: 'hk-walls-energy-34', t: [-60 + 4 * 24 + 10, 4, -8], p: [-60 + 4 * 24 - 2, 13, -26] },
  { name: 'hk-walls-joins-castle-steel-energy', t: [-60 + 17 * 4, 4, 12], p: [-60 + 17 * 4 - 8, 16, -6] },
  { name: 'hk-walls-steel-energy-back', t: [-60 + 3 * 24 + 14, 4, -8], p: [-60 + 3 * 24 + 30, 14, 10] }] });
if (only.includes('era')) jobs.push({ q: 'mode=late&lview=lineup', vp: [1366, 860], cams: [
  { name: 'hk-era-looks', t: [0, 4, 56], p: [-20, 34, 22] },
  { name: 'hk-era-steam', t: [-27, 5, 56], p: [-44, 17, 34] },
  { name: 'hk-era-villa-mansion', t: [-18, 7, 68], p: [-6, 22, 40] },
  { name: 'hk-era-lightning', t: [27, 6, 56], p: [10, 20, 32] }] });

const browser = await chromium.launch();
const errors = [], report = [];
try {
  for (const j of jobs) {
    const ctx = await browser.newContext({ viewport: { width: j.vp[0], height: j.vp[1] }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${j.q}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${j.q}: ${m.text()}`); });
    await page.goto(BASE + '?' + j.q);
    await page.waitForFunction(() => window.__hk?.ready && window.__hk.late?.built(), null, { timeout: 120000 });
    await page.addStyleTag({ content: '#labels{display:none!important}' });
    await page.waitForTimeout(1200);
    for (const c of j.cams) {
      await page.evaluate(({ t, p }) => { const h = window.__hk; h.controls.target.set(...t); h.camera.position.set(...p); h.controls.update(); }, c);
      await page.waitForTimeout(500);
      await page.locator('#stage').screenshot({ path: new URL(c.name + '.png', OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
      report.push(c.name); console.log('shot', c.name);
    }
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(new URL('hk-report.json', OUT), JSON.stringify({ shots: report, errors }, null, 1));
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : '0 errors');
