// Farhaul — the builder tool (H3): the Build Kit in the game. With the Builder in hand, a piece menu sits over the tool
// belt (foundations, floors, walls, roofs, ramps and stairs, yard pieces, and the placed things: workbench, crate,
// bed, sawmill, kiln, smelter); the crosshair aims, the ghost shows the piece green (it fits, with its cost) or red (the
// reason); Use places it, Take down removes what the crosshair is on (refund into the bag). The sim decides every
// placement (js/sim/build.js runs the kit's own rules) — the ghost here runs the same kit checks so it never says yes
// to what the sim refuses.
//
// Also draws every base (Build Kit createBaseView per base) and every placed thing (createFixtureView), and gives the
// walker their colliders (bases: the kit's surfaceAt / push; placed things: their boxes).
//
//   const builder = await createBuilder({ THREE, world, link, data, tune, toast, statics })
//   builder.sync(view)             after every sim reply: bases and things to draw
//   builder.update(dt, active)     every frame: the ghost (only while the Builder is held and nothing covers the view)
//   builder.place() · remove() · turn() · step(d) · pick(kind, id) · active · selection · ghost state (tests)
//   builder.thingAt(x, z, r)       the nearest placed thing within r of (x, z) (Use opens it)
import { createBase, snapYaw, DIR, PIECE_CODES } from '../../../../buildkit/js/base.js';
import { createBuildLook, createBaseView, createGhost, createFixtureView } from '../../../../buildkit/js/draw.js';
import { FIXTURES } from '../../../../buildkit/js/fixtures.js';
import { count } from '../sim/bag.js';
import { displayName } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { viewOpen, tierLockText } from '../sim/towns.js';
import { gateText } from '../sim/levels.js';
import { createRoadTool } from './roads.js';

const REACH = 34;              // the crosshair's reach from the camera (the sim's build.reach is from the settler)
const PATCH_HALF = 16;         // the height patch sent with a placement: 33 × 33 heights, 1 m apart

/** The piece menu: the groups (Build Kit pieces in the chosen material: timber at start, stone with the Settlement, alloy
 *  with the Town — H10, recipes.json materials). */
export const MENU = [
  { id: 'foundation', label: 'Base', items: ['foundation-low', 'foundation-mid', 'foundation-tall'] },
  { id: 'floor', label: 'Floor', items: ['floor', 'stairs', 'ramp'] },
  { id: 'wall', label: 'Walls', items: ['wall', 'wall-door', 'wall-window', 'wall-half', 'wall-wide'] },
  { id: 'roof', label: 'Roof', items: ['roof-flat', 'roof-slope', 'roof-corner'] },
  { id: 'yard', label: 'Yard', items: ['fence', 'gate', 'light', 'pillar'] },
  { id: 'things', label: 'Things', items: ['workbench', 'crate', 'bed', 'sawmill', 'kiln', 'smelter', 'stone_works', 'vehicle_pad'], things: true },
  // H5: roads (js/play/roads.js): Use at a start, then at an end; with your road under the crosshair, a better surface upgrades it
  { id: 'roads', label: 'Roads', items: ['road-dirt', 'road-gravel', 'road-paved'], roads: true },
];
const ROAD_REACH = 150;        // the crosshair reaches this far with a road chosen (a segment is up to 120 m)
export const MATERIALS = ['timber', 'stone', 'alloy'];

export async function createBuilder({ THREE, world, link, data, tune, toast, statics = () => [] }) {
  const P = data.pieces, R = world.realm;
  const ground = { heightAt: (x, z) => R.groundAt(x, z), waterAt: (x, z) => R.waterAt(x, z) };
  const look = await createBuildLook({ THREE, renderer: world.renderer });
  const ghost = createGhost({ THREE, scene: world.scene, look });
  const things = createFixtureView({ THREE, scene: world.scene, look });
  const bases = new Map();          // id → { kit, view, sig }
  let fixtures = [];                // the sim's placed things (+ the town's statics)
  const fresh = createBase({ at: [0, 0, 0], yaw: 0, pieces: P, ground });   // the ghost of a new base's first foundation
  const sel = { group: 'foundation', item: 'foundation-low', turn: 0, mat: 'timber' };
  const lockOf = t => (viewOpen(link.view, t) ? '' : tierLockText(data, t));
  // H11: the tier or the blueprint a thing waits for, in words ('' = open) — the sim's own gate on the page's view
  const gateOf = (kind, id) => (link.view ? gateText(link.view, data, kind, id) : '');
  let aim = null;                   // { kind: 'piece' | 'thing', ok, reason, cost, … } — what Use would do now
  const coarse = world.coarse;
  const roads = createRoadTool({ THREE, world, link, data, tune, toast });
  const roadSurface = () => sel.item.replace(/^road-/, '');
  const onRoads = () => MENU.find(g => g.id === sel.group)?.roads;

  // ------------------------------------------------------------------ drawing what the sim holds
  function sync(view) {
    if (view.bases) {
      for (const [id, b] of Object.entries(view.bases)) {
        const sig = JSON.stringify([b.at, b.yaw, b.rows.length, b.rows.map(r => r.slice(0, 6))]);
        let e = bases.get(id);
        if (e && e.sig === sig) continue;
        if (!e) {
          const kit = createBase({ at: b.at, yaw: b.yaw, pieces: P, ground });
          e = { kit, view: createBaseView({ THREE, scene: world.scene, look, base: kit, far: coarse ? 110 : 170 }), sig: '' };
          bases.set(id, e);
        }
        e.kit.load(b.rows.map(r => r.slice(0, 6)));
        e.sig = sig;
        e.view.sync();
      }
      for (const [id, e] of bases) if (!view.bases[id]) { e.view.dispose(); bases.delete(id); }
    }
    if (view.fixtures) {
      fixtures = [...Object.values(view.fixtures), ...statics()];
      things.set(fixtures);
    }
  }

  // ------------------------------------------------------------------ the walker: bases and placed things are solid
  const boxOf = f => { const F = FIXTURES[f.kind]; return F ? { w: F.w, d: F.d, h: F.h } : { w: 1, d: 1, h: 1 }; };
  const local = (f, x, z) => { const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0), dx = x - f.at[0], dz = z - f.at[2]; return [dx * c - dz * s, dx * s + dz * c]; };
  const nearBases = (x, z, r) => [...bases.values()].filter(e => e.kit.size && e.kit.near(x, z, r).length);
  world.addSolids({
    surfaceAt(x, z, y, up) {
      let best = null;
      for (const e of nearBases(x, z, 1)) { const s = e.kit.surfaceAt(x, z, y, up); if (s != null && (best == null || s > best)) best = s; }
      for (const f of fixtures) {
        if (Math.abs(f.at[0] - x) > 3 || Math.abs(f.at[2] - z) > 3) continue;
        const B = boxOf(f), [lx, lz] = local(f, x, z), top = f.at[1] + B.h;
        if (Math.abs(lx) <= B.w / 2 && Math.abs(lz) <= B.d / 2 && top <= y + up && (best == null || top > best)) best = top;
      }
      return best;
    },
    push(x, z, y, r, h, up) {
      for (const e of nearBases(x, z, r + 1)) [x, z] = e.kit.push(x, z, y, r, h, up);
      for (const f of fixtures) {
        if (Math.abs(f.at[0] - x) > 3.5 || Math.abs(f.at[2] - z) > 3.5) continue;
        const B = boxOf(f), top = f.at[1] + B.h;
        if (top <= y + up || f.at[1] >= y + h) continue;
        const [lx, lz] = local(f, x, z), hx = B.w / 2 + r, hz = B.d / 2 + r;
        if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
        let ox = lx, oz = lz;
        if (hx - Math.abs(lx) < hz - Math.abs(lz)) ox = Math.sign(lx || 1) * hx; else oz = Math.sign(lz || 1) * hz;
        const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0);
        x = f.at[0] + ox * c + oz * s; z = f.at[2] - ox * s + oz * c;
      }
      return [x, z];
    },
  });

  // ------------------------------------------------------------------ aiming
  // the crosshair sits a little above the middle of the screen (css: top 44 %), so the settler never stands in front of what you aim at
  const ray = new THREE.Raycaster(), centre = new THREE.Vector2(0, 0.12);
  /** A ray against a turned box (lo / hi in its own frame) → { t, n } or null. */
  function rayBox(o, d, cx, cz, yaw, lo, hi, tMax) {
    const C = Math.cos(yaw), S = Math.sin(yaw), ox = o.x - cx, oz = o.z - cz;
    const O = [ox * C - oz * S, o.y, ox * S + oz * C], D = [d.x * C - d.z * S, d.y, d.x * S + d.z * C];
    let t0 = 0, t1 = tMax, axis = -1, sgn = 0;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) return null; continue; }
      let ta = (lo[a] - O[a]) / D[a], tb = (hi[a] - O[a]) / D[a], s = -1;
      if (ta > tb) { [ta, tb] = [tb, ta]; s = 1; }
      if (ta > t0) { t0 = ta; axis = a; sgn = s; }
      if (tb < t1) t1 = tb;
      if (t0 > t1) return null;
    }
    if (axis < 0) return null;
    const ln = [0, 0, 0]; ln[axis] = sgn;
    return { t: t0, n: new THREE.Vector3(ln[0] * C + ln[2] * S, ln[1], -ln[0] * S + ln[2] * C) };
  }
  /** The first thing the crosshair meets: a piece (with its base), a placed thing, or the ground. */
  function rayHit(reach = REACH) {
    ray.setFromCamera(centre, world.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let best = null;
    for (const [id, e] of bases) {
      if (!e.kit.size) continue;
      for (const c of e.kit.near(o.x + d.x * REACH / 2, o.z + d.z * REACH / 2, REACH / 2 + 2)) {
        let y0, y1;
        if (c.t === 'box') { y0 = c.y0; y1 = c.y1; } else { const L = c.local, ys = [...(L.y || [0, L.rise || 2])]; y0 = c.y + Math.min(...ys) - (L.t || 0.3); y1 = c.y + Math.max(...ys); }
        const h = rayBox(o, d, c.x, c.z, c.yaw, [-c.w / 2, y0, -c.d / 2], [c.w / 2, y1, c.d / 2], REACH);
        if (h && (!best || h.t < best.t)) best = { t: h.t, normal: h.n, base: id, piece: true };
      }
    }
    for (const f of fixtures) {
      if (f.static) continue;
      const B = boxOf(f);
      const h = rayBox(o, d, f.at[0], f.at[2], f.yaw || 0, [-B.w / 2, f.at[1], -B.d / 2], [B.w / 2, f.at[1] + B.h, B.d / 2], REACH);
      if (h && (!best || h.t < best.t)) best = { t: h.t, normal: h.n, thing: f, piece: false };
    }
    let prev = 0;
    for (let t = 0.5; t <= Math.min(reach, best ? best.t : reach); t += t < 40 ? 0.5 : 1.5) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= R.groundAt(x, z)) {
        let a = prev, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= R.groundAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        if (!best || b < best.t) best = { t: b, normal: new THREE.Vector3(0, 1, 0), piece: false };
        break;
      }
      prev = t;
    }
    if (best) best.point = o.clone().addScaledVector(d, best.t);
    return best;
  }
  const me = () => link.view?.me;
  const have = g => count(me()?.bag || [], g);
  const needText = cost => { for (const [g, n] of Object.entries(cost)) { const h = have(g); if (h < n) return `Needs ${n} ${displayName(data, g, n)} (you have ${h})`; } return ''; };
  const W = world.ctl.walker;
  const tooFar = (x, z) => Math.hypot(x - W.x, z - W.z) > tune('build.reach');

  /** Trees and rocks stand where a square's piece would go (Realm Kit's felling clears trees; H4 clears the ground). */
  function natureBlocks(e, row) {
    const d = P.pieces[row[4]]; if (d.slot !== 'cell') return null;
    const n = d.cells || 1, [di, dj] = DIR[row[3]], pl = e.place(row);
    for (let s = 0; s < n; s++) {
      const c = e.toWorld(pl.x + di * 4 * s, 0, pl.z + dj * 4 * s);
      const near = [...world.trees.colliders(c[0], c[2], 3.2), ...(world.detail?.colliders(c[0], c[2], 3.2) || [])];
      if (near.some(([tx, tz, tr]) => Math.hypot(tx - c[0], tz - c[2]) < 2.6 + tr)) return 'A tree or a rock is in the way: chop it first';
    }
    return null;
  }

  function aimPiece(hit) {
    const id = sel.item, d = P.pieces[id];
    const p = hit.point.clone().addScaledVector(hit.normal, 0.06);
    // the base it goes on: the one hit, else one with pieces within 10 m, else a new one
    let baseId = hit.base || null;
    if (!baseId) { let bd = Infinity; for (const [bid, e] of bases) { const n = e.kit.near(p.x, p.z, 10); if (n.length) { const dd = Math.min(...n.map(c => Math.hypot(c.x - p.x, c.z - p.z))); if (dd < bd) { bd = dd; baseId = bid; } } } }
    const kit = baseId ? bases.get(baseId).kit : fresh;
    const camYaw = Math.atan2(-(p.x - world.camera.position.x), -(p.z - world.camera.position.z));
    if (!baseId) {
      if (!d.foundation) return { kind: 'piece', ok: false, reason: 'Start with a foundation', row: null };
      fresh.yaw = snapYaw(camYaw); fresh.at[0] = p.x; fresh.at[2] = p.z; fresh.at[1] = 0;
      const g = fresh.groundUnderCell(0, 0);
      fresh.at[1] = Math.round(Math.max(g.min + d.height, g.max) * 1000) / 1000;
      p.x = fresh.at[0]; p.z = fresh.at[2]; p.y = fresh.at[1];
    }
    const rel = camYaw - kit.yaw, auto = ((Math.round(-rel / (Math.PI / 2)) % 4) + 4) % 4;
    let row = kit.snap([p.x, p.y, p.z], id, d.turns ? (auto + sel.turn) % 4 : 0); row[5] = sel.mat;
    let res = kit.check(row, { have });
    if (!res.ok && res.reason === 'Something is already built here') {
      const alts = [];
      if (d.slot === 'cell') {
        const [lx, , lz] = kit.toLocal(p.x, p.y, p.z), u = lx / 4 - row[0], v = lz / 4 - row[1];
        const f = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : (v > 0 ? 2 : 0), [di, dj] = DIR[f];
        alts.push([row[0] + di, row[1] + dj, row[2], row[3], row[4], row[5]], [row[0], row[1], row[2] + 1, row[3], row[4], row[5]]);
      } else alts.push([row[0], row[1], row[2] + 1, row[3], row[4], row[5]]);
      for (const a of alts) { const r2 = kit.check(a, { have }); if (r2.ok || r2.reason !== 'Something is already built here') { row = a; res = r2; break; } }
    }
    let reason = lockOf(data.recipes.materials?.[sel.mat] ?? 1) || gateOf('material', sel.mat) || gateOf('piece', sel.item) || (res.ok ? '' : res.reason);
    const pl = kit.place(row), w = kit.toWorld(pl.x, pl.y, pl.z);
    if (!reason) reason = natureBlocks(kit, row) || '';
    if (!reason && tooFar(w[0], w[2])) reason = reasonText('tooFar');
    return { kind: 'piece', ok: !reason, reason, cost: res.cost || {}, row, base: baseId, kit, at: baseId ? null : [...fresh.at], yaw: kit.yaw, label: d.label };
  }

  function aimThing(hit) {
    const kind = sel.item, def = data.recipes.fixtures[kind], B = FIXTURES[kind];
    const p = hit.point;
    if (hit.thing || (hit.piece && hit.normal.y < 0.7)) return { kind: 'thing', ok: false, reason: 'Aim at the ground or a floor', thing: kind, at: [p.x, p.y, p.z], yaw: 0, cost: def.cost, label: def.name };
    const face = Math.atan2(-(W.x - p.x), -(W.z - p.z));        // its front (−z) toward you
    const yaw = snapYaw(face + sel.turn * Math.PI / 2);
    const at = [p.x, hit.piece ? p.y : R.groundAt(p.x, p.z), p.z];
    let reason = lockOf(def.unlock) || gateOf('fixture', kind);
    if (R.waterAt(p.x, p.z) !== null && !hit.piece) reason = reasonText('onWater');
    if (!reason && def.pad && hit.piece) reason = reasonText('notOnGround');
    if (!reason && !hit.piece && !def.pad) for (let a = 0; a < 6; a++) { const gx = p.x + Math.cos(a * 1.047) * def.radius, gz = p.z + Math.sin(a * 1.047) * def.radius; if (Math.abs(R.groundAt(gx, gz) - at[1]) > 0.8) { reason = reasonText('tooSteep'); break; } }
    // H8: a vehicle pad levels its ground — the same corner rule as the sim (js/sim/build.js padCorners)
    if (!reason && !hit.piece && def.pad) {
      const [w, d] = def.pad, c = Math.cos(yaw), sn = Math.sin(yaw);
      for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, -d / 2], [0, d / 2]]) {
        const gx = p.x + u * c + v * sn, gz = p.z - u * sn + v * c;
        if (Math.abs(R.groundAt(gx, gz) - at[1]) > def.padRise || R.waterAt(gx, gz) !== null) { reason = reasonText('tooSteep'); break; }
      }
    }
    if (!reason) for (const f of fixtures) { const r2 = f.static ? 1.4 : (data.recipes.fixtures[f.kind]?.radius ?? 1); if (Math.hypot(f.at[0] - p.x, f.at[2] - p.z) < def.radius + r2 - 0.05 && Math.abs(f.at[1] - at[1]) < 2) { reason = reasonText('thingInWay'); break; } }
    if (!reason) for (const e of nearBases(p.x, p.z, def.radius + 1)) { const [px, pz] = e.kit.push(p.x, p.z, at[1] + 0.05, def.radius * 0.8, 1.4, 0.3); if (Math.hypot(px - p.x, pz - p.z) > 0.02) { reason = reasonText('wallInWay'); break; } }
    if (!reason && !hit.piece) {
      const near = [...world.trees.colliders(p.x, p.z, B.w), ...(world.detail?.colliders(p.x, p.z, B.w) || [])];
      if (near.some(([tx, tz, tr]) => Math.hypot(tx - p.x, tz - p.z) < def.radius + tr)) reason = 'A tree or a rock is in the way';
    }
    if (!reason) reason = needText(def.cost);
    if (!reason && tooFar(p.x, p.z)) reason = reasonText('tooFar');
    return { kind: 'thing', ok: !reason, reason, thing: kind, at, yaw, cost: def.cost, label: def.name };
  }

  // ------------------------------------------------------------------ the height patch the sim checks the ground with
  function patchAt(cx, cz) {
    const n = PATCH_HALF * 2 + 1, x0 = Math.round(cx) - PATCH_HALF, z0 = Math.round(cz) - PATCH_HALF, h = new Array(n * n), w = new Array(n * n);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const x = x0 + a, z = z0 + b; h[b * n + a] = Math.round(R.groundAt(x, z) * 1000) / 1000; w[b * n + a] = R.waterAt(x, z); }
    return { x0, z0, step: 1, nx: n, nz: n, h, w };
  }

  // ------------------------------------------------------------------ actions
  let active = false;
  const refusedText = e => e.text || (e.reason === 'needGoods' && e.item ? `Needs ${e.need} ${displayName(data, e.item, e.need)} (you have ${e.have})` : reasonText(e.reason));
  async function place() {
    const A = aim;
    if (!A) return false;
    if (A.kind === 'road') return roads.use();
    if (!A.ok) { toast(A.reason, 'warn'); return false; }
    await link.send('move', { at: [W.x, W.y, W.z] });
    let ev;
    if (A.kind === 'piece') {
      const pl = A.kit.place(A.row), w = A.kit.toWorld(pl.x, pl.y, pl.z);
      ev = await link.send('build', { ...(A.base ? { base: A.base } : { at: A.at, yaw: A.yaw }), row: A.row, patch: patchAt(w[0], w[2]) });
    } else ev = await link.send('place', { kind: A.thing, at: A.at.map(v => Math.round(v * 1000) / 1000), yaw: A.yaw, patch: patchAt(A.at[0], A.at[2]) });
    const r = ev.find(e => e.type === 'refused');
    if (r) { toast(refusedText(r), 'warn'); return false; }
    return true;
  }
  async function remove() {
    if (onRoads()) return roads.remove(rayHit(ROAD_REACH));
    const hit = rayHit();
    if (!hit || (!hit.piece && !hit.thing)) { toast('Aim at a piece or a placed thing to take it down.', 'warn'); return false; }
    await link.send('move', { at: [W.x, W.y, W.z] });
    let ev;
    if (hit.thing) ev = await link.send('unplace', { fixture: hit.thing.id });
    else {
      const kit = bases.get(hit.base).kit, p = hit.point.clone().addScaledVector(hit.normal, -0.06);
      let found = null;
      for (const id of PIECE_CODES) { const pc = kit.find(kit.snap([p.x, p.y, p.z], id, 0)); if (pc) { found = pc; break; } }
      if (!found) for (const id of ['wall', 'pillar', 'floor', 'ramp', 'stairs']) for (let k = -1; k <= 0 && !found; k++) found = kit.find(kit.snap([p.x, p.y + k * 3, p.z], id, 0));
      if (!found) { toast('Aim at a piece to take it down.', 'warn'); return false; }
      const pl = kit.place([found.i, found.j, found.k, found.face, found.piece, found.tier]), w = kit.toWorld(pl.x, pl.y, pl.z);
      ev = await link.send('unbuild', { base: hit.base, row: [found.i, found.j, found.k, found.face, found.piece], patch: patchAt(w[0], w[2]) });
    }
    const r = ev.find(e => e.type === 'refused');
    if (r) { toast(refusedText(r), 'warn'); return false; }
    const done = ev.find(e => e.type === 'unbuilt' || e.type === 'unplaced');
    const back = Object.entries(done?.refund || {}).map(([g, n]) => `${n} ${displayName(data, g, n)}`).join(', ');
    toast(back ? `Taken down: ${back} back.` : 'Taken down.', 'info');
    return true;
  }
  const allItems = MENU.flatMap(g => g.items.map(id => ({ group: g.id, id })));
  function step(dir) {
    const k = allItems.findIndex(x => x.id === sel.item), n = allItems[(k + dir + allItems.length) % allItems.length];
    if (n.group !== sel.group) roads.cancel();
    sel.group = n.group; sel.item = n.id; sel.turn = 0;
  }
  function pick(id) { const n = allItems.find(x => x.id === id); if (n) { if (n.group !== sel.group) roads.cancel(); sel.group = n.group; sel.item = n.id; sel.turn = 0; } }

  function update(dt, on) {
    for (const e of bases.values()) e.view.update(world.camera);
    active = on;
    if (!on) { aim = null; ghost.hide(); roads.hide(); return; }
    if (onRoads()) { ghost.hide(); aim = roads.aimAt(rayHit(ROAD_REACH), roadSurface()); return; }
    roads.hide();
    const hit = rayHit();
    if (!hit) { aim = null; ghost.hide(); return; }
    const isThing = MENU.find(g => g.id === sel.group)?.things;
    aim = isThing ? aimThing(hit) : aimPiece(hit);
    if (aim.kind === 'piece' && aim.row) ghost.show(aim.kit, aim.row, aim.ok);
    else if (aim.kind === 'thing') ghost.showFixture(aim.thing, aim.at, aim.yaw, aim.ok);
    else ghost.hide();
  }

  /** The nearest placed thing within r of (x, z) (statics too: the town board). */
  function thingAt(x, z, r) {
    let best = null, bd = Infinity;
    for (const f of fixtures) {
      const B = boxOf(f), [lx, lz] = local(f, x, z);
      const dd = Math.hypot(Math.max(0, Math.abs(lx) - B.w / 2), Math.max(0, Math.abs(lz) - B.d / 2));
      if (dd <= r && dd < bd) { bd = dd; best = f; }
    }
    return best ? { thing: best, dist: bd } : null;
  }

  return {
    sync, update, place, remove, step, pick, thingAt, patchAt, rayHit,
    turn() { if (onRoads()) { roads.cancel(); return; } sel.turn = (sel.turn + 1) % 4; },
    setMaterial(m) { if (MATERIALS.includes(m)) sel.mat = m; },
    lockOf, gateOf,
    roads,
    get aim() { return aim; }, get active() { return active; }, get selection() { return { ...sel }; },
    get bases() { return bases; }, get fixtures() { return fixtures; }, look,
    costLine(cost) { return Object.entries(cost || {}).map(([g, n]) => `${n} ${displayName(data, g, n)}`).join(' · '); },
  };
}
