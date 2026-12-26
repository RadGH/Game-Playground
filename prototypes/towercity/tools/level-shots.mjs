// Tower City — real in-game pictures (lessons rule 98): each level's card (art/levels/<id>.webp, 640 x 360) and the
// games.radgh.com card (rads-game-server site/img/towercity.webp, 1280 x 720). The builder plays a run on each level,
// the HUD is hidden, the game's own camera frames the tower. One browser (the machine-wide lock).
//   node prototypes/towercity/tools/level-shots.mjs [--base http://localhost:8401] [--card-level riverbank]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'art', 'levels'); mkdirSync(OUT, { recursive: true });
const CARD = join(ROOT, '..', '..', '..', 'rads-game-server', 'site', 'img', 'towercity.webp');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => console.log('page error', String(e).slice(0, 200)));
  await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('towercity.save', JSON.stringify({ helped: true, settings: { sound: 'off', quality: 'high' } })); });
  await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/towercity/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
  const levels = await page.evaluate(() => window.gameEye.app.book.levels.map(l => l.id));
  const grab = async (w, h) => {
    await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; document.querySelector('.uk-toasts')?.remove(); });
    await page.waitForTimeout(1500);
    const png = (await page.screenshot({ type: 'png', timeout: 180000 })).toString('base64');
    const data = await page.evaluate(async ([png, w, h]) => { const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); return c.toDataURL('image/webp', 0.82); }, [png, w, h]);
    await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
    return Buffer.from(data.split(',')[1], 'base64');
  };
  for (const id of levels) {
    await page.evaluate(lv => window.gameEye.app.startRun({ level: lv, mode: 'free', seed: 38 }), id);
    await page.evaluate(() => window.gameEye.app.advance(150)); await page.waitForTimeout(500);
    const buf = await grab(640, 360); writeFileSync(join(OUT, `${id}.webp`), buf); console.log(id, buf.length, 'bytes', JSON.stringify(await page.evaluate(() => ({ top: window.gameEye.state().top, result: !!window.gameEye.state().result }))));
    if (id === arg('--card-level', 'plain')) { const card = await grab(1280, 720); writeFileSync(CARD, card); console.log('card', CARD, card.length, 'bytes'); }
  }
} finally { await browser.close(); }
