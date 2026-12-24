// The games.radgh.com card picture: a real 1280 × 720 screenshot of Phaseglass mid-play (HUD showing), as WebP.
//   node prototypes/phaseglass/tools/card-shot.mjs [--out ../rads-game-server/site/img/phaseglass.webp] [--level three-voices]
// A browser job: one at a time (tools/browser-guard.cjs holds the machine-wide lock through the Playwright hook).
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), arg = n => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const OUT = resolve(arg('--out') || join(HERE, '..', '..', '..', '..', 'rads-game-server', 'site', 'img', 'phaseglass.webp'));
const PNG = join(HERE, '..', 'shots', 'r0', 'card.png'); mkdirSync(dirname(PNG), { recursive: true });
const level = arg('--level') || 'three-voices';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${arg('--base') || 'http://localhost:8401'}/prototypes/phaseglass/?t=${Date.now()}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'warn' || window.gameEye?.state().mode === 'title', null, { timeout: 60000 });
await page.evaluate(level => { const A = window.gameEye.app; A.save.warned = true; for (const l of A.levels) A.save.solved[l.id] ||= { at: 1, moves: 9, seconds: 70 }; A.setSetting('quality', 'high'); A.start(level); }, level);
await page.waitForTimeout(600);
// mid-play: every light most of the way to its place, by real mouse drags (one bud lit, the rest still to do)
const s = await page.evaluate(() => window.gameEye.state());
for (const [i, l] of s.sources.entries()) {
  const a = s.answer[i]; if (!a || l.move === 'fixed') continue;
  const to = [l.sx + (a.sx - l.sx) * 0.86, l.sy + (a.sy - l.sy) * 0.86];
  await page.mouse.move(l.sx, l.sy); await page.mouse.down();
  for (let k = 1; k <= 16; k++) { await page.mouse.move(l.sx + (to[0] - l.sx) * k / 16, l.sy + (to[1] - l.sy) * k / 16); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(200);
}
await page.mouse.move(1100, 620); await page.waitForTimeout(1600);
console.log(JSON.stringify((await page.evaluate(() => window.gameEye.state())).targets));
const png = await page.screenshot({ path: PNG });
const webp = await page.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(img, 0, 0, 1280, 720); return c.toDataURL('image/webp', 0.82).split(',')[1]; }, png.toString('base64'));
writeFileSync(OUT, Buffer.from(webp, 'base64'));
console.log('wrote', OUT, Math.round(Buffer.from(webp, 'base64').length / 1024), 'kB;', PNG);
await browser.close();
