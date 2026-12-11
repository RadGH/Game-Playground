// Realm Kit — glue fell-look.mjs frames into one strip: node realmkit/tools/fell-strip.mjs <prefix> <first> <last> <out>
//   e.g. desk-6-jeep-small 7 13 desk-strip-jeep-sapling.jpg   (in test-results/realmkit/fell/; takes the heavy-job lock)
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const DIR = fileURLToPath(new URL('../../test-results/realmkit/fell/', import.meta.url));
const [prefix, a, b, out] = process.argv.slice(2);
const urls = [];
for (let k = +a; k <= +b; k++) urls.push('data:image/jpeg;base64,' + readFileSync(`${DIR}${prefix}-${String(k).padStart(2, '0')}.jpg`).toString('base64'));
const browser = await chromium.launch();
const page = await browser.newPage();
const data = await page.evaluate(async urls => {
  const ims = await Promise.all(urls.map(async u => { const im = new Image(); im.src = u; await im.decode(); return im; }));
  const w = 560, h = Math.round(ims[0].height * w / ims[0].width);
  const c = document.createElement('canvas'); c.width = w * ims.length; c.height = h; const g = c.getContext('2d');
  ims.forEach((im, i) => { g.drawImage(im, i * w, 0, w, h); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(i * w + 6, h - 30, 66, 22); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText((i * 0.43).toFixed(1) + ' s', i * w + 12, h - 14); });
  return c.toDataURL('image/jpeg', 0.85);
}, urls);
writeFileSync(DIR + out, Buffer.from(data.split(',')[1], 'base64'));
await browser.close();
console.log(DIR + out);
