// R7: quick pictures of a fresh region (river close-up, the whole map, night) — for judging the look of water and night.
//   node prototypes/railbloom/tests/r7-look.mjs [tag] [--phone]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const tag = process.argv[2] || 'look', phone = process.argv.includes('--phone');
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r7', 'look'); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })).newPage();
const errors = []; page.on('console', m => { if (m.type() === 'error' && !/api\/|Failed to load|rgs\.|radgh/.test(m.text())) errors.push(m.text().slice(0, 200)); }); page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
await page.goto(`http://localhost:8401/prototypes/railbloom/?t=${Date.now()}`);
await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
await page.evaluate(async () => { const a = window.gameEye.app; await a.host.newGame({ seed: 4242, kind: 'valley', players: [{ id: 'p1', name: 'Mayor' }] }); a.play(); a.noAutosave = true; });
await page.waitForTimeout(2500);
const at = async (x, z, d, name, set = {}) => { await page.evaluate(([x, z, d, set]) => { const a = window.gameEye.app; Object.assign(a.settings, set); a.view.rig.tx = x; a.view.rig.tz = z; a.view.rig.dist = d; a.view.place(); }, [x, z, d, set]); await page.waitForTimeout(1200); await page.screenshot({ path: join(OUT, `${tag}-${name}.png`) }); };
await at(128, 128, 330, 'region', { daynight: 'day' });
await at(170, 118, 70, 'river', { daynight: 'day' });
await at(170, 118, 25, 'river-close', { daynight: 'day' });
await at(143, 111, 80, 'night', { daynight: 'night' });
await at(128, 128, 330, 'night-region', { daynight: 'night' });
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
