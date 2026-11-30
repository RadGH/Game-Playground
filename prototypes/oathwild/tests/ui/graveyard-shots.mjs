// Ashfield's Old Graveyard in a real browser (regions round 2026-11-27, brainstorm §2): enter a world, swap the drawn
// place to Ashfield (js/client/place.js usePlace — the same call the loading screen makes on travel), then hold the
// over-the-shoulder camera on fixed spots: the hamlet, the cemetery from the gate, the Old Families close up, an open
// grave, Mausoleum Hill with the crypt portal, the fog. Prints the graveyard view's cost (draw calls, triangles) and
// the stone label that shows up close; fails on page errors or when the graveyard view never builds.
//   node prototypes/oathwild/tests/ui/graveyard-shots.mjs [--phone] [--quality medium] [--base http://192.168.1.34:8401] [--only gate,grave]
// Pictures: test-results/oathwild-graveyard/<desktop|phone>-<quality>-<view>.png. One browser at a time:
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/graveyard-shots.mjs
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401'), quality = arg('quality', 'medium');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-graveyard/', import.meta.url)); mkdirSync(out, { recursive: true });
const tag = `${phone ? 'phone' : 'desktop'}-${quality}`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && /grave|names|namegen/i.test(m.text())) console.log('console', m.type(), m.text().slice(0, 300)); if (m.type() === 'error') errors.push(m.text()); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
try {
  await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Grave Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Graves', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  log('in the world');
  // the drawn place → Ashfield (client side: the server keeps the hero where it is; the camera is held on our spots)
  await page.evaluate(async () => { await (await import('./js/client/place.js')).usePlace(window.app, 'ashfield'); });
  await page.waitForFunction(() => window.app.worldView?.graveyard, null, { timeout: 120000 });
  // the play screen restarts on a real region change (its effect zones then read the region's own fog zones + cold
  // look); here the place was swapped under it, so the zones are made again from Ashfield's edits the same way
  await page.evaluate(async q => {
    const app = window.app, { createZones } = await import('./js/client/render/zones.js');
    app.zones?.dispose(); app.zones = createZones(app.view, { T: app.W.terrain, edits: app.W.data.edits, quality: q });
  }, quality);
  log('graveyard drawn');
  const info = await page.evaluate(() => {
    const app = window.app, G = app.W.graveyard, gv = app.worldView.graveyard;
    // hold the camera (and the world's "where the player is") on window.__focus
    const cam = app.play.cam, cu = cam.update.bind(cam), wu = app.worldView.update.bind(app.worldView), vf = app.view.follow.bind(app.view);
    cam.update = (dt, p) => cu(dt, window.__focus || p);
    app.view.follow = (x, y, z) => (window.__focus ? vf(window.__focus.x, window.__focus.y, window.__focus.z) : vf(x, y, z));
    app.worldView.update = (dt, at) => wu(dt, window.__focus || at);
    const z0 = app.zones?.update?.bind(app.zones); if (z0) app.zones.update = (dt, at) => z0(dt, window.__focus || at);
    const og = G.openGraves.find(o => o.quarter === 'old_families' && !o.story) || G.openGraves[0];
    const crypt = G.entrances.find(e => e.main);
    return { stats: gv.stats, open: og, crypt, gates: G.walls.gaps, waypoint: G.waypoint, info: app.view.renderer.info.render };
  });
  console.log('graveyard stats', JSON.stringify(info.stats));
  const H = (x, z) => page.evaluate(([x, z]) => window.app.W.terrain.heightAt(x, z), [x, z]);
  const og = info.open, cr = info.crypt, gate = info.gates.find(g => g.width > 10) || info.gates[0];
  // [name, focus [x, z], yaw, pitch, dist]; camera forward = (sin yaw, cos yaw): yaw π looks north (-z), -π/2 looks west
  const ogF = [Math.sin(og.rot), Math.cos(og.rot)];
  const views = [
    ['hamlet', [152, 30], -Math.PI / 2, 0.16, 8],
    ['gate', [gate.at[0] + 6, gate.at[1]], -Math.PI / 2, 0.16, 6],
    ['families', [-20, 40], -Math.PI / 2 - 0.4, 0.2, 4.5],
    ['grave', [og.at[0] + ogF[0] * 2.2, og.at[1] + ogF[1] * 2.2], og.rot + Math.PI, 0.5, 3.6],
    ['pit', [og.at[0], og.at[1]], og.rot + Math.PI, 1.05, 2.6],
    ['hill', [cr.at[0] + Math.sin(cr.face) * 9, cr.at[1] + Math.cos(cr.face) * 9], cr.face + Math.PI, 0.18, 7],
    ['chapel', [-15, -38], Math.PI, 0.2, 7],
    ['fog', [-60, 10], -Math.PI / 2 - 0.3, 0.08, 6],
    ['aerial', [-60, 30], Math.PI * 0.85, 0.7, 70],
  ];
  for (const [name, [x, z], yaw, pitch, dist] of views) {
    if (only && !only.includes(name)) continue;
    const y = await H(x, z);
    await page.evaluate(([x, y, z, yaw, pitch, dist]) => { window.__focus = { x, y, z }; const c = window.app.play.cam; c.setYaw(yaw); c.state.pitch = pitch; c.state.wantDist = dist; c.state.dist = dist; }, [x, y, z, yaw, pitch, dist]);
    await page.waitForTimeout(name === 'hamlet' ? 6000 : 3500);
    const r = await page.evaluate(() => ({ calls: window.app.view.renderer.info.render.calls, tris: window.app.view.renderer.info.render.triangles, label: window.app.worldView.graveyard?.label || null, gy: window.app.worldView.graveyard?.stats }));
    await page.screenshot({ path: `${out}${tag}-${name}.png`, timeout: 180000 });
    log(`${name}: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles (graveyard ${r.gy.draws} draws, ${Math.round(r.gy.total / 1000)}k: ${Object.entries(r.gy.triangles).map(([k, v]) => `${k} ${Math.round(v / 1000)}k`).join(', ')})${r.label ? `, label "${r.label}"` : ''}`);
  }
} catch (e) { console.log('FAILED', e.message); errors.push('FAILED ' + e.message); await page.screenshot({ path: `${out}${tag}-fail.png` }).catch(() => {}); }
console.log('errors:', errors.length); for (const e of errors.slice(0, 12)) console.log('  ', e.slice(0, 300));
await browser.close();
process.exit(errors.length ? 1 : 0);
