// Close looks at the birds for checking by eye (desktop): any number of shots in one browser.
//   node faunakit/tests/bird-look.mjs <out-dir> "<name>|<query>|<px,py,pz>|<tx,ty,tz>|<wait ms>" …   (camera optional: "-")
//   e.g. "neck-crow|view=birds&kind=crow&scale=same|-2.5,0.7,1.6|-1.7,0.55,0|1500"
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, ...jobs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const phone = process.env.PHONE === '1';
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage(phone ? { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1400, height: 820 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
for (const j of jobs) {
  const [name, qs, p, t, wait = '1500'] = j.split('|');
  await page.goto('http://localhost:8401/faunakit/?' + qs);
  await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 180000 });
  if (p && p !== '-') await page.evaluate(([p, t]) => window.__fk.look(p, t), [p.split(',').map(Number), t.split(',').map(Number)]);
  await page.waitForTimeout(+wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  const s = await page.evaluate(() => ({ stats: window.__fk.stats(), titled: document.querySelectorAll('[title]').length, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
  console.log(name, JSON.stringify(s).slice(0, 220));
}
console.log('errors', errs.length, errs.slice(0, 4));
await b.close();
