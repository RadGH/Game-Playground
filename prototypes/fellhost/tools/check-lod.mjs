// Reports #274 / #275 (owner 2026-12-05: "The distance LOD for humans is unrecognizable"; "LOD corpses are still standing
// up"): a 600-soldier test battle frozen, the camera put 20 / 50 / 100 / 200 m from the front rank of YOUR OWN foot (and
// of the foe's) looking at them, a screenshot at each on a desktop and a phone-sized page; then a stretch of the line is
// struck down and photographed lying at 50 and 100 m, and again after the corpses have had time to sink away. Writes
// shots/lod/<device>-<tag>-*.png and a JSON of the tier counts.   node prototypes/fellhost/tools/check-lod.mjs --tag before|after
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), tag = arg('tag', 'after'), base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/lod/', import.meta.url); mkdirSync(OUT, { recursive: true });
const path = n => new URL(n, OUT).pathname.replace(/^\/([A-Z]:)/, '$1');
const DEVICES = [
  { name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1 },
  { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, mobile: true },
].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];
const DIST = [20, 50, 100, 200];

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = [];
let failed = 0;
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage();
    // (the 'before' pictures in shots/lod/ were taken 2026-12-05 with the renderer as it was, through temporary copies)
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(base + '?battle=600');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'battle', null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    /** stand the camera `dist` m from the front rank of `side`'s foot, looking at them */
    const look = (side, dist) => page.evaluate(async ({ side, dist }) => {
      const B = window.gameEye.battle(), b = B.battle, app = window.gameEye.app;
      app.paused = true;
      const foot = b.soldiers.filter(s => s.side === side && !s.hero && s.alive && !s.def.range && !s.def.mount);
      const sign = side === 0 ? 1 : -1;
      const front = sign > 0 ? Math.max(...foot.map(s => s.z)) : Math.min(...foot.map(s => s.z)), cx = foot.reduce((a, s) => a + s.x, 0) / foot.length;
      const camBack = app.T.camDistance * (B.look.mounted ? 1.25 : 1) * Math.cos(0.25);
      B.pose({ x: cx, z: front + sign * (dist - camBack), camYaw: sign > 0 ? Math.PI : 0, camPitch: 0.25, hideHero: true });
      for (let k = 0; k < 30; k++) await new Promise(r => requestAnimationFrame(r));
      const f = B.army.stats();
      // where the target block is on screen (for a crop at the real pixel size)
      const cam = B.camera, v = new cam.position.constructor(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const W = innerWidth, H = innerHeight;
      for (const s of foot) for (const yy of [0, 2]) { v.set(s.x, yy, s.z).project(cam); if (v.z > 1) continue; const px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      const pad = 12, clip = { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), width: Math.min(W, x1 + pad) - Math.max(0, x0 - pad), height: Math.min(H, y1 + pad) - Math.max(0, y0 - pad) };
      if (clip.width > 360) { const c = (x0 + x1) / 2; clip.x = Math.max(0, c - 180); clip.width = Math.min(360, W - clip.x); }
      return { side, dist, near: f.near, mid: f.mid, far: f.far, blend: f.blend, quality: f.quality, clip };
    }, { side, dist });
    for (const side of [0, 1]) for (const dist of DIST) {
      const r = await look(side, dist);
      await page.screenshot({ path: path(`${d.name}-${tag}-${side ? 'foe' : 'yours'}-${dist}m.png`) });
      if (r.clip.width > 4 && r.clip.height > 4) await page.screenshot({ path: path(`${d.name}-${tag}-${side ? 'foe' : 'yours'}-${dist}m-crop.png`), clip: r.clip });
      report.push({ device: d.name, ...r }); console.log(d.name, JSON.stringify(r));
    }
    // #275: strike down the foe's front two ranks (the field frozen), as if they fell 3 s ago; photograph them lying
    // at 50 and 100 m from your side; then as if they fell long ago (sinking, then gone)
    const age = (secs) => page.evaluate(secs => { const b = window.gameEye.battle().battle; for (const s of b.soldiers) if (!s.alive && s.side === 1) { s.deadAt = b.time - secs; s.actT = s.deadAt; } }, secs);
    const dead = await page.evaluate(() => {
      const B = window.gameEye.battle(), b = B.battle; window.gameEye.app.paused = true;
      const foot = b.soldiers.filter(s => s.side === 1 && !s.hero && s.alive && !s.def.range && !s.def.mount);
      const front = Math.min(...foot.map(s => s.z));
      const hit = foot.filter(s => s.z < front + 2.6);
      for (const s of hit) b.damage(s.i, 1e6, 'test');
      return hit.length;
    });
    await age(3);
    const lying = [];
    for (const dist of [30, 50, 100]) {
      const r = await look(1, dist);
      lying.push({ dist, ...(await page.evaluate(() => window.gameEye.battle().army.corpseCheck?.() ?? null)) });
      await page.screenshot({ path: path(`${d.name}-${tag}-dead-${dist}m.png`) });
      if (r.clip.width > 4 && r.clip.height > 4) await page.screenshot({ path: path(`${d.name}-${tag}-dead-${dist}m-crop.png`), clip: r.clip });
    }
    const Q = await page.evaluate(() => window.gameEye.battle().army.quality);
    await age((Q.corpseLinger ?? 20) + (Q.corpseSink ?? 4) * 0.5); await look(1, 50);
    const sinking = await page.evaluate(() => window.gameEye.battle().army.corpseCheck?.() ?? null);
    await page.screenshot({ path: path(`${d.name}-${tag}-dead-sinking-50m.png`) });
    await age((Q.corpseLinger ?? 20) + (Q.corpseSink ?? 4) + 1); await look(1, 50);
    const later = { sinking, gone: await page.evaluate(() => window.gameEye.battle().army.corpseCheck?.() ?? null) };
    await page.screenshot({ path: path(`${d.name}-${tag}-dead-later-50m.png`) });
    // frame time with the field running, looking across both armies from behind yours
    const frames = await page.evaluate(async () => { const B = window.gameEye.battle(); window.gameEye.app.paused = false; B.pose(null); return window.gameEye.measure(4); });
    report.push({ device: d.name, dead, lying, later, frames, errors });
    console.log(d.name, 'dead', dead, JSON.stringify(lying), JSON.stringify(later), 'frames', JSON.stringify(frames), 'errors', errors.length);
    if (errors.length) { failed++; console.log(errors.slice(0, 5).join('\n')); }
    await ctx.close();
  }
} finally { await b.close(); }
writeFileSync(path(`report-${tag}.json`), JSON.stringify(report, null, 1));
process.exit(failed ? 1 : 0);
