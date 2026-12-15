// Game-card screenshots of a big, grown Arcline city behind its walls and turrets (owner 2026-12-15: "focus more on a
// large, expanded city and walls"). Uses the game's own ?dev start + sim (place, buildRoad, paintZone, buildWall,
// buildTurret, city.grow) the way tools/zone-shots.mjs does — a "fast build", no invented art.
//   node prototypes/arcline/tools/card-city.mjs [outDir]     (BASE defaults to the stable server, http://localhost:8400)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] || 'test-results/arcline-card';
mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:8400';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`${base}/prototypes/arcline/?dev`);
  await page.waitForFunction(() => window.gameEye?.state().founding, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(async () => {
    const r = window.app.r, N = r.size, v = window.gameEye.view, B = window.gameEye.B;
    const root = '/prototypes/arcline/js/sim/';
    const { level } = await import(root + 'terrain.js');
    const { ZONE } = await import(root + 'region.js');
    const RS = await import(root + 'research.js');
    const { TECHS } = await import(root + 'research-data.js');
    // a 64 × 56 flat dry site around the camera, nests pushed back
    const W = 64, D = 56;
    const x0 = Math.max(6, Math.min(N - W - 6, Math.round(v.cam.x) - W / 2)), z0 = Math.max(6, Math.min(N - D - 6, Math.round(v.cam.z) - D / 2));
    for (let z = z0 - 3; z < z0 + D + 3; z++) for (let x = x0 - 3; x < x0 + W + 3; x++) { const i = z * N + x; r.ter.water[i] = 0; r.ter.deposit[i] = 0; r.ter.flora[i] = 0; }
    level(r.ter, x0 - 3, z0 - 3, W + 6, D + 6, 2);
    r.nests = r.nests.filter(n => Math.hypot(n.x - x0 - W / 2, n.z - z0 - D / 2) > 55);
    const cx = x0 + W / 2 - 1, cz = z0 + D / 2 - 1;
    window.gameEye.foundAt(cx, cz);
    // a late-game city: every milestone and every research done, money and materials to spend
    r.milestone = 6; r.money = 1e9; r.stock = r.stock || {};
    for (const k of ['steel', 'concrete', 'cells', 'metal', 'stone', 'crystal']) r.stock[k] = 1e7;
    RS.ensureResearch?.(r); for (const t of TECHS) { try { RS.completeTech(r, t.id); } catch (e) { r.research.done[t.id] = r.day; } }
    const log = [];
    const tryDo = (what, fn) => { const q = fn(); if (q && q.ok === false) log.push(`${what}: ${q.why}`); return q; };
    // street grid inside the wall: avenues every 9 tiles, a cross of avenues through the middle
    const ix0 = x0 + 4, iz0 = z0 + 4, ix1 = x0 + W - 5, iz1 = z0 + D - 5;
    const xs = [], zs = [];
    for (let x = ix0; x <= ix1; x += 9) xs.push(x);
    for (let z = iz0; z <= iz1; z += 9) zs.push(z);
    for (const z of zs) tryDo('road', () => B.buildRoad(r, B.lineTiles(ix0, z, ix1, z), 2));
    for (const x of xs) tryDo('road', () => B.buildRoad(r, B.lineTiles(x, iz0, x, iz1), 2));
    // roads out through the wall (gates) on all four sides
    const mx = xs[Math.floor(xs.length / 2)], mz = zs[Math.floor(zs.length / 2)];
    tryDo('road', () => B.buildRoad(r, B.lineTiles(mx, z0 - 3, mx, iz0), 2));
    tryDo('road', () => B.buildRoad(r, B.lineTiles(mx, iz1, mx, z0 + D + 2), 2));
    tryDo('road', () => B.buildRoad(r, B.lineTiles(x0 - 3, mz, ix0, mz), 2));
    tryDo('road', () => B.buildRoad(r, B.lineTiles(ix1, mz, x0 + W + 2, mz), 2));
    // services + a landmark on a few blocks, zones on the rest: shops/towers in the middle, industry on one edge
    const blocks = [];
    for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < zs.length - 1; b++) blocks.push({ x: xs[a] + 1, z: zs[b] + 1, w: xs[a + 1] - xs[a] - 1, d: zs[b + 1] - zs[b] - 1, a, b });
    const midA = (xs.length - 2) / 2, midB = (zs.length - 2) / 2;
    const placed = [];
    for (const bl of blocks) {
      const dist = Math.hypot(bl.a - midA, bl.b - midB);
      const pick = (id) => { for (let k = 0; k < bl.d; k++) for (let j = 0; j < bl.w; j++) { const q = B.place(r, id, bl.x + j, bl.z + k); if (q.ok) { placed.push(id); return true; } } return false; };
      // the far row (small a + small b corner) holds the plants: power blocks and a pump block around a reservoir
      if (bl.b === 0 && bl.a <= 2) { for (let n = 0; n < 4; n++) pick('svc-power2'); continue; }
      if (bl.a === 0 && bl.b === 1) {
        const pz = bl.z + 3; for (let x = bl.x; x < bl.x + bl.w; x++) for (const z of [pz, pz + 1]) r.ter.water[z * N + x] = 1;
        for (let x = bl.x; x + 1 < bl.x + bl.w; x += 2) { B.place(r, 'svc-water', x, bl.z + 1); B.place(r, 'svc-water', x, pz + 2); }
        r.terrainChanged = true; continue;
      }
      if (bl.a === 0 && bl.b === 2) { for (let n = 0; n < 4; n++) pick('svc-power2'); continue; }
      if (bl.a === xs.length - 2 && bl.b === zs.length - 2) { pick('svc-power2'); pick('svc-school'); pick('svc-university'); continue; }
      if (bl.a === 1 && bl.b === zs.length - 2) { pick('lm-arcology'); pick('pk-neon'); continue; }
      if (bl.a === xs.length - 2 && bl.b === 0) { pick('lm-spaceport'); continue; }
      const zone = bl.b === zs.length - 2 && bl.a >= xs.length - 3 ? 'I' : dist < 1.3 ? 'C' : (bl.a + bl.b) % 3 === 0 ? 'C' : 'R';
      // a park corner in some home blocks
      if (zone === 'R' && (bl.a * 7 + bl.b) % 4 === 0) pick(['pk-fountain', 'pk-garden', 'pk-court', 'pk-playground'][(bl.a + bl.b) % 4]);
      tryDo('zone', () => B.paintZone(r, B.rectTiles(bl.x, bl.z, bl.x + bl.w - 1, bl.z + bl.d - 1), ZONE[zone]));
    }
    // the wall: a ring two tiles outside the streets (best wall), gates where the roads cross, turrets just inside
    const wx0 = x0 + 1, wz0 = z0 + 1, wx1 = x0 + W - 2, wz1 = z0 + D - 2;
    const ring = [...B.lineTiles(wx0, wz0, wx1, wz0), ...B.lineTiles(wx1, wz0, wx1, wz1), ...B.lineTiles(wx1, wz1, wx0, wz1), ...B.lineTiles(wx0, wz1, wx0, wz0)];
    tryDo('wall', () => B.buildWall(r, ring, 'wall-3'));
    const kinds = ['tur-rail', 'tur-arc', 'tur-pulse', 'tur-mortar'];
    let k = 0;
    const tur = (x, z) => { const q = B.buildTurret(r, kinds[k++ % kinds.length], x, z); if (!q.ok) log.push(`turret ${x},${z}: ${q.why}`); };
    for (let x = wx0 + 2; x < wx1 - 1; x += 6) { tur(x, wz0 + 1); tur(x, wz1 - 1); }
    for (let z = wz0 + 5; z < wz1 - 2; z += 6) { tur(wx0 + 1, z); tur(wx1 - 1, z); }
    for (const [x, z] of [[wx0 + 1, wz0 + 1], [wx1 - 1, wz0 + 1], [wx0 + 1, wz1 - 1], [wx1 - 1, wz1 - 1]]) tur(x, z);
    window.gameEye.afterBuild?.();
    return { x0, z0, W, D, cx, cz, N, placed, log: log.slice(0, 30), turrets: r.turrets.length };
  });
  console.log(JSON.stringify(info));
  await page.getByRole('button', { name: 'Close', exact: true }).first().click({ timeout: 3000 }).catch(() => {});
  // grow the zones with the sim's own grow(): good land, power + water everywhere, plenty of arrivals
  await page.evaluate(async (info) => {
    const r = window.app.r, city = await import('/prototypes/arcline/js/sim/city.js');
    const { rng } = await import('/citykit/js/kit/rng.js'), R = rng(11);
    window.app.speed = 0;
    for (let k = 0; k < 40; k++) {
      city.tick(r, 1);
      { const V = r.tiles.value; for (let i = 0; i < V.length; i++) { const x = i % r.size, z = (i / r.size) | 0, d = Math.hypot((x - info.cx) / info.W, (z - info.cz) / info.D) * 2; V[i] = k < 10 ? 0.45 : Math.max(0.3, Math.min(0.97, 1.05 - d * 0.75)); } } if (r.waterNet?.reach) r.waterNet.reach.fill(1);
      r.people.total = 120000; r.people.arriving = 60000; r.people.edu = 1; r.milestone = 6;
      for (const l of r.lots) { l.powered = 1; l.wet = 1; }
      r.day += 20; city.grow(r, R);
    }
    r.people.arriving = 0;
    r.people.total = r.lots.reduce((s, l) => s + (l.kind === 'zoned' ? (l.people || 0) : 0), 0) || r.people.total;
    r.money = 2.4e6;
    r.stock = { metal: 1840, stone: 2630, crystal: 412, steel: 960, concrete: 1310, cells: 225 };
    window.gameEye.afterBuild?.();
  }, info);
  const lots = await page.evaluate(() => { const c = {}; for (const l of window.app.r.lots) if (l.kind === 'zoned') { const k = `${l.zone}${l.tier}`; c[k] = (c[k] || 0) + 1; } return c; });
  console.log('zoned lots by zone+tier', JSON.stringify(lots));

  async function shoot(name, { night, zoom, rot = 0, dx = 0, dz = 0, fight = false }) {
    await page.evaluate(({ night, zoom, rot, dx, dz, info }) => {
      const r = window.app.r, v = window.gameEye.view, cyc = 4;
      r.day = Math.floor(r.day / cyc) * cyc + (night === true ? 2 : night === false ? 0.6 : night);
      v.cam.x = info.x0 + info.W / 2 + dx; v.cam.z = info.z0 + info.D / 2 + dz; v.cam.zoom = zoom; v.cam.rot = rot;
    }, { night, zoom, rot, dx, dz, info });
    await page.waitForFunction(() => window.gameEye.state().baking === 0, null, { timeout: 600000 }).catch(() => {});
    if (fight) {
      // a swarm at the wall: the game's own creatures, the turrets fire on their own
      await page.evaluate(({ info }) => {
        const S = window.app.sim; if (!S) return;
        window.app.speed = 1;
        const kinds = ['swarmer', 'swarmer', 'swarmer', 'breaker', 'sapper', 'brute'];
        for (let n = 0; n < 40; n++) { const side = n % 2; const x = side ? info.x0 + info.W + 1 + Math.random() * 4 : info.x0 + 14 + Math.random() * 40; const z = side ? info.z0 + 14 + Math.random() * 34 : info.z0 + info.D + 1 + Math.random() * 4; S.horde.spawn(kinds[n % kinds.length], x, z); }
      }, { info });
      await page.waitForTimeout(4500);
      await page.evaluate(({ night }) => { const r = window.app.r, cyc = 4; r.day = Math.floor(r.day / cyc) * cyc + (night === true ? 2 : night === false ? 0.6 : night); }, { night });
    } else {
      await page.evaluate(() => { window.app.speed = 1; });
      await page.waitForTimeout(1500);
    }
    await page.waitForFunction(() => window.gameEye.state().baking === 0, null, { timeout: 600000 }).catch(() => {});
    await page.waitForTimeout(800);
    await page.evaluate(() => { document.querySelectorAll('#toasts > *').forEach(t => t.remove()); });
    for (const n of ['Close', 'Hide']) await page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 800 }).catch(() => {});
    await page.screenshot({ path: `${out}/arcline-${name}.png` });
    await page.evaluate(() => { window.app.speed = 0; });
    console.log('shot', name);
  }
  await shoot('day-fight-close', { night: false, zoom: 0.52, dx: 12, dz: 12, fight: true });
  await shoot('dusk-fight-close', { night: 1.05, zoom: 0.52, dx: 12, dz: 12, fight: true });
  await shoot('night-fight-close', { night: true, zoom: 0.52, dx: 12, dz: 12, fight: true });
  if (process.env.ALL) await shoot('night-wide', { night: true, zoom: 0.4, dx: 4, dz: 4 });
  if (process.env.ALL) await shoot('day-wide', { night: false, zoom: 0.4, dx: 4, dz: 4 });
  if (process.env.ALL) await shoot('night-mid', { night: true, zoom: 0.5, dx: 10, dz: 10 });
  await shoot('day-fight', { night: false, zoom: 0.45, dx: 8, dz: 8, fight: true });
  await shoot('dusk-fight', { night: 1.05, zoom: 0.45, dx: 8, dz: 8, fight: true });
  console.log('errors:', errs.length ? errs.slice(0, 5) : 'none');
} finally { await browser.close(); }
