// Realm Kit W5 — a quick look at the weather's numbers in the page (debugging aid): node realmkit/tools/w5-debug.mjs "js expression"
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await page.goto('http://localhost:8401/realmkit/?seed=1&time=11&day=0&clock=0&wx=live' + (process.env.QUERY || ''));
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
for (const expr of process.argv.slice(2)) { const r = await page.evaluate(new Function('return (async () => (' + expr + '))()')); console.log(expr.slice(0, 80), '→', JSON.stringify(r)); }
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
console.log('errors', errs);
await browser.close();
