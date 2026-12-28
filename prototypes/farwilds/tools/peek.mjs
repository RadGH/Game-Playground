// Far Wilds dev helper: one picture of a page (a kit review page or the game) — node prototypes/farwilds/tools/peek.mjs <url> <out.png> [waitMs] [phone]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
const [url, out, wait = '6000', phone] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await p.goto(url);
await p.waitForTimeout(Number(wait));
await p.screenshot({ path: out });
console.log('errors:', errs.length, errs.slice(0, 5).join(' | '));
await b.close();
