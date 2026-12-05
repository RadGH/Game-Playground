// The games.radgh.com card picture: a real 1280×720 moment of a ~600-soldier battle (charge + chain lightning), WebP.
//   node prototypes/fellhost/tools/card-shot.mjs <out.webp>
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const out = process.argv[2] || 'fellhost.webp';
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:8401/prototypes/fellhost/?battle=600');
await page.waitForFunction(() => window.gameEye?.state().mode === 'battle' || window.gameEye?.state().screen === 'battle', null, { timeout: 300000 });
await page.waitForTimeout(3000);
await page.evaluate(() => window.gameEye.app.giveOrder('charge'));
await page.waitForTimeout(5500);
await page.evaluate(() => { window.gameEye.battle().input.cast = 0; });
await page.waitForTimeout(350);
const png = await page.screenshot();
const webp = await page.evaluate(async b64 => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(img, 0, 0, 1280, 720);
  return c.toDataURL('image/webp', 0.86).split(',')[1];
}, png.toString('base64'));
writeFileSync(out, Buffer.from(webp, 'base64'));
writeFileSync(out.replace(/\.webp$/, '.png'), png);
console.log('saved', out, 'errors', errors.length, errors.slice(0, 2).join(' | '));
await b.close();
