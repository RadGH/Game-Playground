// One close picture of the page with the camera placed by hand (for checking a model up close).
//   node faunakit/tests/look.mjs "<query>" "<px,py,pz>" "<tx,ty,tz>" <out.png> [wait ms]
import { chromium } from 'playwright';
const [qs, p, t, out, wait = '1500'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1400, height: 820 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto('http://localhost:8401/faunakit/?' + qs);
await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 120000 });
await page.evaluate(([p, t]) => window.__fk.look(p, t), [p.split(',').map(Number), t.split(',').map(Number)]);
await page.waitForTimeout(+wait);
await page.screenshot({ path: out });
console.log('errors', errs.length, errs.slice(0, 3));
await b.close();
