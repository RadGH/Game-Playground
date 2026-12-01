// Spell Lab: run the 10-caster storm (as tests/spellkit.spec.js does) a few times and print which pool ran dry.
//   node avatar-3d/spellkit/tools/storm-steals.mjs [runs]     (dev server on 8401)
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto('http://localhost:8401/avatar-3d/spellkit/index.html?bare=1');
await page.waitForFunction(() => window.__lab?.ready, null, { timeout: 120000 });
for (let run = 0; run < Number(process.argv[2] || 3); run++) {
  const r = await page.evaluate(async () => {
    const L = window.__lab, k = L.kit; L.manual(true); k.clear();
    const pools = { grounds: k.grounds, ribbons: k.ribbons, lights: k.lights };
    for (const [n, p] of Object.entries(k.shells)) pools['shell_' + n] = p;
    for (const [n, p] of Object.entries(k.glows)) pools['glow_' + n] = p;
    const before = Object.fromEntries(Object.entries(pools).map(([n, p]) => [n, p.steals]));
    let done = false; L.storm(10, 10).then(() => { done = true; });
    for (let i = 0; i < 80 && !done; i++) { L.advance(0.25); await new Promise(r => setTimeout(r, 0)); }
    L.advance(14);
    const out = {};
    for (const [n, p] of Object.entries(pools)) { const d = p.steals - before[n]; if (d) out[n] = d; out[n + '_peak'] = p.peak + '/' + p.items.length; }
    return out;
  });
  console.log(JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k, v]) => !k.endsWith('_peak') || Number(String(v).split('/')[0]) >= Number(String(v).split('/')[1]) * 0.8))));
}
await browser.close();
