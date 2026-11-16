// Owner report 2026-11-16 (screenshot): cars "drifting at an angle" on the roads, and terrace homes "spilling into the
// road" and into their neighbours. Checked on the real baked pictures in a browser:
//   1. every vehicle picture the map picks for a road direction lies exactly along that road (its footprint, read back
//      from the picture's pixels onto the ground, points the way it drives) — at all four view turns;
//   2. every zoned building, at every storey count and every way the game can turn it on its lot, stays inside the lot.
import { test, expect } from '@playwright/test';

test.setTimeout(300000);

test('vehicle pictures lie along their road in every direction and view turn', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const rows = await page.evaluate(async () => {
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const iso = await import('/citykit/js/iso.js');
    const { Baker } = await import('/citykit/js/bake.js');
    const bk = new Baker({ scale: 2 });
    // the long axis of the picture's solid pixels, read back onto the ground (toWorld is linear, so pixel offsets
    // become ground offsets); the model is squashed flat first so its height doesn't tilt the shape
    const groundAxis = c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, sx = 0, sz = 0, xx = 0, zz = 0, xz = 0;
      for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) if (d[(py * c.width + px) * 4 + 3] > 200) {
        const [x, z] = iso.toWorld(px, py, 0); n++; sx += x; sz += z; xx += x * x; zz += z * z; xz += x * z;
      }
      const mx = sx / n, mz = sz / n, cxx = xx / n - mx * mx, czz = zz / n - mz * mz, cxz = xz / n - mx * mz;
      return { ang: 0.5 * Math.atan2(2 * cxz, cxx - czz), n };
    };
    const out = [];
    for (const id of Object.keys(RECIPES).filter(k => RECIPES[k].group === 'vehicles')) {
      const n = RECIPES[id].dirs || 8;
      for (let rot = 0; rot < 4; rot++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const h = Math.atan2(dz, dx);
        // exactly what map.js _vehicle → Sprites.ground does
        const g = build(id, { seed: 3 }); g.userData.pose('drive', 0, iso.headingOfGroundDir(iso.groundDirOfHeading(h, n, rot), n));
        g.scale.y = 0.03;
        const { ang, n: px } = groundAxis(bk.bake(g, { rot: 0, shadow: false }).canvas);
        const want = h + rot * Math.PI / 2;                   // the road's direction as seen from this view turn
        let err = Math.abs(((ang - want) % Math.PI + Math.PI) % Math.PI); err = Math.min(err, Math.PI - err);
        out.push({ id, rot, dir: [dx, dz], err: +(err * 180 / Math.PI).toFixed(2), px });
      }
    }
    return out;
  });
  expect(rows.length).toBeGreaterThanOrEqual(4 * 16);
  for (const r of rows) {
    expect(r.px, `${r.id} drew something`).toBeGreaterThan(30);
    expect(r.err, `${r.id} rot ${r.rot} driving ${r.dir}: body ${r.err}° off its road`).toBeLessThan(2);
  }
});

test('every zoned building stays inside its lot at every storey count and every way the game turns it', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const bad = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const { modelTurn } = await import('/citykit/js/iso.js');
    const { lotFace } = await import('/prototypes/arcline/js/sim/networks.js');
    const catalog = await (await fetch('/prototypes/arcline/data/catalog.json')).json();
    const MARGIN = 0.005;
    const out = [];
    for (const [zone, table] of Object.entries(catalog.zones)) for (const t of table) {
      const r = RECIPES[t.recipe], ps = r.params || [];
      // every value of the first param (storeys/stalls), the others at their ends
      const first = ps[0], combos = [];
      for (let v = first.min; v <= first.max; v += first.step) {
        const rest = ps.slice(1);
        const ends = rest.length ? rest.flatMap(k => [k.min, k.max].map(e => ({ [k.key]: e }))) : [{}];
        for (const e of ends) combos.push({ [first.key]: v, ...e });
      }
      // every lot shape the game grows (as laid, and turned the other way round) with a road on each side in turn:
      // the face the game picks (lotFace) turns the model; its footprint must fit that lot
      const shapes = t.size[0] === t.size[1] ? [t.size] : [t.size, [t.size[1], t.size[0]]];
      const faces = [];
      for (const [w, d] of shapes) for (let side = 0; side < 4; side++) {
        const N = 8, reg = { size: N, tiles: { road: new Uint8Array(N * N) } }, x = 3, z = 3;
        const mark = (tx, tz) => { reg.tiles.road[tz * N + tx] = 1; };
        if (side === 0) for (let j = 0; j < w; j++) mark(x + j, z + d); else if (side === 2) for (let j = 0; j < w; j++) mark(x + j, z - 1);
        else if (side === 3) for (let k = 0; k < d; k++) mark(x + w, z + k); else for (let k = 0; k < d; k++) mark(x - 1, z + k);
        const f = lotFace(reg, x, z, w, d, t.size); if (f.road) faces.push({ w, d, face: f.face });
      }
      for (const c of combos) for (const style of ['chrome', 'pearl', 'copper', 'concrete']) for (const seed of [1, 4]) {
        const model = build(t.recipe, { ...c, style, seed });
        for (const { w, d, face } of faces) {
          const turn = new THREE.Group(); turn.rotation.y = modelTurn(face); turn.add(model); turn.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(turn, true); turn.remove(model);
          const over = Math.max(b.max.x - (w / 2 - MARGIN), -(w / 2 - MARGIN) - b.min.x, b.max.z - (d / 2 - MARGIN), -(d / 2 - MARGIN) - b.min.z);
          if (over > 1e-6) out.push({ recipe: t.recipe, params: c, style, seed, lot: `${w}×${d}`, face, over: +over.toFixed(3) });
        }
      }
      if (!faces.length) out.push({ recipe: t.recipe, why: 'no lot shape can face a road' });
    }
    return out;
  });
  expect(bad, 'zoned buildings outside their lots: ' + JSON.stringify(bad.slice(0, 8))).toEqual([]);
});
