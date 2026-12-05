// Measure Fellhost's army renderer on the tech page: each army size on a desktop and a phone-sized page.
//   node prototypes/fellhost/tools/measure-army.mjs [--sizes 200,600,1200,2000] [--secs 8] [--only desktop|phone] [--shots]
// Uses headless Chromium on this PC's GPU (the browser guard swaps in ANGLE / D3D11 and takes the machine-wide lock).
// The frame cap is lifted (--disable-frame-rate-limit, --disable-gpu-vsync) so frame times are real work, not 16.7 ms.
// A "phone" run is a 402×780 page at 3× pixels with the phone tier settings AND the processor slowed 4× — the RTX
// graphics card is not slowed, so phone GPU numbers here are optimistic; docs/ARMY-TECH.md says how to read them.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const sizes = arg('sizes', '200,600,1200,2000').split(',').map(Number);
const secs = +arg('secs', 8);
const only = arg('only', null);
const shots = process.argv.includes('--shots');
const VIEW = arg('view', 'battle');
const base = arg('base', 'http://localhost:8401/prototypes/fellhost/tech.html');
const OUT = new URL('../shots/tech/', import.meta.url); mkdirSync(OUT, { recursive: true });

const DEVICES = [
  { name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1, q: 'desktop', cpu: 1 },
  { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, q: 'phone', cpu: 4, mobile: true },
].filter(d => !only || d.name === only);

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-unsafe-webgpu'] });
const results = [];
for (const d of DEVICES) {
  const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  if (d.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu }); }
  const t0 = Date.now();
  await page.goto(`${base}?q=${d.q}&n=${sizes[0]}`);
  await page.waitForFunction(() => window.techEye?.ready, null, { timeout: 240000 });
  const loadMs = Date.now() - t0;
  const bake = (await page.evaluate(() => window.techEye.state())).bake;
  for (const n of sizes) {
    await page.evaluate(([n, v]) => { window.techEye.setCount(n); window.techEye.view(v); }, [n, VIEW]);
    await page.waitForTimeout(3500);    // armies close in
    const r = await page.evaluate(s => window.techEye.measure(s), secs);
    results.push({ device: d.name, n, view: VIEW, ...r });
    console.log(`${d.name.padEnd(8)} ${String(n).padStart(5)} soldiers: ${r.fps.toFixed(0).padStart(4)} fps, frame ${r.frameMs.toFixed(1)} ms (p95 ${r.p95Ms.toFixed(1)}), cpu ${r.cpuMs.toFixed(1)} ms (sim ${r.simMs.toFixed(1)}, near ${r.nearMs.toFixed(1)}, tiers ${r.tierMs.toFixed(1)}), gpu ${r.gpuMs == null ? '-' : r.gpuMs.toFixed(1)} ms, draws ${r.draws}, tris ${r.triangles}, near/mid/far ${r.near}/${r.mid}/${r.far} (+${r.blend} blending, ${r.culled} out of view)`);
    if (shots) await page.screenshot({ path: fileURLToPath(new URL(`${d.name}-${n}.png`, OUT)) });
  }
  // the big area attacks on the biggest army: how long a frame with them takes
  await page.evaluate(() => { window.techEye.chain(); window.techEye.breath(); });
  await page.waitForTimeout(400);
  const fxr = await page.evaluate(() => window.techEye.measure(2.5));
  results.push({ device: d.name, n: sizes.at(-1), fx: true, ...fxr });
  console.log(`${d.name.padEnd(8)} with lightning + fire: ${fxr.fps.toFixed(0)} fps, frame ${fxr.frameMs.toFixed(1)} ms (p95 ${fxr.p95Ms.toFixed(1)})`);
  if (shots) {
    await page.evaluate(() => window.techEye.setTiers(true)); await page.waitForTimeout(600);
    await page.screenshot({ path: fileURLToPath(new URL(`${d.name}-tiers.png`, OUT)) });
    await page.evaluate(() => window.techEye.setTiers(false));
    for (const v of ['close', 'wide']) { await page.evaluate(v => window.techEye.view(v), v); await page.waitForTimeout(700); await page.screenshot({ path: fileURLToPath(new URL(`${d.name}-${v}.png`, OUT)) }); }
  }
  results.push({ device: d.name, loadMs, bake, errors });
  console.log(`${d.name}: page ready in ${(loadMs / 1000).toFixed(1)} s, ${errors.length} errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}
await b.close();
writeFileSync(new URL(`measure-${VIEW}.json`, OUT), JSON.stringify(results, null, 1));
