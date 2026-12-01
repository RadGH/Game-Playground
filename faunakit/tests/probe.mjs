// Load one view and print its console errors and how long it took to be ready (a quick check while working).
//   node faunakit/tests/probe.mjs "view=camels&mode=walk"
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1400, height: 820 } });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
p.on('pageerror', e => console.log('pageerror', e.message));
const t0 = Date.now();
await p.goto('http://localhost:8401/faunakit/?' + process.argv[2]);
for (let i = 0; i < 60; i++) { await p.waitForTimeout(1000); const r = await p.evaluate(() => [window.__fk?.ready, document.getElementById('loading').textContent]); if (r[0]) { console.log('ready', (Date.now() - t0) / 1000, JSON.stringify(await p.evaluate(() => window.__fk.stats())).slice(0, 600)); break; } if (i % 10 === 9) console.log(i, r); }
await b.close();
