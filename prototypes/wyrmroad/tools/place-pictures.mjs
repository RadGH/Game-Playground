// R9.6 — a picture of every place on the road map, baked from the game's own street (lessons rule 98: "pictures of the
// game are the game"; the streets are the kits' painted pieces since R6). The map draws each place's marker as a round
// picture of its street (js/ui/map.js), the details panel shows it wide. Runs the real game page in a browser, builds
// each chapter's street with nobody on it, frames it from the fight camera a little way in, and writes
// img/places/<chapter>.webp (320 × 200). Takes the machine-wide heavy lock through the Playwright hook.
//   node prototypes/wyrmroad/tools/place-pictures.mjs [--base http://localhost:8401] [--only id,id]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..');
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401').replace(/\/$/, '');
const ONLY = flag('--only', null)?.split(',');
const OUT = join(GAME, 'img/places');
mkdirSync(OUT, { recursive: true });
const ids = [...JSON.parse(readFileSync(join(GAME, 'data/chapters.json'), 'utf8')).chapters, ...JSON.parse(readFileSync(join(GAME, 'data/acts.json'), 'utf8')).chapters].map(c => c.id).filter(id => !ONLY || ONLY.includes(id));

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${BASE}/prototypes/wyrmroad/?quality=high`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
// an empty stage: no line-up, no screen over the view
await page.evaluate(() => { const app = window.app; app.showcase(null); app.ui.style.display = 'none'; document.querySelectorAll('#wr-note, .tune-panel').forEach(n => n.remove()); });
const done = [];
for (const id of ids) {
  await page.evaluate(async id => {
    const app = window.app, ch = app.data.chapters.chapters.find(c => c.id === id);
    const G = app.sceneG(id); G.camX = Math.min((ch.length || 150) - 12, 14 + (ch.sections?.[1]?.at ?? 30) * 0.5);
    app.view.scenic(false);
    await app.view.setChapter(id);
  }, id);
  await page.waitForFunction(() => !window.app.view.loading, null, { timeout: 120000 });
  await page.waitForTimeout(2200);
  const png = await page.screenshot({ clip: { x: 160, y: 40, width: 960, height: 600 } });
  // to WebP in the page (Playwright writes only PNG / JPEG)
  const b64 = await page.evaluate(async src => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
    const c = document.createElement('canvas'); c.width = 320; c.height = 200;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 320, 200);
    // a night or storm street reads as a dark blot at marker size: lift it toward an even brightness (never above 1.8×)
    const px = g.getImageData(0, 0, 320, 200).data; let L = 0; for (let i = 0; i < px.length; i += 16) L += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    L /= px.length / 16;
    if (L < 0.3) { g.filter = `brightness(${Math.min(1.8, 0.32 / Math.max(0.05, L)).toFixed(2)}) saturate(1.1)`; g.drawImage(img, 0, 0, 320, 200); g.filter = 'none'; }
    return c.toDataURL('image/webp', 0.8).split(',')[1];
  }, png.toString('base64'));
  writeFileSync(join(OUT, `${id}.webp`), Buffer.from(b64, 'base64'));
  done.push(id);
  process.stdout.write(`${id} `);
}
await browser.close();
console.log(`\n${done.length} pictures in img/places${errors.length ? `; page errors: ${errors.slice(0, 5).join(' | ')}` : ''}`);
process.exit(errors.length ? 1 : 0);
