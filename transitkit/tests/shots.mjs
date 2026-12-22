// Transit Kit — pictures to look at (not a gate): the valley on desktop and phone, a ghost being laid (ok and too
// sharp), the profile strip, close-ups of a bridge, a truss, a portal, stations and trains of each kind, frame stats and
// the 5 km draw-call check. node transitkit/tests/shots.mjs [--only=name,name] [--readme: also the README's JPEGs in shots/] → test-results/transitkit/*.png + report.json
// Uses the dev server (8401) and the GPU; takes the machine-wide heavy-job lock through the Playwright hook.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = fileURLToPath(new URL('../../test-results/transitkit/', import.meta.url)); mkdirSync(out, { recursive: true });
const BASE = process.env.TK_URL || 'http://localhost:8401/transitkit/';
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = n => !only.length || only.includes(n);
const report = { errors: [], shots: [] };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const open = async (vp, extra = {}) => {
    const page = await browser.newPage({ viewport: vp, ...extra });
    page.on('pageerror', e => report.errors.push(String(e.message)));
    page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
    await page.goto(BASE + (extra.query || ''));
    await page.waitForFunction(() => window.__tk?.ready, null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    return page;
  };
  const README = ['desktop-overview', 'desktop-laid-profile', 'close-lake-truss', 'close-regional-portal', 'close-regional-bridge', 'train-highspeed', 'train-maglev', 'close-hyperloop', 'station-regional', 'close-tram', 'phone-touch-drag', 'desktop-ghost-too-sharp'];
  const readmeDir = fileURLToPath(new URL('../shots/', import.meta.url));
  const shot = async (page, name) => {
    await page.screenshot({ path: out + name + '.png' }); report.shots.push(name); console.log(name);
    if (process.argv.includes('--readme') && README.includes(name)) await page.screenshot({ path: readmeDir + name + '.jpg', type: 'jpeg', quality: 72 });
  };
  const cam = (page, x, z, dist, yaw, tilt) => page.evaluate(([x, z, d, y, t]) => { const r = window.__tk.view.rig; r.x = x; r.z = z; r.dist = d; if (y != null) r.yaw = y; if (t != null) r.tilt = t; window.__tk.view.placeCamera(); }, [x, z, dist, yaw, tilt]);

  // ---------------- desktop
  const d = await open({ width: 1366, height: 860 });
  if (want('desktop')) await shot(d, 'desktop-overview');
  report.desktop = await d.evaluate(() => window.__tk.stats());
  if (want('ghost')) {
    await d.evaluate(() => window.__tk.lay({ x: 20, z: 60, heading: 0 }, { x: 110, z: 58 }, 'regional'));
    await d.waitForTimeout(300); await shot(d, 'desktop-ghost-ok');
    await d.evaluate(() => window.__tk.lay({ x: 40, z: 76, heading: 0 }, { x: 43, z: 80 }, 'highspeed'));
    await d.waitForTimeout(300); await shot(d, 'desktop-ghost-too-sharp');
    await d.evaluate(() => { window.__tk.lay({ x: 20, z: 60, heading: 0 }, { x: 110, z: 58 }, 'regional'); window.__tk.commit(); });
    await d.waitForTimeout(500); await shot(d, 'desktop-laid-profile');
  }
  if (want('close')) {
    // a regional line straight over the lake: long water = a steel truss
    await d.evaluate(() => { window.__tk.lay({ x: 28, z: 103, heading: 0 }, { x: 86, z: 100 }, 'regional'); window.__tk.commit(); window.__tk.select(null); });
    await d.waitForTimeout(400);
    const g = await d.evaluate(() => window.__tk.graph.edges().map(e => ({ id: e.id, kind: e.kind, pts: e.pts.filter((p, i) => i % 4 === 0).map((p, i) => [p.x, p.z, e.kinds[i * 4]]) })));
    const find = (kind, k) => { for (const e of g) if (e.kind === kind) { const p = e.pts.find(q => q[2] === k); if (p) return p; } return null; };
    const close = async (name, p, dist = 14, yaw, tilt) => { if (!p) { console.log('no', name); return; } await cam(d, p[0], p[1], dist, yaw, tilt); await d.waitForTimeout(500); await shot(d, name); };
    await close('close-regional-bridge', find('regional', 'bridge'), 16, -0.6, 0.6);
    await close('close-regional-portal', (() => { for (const e of g) if (e.kind === 'regional') { const i = e.pts.findIndex(q => q[2] === 'tunnel'); if (i > 0) return e.pts[i - 2]; } })(), 9, -2.4, 0.55);
    await close('close-highspeed-bridge', find('highspeed', 'bridge'), 14, -0.9, 0.62);
    await close('close-lake-truss', [54, 102], 16, -0.5, 0.55);
    await close('close-maglev', find('maglev', 'bridge'), 12, -0.8, 0.6);
    await close('close-hyperloop', find('hyperloop', 'ground'), 10, 0.4, 0.7);
    await close('close-tram', find('tram', 'ground'), 9, -1.2, 0.9);
    const st = await d.evaluate(() => window.__tk.graph.stations().map(s => ({ name: s.name, x: s.x, z: s.z, kind: s.kind })));
    for (const k of ['regional', 'metro', 'tram', 'maglev', 'highspeed']) { const s = st.find(q => q.kind === k); if (s) await close('station-' + k, [s.x, s.z], 9, -0.9, 0.75); }
    // trains: follow one per kind for a moment
    for (const k of ['regional', 'highspeed', 'maglev', 'tram', 'hyperloop', 'metro']) {
      const p = await d.evaluate(kind => window.__tk.runner.poses().find(q => q.kind === kind && !q.hidden && q.car === 0), k);
      if (p) await close('train-' + k, [p.x, p.z], 5, -0.7, 0.6);
    }
  }
  if (want('perf')) {
    report.perfLine = await d.evaluate(() => window.__tk.perfLine());
    await cam(d, 64, 64, 150, -Math.PI / 2, 0.96);
    await d.waitForTimeout(2500);
    report.desktopTop = await d.evaluate(() => window.__tk.stats());
    await shot(d, 'desktop-top');
  }
  await d.close();

  // ---------------- phone
  if (want('phone')) {
    const p = await open({ width: 390, height: 664 }, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await shot(p, 'phone-overview');
    await p.evaluate(() => window.__tk.lay({ x: 20, z: 60, heading: 0 }, { x: 90, z: 70 }, 'regional'));
    await p.waitForTimeout(300); await shot(p, 'phone-ghost');
    await p.evaluate(() => { window.__tk.commit(); });
    await p.waitForTimeout(400); await shot(p, 'phone-profile');
    await p.evaluate(() => { window.__tk.select(null); window.__tk.tool('line'); });
    await p.waitForTimeout(300); await shot(p, 'phone-lines');
    // a real finger: CDP touch start → moves → end with the Track tool lays a track (lessons 30)
    await p.evaluate(() => { window.__tk.tool('track'); window.__tk.select(null); });
    const before = await p.evaluate(() => window.__tk.graph.edges().length);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touch('touchStart', 60, 420);
    for (let k = 1; k <= 12; k++) { await touch('touchMove', 60 + k * 22, 420 - k * 9); await p.waitForTimeout(16); }
    await shot(p, 'phone-touch-drag');
    await touch('touchEnd', 0, 0);
    await p.waitForTimeout(300);
    report.phoneTouchLaid = (await p.evaluate(() => window.__tk.graph.edges().length)) > before;
    await shot(p, 'phone-touch-laid');
    report.phone = await p.evaluate(() => ({ ...window.__tk.stats(), sideways: document.documentElement.scrollWidth > innerWidth }));
    await p.close();
  }
} finally {
  await browser.close();
  writeFileSync(out + 'report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
}
