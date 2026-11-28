// House Kit cost per village culture (the public entry point) and Larkford through the kit, Low / Medium / High:
// houses, triangles, draw calls. Needs the 8401 page server (kit pieces are GLBs).
//   flock /tmp/oathwild-browser.lock node housekit/tests/cost.mjs
import { chromium } from '/home/radgh/claude/playground/node_modules/playwright/index.mjs';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.goto('http://localhost:8401/housekit/?mode=pieces');
const rows = await p.evaluate(async () => {
  const { createHouseKit } = await import('/housekit/js/housekit.js');
  const { loadHouseKit } = await import('/housekit/js/build.js');
  const { describeHouse } = await import('/housekit/js/describe.js');
  const snaps = (await fetch('/housekit/data/larkford.json').then(r => r.json())).houses;
  const out = [];
  for (const quality of ['low', 'medium', 'high']) {
    const hk = await createHouseKit({ quality });
    for (const culture of hk.names().cultures) {
      let tri = 0, houses = 0, calls = 0;
      for (const seed of [1, 2, 3]) { const t = hk.build({ seed, culture, quality, streets: [{ from: [-36, 0], to: [36, 0] }] }); tri += t.stats.triangles; houses += t.stats.houses; calls += t.stats.drawCalls; t.dispose(); }
      out.push({ quality, what: culture, houses: houses / 3, triangles: Math.round(tri / 3), perHouse: Math.round(tri / houses), drawCalls: calls / 3 });
    }
    const kit = await loadHouseKit({ quality }), sink = kit.sink();
    for (const s of snaps) kit.addParts(sink, describeHouse(s.house, kit.S, { ...s.ctx, quality }).parts, { at: s.house.at, facing: s.house.facing, y0: s.house.floorY });
    out.push({ quality, what: 'larkford houses', houses: snaps.length, triangles: sink.n, perHouse: Math.round(sink.n / snaps.length), drawCalls: 1 });
    for (const kind of ['wood', 'stone']) { const t = hk.bridge({ a: [0, 0], b: [18, 0], y: 0, kind, base: -3 }); out.push({ quality, what: kind + ' bridge 18 m', houses: 0, triangles: t.stats.triangles, perHouse: 0, drawCalls: t.stats.drawCalls }); t.dispose(); }
  }
  return out;
});
for (const r of rows) console.log(r.quality.padEnd(7), r.what.padEnd(18), `houses ${String(r.houses).padStart(5)}  triangles ${String(r.triangles).padStart(7)}  per house ${String(r.perHouse).padStart(5)}  draw calls ${r.drawCalls}`);
await b.close();
