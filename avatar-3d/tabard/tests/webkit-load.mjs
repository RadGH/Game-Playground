// Tabard dressing room loads in WebKit with an iPhone profile (lessons rule 105: Safari ignores an import map that follows
// a module script) and runs the O18 combo rules there: a hood over shoulder guards and the scarf, long hair, a quiver and
// a cape, run + attack — fails on a page error, a failed module, the import map not first, or a page stuck loading.
//   node avatar-3d/tabard/tests/webkit-load.mjs [--base http://localhost:8401]   -> shots/combos/webkit-iphone*.png + .json
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { webkit, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../shots/combos/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const page = await ctx.newPage();
const errors = [], out = { device: 'iPhone 13 (WebKit)', steps: [] };
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|WebGL|GPU/i.test(m.text())) errors.push(m.text()); });
page.on('requestfailed', r => { if (/\.(m?js|json)(\?|$)/.test(r.url())) errors.push(`failed: ${r.url()} ${r.failure()?.errorText || ''}`); });
const t0 = Date.now();
let ok = true;
try {
  await page.goto(`${base}/avatar-3d/tabard/index.html?tab=dress&body=female&set=bare&clip=idle`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 180000 });
  out.steps.push({ step: 'dressing room ready', ms: Date.now() - t0 });
  out.importMapFirst = await page.evaluate(() => { const s = [...document.querySelectorAll('script')]; const im = s.findIndex(x => x.type === 'importmap'), mod = s.findIndex(x => x.type === 'module'); return im >= 0 && (mod < 0 || im < mod); });
  await page.screenshot({ path: `${OUT}webkit-iphone.png` });
  out.combo = await page.evaluate(async () => {
    const a = window.__tabard.actors[0];
    for (const [s, id] of [['head', 'hood_wanderer'], ['shoulders', 'shoulders_goldmane'], ['neck', 'scarf_farm_knit'], ['back', 'cape_wanderer'], ['offhand', 'wpn_quiver_fletcher']]) await a.equip(s, id);
    await a.setLook({ ...(a.look || {}), hair: { id: 'long', color: '#5a3a22' }, hairExtra: { id: 'ribbon', color: '#d9a441' } });
    await a.layers.hair.ready;
    a.play('run', 0); const t = performance.now(); for (let i = 0; i < 120; i++) a.update(1 / 60);
    a.play('attack', 0); for (let i = 0; i < 60; i++) a.update(1 / 60);
    let stacked = 0; a.group.traverse(o => { if (o.isMesh && o.userData.o18base) stacked++; });
    return { msPerFrame: +((performance.now() - t) / 180).toFixed(2), stackedMeshes: stacked, worn: a.worn };
  });
  out.steps.push({ step: 'combo worn, run + attack', ms: Date.now() - t0 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}webkit-iphone-combo.png` });
  if (!out.combo.stackedMeshes) errors.push('the hood was not stacked over the guards (O18 rules did not run)');
} catch (e) { ok = false; errors.push(`script: ${e.message}`); await page.screenshot({ path: `${OUT}webkit-iphone-fail.png` }).catch(() => {}); }
out.errors = errors;
ok = ok && !errors.length && out.importMapFirst;
writeFileSync(`${OUT}webkit-load.json`, JSON.stringify(out, null, 1));
console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(out));
await browser.close();
process.exit(ok ? 0 : 1);
