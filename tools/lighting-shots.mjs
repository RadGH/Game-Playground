// Lighting round (2026-12-27) — before / after pictures and frame times for the kits' review pages, one script for all.
//   node tools/lighting-shots.mjs --tag=before|after [--only=roadkit,treekit] [--phone=0] [--desktop=0]
//   → <kit>/shots/lighting/<tag>-<view>-<device>.jpg + <kit>/shots/lighting/report-<tag>.json
// Frame time: every requestAnimationFrame callback of a frame is timed, with gl.finish() on the page's WebGL contexts at
// its end (so the GPU's work is in it), summed per frame, over 4 s of the first view; median + 90th percentile.
// Uses the dev server (8401) and the GPU; takes the machine-wide heavy-job lock through the Playwright hook.
// (Eugene Drive has its own look script: prototypes/eugene/tests/look.mjs.)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const tag = arg('tag') || 'look', only = arg('only').split(',').filter(Boolean);
const phone = arg('phone') !== '0', desk = arg('desktop') !== '0';
const BASE = process.env.PG_URL || 'http://localhost:8401/';

// one entry per kit: the page, when it is ready, and the views to take (each: name + a script run in the page)
const KITS = [
  { kit: 'roadkit', url: 'roadkit/', ready: () => window.__rk?.ready, views: [
    { name: 'day', run: () => { window.__rk.setTime(0.42); const r = window.__rk.view.rig; r.mode = 'top'; r.x = 900; r.z = 790; r.dist = 260; r.yaw = -2.2; r.tilt = 0.62; window.__rk.view.placeCamera(); } },
    { name: 'street', run: () => { const r = window.__rk.view.rig; r.x = 872; r.z = 780; r.dist = 60; r.yaw = -2.0; r.tilt = 0.3; window.__rk.view.placeCamera(); } },
    { name: 'dusk', run: () => { window.__rk.setTime(0.745); const r = window.__rk.view.rig; r.x = 900; r.z = 780; r.dist = 260; r.yaw = -2.2; r.tilt = 0.42; window.__rk.view.placeCamera(); } },
    { name: 'night', run: () => { window.__rk.setTime(0.93); const r = window.__rk.view.rig; r.x = 872; r.z = 780; r.dist = 90; r.yaw = -2.0; r.tilt = 0.35; window.__rk.view.placeCamera(); } },
  ] },
  { kit: 'drivekit', url: 'drivekit/', ready: () => document.body.dataset.ready === '1' && window.drivekit, wait: 4000, views: [
    { name: 'day', run: () => {} },
  ] },
  { kit: 'realmkit', url: 'realmkit/?time=10.5', ready: () => document.body.dataset.ready === '1', wait: 6000, views: [
    { name: 'day', run: () => {} },
  ] },
  { kit: 'realmkit', id: 'realmkit-dusk', url: 'realmkit/?time=18.4', ready: () => document.body.dataset.ready === '1', wait: 6000, measure: false, views: [
    { name: 'dusk', run: () => {} },
  ] },
  { kit: 'treekit', url: 'treekit/', ready: () => window.__tk?.ready, wait: 2500, views: [
    { name: 'day', run: () => {} },
    { name: 'fog', run: () => window.__tk.setWeather('fog') },
  ] },
  { kit: 'biomekit', url: 'biomekit/', ready: () => window.__bk?.ready, wait: 2500, views: [
    { name: 'day', run: () => {} },
  ] },
  { kit: 'waterkit', url: 'waterkit/', ready: () => window.__wk?.ready, wait: 2500, views: [
    { name: 'day', run: () => {} },
  ] },
  { kit: 'transitkit', url: 'transitkit/', ready: () => window.__tk?.ready, wait: 3000, views: [
    { name: 'day', run: () => {} },
  ] },
  // Eugene Drive: only its frame cost here (uncapped, same measure as the kits); its pictures come from its own look script
  { kit: 'prototypes/eugene', id: 'eugene', url: 'prototypes/eugene/', ready: () => window.gameEye?.state().mode === 'title', wait: 500, views: [
    { name: 'frame-downtown', run: async () => { const A = window.gameEye.app; A.settings.set('time', 0.45); A.act('play'); A.setPhoto({ tx: -230, tz: 420, ty: 0, x: -230 - Math.sin(200 * Math.PI / 180) * 420, z: 420 + Math.cos(200 * Math.PI / 180) * 420, y: 140 });
      const t0 = performance.now(); while (!A.isReady(-230, 420, 400) && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 250)); await new Promise(r => setTimeout(r, 3000)); } },
    { name: 'frame-street', run: async () => { const A = window.gameEye.app; A.setPhoto({ tx: 0, tz: 60, ty: 2, x: 0 - Math.sin(160 * Math.PI / 180) * 55, z: 60 + Math.cos(160 * Math.PI / 180) * 55, y: 7 });
      const t0 = performance.now(); while (!A.isReady(0, 60, 300) && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 250)); await new Promise(r => setTimeout(r, 3000)); } },
  ] },
  { kit: 'planetkit', url: 'planetkit/', ready: () => window.planetEye?.ready, wait: 5000, views: [
    { name: 'day', run: () => {} },
  ] },
];

// timing hooks, installed before the page's own scripts
const TIMING = () => {
  const ctxs = [];
  const og = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = og.call(this, t, ...a); if (c && /webgl/.test(t) && !ctxs.includes(c)) ctxs.push(c); return c; };
  const raf = window.requestAnimationFrame.bind(window);
  const ft = window.__ft = { on: false, frames: new Map() };
  // GPU time too (EXT_disjoint_timer_query_webgl2 on the biggest WebGL2 canvas): gl.finish() does not always wait
  ft.gpu = []; const pending = [];
  const main = () => ctxs.filter(c => c.getExtension && c instanceof WebGL2RenderingContext).sort((a, b) => b.drawingBufferWidth * b.drawingBufferHeight - a.drawingBufferWidth * a.drawingBufferHeight)[0];
  window.requestAnimationFrame = cb => raf(ts => {
    if (!ft.on) return cb(ts);
    const gl = main(), ext = gl?.getExtension('EXT_disjoint_timer_query_webgl2');
    let q = null; if (ext && !ft.qBusy) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); ft.qBusy = true; }
    const t0 = performance.now(); cb(ts); for (const c of ctxs) c.finish();
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); ft.qBusy = false; pending.push([gl, ext, q]); }
    ft.frames.set(ts, (ft.frames.get(ts) || 0) + performance.now() - t0);
    for (let i = pending.length - 1; i >= 0; i--) { const [g, e, qq] = pending[i]; if (g.getQueryParameter(qq, g.QUERY_RESULT_AVAILABLE)) { if (!g.getParameter(e.GPU_DISJOINT_EXT)) ft.gpu.push(g.getQueryParameter(qq, g.QUERY_RESULT) / 1e6); g.deleteQuery(qq); pending.splice(i, 1); } }
  });
};
const stat = arr => { const s = [...arr].sort((a, b) => a - b); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { frames: s.length, median: q(0.5), p90: q(0.9), mean: s.length ? +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2) : null }; };

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const devices = [desk && ['desktop', { width: 1366, height: 860 }, false], phone && ['phone', { width: 390, height: 844 }, true]].filter(Boolean);
const reports = {};
for (const K of KITS) {
  const id = K.id || K.kit;
  if (only.length && !only.includes(K.kit) && !only.includes(id)) continue;
  const out = `${ROOT}${K.kit}/shots/lighting/`; mkdirSync(out, { recursive: true });
  const report = reports[K.kit] ||= { tag, errors: [], shots: [], frame: {} };
  for (const [dev, vp, mobile] of devices) {
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    page.on('pageerror', e => report.errors.push(`${dev}: pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|games\.radgh\.com|fonts\.g|Failed to load resource/.test(m.text())) report.errors.push(`${dev}: ${m.text()}`); });
    await page.addInitScript(TIMING);
    try {
      await page.goto(BASE + K.url);
      await page.waitForFunction(K.ready, null, { timeout: 240000, polling: 250 });
      await page.waitForTimeout(K.wait || 1500);
      for (const [i, v] of K.views.entries()) {
        await page.evaluate(v.run); await page.waitForTimeout(1500);
        if ((i === 0 || K.measureAll || K.id === 'eugene') && K.measure !== false) {
          await page.evaluate(() => { window.__ft.frames.clear(); window.__ft.gpu.length = 0; window.__ft.on = true; });
          await page.waitForTimeout(4000);
          const [ms, gpu, aoOff] = await page.evaluate(async () => { window.__ft.on = false; const r = [[...window.__ft.frames.values()], [...window.__ft.gpu]];
            // the GPU cost of the ambient shade: the same view with it off for 2 s (then back as it was)
            const L = window.__lighting; let off = null;
            if (L?.aoOn) { await L.setAO(false); window.__ft.gpu.length = 0; window.__ft.on = true; await new Promise(res => setTimeout(res, 2000)); window.__ft.on = false; off = [...window.__ft.gpu]; await L.setAO(true); }
            return [...r, off]; });
          report.frame[`${v.name}-${dev}`] = { ...stat(ms), gpu: stat(gpu), gpuAoOff: aoOff ? stat(aoOff) : null, lighting: await page.evaluate(() => window.__lighting?.stats || null) };
        }
        const name = `${tag}-${v.name}-${dev}.jpg`;
        await page.screenshot({ path: out + name, type: 'jpeg', quality: 84 });
        report.shots.push(name); console.log(K.kit, name, JSON.stringify(report.frame[`${v.name}-${dev}`] || ''));
      }
    } catch (err) { report.errors.push(`${dev}: ${err.message.split('\n')[0]}`); console.warn(id, dev, err.message.split('\n')[0]); }
    await page.close();
  }
  writeFileSync(`${out}report-${tag}.json`, JSON.stringify(report, null, 2));
}
await browser.close();
console.log(JSON.stringify(Object.fromEntries(Object.entries(reports).map(([k, r]) => [k, { frame: r.frame, errors: r.errors.length }])), null, 1));
