// The Model Library's Meshy monsters in a real page (data/library-mobs.json, render/library-mobs.js; owner 2026-11-29):
// a new hero travels Vale → Ashfield → the Catacombs, stands in the first pillared hall, and a full pack of the mapped
// monsters (plus their old neighbours) is stood in front of them (dev `devDummy` with `defs`). Then:
//   1. frame rate: frame times over 8 s + draw calls / triangles, with the models (`after`) and again with ?mobs=off
//      (the old stand-in bodies, `before`) — run with --mode before|after|both;
//   2. close-ups: each model on its own, 3 m away, idle / mid-swing / hit / dead (loot glow at the body).
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/mob-shots.mjs [--phone] [--mode both] [--no-close]
//   Pictures + numbers: prototypes/oathwild/shots/mobs/<desktop|phone>-*.png, <tag>-report.json
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), quality = arg('quality', 'medium'), phone = process.argv.includes('--phone');
const mode = arg('mode', 'both'), close = !process.argv.includes('--no-close');
const tag = `${phone ? 'phone' : 'desktop'}-${quality}`;
const OUT = fileURLToPath(new URL('../../shots/mobs/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const PACK = ['skeleton_archer', 'crypt_zombie', 'skeleton_warrior', 'zombie', 'named_dead', 'skeleton_archer', 'crypt_zombie', 'the_sexton', 'hollowborn', 'zombie'];
const CLOSE = [['skeleton_archer', 'skeleton archer'], ['zombie', 'zombie'], ['named_dead', 'skeleton warrior'], ['the_sexton', 'cultist'], ['hill_ogre', 'ogre'], ['grave_robber', 'bandit'], ['redtusk', 'orc']];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [], report = { tag, runs: {} };
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fail = s => { fails.push(s); console.log('  FAIL', s); };

async function session(off) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if ((m.type() === 'error' || /library body/.test(m.text())) && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  const name = off ? 'before' : 'after';
  const shot = n => page.screenshot({ path: `${OUT}${tag}-${name}-${n}.png`, timeout: 120000 });
  await page.goto(`${base}/prototypes/oathwild/?quality=${quality}${off ? '&mobs=off' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Mob Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Mobs', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me && window.app.ws, null, { timeout: 180000 });
  // the title screen and the Vale never load a Model Library file
  const early = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /model-library|library-mobs|grimring/.test(r.name)).map(r => r.name.split('/').pop()));
  if (early.length) fail(`${name}: Model Library files loaded before any of its monsters: ${early.join(', ')}`);
  for (const [id, expect] of [['vale-east-road', 'ashfield'], ['crypt_gate', 'catacombs']]) {
    const at = await page.evaluate(pid => window.app.play.S.points.find(x => x.id === pid)?.at, id);
    if (!at) { fail(`${name}: no travel point ${id}`); return { errors }; }
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
    let there = false;
    for (let k = 0; k < 30 && !there; k++) {        // (asks again until the server has us next to it: a slow page)
      await page.waitForTimeout(2000);
      if (await page.evaluate(p => window.app.place === p, expect)) break;
      await page.evaluate(pid => window.app.act('goto', { id: pid }), id);
      there = await page.waitForFunction(p => window.app.place === p, expect, { timeout: 8000 }).then(() => true).catch(() => false);
    }
    await page.waitForFunction(p => window.app.place === p && window.gameEye.state().me && !document.querySelector('.ow-travelload'), expect, { timeout: 180000 }).catch(() => fail(`${name}: did not reach ${expect}`));
    log(`${name}: in ${expect}`);
  }
  // the first pillared hall, then the pack in front
  // the west end of the first pillared hall, looking east down it (the same view as dungeon-shots' pillared-hall)
  const hall = await page.evaluate(() => { const r = window.app.W.dungeon?.plan?.rooms.find(x => x.id === 'first-columns'); if (!r) return null; const [x0, z0, x1, z1] = r.rect; return [x0 + (x1 - x0) * 0.12, (z0 + z1) / 2]; });
  if (!hall) { fail(`${name}: no first pillared hall`); return { errors }; }
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), hall);
  await page.waitForTimeout(2500);
  await page.evaluate(defs => window.app.net.send({ t: 'devDummy', defs, r: 6, face: Math.PI / 2, clear: true }), PACK);
  const face = (yaw = Math.PI / 2) => page.evaluate(y => { const P = window.app.play; P.cam.setYaw(y); P.cam.setPitch(0.22); }, yaw);
  await face();
  // every body loaded, then a few seconds more (shaders compiled, textures up) before measuring
  await page.waitForFunction(() => { const s = window.app.actors.stats(); return s.loading === 0 && s.queued === 0; }, null, { timeout: 180000 }).catch(() => fail(`${name}: bodies still loading after 3 min`));
  await page.waitForTimeout(phone ? 12000 : 8000);
  // frame times (wall clock between frames), and per frame: the actors' update (clips) and the renderer's own time + draw
  // calls / triangles summed over every pass. The test browser draws in software, so absolute numbers are slow; the
  // before/after difference is what counts.
  const perf = await page.evaluate(async secs => {
    const app = window.app, A = app.actors, R = app.view.renderer;
    let upd = 0, rend = 0, calls = 0, tris = 0, n = 0;
    const oU = A.update, oR = R.render;
    A.update = function (...x) { const t = performance.now(); const r = oU.apply(this, x); upd += performance.now() - t; return r; };
    R.render = function (...x) { const t = performance.now(); const r = oR.apply(this, x); rend += performance.now() - t; calls += R.info.render.calls; tris += R.info.render.triangles; return r; };
    const frames = []; let last = performance.now();
    const until = last + secs * 1000;
    await new Promise(res => { const f = () => { const t = performance.now(); frames.push(t - last); last = t; n++; if (t < until) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    A.update = oU; R.render = oR;
    frames.shift(); frames.sort((a, b) => a - b);
    const mons = [...A.actors.values()].filter(a => a.info.k === 'monster');
    const shown = mons.filter(a => a.body?.group && a.root.visible !== false);
    const N = Math.max(1, n);
    return {
      seconds: secs, frames: frames.length, fps: Math.round(frames.length / secs * 10) / 10, medianMs: Math.round(frames[frames.length >> 1] || 0),
      p95Ms: Math.round(frames[Math.floor(frames.length * 0.95)] || 0),
      actorsMsPerFrame: Math.round(upd / N * 100) / 100, renderMsPerFrame: Math.round(rend / N), callsPerFrame: Math.round(calls / N), trianglesPerFrame: Math.round(tris / N),
      monsters: mons.length, withBody: shown.length, library: mons.filter(a => a.body?.isLibrary).length,
      models: [...new Set(mons.filter(a => a.body?.isLibrary).map(a => `${a.info.def}=${a.body.model}`))],
    };
  }, phone ? 30 : 20);
  report.runs[name] = perf;
  log(`${name}: ${JSON.stringify(perf)}`);
  await shot('pack');
  if (!off && perf.library < 6) fail(`after: only ${perf.library} monsters on Model Library bodies`);
  if (off && perf.library) fail('before: ?mobs=off still drew Model Library bodies');
  if (!off && close) {
    // close-ups, one model at a time
    for (const [def, label] of CLOSE) {
      // a fresh hall corner each time so the earlier ones are out of the picture
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), hall);
      await page.waitForTimeout(1200);
      await page.evaluate(d => window.app.net.send({ t: 'devDummy', defs: [d], r: 3.6, hp: 1e7, face: Math.PI / 2 - 0.42, clear: true }), def);
      await face();
      const got = await page.waitForFunction(d => [...window.app.actors.actors.values()].some(a => a.info.def === d && a.body), def, { timeout: 60000 }).then(() => true).catch(() => false);
      if (!got) { fail(`${label}: no body`); continue; }
      await page.waitForTimeout(1500);
      const probe = await page.evaluate(d => {
        const a = [...window.app.actors.actors.values()].filter(x => x.info.def === d && x.body).sort((p, q) => q.bornAt - p.bornAt)[0];
        a.body.group.updateMatrixWorld(true);
        let minY = Infinity, maxY = -Infinity;
        a.body.group.traverse(o => { if (o.isSkinnedMesh) { const p = o.geometry.attributes.position; const v = o.position.clone(); for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); } } });
        return { library: !!a.body.isLibrary, model: a.body.model, feet: Math.round((minY - a.root.position.y) * 100) / 100, tall: Math.round((maxY - minY) * 100) / 100, want: a.height, id: a.id };
      }, def);
      log(`  ${label}: ${JSON.stringify(probe)}`);
      if (!probe.library) fail(`${label}: drawn on its old body`);
      if (Math.abs(probe.feet) > 0.12) fail(`${label}: feet ${probe.feet} m off the ground`);
      if (Math.abs(probe.tall - probe.want) > probe.want * 0.15) fail(`${label}: ${probe.tall} m tall, wanted ${probe.want}`);
      await shot(`${def}-idle`);
      await page.evaluate(id => window.app.actors.get(id).act('attack'), probe.id);
      await page.waitForTimeout(450); await shot(`${def}-attack`);
      await page.waitForTimeout(900);
      await page.evaluate(id => window.app.actors.get(id).act('hit'), probe.id);
      await page.waitForTimeout(150); await shot(`${def}-hit`);
    }
    // one dies for real (the server's death + loot glow at the body)
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), hall);
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.app.net.send({ t: 'devDummy', defs: ['hill_ogre'], r: 2.4, hp: 1, face: Math.PI / 2, clear: true }));
    await face();
    await page.waitForTimeout(3000);
    const ogre = await page.evaluate(() => [...window.app.play.S.units.values()].find(u => u.info?.def === 'hill_ogre')?.id);
    for (let i = 0; i < 10 && ogre && await page.evaluate(id => window.app.play.S.units.has(id), ogre); i++) { await page.evaluate(() => (window.app.input.touch?.presses || new Set()).add('attackTap')); await page.keyboard.press('Space').catch(() => {}); await page.waitForTimeout(700); }
    // step back so the camera is not inside the body, then the fall and the body lying there with its loot glow
    await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x: x - 3, z: z + 1 }), hall);
    await face(Math.PI / 2 - 0.15);
    await page.waitForTimeout(1400); await shot('ogre-falling');
    const glow = await page.evaluate(() => ({ glows: window.app.lootBags?.glows || [], boxes: window.app.play.S.lootBoxes.map(b => ({ id: b.id, at: b.at || [b.x, b.z], best: b.best })) }));
    log(`  ogre body: ${JSON.stringify(glow)}`);
    report.glow = glow;
    // the body (drawn) and its loot box (where the glow and the Search prompt are) stand on the same spot
    const body = await page.evaluate(() => { let p = null; window.app.view.scene.traverse(o => { if (o.name === 'mob:ogre' && o.parent?.parent) { const v = o.getWorldPosition(o.position.clone()); p = [Math.round(v.x * 100) / 100, Math.round(v.z * 100) / 100]; } }); return p; });
    const box = glow.boxes[glow.boxes.length - 1];
    log(`  ogre body at ${body}, its loot at ${box?.at}`);
    if (body && box?.at && Math.hypot(body[0] - box.at[0], body[1] - box.at[1]) > 1.2) fail(`the ogre's loot (${box.at}) is not at its body (${body})`);
    await page.waitForTimeout(3200);
    await shot('ogre-dead');
  }
  if (errors.length) fail(`${name}: page errors: ${errors.slice(0, 4).join(' | ')}`);
  await ctx.close();
  return { errors };
}

try {
  if (mode === 'both' || mode === 'before') await session(true);
  if (mode === 'both' || mode === 'after') await session(false);
} catch (e) { fail(`crashed: ${e.message.split('\n')[0]}`); }
report.fails = fails;
writeFileSync(`${OUT}${tag}-report.json`, JSON.stringify(report, null, 1));
console.log(fails.length ? `${tag}: ${fails.length} problem(s)` : `${tag}: all good`);
await browser.close();
process.exit(fails.length ? 1 : 0);
