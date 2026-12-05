// Planet Kit — the "land near a town" sweep (M3): from orbit straight down onto the launch site's riverside town, the
// town kept in the middle of the picture: screenshots + frame times at each height, the crack detector over the town,
// and a pop scan along the whole descent (clouds hidden: it judges the ground, the trees, the town and the river).
//   node planetkit/tools/landing.mjs [--device desktop|phone|both] [--quality low|medium|high] [--tag landing] [--no-pops]
// Writes test-results/planetkit/<tag>-<device>-<height>.png, <tag>-<device>-strip.png and <tag>-<device>.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);
const device = arg('device', 'both'), quality = arg('quality', ''), tag = arg('tag', 'landing');
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url));
mkdirSync(out, { recursive: true });
const STOPS = [
  { alt: 400000, label: '400 km', pitch: -1.2 },
  { alt: 60000, label: '60 km', pitch: -0.9 },
  { alt: 12000, label: '12 km', pitch: -0.7 },
  { alt: 3000, label: '3 km', pitch: -0.55 },
  { alt: 900, label: '900 m', pitch: -0.42 },
  { alt: 250, label: '250 m', pitch: -0.32 },
  { alt: 60, label: '60 m', pitch: -0.16 },
];
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

async function run(name) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext(DEVICES[name])).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:8401/planetkit/${quality ? `?quality=${quality}` : ''}`);
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1200);
  const town = await page.evaluate(() => { document.getElementById('panel').classList.add('closed'); window.planetEye.ship({ sunMoves: false }); return window.planetEye.town(); });
  const rows = [];
  for (const s of STOPS) {
    await page.evaluate(v => window.planetEye.view({ town: true, alt: v.alt, pitch: v.pitch, hour: 15.5 }), s);
    const settled = await page.evaluate(() => window.planetEye.settle(120000));
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => window.planetEye.measure(3));
    const nearStats = await page.evaluate(() => window.planetEye.near());
    const file = `${tag}-${name}-${s.label.replace(/[ ,]/g, '')}.png`;
    await page.screenshot({ path: out + file });
    rows.push({ ...s, settled, ...m, near: nearStats, file });
    console.log(`${name} ${s.label.padEnd(7)} work ${m.workMs.toFixed(1)} ms (p95 ${m.workP95.toFixed(1)})  ${m.tris} tris  ${m.calls} draws  chunks ${nearStats.near}/${nearStats.mid} crowns ${nearStats.crowns}${settled ? '' : '  (not settled)'}`);
  }
  // cracks over the town, looking down and across
  const cracks = [];
  for (const v of [{ alt: 3000, pitch: -0.9 }, { alt: 400, pitch: -0.6 }, { alt: 80, pitch: -0.3 }]) {
    await page.evaluate(x => window.planetEye.view({ town: true, ...x }), v);
    await page.evaluate(() => window.planetEye.settle(90000));
    cracks.push({ ...v, ...await page.evaluate(() => window.planetEye.crackScan()) });
  }
  console.log(`${name} cracks: ${cracks.map(c => `${c.alt} m → ${c.holes}`).join(' · ')}`);
  let pops = null;
  if (!flag('no-pops')) {
    await page.evaluate(() => { window.planetEye.view({ town: true, alt: 120000, pitch: -1 }); window.planetEye.tune({ clouds: false }); });
    await page.evaluate(() => window.planetEye.settle(60000));
    pops = await page.evaluate(n => window.planetEye.popScan({ from: 120000, to: 60, steps: n, town: true }), name === 'phone' ? 70 : 100);
    console.log(`${name} pop scan: ${pops.pops} spikes; worst step ${pops.worst.ratio.toFixed(2)}× its neighbours (change ${(pops.worst.d * 100).toFixed(2)}% at ${Math.round(pops.worst.alt)} m)`);
  }
  errors.push(...await page.evaluate(() => window.planetEye.errors.slice()));
  const imgs = rows.map(r => `data:image/png;base64,${readFileSync(out + r.file).toString('base64')}`);
  const strip = await browser.newPage({ viewport: { width: name === 'phone' ? 1800 : 2400, height: 400 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:grid;grid-template-columns:repeat(${name === 'phone' ? 7 : 4},1fr);gap:6px;padding:6px;font:600 15px system-ui;color:#eee">${rows.map((r, i) => `<figure style="margin:0;position:relative"><img src="${imgs[i]}" style="width:100%;display:block;border-radius:6px"><figcaption style="position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000">${r.label} · ${r.workMs.toFixed(1)} ms</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300);
  await strip.screenshot({ path: `${out}${tag}-${name}-strip.png`, fullPage: true });
  const report = { device: name, town, rows, cracks, pops: pops && { spikes: pops.pops, worst: pops.worst, diffs: pops.diffs }, errors };
  writeFileSync(`${out}${tag}-${name}.json`, JSON.stringify(report, null, 1));
  console.log(`${name}: town ${town?.preset} · errors ${errors.length}${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  return report;
}
const reports = [];
for (const d of device === 'both' ? ['desktop', 'phone'] : [device]) reports.push(await run(d));
process.exit(reports.some(r => r.errors.length || r.cracks.some(c => c.holes > 0)) ? 1 : 0);
