// Road Kit — pictures to LOOK at (not a gate): the town from above and from the street, close-ups of junctions,
// bridges, signs and signals, desktop (1366×860) and phone (390×844), frame stats, 0 console errors expected.
//   node roadkit/tests/look.mjs [--only=a,b] [--tag=r1]   → roadkit/shots/<tag>-*.png + report-<tag>.json
// Uses the dev server (8401) and the GPU; takes the machine-wide heavy-job lock through the Playwright hook.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const BASE = process.env.RK_URL || 'http://localhost:8401/roadkit/';
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const only = arg('only').split(',').filter(Boolean), tag = arg('tag') || 'look';
const want = n => !only.length || only.some(o => n.startsWith(o));
const report = { errors: [], shots: [], stats: {} };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (vp, query = '', extra = {}) => {
  const page = await browser.newPage({ viewport: vp, ...extra });
  page.on('pageerror', e => report.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  await page.goto(BASE + query);
  await page.waitForFunction(() => window.__rk?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  return page;
};
const shot = async (page, name) => { await page.waitForTimeout(350); await page.screenshot({ path: out + `${tag}-${name}.jpg`, type: 'jpeg', quality: 82 }); report.shots.push(name); console.log(name); };
const cam = (page, x, z, dist, yaw, tilt) => page.evaluate(([x, z, d, y, t]) => { const r = window.__rk.view.rig; r.mode = 'top'; r.x = x; r.z = z; r.dist = d; if (y != null) r.yaw = y; if (t != null) r.tilt = t; window.__rk.view.placeCamera(); }, [x, z, dist, yaw, tilt]);
const extraSteps = (await import('./look-steps.mjs').catch(() => ({ steps: [] }))).steps || [];
try {
  const d = await open({ width: 1366, height: 860 });
  const nodes = await d.evaluate(() => window.__rk.net.nodes().map(n => ({ id: n.id, x: n.x, z: n.z, type: n.type, control: n.control, legs: n.legs })));
  const find = c => nodes.find(c);
  if (want('overview')) { await cam(d, 900, 800, 900, -Math.PI / 2, 0.85); await shot(d, 'desktop-overview'); }
  if (want('town')) { await cam(d, 900, 790, 260, -2.2, 0.62); await shot(d, 'desktop-town'); }
  if (want('signal')) { const n = find(n => n.control === 'signal' && n.legs === 4) || find(n => n.control === 'signal'); if (n) { await cam(d, n.x, n.z, 70, -2.0, 0.5); await shot(d, 'signal-junction'); await cam(d, n.x, n.z, 120, -Math.PI / 2, 1.5607); await shot(d, 'signal-overhead'); } }
  if (want('stop')) { const n = find(n => n.control === 'allstop') || find(n => n.control === 'stop-minor'); if (n) { await cam(d, n.x, n.z, 55, -0.7, 0.55); await shot(d, 'stop-junction'); } }
  if (want('roundabout')) { const n = find(n => n.type === 'roundabout'); if (n) { await cam(d, n.x, n.z, 110, -1.2, 0.75); await shot(d, 'roundabout'); } }
  if (want('bridge')) {
    const b = await d.evaluate(() => { for (const e of window.__rk.net.edges()) { const sp = e.spans.find(s => s.kind === 'bridge' && s.s1 - s.s0 > 30); if (sp) { const p = window.__rk.net.pointAt(e, (sp.s0 + sp.s1) / 2); return { x: p.x, z: p.z, h: p.heading, name: e.name }; } } return null; });
    if (b) { await cam(d, b.x, b.z, 90, b.h + 1.2, 0.35); await shot(d, 'bridge'); }
  }
  if (want('street')) { await d.evaluate(() => { window.__rk.setCam('chase'); }); await d.waitForTimeout(800); await shot(d, 'street-chase'); await d.evaluate(() => window.__rk.setCam('top')); }
  for (const st of extraSteps) if (want(st.name)) { await st.run(d, { cam, shot, nodes, report }); }
  if (want('hw')) {
    // the town's freeway: the diamond, a gantry, the tunnel portal, the bridges
    const spots = await d.evaluate(() => {
      const net = window.__rk.net, out = {};
      for (const e of net.edges()) {
        for (const sp of e.spans) {
          const mid = net.pointAt(e, (sp.s0 + sp.s1) / 2), a = net.pointAt(e, sp.s0);
          if (sp.kind === 'tunnel' && !out.portal && sp.s0 > 1) out.portal = { x: a.x, z: a.z, h: a.heading };
          if (sp.kind === 'bridge' && sp.s1 - sp.s0 > 100 && !out.bigBridge) out.bigBridge = { x: mid.x, z: mid.z, h: mid.heading, len: sp.s1 - sp.s0 };
          if (sp.kind === 'bridge' && e.kind === 'freeway' && sp.s1 - sp.s0 < 80 && !out.fwBridge) out.fwBridge = { x: mid.x, z: mid.z, h: mid.heading };
        }
      }
      return out;
    });
    await cam(d, 878, 270, 700, -Math.PI / 2, 1.0); await shot(d, 'hw-diamond');
    await cam(d, 878, 270, 260, -2.4, 0.5); await shot(d, 'hw-diamond-low');
    if (spots.portal) { await cam(d, spots.portal.x - Math.cos(spots.portal.h) * 30, spots.portal.z - Math.sin(spots.portal.h) * 30, 70, spots.portal.h, 0.25); await shot(d, 'hw-portal'); }
    if (spots.bigBridge) { await cam(d, spots.bigBridge.x, spots.bigBridge.z, spots.bigBridge.len * 1.4, spots.bigBridge.h + 1.4, 0.3); await shot(d, 'hw-valley-bridge'); }
    if (spots.fwBridge) { await cam(d, spots.fwBridge.x, spots.fwBridge.z, 120, spots.fwBridge.h + 1.2, 0.35); await shot(d, 'hw-river-bridge'); }
    const g = await d.evaluate(() => { const n = window.__rk.net.nodes().find(n => n.type === 'flow'); return n && { x: n.x, z: n.z }; });
    if (g) { await cam(d, g.x, g.z, 90, -0.3, 0.3); await shot(d, 'hw-gore'); }
  }
  if (want('traffic')) {
    await d.waitForTimeout(6000);
    const n = (await d.evaluate(() => window.__rk.net.nodes().filter(n => n.control === 'signal' && n.legs === 4)))[0];
    if (n) { await cam(d, n.x, n.z, 75, -2.0, 0.45); await shot(d, 'traffic-signal'); }
    const ra = await d.evaluate(() => window.__rk.net.nodes().find(n => n.type === 'roundabout'));
    if (ra) { await cam(d, ra.x, ra.z, 80, -1.0, 0.6); await shot(d, 'traffic-roundabout'); }
    await cam(d, 878, 270, 300, -2.4, 0.5); await shot(d, 'traffic-freeway');
    await d.evaluate(() => window.__rk.setOverlay(true)); await d.waitForTimeout(2500);
    await cam(d, 900, 760, 650, -Math.PI / 2, 1.1); await shot(d, 'traffic-overlay');
    await d.evaluate(() => window.__rk.setOverlay(false));
    report.stats.traffic = await d.evaluate(() => window.__rk.traffic.stats);
  }
  if (want('xing')) {
    // a level crossing: wait for a train to come, look from the road
    const c = await d.evaluate(() => { const c = window.__rk.rail.crossings[0]; const e = window.__rk.net.edge(c.road); const p = window.__rk.net.pointAt(e, c.sRoad); return { x: c.x, z: c.z, h: p.heading, id: c.id }; });
    await cam(d, c.x, c.z, 60, c.h + 2.4, 0.38); await shot(d, 'xing-idle');
    await d.waitForFunction(id => window.__rk.rail.state[id]?.gate > 0.9, c.id, { timeout: 240000 }).catch(() => {});
    await cam(d, c.x, c.z, 45, c.h + 2.5, 0.3); await shot(d, 'xing-train');
  }
  if (want('views')) {
    // a person beside a house, a parked car and a street tree (game-standards §16.2 scale check), driving, dusk, a wet night
    await d.evaluate(() => window.__rk.setCam('walk')); await d.waitForTimeout(600);
    await d.keyboard.down('KeyW'); await d.waitForTimeout(2500); await d.keyboard.up('KeyW'); await d.waitForTimeout(500);
    await shot(d, 'views-walk');
    await d.evaluate(() => window.__rk.setCam('chase')); await d.waitForTimeout(500);
    await d.keyboard.down('KeyW'); await d.waitForTimeout(4000); await d.keyboard.up('KeyW');
    await shot(d, 'views-drive');
    await d.evaluate(() => window.__rk.setCam('top'));
    await d.evaluate(() => window.__rk.setTime(0.745)); await cam(d, 900, 780, 260, -2.2, 0.42); await shot(d, 'views-dusk');
    await d.evaluate(() => { window.__rk.setTime(0.95); window.__rk.setWet(true); }); await cam(d, 872, 780, 90, -2.0, 0.35); await shot(d, 'views-wet-night');
    await d.evaluate(() => { window.__rk.setTime(0.42); window.__rk.setWet(false); });
  }
  if (want('perf')) {
    // game-standards §16.4: same place, same camera, one switch off at a time, measured twice
    await cam(d, 900, 790, 300, -2.2, 0.55);
    const measure = async () => { await d.waitForTimeout(3500); return d.evaluate(() => { const t0 = performance.now(); return new Promise(res => { let n = 0; const ts = []; let last = performance.now(); const f = () => { const now = performance.now(); ts.push(now - last); last = now; if (++n < 120) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res(+ts[60].toFixed(1)); } }; requestAnimationFrame(f); void t0; }); }); };
    const rows = [];
    rows.push(['all on', await measure(), await measure()]);
    for (const [k, off] of [['shadows', 'off'], ['decals', false], ['trees', false], ['props', false], ['town', false], ['glow', false]]) {
      const was = await d.evaluate(k => window.__rkSettings[k], k);
      await d.evaluate(([k, v]) => { window.__rkSettings[k] = v; window.__rk.applySettings(k); }, [k, off]);
      rows.push([k + ' off', await measure(), await measure()]);
      await d.evaluate(([k, v]) => { window.__rkSettings[k] = v; window.__rk.applySettings(k); }, [k, was]);
    }
    report.perf = rows; console.log(JSON.stringify(rows));
  }
  if (want('night')) { await d.evaluate(() => window.__rk.setTime(0.93)); const n = find(n => n.control === 'signal'); if (n) { await cam(d, n.x, n.z, 120, -2.0, 0.6); await shot(d, 'night-junction'); } await d.evaluate(() => window.__rk.setTime(0.42)); }
  report.stats.desktop = await d.evaluate(() => window.__rk.stats());
  await d.close();
  if (want('gallery')) {
    const p = await open({ width: 1366, height: 860 }, '?scene=interchanges');
    const spots = await p.evaluate(() => window.__rk.spots);
    for (const [k, at] of Object.entries(spots)) {
      await cam(p, at[0], at[1], k === 'stack' || k === 'cloverleaf' ? 1500 : 1000, -Math.PI / 2, 1.1); await shot(p, 'ic-' + k);
      await cam(p, at[0], at[1], k === 'stack' ? 600 : 380, -2.3, 0.55); await shot(p, 'ic-' + k + '-low');
    }
    report.stats.gallery = await p.evaluate(() => window.__rk.stats());
    await p.close();
  }
  if (want('rails')) {
    // Transit Kit's signalled freight network (R4)
    const p = await browser.newPage({ viewport: { width: 1366, height: 860 } });
    p.on('pageerror', e => report.errors.push('rails pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') report.errors.push('rails: ' + m.text()); });
    await p.goto(BASE.replace('roadkit/', 'transitkit/network.html'));
    await p.waitForFunction(() => window.__tkn?.ready, null, { timeout: 120000 });
    await p.click('#speed'); await p.click('#speed'); await p.waitForTimeout(7000); await p.click('#speed');
    await shot(p, 'rails-overview');
    const tc = (x, z, d, y, t) => p.evaluate(([x, z, d, y, t]) => { const r = window.__tkn.view.rig; r.x = x; r.z = z; r.dist = d; r.yaw = y; r.tilt = t; window.__tkn.view.placeCamera(); }, [x, z, d, y, t]);
    await tc(40, 54, 16, -2.2, 0.5); await shot(p, 'rails-junction');
    await tc(56, 54, 12, -0.8, 0.45); await shot(p, 'rails-diamond');
    // a train on the move, seen from beside the line
    const tr = await p.evaluate(() => { const ps = window.__tkn.ops.poses(); const t = window.__tkn.ops.T.find(t => t.state === 'run' && t.v > 0.2) || window.__tkn.ops.T[0]; const q = ps.find(x => x.line === t.id && x.car === 2) || ps[0]; return { x: q.x, z: q.z, h: q.heading }; });
    await tc(tr.x, tr.z, 3.2, tr.h + 1.3, 0.3); await shot(p, 'rails-train');
    report.stats.rails = await p.evaluate(() => window.__tkn.stats());
    await p.close();
  }
  if (want('phone')) {
    const p = await open({ width: 390, height: 844 }, '', { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await shot(p, 'phone-start');
    const n = (await p.evaluate(() => window.__rk.net.nodes().find(n => n.control === 'signal')));
    if (n) { await cam(p, n.x, n.z, 90, -2.0, 0.55); await shot(p, 'phone-junction'); }
    await p.evaluate(() => window.__rk.setCam('chase')); await p.waitForTimeout(800); await shot(p, 'phone-chase');
    report.stats.phone = await p.evaluate(() => window.__rk.stats());
    report.sideScroll = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await p.close();
  }
} finally {
  await browser.close();
  writeFileSync(out + `report-${tag}.json`, JSON.stringify(report, null, 1));
  console.log('errors:', report.errors.length, report.errors.slice(0, 8));
  console.log(JSON.stringify(report.stats));
}
