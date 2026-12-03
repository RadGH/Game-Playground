// Larkfield — the farm's debris drawn from its tiles (R2, 2026-12-02). A new farm is scrub: the sim seeds weeds,
// stones, sticks, stumps, logs and branches on ~14 % of the tiles outside the home field (js/sim/farm.js createFarm),
// sends them in the `tiles` patch (`d` per tile: weed · stone · stick · stump_small · stump_big · log · branch) and clears
// them when a tool is used. Here every debris tile gets the Biome Kit piece helper A chose for it (biomekit
// data/crops-look.json `debris`: grass tufts and brambles, stones and boulders, the kit's stick, Tree Kit oak stumps) —
// textured kit pieces only (rule 77), nothing new modelled here. Plain grass tiles get a few long-grass tufts and wild
// flowers (Biome Kit grass_tuft / flower_patch) that go when the tile stops being grass.
//
// Drawn in 32 m blocks: each block is rebuilt only when ITS debris changes (a cleared stick rebuilds one block), and the
// camera's frustum skips the blocks off screen. Every kind × look is one instanced draw per block, so at Low (phones) the
// grass tufts, brambles and stones keep one look each, a big stone is the stone grown, a broken stump is a stump, and the plain grass gets its tufts
// but no wild-flower patches — the phone farmyard went from 69 debris draws to ~34 (round 3 draw-call count, PLAN §5.3:
// ≤ 90 draws at Low; bigger blocks were tried and drew 3× the triangles, the frustum skipping less).
//
//   const debris = createDebris(root, { farm, heightAt, quality, wind, style })   farm = createFarmTiles()
//   debris.update() → rebuilds changed blocks when farm.version moved · debris.setFarm(farm) · debris.stats · debris.ready
import * as THREE from 'three';
import { buildProps } from '../../../../../biomekit/js/kit.js';
import { debrisSpec, makeStick } from '../../../../../biomekit/js/crops.js';
import { makeForest } from '../../../../../treekit/js/kit.js';

const ONE_LOOK = new Set(['grass_tuft', 'flower_patch', 'thorn_bramble', 'stone']);
/** The sim's debris names → Biome Kit debris rows (crops-look.json) + a size factor. Weeds alternate tufts and brambles. */
const KIND = { tuft: ['tuft'], flowers: ['flowers'], weed: ['weeds', 'tall_weeds'], stone: ['stone', 'stone', 'big_stone'], stick: ['stick'], stump_small: ['stump'], stump_big: ['big_stump'], log: ['log'], branch: ['branch'] };
const hash = (i, j) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function createDebris(root, { farm, heightAt, quality = 'medium', wind = null, style = null } = {}) {
  const group = new THREE.Group(); group.name = 'farm debris'; root.add(group);
  const BLOCK = 32, low = quality === 'low';
  const lookOf = (kind, look) => (low && ONE_LOOK.has(kind) ? 0 : look);
  const blocks = new Map();          // "bi,bj" → { sig, group, dispose }
  let ft = farm, seen = -1, busy = null, stickGeo = null, stickMat = null, items = 0;

  function stick() { if (!stickGeo) { const m = makeStick({ length: 0.9 }); stickGeo = m.geometry; stickMat = m.material; } return { geo: stickGeo, mat: stickMat }; }

  /** The debris tiles of one block → a signature string (rebuild only when it changes) + the pieces. */
  function scan(bi, bj) {
    const F = ft.farm, out = [];
    let sig = '';
    for (let j = bj * BLOCK; j < Math.min(F.h, (bj + 1) * BLOCK); j++) for (let i = bi * BLOCK; i < Math.min(F.w, (bi + 1) * BLOCK); i++) {
      const t = ft.at(F.x0 + i + 0.5, F.z0 + j + 0.5); let d = t?.d;
      // plain grass gets a little life too: tufts of long grass and wild flowers on a few tiles (gone when the tile is
      // tilled, built on or cleared — they are only drawn while the tile is grass)
      if (!d && t && t.g === 0) { const q = hash(i * 3 + 1, j * 5 + 2); d = q < 0.07 ? 'tuft' : q < 0.1 && !low ? 'flowers' : null; }
      if (!d || !KIND[d]) continue;
      sig += i + ',' + j + d + ';';
      const r = hash(i, j), list = KIND[d], row = list[Math.floor(r * list.length) % list.length];
      // a little off the tile centre and turned, so a scrubby patch never reads as a grid
      const x = F.x0 + i + 0.5 + (hash(j, i) - 0.5) * 0.5, z = F.z0 + j + 0.5 + (hash(i + 7, j - 3) - 0.5) * 0.5;
      out.push({ d, row, x, z, y: heightAt(x, z), rot: r * Math.PI * 2, r });
    }
    return { sig, out };
  }

  async function buildBlock(list) {
    const g = new THREE.Group(), disposers = [];
    const props = [], sticks = [], trees = [];
    for (const p of list) {
      if (p.row === 'stick' || p.row === 'branch') { sticks.push({ ...p, s: p.row === 'branch' ? 1.7 : 0.9 + p.r * 0.4 }); continue; }
      if (p.row === 'tuft' || p.row === 'flowers') {
        const kind = p.row === 'tuft' ? 'grass_tuft' : 'flower_patch', n = p.row === 'tuft' ? 2 : 1;
        for (let k = 0; k < n; k++) { const x = p.x + (k ? 0.3 : 0), z = p.z + (k ? -0.2 : 0); props.push({ kind, x, z, y: heightAt(x, z), rot: p.rot + k, scale: (p.row === 'tuft' ? 1 : 0.8) * (0.8 + 0.4 * p.r), look: lookOf(kind, Math.floor(p.r * 3 + k) % 3) }); }
        continue;
      }
      const spec = debrisSpec(p.row === 'log' ? 'stump' : p.row);
      if (p.row === 'log') { trees.push({ id: 'oak', state: 'log', x: p.x, z: p.z, y: p.y, rot: p.rot }); continue; }
      if (spec.from === 'treekit') { trees.push({ id: spec.id, state: low && spec.state === 'stump_broken' ? 'stump' : spec.state, x: p.x, z: p.z, y: p.y, rot: p.rot }); continue; }
      if (spec.from === 'biomekit' && low && spec.kind === 'boulder') { props.push({ kind: 'stone', x: p.x, z: p.z, y: p.y, rot: p.rot, scale: (spec.size / 0.6) * (0.85 + 0.3 * p.r), look: 0 }); continue; }
      if (spec.from === 'biomekit') {
        // weeds come in little clumps (2-3 tufts), stones alone
        const n = p.d === 'weed' ? 2 + Math.floor(p.r * 2) : 1;
        for (let k = 0; k < n; k++) {
          const a = p.r * 40 + k * 2.1, o = k ? 0.28 : 0;
          const x = p.x + Math.cos(a) * o, z = p.z + Math.sin(a) * o;
          props.push({ kind: spec.kind, x, z, y: heightAt(x, z), rot: p.rot + k, scale: (spec.size / (spec.kind === 'grass_tuft' ? 0.7 : spec.kind === 'thorn_bramble' ? 2.4 : spec.kind === 'boulder' ? 2 : 0.6)) * (0.85 + 0.3 * ((p.r * 7 + k * 0.37) % 1)), look: lookOf(spec.kind, Math.floor(p.r * 3 + k) % 3) });
        }
      }
    }
    if (props.length) { const b = buildProps(props, { quality, wind }); g.add(b.group); disposers.push(() => b.dispose()); }
    if (sticks.length) {
      const { geo, mat } = stick(), m = new THREE.InstancedMesh(geo, mat, sticks.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      sticks.forEach((s, k) => m.setMatrixAt(k, M.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.rot), new THREE.Vector3(s.s, s.s, s.s))));
      m.castShadow = true; m.receiveShadow = true; m.name = 'sticks'; m.computeBoundingSphere(); g.add(m);
      disposers.push(() => m.dispose());
    }
    if (trees.length) {
      try { const f = await makeForest(trees, { quality: quality === 'high' ? 'medium' : 'low', wind, shadows: quality !== 'low', cell: 0 }); g.add(f.group); disposers.push(() => f.dispose?.()); }
      catch (e) { console.warn('[larkfield] debris stumps', e?.message); }
    }
    if (style) style(g);
    return { group: g, dispose: () => disposers.forEach(f => f()) };
  }

  async function rebuild() {
    const F = ft.farm, nb = [Math.ceil(F.w / BLOCK), Math.ceil(F.h / BLOCK)];
    let n = 0;
    for (let bj = 0; bj < nb[1]; bj++) for (let bi = 0; bi < nb[0]; bi++) {
      const key = bi + ',' + bj, { sig, out } = scan(bi, bj), had = blocks.get(key);
      n += out.length;
      if (had && had.sig === sig) continue;
      const b = sig ? await buildBlock(out) : null;
      if (had) { group.remove(had.group); had.dispose(); blocks.delete(key); }
      if (b) { group.add(b.group); blocks.set(key, { sig, ...b }); }
    }
    items = n;
  }

  return {
    group,
    get stats() { return { blocks: blocks.size, items }; },
    /** Resolves when the debris for the current tiles is built (loading waits for it so no shader builds in play). */
    get ready() { return busy || Promise.resolve(); },
    setFarm(f) { ft = f; seen = -1; },
    update() {
      if (!ft || busy || ft.version === seen) return;
      seen = ft.version;
      busy = rebuild().catch(e => console.warn('[larkfield] debris', e?.message)).finally(() => { busy = null; });
    },
  };
}
