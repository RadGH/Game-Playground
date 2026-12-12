// Farhaul — rock piles in the realm (H1 placeholder placement; H12 places nodes and piles by ring and biome).
// Where piles stand is decided from the world seed alone, cell by cell (`pile.cell` metres): the same seed always puts the
// same piles in the same spots with the same ids, so the sim (which only keeps the piles touched) and every device agree.
// A spot must be open ground: dry, not steep, off roads, trails and towns, not under thick woods. How much is left and
// when an emptied pile comes back is the sim's (js/sim/gather.js); this draws it.
//
//   pilesInCell(seed, i, j, tune, isOpen) → [{ id, kind, x, z, yaw, look }]   PURE (tests/piles.test.mjs)
//   const piles = createPiles({ THREE, scene, realm, seed, tune, data })
//   piles.update(px, pz, simPiles)     every few frames: the piles near the settler, drawn by what is left in each
//   piles.near(x, z, r) → the nearest pile with goods left within r of (x, z) (its edge), or null
//   piles.colliders(x, z, r) → [[x, z, radius]]     the walker steps round them
//   piles.within(x, z, r) → [pile]       every pile within r (H12: a scanner pulse marks them)
import { createRng, hashSeed } from '../sim/rng.js';
import { pileSize } from '../sim/gather.js';

export const PILE_RADIUS = 1.5;          // metres: the drawn pile's footprint (rock_cluster at 3 m across; big enough to see over the grass)

export function pilesInCell(seed, i, j, tune, isOpen) {
  const cell = tune('pile.cell');
  const r = createRng(hashSeed(seed, 'piles', i, j));
  const out = [];
  if (r.next() >= tune('pile.chance')) return out;
  // a few tries for an open spot inside the cell (always the same tries in the same order)
  for (let k = 0; k < 6; k++) {
    const x = (i + 0.15 + r.next() * 0.7) * cell, z = (j + 0.15 + r.next() * 0.7) * cell;
    const kind = r.next() < tune('pile.ironShare') ? 'iron' : 'stone';
    const yaw = r.next() * Math.PI * 2, look = Math.floor(r.next() * 3);
    if (!isOpen(x, z)) continue;
    out.push({ id: `pile:${i}:${j}`, kind, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw, look });
    break;
  }
  return out;
}

/** Open ground for a pile: dry, gentle, off roads / trails / towns, not in thick woods. */
export function openGround(realm) {
  const out = realm.newSurfaceOut();
  return (x, z) => {
    if (x < 50 || z < 50 || x > realm.size - 50 || z > realm.size - 50) return false;
    if (realm.waterAt(x, z) !== null) return false;
    const h = realm.heightAt(x, z), sx = realm.heightAt(x + 2, z) - h, sz = realm.heightAt(x, z + 2) - h;
    const steep = Math.hypot(sx, sz) / 2;
    if (steep > 0.3) return false;
    realm.surfaceAt(x, z, h, steep, out);
    if (out.road < 8 || out.trail < 4 || out.town > 0.05 || out.canopy > 0.55) return false;
    return true;
  };
}

export function createPiles({ THREE, scene, realm, seed, tune, data, BK, wind = null, avoid = null }) {
  const open0 = openGround(realm), isOpen = avoid ? (x, z) => !avoid(x, z) && open0(x, z) : open0;   // H12: never on a node
  const cells = new Map();             // 'i:j' → [pile]
  const P = BK.PROPS.kinds.rock_cluster;
  const geo = BK.propGeometry('rock_cluster', { look: 0, lod: 1 }).geometry;
  const MAX = 48;
  const mesh = new THREE.InstancedMesh(geo, BK.kitMaterials({ wind })[P.material], MAX);
  geo.setAttribute('aSM', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'farhaul rock piles'; mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const TONE = { stone: new THREE.Color('#9d968c'), iron: new THREE.Color('#a0583a') };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let shown = [];                      // [{ pile, left, size }]
  const fakeState = { world: { seed } };

  const cellOf = (i, j) => { const k = i + ':' + j; let c = cells.get(k); if (!c) { c = pilesInCell(seed, i, j, tune, isOpen); cells.set(k, c); if (cells.size > 4000) cells.clear(); } return c; };
  function around(x, z, r) {
    const cell = tune('pile.cell'), out = [];
    for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (const pl of cellOf(i, j)) if (Math.hypot(pl.x - x, pl.z - z) <= r) out.push(pl);
    return out;
  }
  const leftOf = (pl, simPiles) => { const t = simPiles?.[pl.id]; return t ? t.left : pileSize(fakeState, data, pl.id); };

  return {
    mesh,
    update(px, pz, simPiles) {
      const list = around(px, pz, tune('pile.viewRadius')).sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)).slice(0, MAX);
      shown = [];
      let n = 0;
      for (const pl of list) {
        const size = pileSize(fakeState, data, pl.id), left = leftOf(pl, simPiles);
        shown.push({ pile: pl, left, size });
        // an emptied pile leaves a low scatter of rubble (so the spot reads as worked out); fuller piles stand taller
        const share = size ? left / size : 0;
        const k = left > 0 ? 0.55 + 0.45 * Math.sqrt(share) : 0.3;
        const y = realm.groundAt(pl.x, pl.z) - 0.15;
        const sc = (3 / P.ref) * k;
        m4.compose(p.set(pl.x, y, pl.z), q.setFromAxisAngle(up, pl.yaw), s.set(sc * 1.1, sc * (left > 0 ? 1.35 : 0.35), sc * 1.1));
        mesh.setMatrixAt(n, m4);
        mesh.setColorAt(n, TONE[pl.kind] || TONE.stone);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      return shown;
    },
    near(x, z, r) {
      let best = null, bd = Infinity;
      for (const e of shown) {
        if (e.left <= 0) continue;
        const d = Math.hypot(e.pile.x - x, e.pile.z - z) - PILE_RADIUS;
        if (d < r && d < bd) { bd = d; best = e; }
      }
      return best ? { ...best.pile, left: best.left, size: best.size, dist: bd, y: realm.groundAt(best.pile.x, best.pile.z) } : null;
    },
    colliders(x, z, r) {
      const out = [];
      for (const e of shown) if (e.left > 0 && Math.hypot(e.pile.x - x, e.pile.z - z) < r + PILE_RADIUS) out.push([e.pile.x, e.pile.z, PILE_RADIUS * 0.8]);
      return out;
    },
    /** H12: every pile within r of (x, z), from the seed (a scanner pulse marks them on the map). */
    within: (x, z, r) => around(x, z, r),
    get shown() { return shown; },
  };
}
