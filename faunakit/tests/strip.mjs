// A side-on frame strip of one view in slow motion (checking a gait against how real animals move).
//   node faunakit/tests/strip.mjs "<query>" "<px,py,pz>" "<tx,ty,tz>" <out-prefix> [frames=6] [gap ms=120]
// → <out-prefix>-strip.png (the frames side by side)
import { chromium } from 'playwright';
const [qs, p, t, out, n = '6', gap = '120'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1400, height: 820 } });
await page.goto('http://localhost:8401/faunakit/?' + qs);
await page.waitForFunction(() => window.__fk?.ready, null, { timeout: 120000 });
await page.evaluate(([p, t]) => window.__fk.look(p, t), [p.split(',').map(Number), t.split(',').map(Number)]);
await page.waitForTimeout(1200);
const shots = [];
const box = await page.locator('#stage').boundingBox(), w = Math.min(box.width, box.height) * 0.9;
const clip = { x: box.x + (box.width - w) / 2, y: box.y + (box.height - w) / 2, width: w, height: w };
for (let i = 0; i < +n; i++) { shots.push((await page.screenshot({ clip })).toString('base64')); await page.waitForTimeout(+gap); }
const html = `<body style="margin:0;display:flex;background:#111">${shots.map(s => `<img src="data:image/png;base64,${s}" style="width:${Math.floor(100 / shots.length)}vw">`).join('')}</body>`;
const sp = await b.newPage({ viewport: { width: 1800, height: Math.ceil(1800 / +n) } });
await sp.setContent(html); await sp.waitForTimeout(300);
await sp.screenshot({ path: out + '-strip.png' });
await b.close();
console.log(out + '-strip.png');
