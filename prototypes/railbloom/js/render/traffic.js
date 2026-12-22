// Cars on the roads: Vehicle Kit models (textured, painted) merged into one geometry per look and drawn instanced
// (a handful of draws for every car). Cars drive their lane tile to tile along the road links, pick a turn at
// junctions, slow down where the road is jammed, vanish in tunnels and rise onto bridges. How many there are near the
// camera follows the traffic map, so a jam shows as a queue and a fix visibly empties the road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N } from '../sim/worldgen.js';
import { DIRS, STRUCT } from '../sim/consts.js';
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
      if (rnd() * 140 > tr + 12) continue;                      // busy roads get more cars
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
      for (let k = 0; k < 60; k++) { const x = Math.floor(rig.tx + (hash01(k, 1, 3) * 2 - 1) * r), z = Math.floor(rig.tz + (hash01(k, 2, 3) * 2 - 1) * r); if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = z * N + x; if (mirror.road[i]) { roads++; want += 0.4 + (mirror.maps.traffic[i] || 0) / 90; } }
      want = Math.min(max, Math.round(want / 60 * r * r * 0.45));
      for (let k = 0; k < 6 && cars.length < want; k++) spawn(rig.tx, rig.tz, r);
      // drive
      const counts = new Array(meshes.length).fill(0);
      for (let k = cars.length - 1; k >= 0; k--) {
        const c = cars[k];
        const x0 = c.i % N, z0 = (c.i - x0) / N;
        if (!mirror.road[c.i] || Math.hypot(x0 - rig.tx, z0 - rig.tz) > r * 1.4 || cars.length > want * 1.3) { cars.splice(k, 1); continue; }
        const jam = (mirror.maps.traffic[c.i] || 0) / 128, len = c.d & 1 ? 1.414 : 1;
        c.t += dt * c.speed * Math.max(0.12, 1.3 - jam * 0.75) / len * (mirror.road[c.i] === 3 ? 1.8 : mirror.road[c.i] === 2 ? 1.25 : 1);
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
        const li = Math.min(c.look, meshes.length - 1), im = meshes[li];
        if (counts[li] >= max) continue;
        q.setFromAxisAngle(up, Math.atan2(ux, uz));
        m4.compose(v.set(px, y, pz), q, one);
        im.setMatrixAt(counts[li]++, m4);
      }
      meshes.forEach((im, k) => { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; });
    },
    clear() { cars.length = 0; },
  };
}
