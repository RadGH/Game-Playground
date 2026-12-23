// R7 scratch probe: load the playtest's saved two-town region and run a snippet (argv[2] = a module exporting default async (page, h) => …).
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'shots', 'r7', 'probe'); mkdirSync(OUT, { recursive: true });
const phone = process.argv.includes('--phone');
const k = JSON.parse(readFileSync(join(HERE, '..', 'shots', 'r7', process.argv.includes('--save') ? process.argv[process.argv.indexOf('--save') + 1] : 'save-town2-desktop.json'), 'utf8'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
const page = await ctx.newPage();
const errors = []; page.on('console', m => { if (m.type() === 'error' && !/api\/|Failed to load|rgs\.|radgh/.test(m.text())) errors.push(m.text().slice(0, 300)); }); page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 400)));
await page.goto(`http://localhost:8401/prototypes/railbloom/?t=${Date.now()}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
await page.evaluate(async (d) => { const a = window.gameEye.app; a.noAutosave = true; a.settings.daynight = 'day'; await a.host.load(d); a.play(); }, k.save);
await page.waitForTimeout(2500);
const h = { ...k, save: null, phone, cdp: await ctx.newCDPSession(page), shot: (n) => page.screenshot({ path: join(OUT, n + '.png') }), wait: ms => page.waitForTimeout(ms), ev: (f, a) => page.evaluate(f, a),
  scr: (x, z) => page.evaluate(async ([x, z]) => { const { groundY } = await import(new URL('js/render/units.js', location.href).href); const a = window.gameEye.app; const s = a.view.toScreen(x, Math.max(0, groundY(a.mirror.world, x, z)), z); return [s.x, s.y]; }, [x, z]),
  look: async (x, z, d) => { await page.evaluate(([x, z, d]) => { const r = window.gameEye.app.view.rig; r.tx = x; r.tz = z; r.dist = d; window.gameEye.app.view.place(); }, [x, z, d]); await page.waitForTimeout(500); } };
const fn = (await import(pathToFileURL(resolve(process.argv[2])).href)).default;
try { await fn(page, h); } catch (e) { console.log('PROBE FAILED', e.message.slice(0, 600)); }
console.log('errors', errors.length, errors.slice(0, 6));
await browser.close();
