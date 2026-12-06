// Where the GPU time goes, per graphics tier and place (P1 2026-12-05 — a friend on a GTX 1070: "my whole machine got
// kicked into overdrive … even on Low"). For each tier (Low / Medium / High) and scene (Larkford, the open Vale, a fight
// with four storms, the Glowroot Caverns, the Catacombs) it reports:
//   draw calls and triangles (scene + shadow pass), the render size and pixel ratio, the shadow map, the after-effect
//   passes, the K11 ground cover's slots, rAF frame times, and the GPU time of one frame measured with
//   EXT_disjoint_timer_query_webgl2 (else a forced CPU time: render + read one pixel back) — the whole frame and with
//   one part switched off at a time (shadows, after-effects, ground cover, trees, characters, town / kit pieces), plus
//   the whole frame at 3x the pixels (how much of it is pixel-bound). Each timed frame is 6 frames drawn back to back,
//   so the card runs at its full clock (a lightly loaded card clocks down and one frame alone reads slow).
//   Before / after: --base http://localhost:8400 (the stable copy) --label before
//   "1070 est" = GPU ms x 3: the owner's rule of thumb for a GTX 1070 against this RTX 3080 Ti (raw shader
//   throughput is nearer 5x, so read it as the optimistic end).
//   node prototypes/oathwild/tests/ui/perf-desktop.mjs [--base http://localhost:8401] [--label before|after]
//        [--tiers low,medium,high] [--scenes larkford,vale,fight,glowroot,catacombs] [--size 1920x1080] [--no-phone]
//   (page server 8401; starts its own world server on 8693 with throw-away saves) → shots/perf/perf-<label>.json + a table
// One browser at a time (the machine-wide lock is taken by Playwright itself, tools/browser-guard.cjs).
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), LABEL = arg('label', 'now'), PORT = Number(arg('port', 8693));
const TIERS = arg('tiers', 'low,medium,high').split(','), SCENES = arg('scenes', 'larkford,vale,fight,glowroot,catacombs').split(',');
const [W, H] = arg('size', '1920x1080').split('x').map(Number);
const PHONE = !process.argv.includes('--no-phone');
const GAME = arg('game', fileURLToPath(new URL('../../', import.meta.url)));
const OUT = fileURLToPath(new URL('../../shots/perf/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-perf-desktop'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

const SPOTS = {
  larkford: { at: [-262, 34], yaw: Math.PI, pitch: 0.22 },          // the town from its north road, the square ahead
  vale: { at: [-330, -30], yaw: -Math.PI / 2, pitch: 0.18 },        // the west meadow, looking out over open land
  fight: { at: [-330, -30], yaw: -Math.PI / 2, pitch: 0.24 },       // the same meadow, five dummies + four storms
  glowroot: { region: 'glowroot', room: /grove|biggest/ },
  catacombs: { region: 'catacombs', room: /bone|columns/ },
};

/** In the page: measure the frame now (rAF times with the game's own drawing, then the part-by-part GPU times). */
async function measure(page) {
  return page.evaluate(async () => {
    const app = window.app, view = app.view, r = view.renderer, gl = r.getContext(), scene = view.scene;
    const raf = () => new Promise(res => requestAnimationFrame(res));
    const sum = a => { const s = [...a].sort((x, y) => x - y); const q = k => s.length ? s[Math.min(s.length - 1, Math.floor(s.length * k))] : null; return { n: a.length, p50: q(0.5) == null ? null : +q(0.5).toFixed(2), p90: q(0.9) == null ? null : +q(0.9).toFixed(2) }; };
    // 1. frame times with the game drawing normally (3 s)
    const iv = []; let last = performance.now(); const end = last + 3000;
    while (performance.now() < end) { await raf(); const t = performance.now(); iv.push(t - last); last = t; }
    // 2. the parts: who draws what (visible meshes by name)
    const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const kind = n => /^grass|^gc |cover/i.test(n) ? 'grass' : /^tree |tuft|^shrub|understory|crown/i.test(n) ? 'trees' : /^actor |^npc|villager|crowd/i.test(n) ? 'actors' : /^kit|^part|^shape|house|town|^hk|^shared|^dk|dungeon|piece/i.test(n) ? 'kit' : /^ground|^road|^field|^water/i.test(n) ? 'ground' : 'other';
    const groupOf = o => { for (let p = o; p; p = p.parent) { const k = kind(p.name || ''); if (k !== 'other') return k; } return 'other'; };
    const by = {};
    scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isLine) return; if (!visible(o)) return; const k = groupOf(o); by[k] = (by[k] || 0) + 1; });
    const hide = k => { const list = []; scene.traverse(o => { if ((o.isMesh || o.isPoints) && o.visible && groupOf(o) === k) list.push(o); }); return { on() { list.forEach(o => { o.visible = false; }); }, off() { list.forEach(o => { o.visible = true; }); } }; };
    // 3. GPU timing: the game's own render swapped for ours while we measure, one variant at a time. Each timed frame is
    //    BURST frames drawn back to back: a lightly loaded graphics card drops its clock and a single frame then reads
    //    slower than it is (first runs: a Medium frame read slower than the same frame at 3x the pixels)
    const BURST = 6;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const orig = view.render.bind(view);
    const pr0 = r.getPixelRatio();
    const direct = () => { r.setRenderTarget(null); r.render(scene, view.camera); };
    const variants = {
      full: { draw: orig },
      noShadow: { draw: orig, pre() { r.shadowMap.autoUpdate = false; }, post() { r.shadowMap.autoUpdate = true; } },
      noPost: { draw: direct },
      noGrass: { draw: orig, h: 'grass' }, noTrees: { draw: orig, h: 'trees' }, noActors: { draw: orig, h: 'actors' }, noKit: { draw: orig, h: 'kit' },
      // the shadow map at 3/4 of its size (what a smaller High map would save)
      shadow75: { draw: orig, pre() { const s = view.sun.shadow; this.size = s.mapSize.x; if (!r.shadowMap.enabled || !this.size) return; s.mapSize.set(this.size * 0.75, this.size * 0.75); s.map?.dispose(); s.map = null; }, post() { const s = view.sun.shadow; if (!this.size) return; s.mapSize.set(this.size, this.size); s.map?.dispose(); s.map = null; } },
      x3pixels: { draw: orig, pre() { r.setPixelRatio(pr0 * Math.sqrt(3)); view.post?.setSize(view.size.w, view.size.h); }, post() { r.setPixelRatio(pr0); view.post?.setSize(view.size.w, view.size.h); } },
    };
    const res = {}, info = {};
    for (const [name, v] of Object.entries(variants)) {
      const hd = v.h ? hide(v.h) : null;
      hd?.on(); v.pre?.();
      const qs = [], cpu = [];
      let calls = null, tris = null;
      view.render = () => {
        const t = performance.now();
        let q = null;
        if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
        r.info.autoReset = false; r.info.reset();
        v.draw();
        calls = r.info.render.calls; tris = r.info.render.triangles; r.info.autoReset = true;
        for (let k = 1; k < BURST; k++) v.draw();
        if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
        else { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cpu.push((performance.now() - t) / BURST); }
      };
      for (let i = 0; i < 28; i++) await raf();
      view.render = orig;
      hd?.off(); v.post?.();
      for (let i = 0; i < 4; i++) await raf();   // results land a frame or two later
      const ms = [];
      if (ext) {
        const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
        qs.forEach((q, i) => { if (i >= 6 && !disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / BURST); gl.deleteQuery(q); });
      } else ms.push(...cpu.slice(6));
      res[name] = sum(ms).p50;
      info[name] = { calls, tris };
    }
    const post = view.post;
    return {
      quality: view.quality, place: app.place || 'world', gpuTimer: !!ext,
      pixelRatio: +pr0.toFixed(3), render: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      shadow: r.shadowMap.enabled ? view.sun.shadow.mapSize.x : 0,
      passes: post ? post.composer.passes.filter(p => p.enabled).map(p => p.constructor.name.replace(/Pass$/, '')) : [],
      calls: info.full.calls, tris: info.full.tris, shadowCalls: info.full.calls - info.noShadow.calls,
      grass: app.worldView?.grass?.stats ? { slots: app.worldView.grass.stats.slots, triangles: app.worldView.grass.stats.triangles } : null,
      meshes: by, raf: sum(iv), gpu: res,
      fpsCap: app.settings.fpsCap ?? null, renderScale: app.settings.renderScale ?? null, programs: r.info.programs?.length,
    };
  });
}

const results = [], benchDone = {};
const browser = await chromium.launch();
const errors = [];
async function runDevice(tag, ctxOpts, tiers) {
  const ctx = await browser.newContext(ctxOpts);
  let ids = null;
  for (const tier of tiers) {
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(`[${tag} ${tier}] ${m.text().slice(0, 300)}`); });
    page.on('pageerror', e => errors.push(`[${tag} ${tier}] pageerror: ${e.message}`));
    // fps=0: no frame-rate limit while measuring (the GPU numbers are per frame either way; the rAF row then shows the
    // display's own rate) — older builds simply ignore it
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}${tier === 'auto' ? '' : `&quality=${tier}`}&fps=0`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    ids = await page.evaluate(async ids => {
      const app = window.app;
      let c = ids?.c, w = ids?.w;
      if (!c) c = (await app.net.request({ t: 'charNew', name: 'Perf Walker', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars')).made;
      if (!w) w = (await app.net.request({ t: 'worldNew', name: 'Perf', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
      return { c, w };
    }, ids);
    // the first-visit chip test (render/gpu-bench.js; newer builds only): its time on this chip calibrates frame-pace.js BENCH_REF
    if (!benchDone[tag]) {
      benchDone[tag] = await page.evaluate(async () => { try { const m = await import('./js/client/render/gpu-bench.js'); const runs = []; for (let i = 0; i < 5; i++) runs.push(m.runGpuBench().benchMs); return { runs, gpu: m.gpuName() }; } catch { return null; } });
      if (benchDone[tag]) log(`${tag} chip test: ${JSON.stringify(benchDone[tag])}`);
    }
    const inPlay = () => page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await inPlay();
    await page.evaluate(() => { for (const id of Object.keys(window.app.W.book.quests)) window.app.net.send({ t: 'devQuest', id }); });
    for (const scene of (tag === 'phone' ? ['larkford', 'vale', 'glowroot'] : SCENES)) {
      const S = SPOTS[scene];
      const want = S.region || 'world';
      if (await page.evaluate(() => window.app.place || 'world') !== want) {
        await page.evaluate(r => window.app.net.send({ t: 'devRegion', region: r }), S.region || 'vale');
        await page.waitForFunction(p => (window.app.place || 'world') === p, want, { timeout: 300000 });
        await inPlay();
        await page.waitForTimeout(2000);
      }
      if (S.region) {
        await page.evaluate(() => window.app.worldView?.ready?.());
        const spot = await page.evaluate(src => { const re = new RegExp(src); const D = window.app.W.dungeon; const rooms = (D.plan?.rooms || []).filter(r => r.rect); const r = rooms.find(x => re.test(x.id)) || rooms[Math.floor(rooms.length / 2)]; const s = D.walk.standAt(r.rect[0] + (r.rect[2] - r.rect[0]) * 0.3, r.rect[1] + (r.rect[3] - r.rect[1]) * 0.7); const cx = (r.rect[0] + r.rect[2]) / 2, cz = (r.rect[1] + r.rect[3]) / 2; return { room: r.id, at: [s.x, s.z], yaw: Math.atan2(cx - s.x, cz - s.z) }; }, S.room.source);
        await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), spot.at);
        await page.waitForTimeout(2500);
        await page.evaluate(y => { window.app.play.cam.setYaw(y); window.app.play.cam.setPitch(0.2); }, spot.yaw);
      } else {
        await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), S.at);
        await page.waitForTimeout(scene === 'fight' ? 1500 : 4500);
        await page.evaluate(([y, p]) => { window.app.play.cam.setYaw(y); window.app.play.cam.setPitch(p); }, [S.yaw, S.pitch]);
      }
      if (scene === 'fight') {
        await page.evaluate(face => window.app.net.send({ t: 'devDummy', n: 5, r: 11, face, clear: true }), S.yaw);
        await page.waitForTimeout(2000);
        await page.evaluate(() => {
          const app = window.app, kit = app.fx?.kit, me = app.play.meState(); if (!kit) return;
          const f = { x: Math.sin(-Math.PI / 2), z: Math.cos(-Math.PI / 2) };
          [[10, -5], [12, 5], [16, -2], [9, 2]].forEach(([d, s], i) => {
            const c = { x: me.x + f.x * d + f.z * s, z: me.z + f.z * d - f.x * s };
            const vis = i % 2 ? 'meteor_storm' : 'blizzard_storm';
            const h = kit.area([c.x, app.ground.y(c.x, c.z), c.z], vis, { radius: 7, seconds: 14, warn: 0, drops: vis === 'blizzard_storm', mark: 3, seed: i + 1 });
            if (vis === 'meteor_storm') for (let k = 0; k < 40; k++) setTimeout(() => { const a = k * 2.4, r = 6 * Math.sqrt(((k % 14) + 0.5) / 14); h.drop([c.x + Math.sin(a) * r, c.z + Math.cos(a) * r], { warn: 0.7, mark: 3 }); }, 300 + k * 250);
          });
        });
        await page.waitForTimeout(1200);
      } else await page.waitForTimeout(1500);
      await page.evaluate(() => window.app.closeAll?.());
      const m = await measure(page);
      const row = { device: tag, tier, scene, ...m };
      results.push(row);
      log(`${tag} ${tier} ${scene}: ${m.calls} calls (${m.shadowCalls} shadow) ${(m.tris / 1000).toFixed(0)}k tris, ${m.render.join('x')} @${m.pixelRatio}, shadow ${m.shadow}, [${m.passes.join(' ')}], GPU ${m.gpu.full} ms (no shadow ${m.gpu.noShadow}, no post ${m.gpu.noPost}, no grass ${m.gpu.noGrass}, no trees ${m.gpu.noTrees}, no actors ${m.gpu.noActors}, no kit ${m.gpu.noKit}, shadow 3/4 ${m.gpu.shadow75}, 3x px ${m.gpu.x3pixels}), rAF p50 ${m.raf.p50}`);
    }
    await page.close();
  }
  await ctx.close();
}
try {
  await runDevice('desktop', { viewport: { width: W, height: H }, deviceScaleFactor: 1 }, TIERS);
  if (PHONE) await runDevice('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, ['auto']);
} catch (e) { errors.push('run: ' + (e?.stack || e)); }
await browser.close();
server.kill();
const file = join(OUT, `perf-${LABEL}.json`);
writeFileSync(file, JSON.stringify({ when: new Date().toISOString(), label: LABEL, size: [W, H], bench: benchDone, results, errors }, null, 2));
// the table: one row per device / tier / scene
const pad = (s, n) => String(s ?? '').padEnd(n);
console.log('\n' + ['device', 'tier', 'scene', 'calls', 'tris k', 'render', 'shadow', 'GPU ms', '1070 est', 'shadows', 'post', 'grass', 'trees', 'actors', 'kit', 'x3 px', 'rAF p50'].map((s, i) => pad(s, i < 3 ? 9 : 8)).join(''));
for (const r of results) {
  const g = r.gpu, d = k => (g.full != null && g[k] != null ? (g.full - g[k]).toFixed(2) : '');
  console.log([r.device, r.quality, r.scene, r.calls, Math.round(r.tris / 1000), r.render.join('x'), r.shadow, g.full, g.full != null ? (g.full * 3).toFixed(1) : '', d('noShadow'), d('noPost'), d('noGrass'), d('noTrees'), d('noActors'), d('noKit'), g.x3pixels, r.raf.p50].map((s, i) => pad(s, i < 3 ? 9 : 8)).join(''));
}
console.log(`\n(part columns = GPU ms that part costs: the whole frame minus the frame without it)\n${file}`);
if (errors.length) { console.log('ERRORS\n' + errors.join('\n')); process.exitCode = 1; } else console.log('0 errors');
process.exit();
