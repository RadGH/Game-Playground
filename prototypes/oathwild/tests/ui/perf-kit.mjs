// Scenery cost at a landmark: draw calls + triangles per frame (renderer.info) facing four ways, on the high setting.
//   node prototypes/oathwild/tests/ui/perf-kit.mjs [--spot larkford] [--quality high] [--swap world.js=/path,art.json=/path]
// --swap serves other copies of client files (e.g. the committed ones, for a before/after). One browser at a time:
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), spot = arg('spot', 'larkford'), quality = arg('quality', 'high');
const swaps = (arg('swap', '') || '').split(',').filter(Boolean).map(s => s.split('='));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', e => console.log('page error', e.message));
for (const [name, file] of swaps) await page.route(u => u.pathname.endsWith('/prototypes/oathwild/' + (name.endsWith('.json') ? 'data/' : 'js/client/render/') + name), r => r.fulfill({ body: readFileSync(file, 'utf8'), contentType: name.endsWith('.json') ? 'application/json' : 'text/javascript' }));
await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Perf Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Perf', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
const at = await page.evaluate(id => { const W = window.app.W; const p = W.terrain.places[id]; if (p) return p.at; const s = W.data.placements.camps.find(c => c.id === id) || W.data.placements.shrines.find(c => c.id === id); return s ? [s.at[0] + 6, s.at[1] + 6] : [0, 0]; }, spot);
await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
await page.waitForTimeout(6000);
const rows = [];
await page.evaluate(() => window.app.view.renderer.info.reset && 0);
for (const [i, dir] of ['n', 'e', 's', 'w'].entries()) {
  await page.evaluate(yaw => window.app.play.cam.setYaw(yaw), [Math.PI, Math.PI / 2, 0, -Math.PI / 2][i]);
  await page.waitForTimeout(1500);
  rows.push({ dir, ...(await page.evaluate(() => {
    // everything drawn around the player (tiles in range), by kind: scenery (props, buildings, trees, rocks) vs the rest
    const { scene } = window.app.view;
    const r = window.app.view.renderer.info.render;
    const by = {};
    scene.traverseVisible(o => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry;
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
      let inWorld = false; for (let p = o; p; p = p.parent) if (p.name === 'world') inWorld = true;
      const n = o.name || '';
      const k = !inWorld ? 'other' : /grass|tuft/i.test(n) ? 'grass' : /ground|road|water|field|pav|crop|terrain|bridge/i.test(n) ? 'ground' : 'scenery';
      by[k] = by[k] || { meshes: 0, triangles: 0 }; by[k].meshes++; by[k].triangles += Math.round(tris);
    });
    return { calls: r.calls, triangles: r.triangles, by };
  })) });
}
const kit = await page.evaluate(() => window.app.worldView?.kitStats || null);
const avg = k => Math.round(rows.reduce((s, r) => s + r[k], 0) / rows.length);
console.log(JSON.stringify({ spot, quality, rows, avg: { calls: avg('calls'), triangles: avg('triangles') }, kit }));
await browser.close();
