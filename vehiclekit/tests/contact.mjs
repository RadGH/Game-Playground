// A contact sheet of the review-page screenshots (looking at 40 pictures one by one is slow): crops the 3D bay of each
// test-results/vehiclekit/<device>-<name>.png into a grid → test-results/vehiclekit/sheet-<n>.png
//   node vehiclekit/tests/contact.mjs [--match desktop-] [--cols 4] [--per 12]
import { chromium } from 'playwright';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const dir = fileURLToPath(new URL('../../test-results/vehiclekit/', import.meta.url));
const match = arg('match', 'desktop-'), cols = +arg('cols', 4), per = +arg('per', 12);
const files = readdirSync(dir).filter(f => f.startsWith(match) && f.endsWith('.png') && !f.startsWith('sheet'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: cols * 360, height: 300 } });
for (let s = 0; s * per < files.length; s++) {
  const list = files.slice(s * per, s * per + per);
  const cells = list.map(f => `<figure><div style="width:350px;height:252px;background:url(data:image/png;base64,${readFileSync(dir + f).toString("base64")}) 0px -43px / 480px auto no-repeat"></div><figcaption>${f}</figcaption></figure>`).join('');
  await page.setContent(`<body style="margin:0;background:#222;color:#ddd;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},360px)">${cells.replaceAll('<figure>', '<figure style="margin:4px">')}</body>`);
  await page.screenshot({ path: `${dir}sheet-${match}${s + 1}.png`, fullPage: true });
  console.log(`sheet-${match}${s + 1}.png`, list.length);
}
await browser.close();
