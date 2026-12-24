// Cars on the roads: Vehicle Kit models (textured, painted) merged into one geometry per look and drawn instanced
// (a handful of draws for every car). Cars drive their lane tile to tile along the road links, pick a turn at
// junctions, slow down where the road is jammed, vanish in tunnels and rise onto bridges. How many there are near the
// camera follows the traffic map, so a jam shows as a queue and a fix visibly empties the road.
// R9: no trips, no cars — the streets of a town nobody lives in yet stay empty (there used to be a base number of
// cars on every road tile), and the first cars come with the first month's homes and jobs.
// R7: while you drive (js/drive), the cars are solid — solidAt() is what your car runs into, they brake for you when
// you are in their way (setObstacle), and a car you hit stops and waits a moment (bump).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N } from '../sim/worldgen.js';
import { DIRS, STRUCT, carsOn } from '../sim/consts.js';
import { YS, groundY } from './units.js';
import { hash01 } from '../sim/rng.js';

const LOOKS = [['sedan', 'red'], ['sedan', 'sky'], ['sedan', 'white'], ['wagon', 'sage'], ['hatchback', 'yellow'], ['mailvan', 'white'], ['boxtruck', 'white'], ['pickup', 'navy']];
const CAP = { low: 140, medium: 360, high: 700 };

async function carGeometries() {
  const kit = await import('../../../../vehiclekit/js/kit.js');
  const out = [];
  for (const [id, paint] of LOOKS) {
    let g;
    try {
      const m = kit.buildModel(id, { paint: kit.PAINTS[paint] ? paint : undefined });
      m.updateMatrixWorld(true);
      const parts = [];
      m.traverse(o => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
        if (!geo.attributes.color) geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        parts.push(geo.index ? geo.toNonIndexed() : geo);
      });
      g = mergeGeometries(parts, false);
    } catch (e) { console.warn('railbloom traffic: no', id, e); continue; }
    if (!g) continue;
    g.scale(1 / 16, 1 / 16, 1 / 16);        // the kit is in metres; a tile is 16 m
    out.push({ id, geo: g, mat: kit.vehicleMaterial() });
  }
  return out;
}

export function createTraffic({ scene, mirror, quality = 'medium' }) {
  const group = new THREE.Group(); group.name = 'traffic'; scene.add(group);
  const max = CAP[quality] || CAP.medium;
  let looks = [], meshes = [], ready = false;
  carGeometries().then(list => {
    looks = list;
    meshes = list.map(l => { const im = new THREE.InstancedMesh(l.geo, l.mat, max); im.count = 0; im.frustumCulled = false; im.castShadow = true; group.add(im); return im; });
    ready = true;
  });
  const cars = [];
  // ---- solid cars for the driving game: where every drawn car is (by tile), and the thing they give way to
  const HALF = 0.1, WIDE = 0.07;                 // a car's half length and half width, in tiles
  const cells = new Map();
  let obstacle = null;
  const blocks = (c, x, z, pad = 0) => { const dx = x - c.px, dz = z - c.pz, a = dx * c.ux + dz * c.uz, b = -dx * c.uz + dz * c.ux; return Math.abs(a) < HALF + pad && Math.abs(b) < WIDE + pad; };
  function carAt(x, z, pad = 0) {
    const tx = Math.floor(x), tz = Math.floor(z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const list = cells.get((tz + dz) * N + tx + dx); if (list) for (const c of list) if (blocks(c, x, z, pad)) return c; }
    return null;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  let seed = 1;
  const rnd = () => hash01(seed++, 7, 11);
  const W = mirror.world;

  const roadY = (i, x, z) => mirror.struct[i] === STRUCT.BRIDGE ? mirror.roadH[i] * YS + 0.03 : groundY(W, x, z) + 0.03;
  function nextDir(i, from) {
    const L = mirror.roadDir[i];
    if (!L) return -1;
    const back = (from + 4) & 7, opts = [];
    for (let d = 0; d < 8; d++) if (L & (1 << d) && d !== back) opts.push(d);
    if (!opts.length) return L & (1 << back) ? back : -1;
    return opts[Math.floor(rnd() * opts.length)];
  }
  function spawn(tx, tz, r) {
    for (let t = 0; t < 12; t++) {
      const x = Math.floor(tx + (rnd() * 2 - 1) * r), z = Math.floor(tz + (rnd() * 2 - 1) * r);
      if (x < 0 || z < 0 || x >= N || z >= N) continue;
      const i = z * N + x;
      if (!mirror.road[i] || mirror.struct[i] === STRUCT.TUNNEL) continue;
      const tr = mirror.maps.traffic[i] || 0;
      if (!tr || rnd() * 140 > tr + 12) continue;               // busy roads get more cars; a road nobody uses gets none (R9)
      const d = nextDir(i, Math.floor(rnd() * 8));
      if (d < 0) continue;
      cars.push({ i, d, t: rnd(), look: Math.floor(rnd() * Math.max(1, looks.length)), speed: 0.9 + rnd() * 0.5 });
      return;
    }
  }

  return {
    group,
    update(dt, rig) {
      if (!ready || !meshes.length) return;
      const far = rig.dist > 150;
      group.visible = !far;
      if (far) return;
      const r = Math.max(24, rig.dist * 0.9);
      // how many cars the view should hold: the traffic under it, capped
      let want = 0, roads = 0;
      for (let k = 0; k < 60; k++) { const x = Math.floor(rig.tx + (hash01(k, 1, 3) * 2 - 1) * r), z = Math.floor(rig.tz + (hash01(k, 2, 3) * 2 - 1) * r); if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = z * N + x; if (mirror.road[i]) { roads++; want += carsOn(mirror.maps.traffic[i] || 0); } }
      want = Math.min(max, Math.round(want / 60 * r * r * 0.45));
      for (let k = 0; k < 6 && cars.length < want; k++) spawn(rig.tx, rig.tz, r);
      // drive
      cells.clear();
      const counts = new Array(meshes.length).fill(0);
      for (let k = cars.length - 1; k >= 0; k--) {
        const c = cars[k];
        const x0 = c.i % N, z0 = (c.i - x0) / N;
        if (!mirror.road[c.i] || Math.hypot(x0 - rig.tx, z0 - rig.tz) > r * 1.4 || cars.length > want * 1.3) { cars.splice(k, 1); continue; }
        const jam = (mirror.maps.traffic[c.i] || 0) / 128, len = c.d & 1 ? 1.414 : 1;
        // a driver in the way: brake behind them (anything close ahead), and stand still for a moment after a bump
        let go = 1;
        if (c.stun > 0) { c.stun -= dt; go = 0; }
        else if (obstacle && c.px !== undefined) { const ox = obstacle.x - c.px, oz = obstacle.z - c.pz, d = Math.hypot(ox, oz), ahead = ox * c.ux + oz * c.uz; if (ahead > -0.02 && d < obstacle.r + 0.45 && Math.abs(-ox * c.uz + oz * c.ux) < 0.18) go = 0; }      // in ITS lane, close ahead (the other lane drives on past you)
        c.t += go * dt * c.speed * Math.max(0.12, 1.3 - jam * 0.75) / len * (mirror.road[c.i] === 3 ? 1.8 : mirror.road[c.i] === 2 ? 1.25 : 1);
        while (c.t >= 1) {
          const [dx, dz] = DIRS[c.d], j = (z0 + dz) * N + x0 + dx;
          if (!mirror.road[j]) { cars.splice(k, 1); break; }
          const nd = nextDir(j, c.d);
          if (nd < 0) { cars.splice(k, 1); break; }
          c.i = j; c.d = nd; c.t -= 1;
          break;
        }
        if (cars[k] !== c) continue;
        const xi = c.i % N, zi = (c.i - xi) / N, [dx, dz] = DIRS[c.d];
        const j = (zi + dz) * N + xi + dx;
        if (mirror.struct[c.i] === STRUCT.TUNNEL || mirror.struct[j] === STRUCT.TUNNEL && c.t > 0.5) continue;
        const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
        const lane = mirror.road[c.i] === 1 ? 0.12 : 0.2;
        const px = xi + 0.5 + dx * c.t - uz * lane, pz = zi + 0.5 + dz * c.t + ux * lane;
        const y = roadY(c.i, px, pz) * (1 - c.t) + (mirror.road[j] ? roadY(j, px, pz) : roadY(c.i, px, pz)) * c.t;
        c.px = px; c.pz = pz; c.ux = ux; c.uz = uz;
        const ck = Math.floor(pz) * N + Math.floor(px); let cl = cells.get(ck); if (!cl) cells.set(ck, cl = []); cl.push(c);
        const li = Math.min(c.look, meshes.length - 1), im = meshes[li];
        if (counts[li] >= max) continue;
        q.setFromAxisAngle(up, Math.atan2(ux, uz));
        m4.compose(v.set(px, y, pz), q, one);
        im.setMatrixAt(counts[li]++, m4);
      }
      meshes.forEach((im, k) => { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; });
    },
    clear() { cars.length = 0; cells.clear(); },
    /** Driving: is a traffic car standing on this spot? (the Drive Kit's car treats it as solid) */
    solidAt: (x, z) => !!carAt(x, z),
    /** Driving: the cars give way to this { x, z, r } (null = nobody is driving). */
    setObstacle(o) { obstacle = o; },
    /** Driving: you ran into something here — the traffic car there (if it was one) stops for a moment. → true if a car */
    bump(x, z) { const c = carAt(x, z, 0.14); if (!c) return false; c.stun = 1.6; return true; },
    get count() { return cars.length; }, get cars() { return cars; },
  };
}
