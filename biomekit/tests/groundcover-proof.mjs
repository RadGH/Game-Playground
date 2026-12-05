// Biome Kit ground cover (K11) — the proof: pictures, frame times and the ring check in a real browser.
//   node biomekit/tests/groundcover-proof.mjs [--base http://localhost:8401] [--only shots,frames,ring] [--secs 4]
// shots  Biome Styles (plain look) from the hero's camera: a meadow, a forest edge (the region's wood seen across its
//        meadow), and a wide view over the land; desktop + phone; old blade field (?cover=0) vs ground cover
//        → biomekit/shots/groundcover/<old|new>-<device>-<view>.png
// frames the Biome Kit page's meadow from the ground at High / Medium / Low (desktop) and Low (phone), old vs new: the
//        time to draw one frame (30 frames, each waited for with a pixel read so the graphics card has finished)
// ring   THE RING CHECK on the screen: everything hidden but the plants, black sky and ground, from the ground camera;
//        each screen row → the distance to the ground it looks at → the share of that row covered by plants. A ring is
//        a sudden drop; the new cover must fall off smoothly, the old field's edge shows as the drop it is
//        → biomekit/shots/groundcover/proof.json (all numbers)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', 'shots,frames,ring').split(','), SECS = Number(arg('secs', 4));
const OUT = fileURLToPath(new URL('../shots/groundcover/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = { when: new Date().toISOString(), shots: {}, frames: {}, ring: {} };
const DESK = { viewport: { width: 1366, height: 860 } }, PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
async function open(ctxOpts, url, ready) {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text().slice(0, 300)}`); });
  await page.goto(url);
  await page.waitForFunction(ready, null, { timeout: 240000 });
  return { ctx, page };
}

// ---------------------------------------------------------------- shots (Biome Styles, the hero's camera)
if (only.includes('shots')) {
  // [name, biome, how]: the hero stands at x, z facing yaw (0 = toward -z); wide = the walk-in view (6 m up, across)
  const VIEWS = [['meadow', 'meadow', { cam: 'third', place: [0, 45, 0] }], ['forest-edge', 'region', { cam: 'third', place: [38, -30, Math.PI * 0.42] }], ['wide', 'meadow', { view: 'walk' }], ['wide-region', 'region', { view: 'walk' }]];
  for (const [dev, opts] of [['desktop', DESK], ['phone', PHONE]]) for (const v of ['old', 'new']) {
    for (const [name, biome, how] of VIEWS) {
      if (dev === 'phone' && name === 'wide-region') continue;
      const url = `${base}/biome-styles/?style=plain&biome=${biome}&creatures=0&${how.cam ? 'cam=' + how.cam : 'view=' + how.view}${v === 'old' ? '&cover=0' : ''}`;
      const { ctx, page } = await open(opts, url, () => window.__bs?.ready);
      if (how.place) { await page.evaluate(p => window.__bs.place(p[0], p[1], p[2]), how.place); }
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}${v}-${dev}-${name}.png` });
      report.shots[`${v}-${dev}-${name}`] = await page.evaluate(() => { const s = window.__bs.stats(); return { fps: Math.round(s.fps), calls: s.calls, triangles: s.triangles, cover: s.build?.cover || null }; });
      console.log('shot', v, dev, name, JSON.stringify(report.shots[`${v}-${dev}-${name}`]));
      await ctx.close();
    }
  }
}

// ---------------------------------------------------------------- frame times (Biome Kit page, meadow from the ground)
const frameTime = page => page.evaluate(async () => {
  const { renderer, scene, camera } = window.__bk.three, gl = renderer.getContext(), px = new Uint8Array(4);
  const one = () => { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (let i = 0; i < 8; i++) one();
  const ms = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); one(); ms.push(performance.now() - t); }
  ms.sort((a, b) => a - b);
  renderer.info.reset(); renderer.render(scene, camera);
  const r = renderer.info.render;
  return { median: +ms[15].toFixed(2), p90: +ms[27].toFixed(2), calls: r.calls, triangles: r.triangles };
});
if (only.includes('frames')) {
  for (const [dev, opts, lods] of [['desktop', DESK, [0, 1, 2]], ['phone', PHONE, [2]]]) for (const lod of lods) for (const v of ['old', 'new']) {
    const url = `${base}/biomekit/?mode=biome&biome=meadow&cam=ground&lod=${lod}${v === 'old' ? '&cover=0' : ''}`;
    const { ctx, page } = await open(opts, url, () => window.__bk?.ready);
    await page.waitForTimeout(1500);
    const f = await frameTime(page), q = ['high', 'medium', 'low'][lod];
    report.frames[`${dev}-${q}-${v}`] = f;
    console.log('frame', dev, q, v, JSON.stringify(f));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- the ring check on the screen
if (only.includes('ring')) {
  for (const v of ['old', 'new']) for (const lod of [1, 2]) {
    // riparian: lush grass on the gentlest ground the page draws (relief 0.5), so crests hide as little as possible
    const url = `${base}/biomekit/?mode=biome&biome=riparian&cam=ground&lod=${lod}${v === 'old' ? '&cover=0' : ''}`;
    const { ctx, page } = await open(DESK, url, () => window.__bk?.ready);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const THREE = await import('three');
      const { renderer, scene, camera, controls } = window.__bk.three, gl = renderer.getContext();
      // a camera on a rise (9 m over the drawn ground) at the edge of the plot, looking across it; each row's distance
      // comes from a ray against the drawn ground itself (hidden while drawing, but rays still hit it)
      let groundMesh = null; scene.traverse(o => { if (o.name === 'biome ground') groundMesh = o; });
      const down = new THREE.Raycaster(new THREE.Vector3(0, 500, 60), new THREE.Vector3(0, -1, 0));
      const gy = down.intersectObject(groundMesh)[0]?.point.y ?? 0;
      camera.position.set(0, gy + 9, 90); controls.target.set(0, gy, -60); controls.update(); camera.updateMatrixWorld();
      const keep = [];
      scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { keep.push([o, o.visible]); o.visible = /^ground cover|^grass$/.test(o.name) || o.parent?.name === 'grass field'; } });
      const bg = scene.background, fog = scene.fog; scene.background = new THREE.Color(0, 0, 0); scene.fog = null;
      const cover = window.__bk.stats?.()?.cover;   // (wedges: cull to this camera)
      const grass = (() => { let g = null; scene.traverse(o => { if (o.userData?.grass) g = o.userData.grass; }); return g; })();
      grass?.update(camera.position, camera);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (const [o, vis] of keep) o.visible = vis; scene.background = bg; scene.fog = fog;
      // each row → distance along the ground (flat plane at y0) → share of the row that is plant
      const bins = new Map(), ray = new THREE.Raycaster();
      // the ground distance each row looks at (middle column); rows on a crest's silhouette (the next rows jump far
      // beyond it, or to the sky) mix near plants with what is behind, so they are left out
      const dist = new Float32Array(H).fill(NaN);
      for (let y = 0; y < H; y++) {
        ray.setFromCamera(new THREE.Vector2(0, (y + 0.5) / H * 2 - 1), camera);
        const hit = ray.intersectObject(groundMesh)[0]?.point;
        if (hit) dist[y] = Math.hypot(hit.x - camera.position.x, hit.z - camera.position.z);
      }
      for (let y = 0; y < H; y++) {
        const d = dist[y]; if (!(d > 0)) continue;
        let edge = false; for (let k = -6; k <= 6; k++) { const e = dist[y + k]; if (y + k >= 0 && y + k < H && !(Math.abs(e - d) < Math.max(3, d * 0.25))) edge = true; }
        if (edge) continue;
        let n = 0; for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; if (px[k] + px[k + 1] + px[k + 2] > 24) n++; }
        const b = Math.round(d / 2) * 2;
        if (b < 2 || b > 200) continue;
        const B = bins.get(b) || bins.set(b, [0, 0]).get(b); B[0] += n / W; B[1]++;
      }
      const prof = [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([d, [s, c]]) => ({ d, occ: +(s / c).toFixed(3) }));
      return { prof, cover };
    });
    // the same rule as the model's ring check: the largest drop per metre as a share of the peak
    const P = r.prof, peak = Math.max(...P.map(p => p.occ));
    // the fall over 6 m spans (a 2 m bin near the horizon holds only a row or two: noise); a real ring still drops in one
    const occAt = d => { const near = P.filter(p => Math.abs(p.d - d) <= 2); return near.length ? near.reduce((t, p) => t + p.occ, 0) / near.length : null; };
    let worst = 0, at = null; for (let d = 8; d <= 170; d += 2) { const o0 = occAt(d), o1 = occAt(d + 6); if (o0 == null || o1 == null) continue; const ch = (o0 - o1) / 6 / peak; if (ch > worst) { worst = ch; at = d + 6; } }
    const thin = P.find(p => p.d > 4 && p.occ < peak * 0.25);
    const res = { worstDropPerMetre: +worst.toFixed(3), at, thinsAt: thin ? thin.d : null, peak, ok: worst <= 0.06, profile: P.filter(p => p.d % 6 === 0) };
    report.ring[`${v}-${['high', 'medium', 'low'][lod]}`] = res;
    console.log('ring', v, ['high', 'medium', 'low'][lod], JSON.stringify({ worst: res.worstDropPerMetre, at, thinsAt: res.thinsAt, ok: res.ok }));
    await ctx.close();
  }
}

writeFileSync(`${OUT}proof.json`, JSON.stringify(report, null, 1));
const bad = errors.filter(e => !/THREE\.Clock|PCFSoftShadowMap/.test(e));
console.log('errors', bad.length, bad.slice(0, 6));
await browser.close();
process.exit(bad.length || Object.entries(report.ring).some(([k, r]) => k.startsWith('new') && !r.ok) ? 1 : 0);
