// Planet Kit — the altitude sweep: screenshots + honest frame times at 2 m, 200 m, 5 km, 50 km, 300 km and 2,000 km on
// a desktop-sized and a phone-sized page, plus the crack detector and the pop detector. Needs the dev server (8401).
//   node planetkit/tools/sweep.mjs [--device desktop|phone|both] [--quality low|medium|high] [--no-pops] [--tag name]
// Writes test-results/planetkit/<tag>-<device>-<height>.png, <tag>-<device>-strip.png and <tag>-<device>.json.
// Browsers take the machine-wide heavy lock (tools/browser-guard.cjs, via the patched Playwright) — run one at a time.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);
const device = arg('device', 'both'), quality = arg('quality', ''), tag = arg('tag', 'sweep');
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url));
mkdirSync(out, { recursive: true });

const STOPS = [
  { alt: 2, label: '2 m', pitch: -0.06 },
  { alt: 200, label: '200 m', pitch: -0.12 },
  { alt: 5000, label: '5 km', pitch: -0.2 },
  { alt: 50000, label: '50 km', pitch: -0.3 },
  { alt: 300000, label: '300 km', pitch: -0.55 },
  { alt: 2000000, label: '2,000 km', pitch: -1.35 },
];
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

async function run(name) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] });
  const page = await (await browser.newContext(DEVICES[name])).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const url = `http://localhost:8401/planetkit/${quality ? `?quality=${quality}` : ''}`;
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  const startMs = Date.now() - t0;
  const tier = await page.evaluate(() => window.planetEye.tier);
  await page.evaluate(() => { document.getElementById('panel').classList.add('closed'); });
  const rows = [];
  for (const s of STOPS) {
    await page.evaluate(v => window.planetEye.view({ alt: v.alt, pitch: v.pitch, hour: 16.5 }), s);
    const settled = await page.evaluate(() => window.planetEye.settle(90000));
    await page.waitForTimeout(600);                        // new pieces finish growing in
    const m = await page.evaluate(() => window.planetEye.measure(3));
    const file = `${tag}-${name}-${s.label.replace(/[ ,]/g, '')}.png`;
    await page.screenshot({ path: out + file });
    rows.push({ ...s, settled, ...m, file });
    console.log(`${name} ${s.label.padEnd(9)} work ${m.workMs.toFixed(1)} ms (p95 ${m.workP95.toFixed(1)})  frame ${m.frameMs.toFixed(1)} ms  ${m.tris} tris  ${m.calls} draws  level ${m.level}${settled ? '' : '  (not settled)'}`);
  }
  // cracks: looking down and across at several heights
  const cracks = [];
  for (const v of [{ alt: 2, pitch: -0.5 }, { alt: 200, pitch: -0.9 }, { alt: 5000, pitch: -0.6 }, { alt: 50000, pitch: -1.0 }, { alt: 300000, pitch: -1.5 }, { alt: 1500, pitch: -0.15 }]) {
    await page.evaluate(x => window.planetEye.view(x), v);
    await page.evaluate(() => window.planetEye.settle(60000));
    const c = await page.evaluate(() => window.planetEye.crackScan());
    cracks.push({ ...v, ...c });
  }
  console.log(`${name} cracks: ${cracks.map(c => `${c.alt} m → ${c.holes} of ${c.onPlanet}`).join(' · ')}`);
  let pops = null;
  if (!flag('no-pops')) {
    // the pop scan judges the GROUND's detail changes: clouds are hidden (flying through a cloud layer is a big, real
    // change of picture that would read as a pop)
    await page.evaluate(() => { window.planetEye.view({ alt: 400000, hour: 15 }); window.planetEye.tune({ clouds: false }); });
    await page.evaluate(() => window.planetEye.settle(60000));
    pops = await page.evaluate(n => window.planetEye.popScan({ from: 400000, to: 3, steps: n, pitch: -0.25 }), name === 'phone' ? 110 : 160);
    console.log(`${name} pop scan: ${pops.pops} spikes; worst step ${pops.worst.ratio.toFixed(2)}× its neighbours (change ${(pops.worst.d * 100).toFixed(2)}% at ${Math.round(pops.worst.alt)} m)`);
  }
  const pageErrors = await page.evaluate(() => window.planetEye.errors.slice());
  errors.push(...pageErrors);
  // the strip: every height side by side, labelled
  const imgs = rows.map(r => `data:image/png;base64,${readFileSync(out + r.file).toString('base64')}`);
  const strip = await browser.newPage({ viewport: { width: name === 'phone' ? 1560 : 2400, height: name === 'phone' ? 620 : 300 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:flex;gap:6px;padding:6px;font:600 15px system-ui;color:#eee">${rows.map((r, i) => `<figure style="margin:0;flex:1;position:relative"><img src="${imgs[i]}" style="width:100%;display:block;border-radius:6px"><figcaption style="position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000">${r.label} · ${r.workMs.toFixed(1)} ms</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300);
  await strip.screenshot({ path: `${out}${tag}-${name}-strip.png`, fullPage: true });
  const report = { device: name, tier, url, startMs, rows, cracks, pops: pops && { spikes: pops.pops, worst: pops.worst, steps: pops.diffs.length, diffs: pops.diffs }, errors };
  writeFileSync(`${out}${tag}-${name}.json`, JSON.stringify(report, null, 1));
  console.log(`${name}: first view ready in ${(startMs / 1000).toFixed(1)} s · errors ${errors.length}${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  return report;
}

const reports = [];
for (const d of device === 'both' ? ['desktop', 'phone'] : [device]) reports.push(await run(d));
const bad = reports.some(r => r.errors.length || r.cracks.some(c => c.holes > 0));
process.exit(bad ? 1 : 0);
