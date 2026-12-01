// Net Kit — a quick look at one seed's towns and the biome dressing (desktop): node netkit/tests/look.mjs [seed]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const seed = +(process.argv[2] || 7), out = fileURLToPath(new URL('../../test-results/netkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:8401/netkit/?seed=${seed}`); await page.waitForFunction(() => window.__nk?.ready, null, { timeout: 120000 });
const places = await page.evaluate(() => window.__nk.net.places.filter(p => p.radius > 20).map(p => ({ id: p.id, kind: p.kind })));
for (const p of places) { await page.evaluate(([id]) => window.__nk.place(id), [p.id]); await page.waitForTimeout(700); await page.screenshot({ path: `${out}s${seed}-place-${p.kind}-${p.id}.png` }); }
const t0 = Date.now();
await page.evaluate(() => window.__nk.layers({ dress: true }));
await page.waitForFunction(() => window.__nk.dressed(), null, { timeout: 300000 });
console.log('dressing', Date.now() - t0, 'ms', JSON.stringify(await page.evaluate(() => window.__nk.stats().dressing)));
const town = places.find(p => p.kind === 'town');
await page.evaluate(([id]) => window.__nk.place(id, 420), [town.id]); await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}s${seed}-dressed.png` });
console.log('errors', errs);
await browser.close();
