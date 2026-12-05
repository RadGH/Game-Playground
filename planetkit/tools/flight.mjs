// Planet Kit — the scripted flight in a real browser: the autopilot flies the ship from the launch pad on Tellmor into
// orbit, across to Ossel and down onto it, with time sped up where the flight allows. At every stage it pauses, lets
// the ground finish building, takes a picture, then measures frame times while flying on. Zero errors expected.
//   node planetkit/tools/flight.mjs [--device desktop|phone|both] [--quality low|medium|high] [--tag flight]
// Writes test-results/planetkit/<tag>-<device>-<nn>-<stage>.png, <tag>-<device>-strip.png and <tag>-<device>.json.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const device = arg('device', 'both'), quality = arg('quality', ''), tag = arg('tag', 'flight');
const out = fileURLToPath(new URL('../../test-results/planetkit/', import.meta.url));
mkdirSync(out, { recursive: true });
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
// extra pictures during the climb, by height above the ground
const CLIMB_SHOTS = [1500, 12000, 45000];
// a camera per stage: distance behind the ship (m) and how far above it (radians)
const CAM = { pad: { dist: 34, pitch: 0.28 }, liftoff: { dist: 40, pitch: 0.2 }, ascent: { dist: 60, pitch: 0.15 }, 'coast-ap': { dist: 80, pitch: 0.3 }, circularize: { dist: 80, pitch: 0.3 },
  'wait-phase': { dist: 120, pitch: 0.35 }, transfer: { dist: 120, pitch: 0.2 }, 'coast-moon': { dist: 70, look: 'moon' }, correct: { dist: 70, look: 'moon' },
  'coast-pe': { dist: 70, look: 'moon' }, capture: { dist: 120, pitch: 0.3 }, deorbit: { dist: 120, pitch: 0.3 }, land: { dist: 60, pitch: 0.25 }, landed: { dist: 36, pitch: 0.22 } };

async function run(name) {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext(DEVICES[name])).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:8401/planetkit/${quality ? `?quality=${quality}` : ''}`);
  await page.waitForFunction(() => window.planetEye?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(1200);                       // the start-up cover fades out
  await page.evaluate(() => { document.getElementById('panel').classList.add('closed'); window.planetEye.ship({ sunMoves: false, hour: 15.5 }); });
  const shots = [], timing = [];
  let n = 0;
  async function shot(stage) {
    const st0 = await page.evaluate(() => window.planetEye.state().ship);
    await page.evaluate(c => window.planetEye.ship({ pause: true, cam: { look: null, ...c } }), CAM[stage] || CAM.ascent);
    const settled = await page.evaluate(() => window.planetEye.settle(60000));
    await page.evaluate(() => window.planetEye.draw());
    const file = `${tag}-${name}-${String(n++).padStart(2, '0')}-${stage}.png`;
    await page.screenshot({ path: out + file });
    await page.evaluate(() => window.planetEye.ship({ pause: false }));
    const m = await page.evaluate(() => window.planetEye.measure(1.5));
    const row = { stage, file, settled, body: st0.body, alt: Math.round(st0.alt), speed: Math.round(st0.speed), ...m };
    shots.push(row);
    console.log(`${name} ${stage.padEnd(12)} ${st0.body.padEnd(6)} alt ${String(Math.round(st0.alt)).padStart(9)} m  speed ${String(Math.round(st0.speed)).padStart(5)} m/s  work ${m.workMs.toFixed(1)} ms (p95 ${m.workP95.toFixed(1)})  ${m.tris} tris`);
  }
  await shot('pad');
  await page.evaluate(() => window.planetEye.ship({ autopilot: 'moon' }));
  let last = 'pad', climb = 0;
  const t0 = Date.now();
  for (;;) {
    await page.waitForTimeout(250);
    const s = await page.evaluate(() => { const st = window.planetEye.state(); return { ...st.ship, warp: st.warp, work: st.workMs }; });
    timing.push({ phase: s.phase, warp: s.warp, work: s.work });
    if (s.phase && s.phase !== last) { last = s.phase; await shot(s.phase); }
    if (s.phase === 'ascent' && climb < CLIMB_SHOTS.length && s.alt > CLIMB_SHOTS[climb]) { climb++; await shot('ascent'); }
    if (s.phase === 'landed' || (!s.autopilot && s.phase && s.phase !== 'orbit' && s.landed && s.body === 'moon')) break;
    if (s.phase === 'missed') { errors.push('the autopilot missed the moon'); break; }
    if (Date.now() - t0 > 45 * 60e3) { errors.push(`flight timed out in ${s.phase}`); break; }
  }
  const fin = await page.evaluate(() => window.planetEye.state().ship);
  errors.push(...await page.evaluate(() => window.planetEye.errors.slice()));
  if (!(fin.landed && fin.body === 'moon')) errors.push(`did not end landed on the moon (${fin.body}, landed ${fin.landed})`);
  if (fin.hardLandings) errors.push(`${fin.hardLandings} hard landing(s)`);
  // the strip
  const imgs = shots.map(r => `data:image/png;base64,${readFileSync(out + r.file).toString('base64')}`);
  const cols = name === 'phone' ? 8 : 4;
  const strip = await browser.newPage({ viewport: { width: name === 'phone' ? 1800 : 2400, height: 400 } });
  await strip.setContent(`<body style="margin:0;background:#0b0f14;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px;font:600 15px system-ui;color:#eee">${shots.map((r, i) => `<figure style="margin:0;position:relative"><img src="${imgs[i]}" style="width:100%;display:block;border-radius:6px"><figcaption style="position:absolute;left:8px;top:6px;text-shadow:0 1px 3px #000">${i + 1}. ${r.stage} · ${r.body} · ${r.alt < 1000 ? r.alt + ' m' : Math.round(r.alt / 1000) + ' km'} · ${r.workMs.toFixed(1)} ms</figcaption></figure>`).join('')}</body>`);
  await strip.waitForTimeout(300);
  await strip.screenshot({ path: `${out}${tag}-${name}-strip.png`, fullPage: true });
  const works = timing.map(t => t.work).filter(Boolean).sort((a, b) => a - b);
  const report = { device: name, minutes: +((Date.now() - t0) / 60000).toFixed(1), final: fin, shots, workP95WholeFlight: works[Math.floor(works.length * 0.95)] || 0, errors };
  writeFileSync(`${out}${tag}-${name}.json`, JSON.stringify(report, null, 1));
  console.log(`${name}: ${report.minutes} min, ended ${fin.landed ? 'landed' : 'flying'} on ${fin.body}, touchdown ${fin.impact.toFixed(2)} m/s · errors ${errors.length}${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  return report;
}

const reports = [];
for (const d of device === 'both' ? ['desktop', 'phone'] : [device]) reports.push(await run(d));
process.exit(reports.some(r => r.errors.length) ? 1 : 0);
