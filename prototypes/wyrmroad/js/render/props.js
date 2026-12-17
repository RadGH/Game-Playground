// Things on the road from G.props: breakable crates, food, gold and road weapons. Since R5 (2026-12-16, owner: "All the
// placeholder art should be improved and replaced with real assets if they are available") every one is a painted kit
// piece, never a code-drawn toon shape:
//   crate        the Dungeon Kit's painted crate (dungeonkit models/props.glb + its atlas; its planks fly as the same wood)
//   gold         the fal.ai loot sack (an allowed fal scenery piece: "loot bag", playground CLAUDE.md)
//   food         the Biome Kit's dishes (biomekit/js/food.js): bread = honey loaf on a board, apple, roast = a ham on the
//                bone (both rows added to the kit for this), pie = apple pie — drawn 2.6× (a pickup has to read from the
//                street camera ~15 m off)
//   weapons      the road weapon's own Tabard prop (chapters.json pickups `tabard`: tool_fork, road_log, road_anchor,
//                road_candelabra, road_scale, road_chain — avatar-3d/tabard models/props) — the SAME model lies on the
//                ground, flies when thrown (fx.js) and is held (hd-models.json heroes.held / offhand)
// Each kind is built once and pooled; pickups bob and glint so they read against the street. The kit models load once
// per page (preload() behind the chapter's loading cover); until then — the first frames of a page only — a pickup shows
// its old shape as a loading stand-in and swaps in place when the model is there (like a body's capsule).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groundWeaponMesh } from './fx.js';
import { blobTex, mergeGroup } from './kit.js';

const FOOD_OF = { bread: 'honey_bread', apple: 'apple', roast: 'ham', pie: 'apple_pie' };
const FOOD_SCALE = 2.6;
const GOLD_H = 0.62;
const CRATE_SIZE = 0.8;       // the sim's crate (data: 0.8 m); the kit's is 0.92
const loader = new GLTFLoader();

// ------------------------------------------------------------------------------------------------ the kit models (once)
let ART = null, ARTV = null;
/** Every kit model the road's props use; resolves to { crate(), plank, gold(), food(kind), weapon(pickupId) } builders. */
export function loadPropArt(data) {
  ART ??= (async () => {
    const soft = (what, p) => p.catch(e => { console.warn('[wyrmroad] prop art:', what, e?.message || e); return null; });
    const [dk, sack, food, ...weps] = await Promise.all([
      soft('dungeon kit', import('../../../../dungeonkit/js/art.js').then(m => m.loadDungeonArt().then(a => ({ m, a })))),
      soft('loot sack', loader.loadAsync(new URL('../../../../avatar-3d/fal/models/final/scenery/loot-sack.glb', import.meta.url).href)),
      soft('biome kit food', import('../../../../biomekit/js/food.js')),
      ...Object.entries(data.chapters.pickups).map(([id, P]) => soft('road weapon ' + id, P.tabard
        ? loader.loadAsync(new URL(`../../../../avatar-3d/tabard/models/props/${P.tabard}.glb`, import.meta.url).href).then(g => [id, g.scene, P])
        : Promise.resolve(null))),
    ]);
    const out = {};
    if (dk) {
      const mat = dk.a.pieceMaterial({ value: 0 });
      const crateGeo = dk.a.pieces.get('crate');
      if (crateGeo) {
        const k = CRATE_SIZE / 0.92;
        out.crate = () => { const g = dk.m.instancePieces(dk.a, [{ id: 'crate', at: [0, 0, 0], scale: k }], mat); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };
        // the crate's planks: the crate's own painted wood, squashed into a board (fx.js debris 'plank')
        const pg = crateGeo.clone(); pg.applyMatrix4(new THREE.Matrix4().makeScale(0.55, 0.07, 0.16)); pg.translate(0, -0.03, 0);
        pg.setAttribute('iBake', new THREE.BufferAttribute(new Float32Array(pg.getAttribute('position').count * 3), 3));
        out.plank = { geo: pg, mat };
      }
    }
    if (sack) {
      const s = sack.scene, box = new THREE.Box3().setFromObject(s), k = GOLD_H / Math.max(0.05, box.max.y - box.min.y);
      s.scale.setScalar(k); s.position.y = -box.min.y * k;
      out.gold = () => { const g = new THREE.Group(); g.add(s.clone(true)); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; };
    }
    if (food) {
      const mat = food.foodMaterial();
      out.food = kind => { const id = FOOD_OF[kind] || 'apple_pie'; const m = new THREE.Mesh(food.foodGeometry(id), mat); m.scale.setScalar(FOOD_SCALE); m.castShadow = true; const g = new THREE.Group(); g.add(m); return g; };
    }
    const wmap = new Map(weps.filter(Boolean).map(([id, scene, P]) => [id, { scene, P }]));
    out.weapon = (id, { thrown = false } = {}) => {
      const w = wmap.get(id); if (!w) return null;
      const m = w.scene.clone(true);
      // a prop file runs its length along +y (the fist at the origin); a shield shows its face along +z
      const shield = /targe|shield|scutcheon/.test(w.P.held);
      const g = new THREE.Group(), inner = new THREE.Group(); inner.add(m); g.add(inner);
      if (shield) inner.rotation.set(-Math.PI / 2, 0, 0); else inner.rotation.set(0, 0, -Math.PI / 2);
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3());
      inner.position.set(-c.x, -box.min.y, -c.z);     // lying on the ground, centred
      if (thrown) inner.position.y -= (box.max.y - box.min.y) / 2;
      g.traverse(o => { if (o.isMesh) o.castShadow = true; });
      return g;
    };
    return out;
  })();
  ART.then(a => { ARTV = a; });
  return ART;
}
/** The loaded art now, or null (still loading). */
export const propArt = () => ARTV;

function standIn(p, data) {
  // the old shapes: a loading stand-in only (the first frames of a page), swapped for the kit model when it is there
  const g = new THREE.Group();
  const m = c => new THREE.MeshToonMaterial({ color: c });
  if (p.type === 'crate') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), m('#a0703e')); b.position.y = 0.4; g.add(b); }
  else if (p.type === 'weapon') { const w = groundWeaponMesh(p.pickup, data.chapters.pickups[p.pickup]?.color); w.position.y = 0.12; g.add(w); }
  else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m(p.type === 'gold' ? '#c8a040' : '#d8a050')); b.position.y = 0.2; g.add(b); }
  return mergeGroup(g);
}

export function createProps({ scene, data, quality = 'high', fx }) {
  const root = new THREE.Group(); root.name = 'props'; scene.add(root);
  const live = new Map(), pools = new Map();
  const shadowMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const keyOf = p => p.type === 'food' ? 'food:' + p.kind : p.type === 'weapon' ? 'weapon:' + p.pickup : p.type;
  loadPropArt(data).then(a => { if (a.plank) fx?.useCrateArt?.(a.plank); if (a.weapon) fx?.useWeapons?.(a.weapon); });
  function model(p) {
    const A = ARTV; if (!A) return null;
    return p.type === 'crate' ? A.crate?.() : p.type === 'food' ? A.food?.(p.kind) : p.type === 'gold' ? A.gold?.() : A.weapon?.(p.pickup);
  }
  function fill(g, p) {
    const inner = g.userData.inner;
    inner.clear();
    const m = model(p);
    if (m) { inner.add(m); g.userData.stand = false; } else { inner.add(standIn(p, data)); g.userData.stand = true; }
  }
  function make(p) {
    const g = new THREE.Group();
    const inner = new THREE.Group(); g.add(inner); g.userData.inner = inner;
    fill(g, p);
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.scale.set(p.type === 'crate' ? 1.3 : 0.9, 1, p.type === 'crate' ? 1.0 : 0.6); sh.position.y = 0.02; g.add(sh);
    root.add(g); return g;
  }
  return {
    root,
    sync(G, dt) {
      const seen = new Set(), t = G.t;
      for (const p of G.props) {
        if (p.broken || p.taken) continue;
        seen.add(p.id);
        let v = live.get(p.id);
        if (!v) {
          const k = keyOf(p), list = pools.get(k) || [];
          const o = list.pop() || make(p); o.visible = true; o.userData.key = k;
          v = { o, born: t, glintT: Math.random() }; live.set(p.id, v);
        }
        if (v.o.userData.stand && ARTV) fill(v.o, p);        // the kit model arrived: swap the loading stand-in
        v.o.position.set(p.x, 0, p.z);
        const inner = v.o.userData.inner;
        if (p.type !== 'crate') {
          const age = t - v.born, pop = Math.min(1, age * 4);
          inner.position.y = 0.05 + Math.abs(Math.sin(t * 2.4 + p.id)) * 0.08 + (1 - pop) * 0.6;
          inner.rotation.y = p.type === 'weapon' ? 0.5 + Math.sin(t * 1.3 + p.id) * 0.3 : t * 0.8 + p.id;
          v.glintT -= dt;
          if (v.glintT <= 0 && fx) { v.glintT = 0.7 + Math.random() * 0.6; fx.flash(p.x + (Math.random() - 0.5) * 0.4, 0.45, p.z + 0.2, p.type === 'food' ? '#fff0d0' : '#fff6c0', 0.6, 0.25); }
        }
      }
      for (const [id, v] of live) if (!seen.has(id)) {
        live.delete(id); v.o.visible = false;
        const list = pools.get(v.o.userData.key) || []; pools.set(v.o.userData.key, list); list.push(v.o);
      }
    },
    /** Load the kit models and keep one of each kind the chapter can drop in the pool, shown for the shader warm-up. */
    async preload() {
      await loadPropArt(data);
      const kinds = [{ type: 'crate' }, { type: 'gold' }, ...Object.keys(FOOD_OF).map(kind => ({ type: 'food', kind })), ...Object.keys(data.chapters.pickups).map(pickup => ({ type: 'weapon', pickup }))];
      for (const p of kinds) {
        const k = keyOf(p), list = pools.get(k) || []; pools.set(k, list);
        if (!list.length) { const o = make(p); o.userData.key = k; o.visible = false; list.push(o); }
        else for (const o of list) if (o.userData.stand) fill(o, p);
      }
    },
    /** The pooled props visible (under the street) for the renderer's shader warm-up, then hidden again. */
    warm(on) { for (const list of pools.values()) for (const o of list) { o.visible = on; if (on) o.position.set(0, -30, 0); } },
    clear() { for (const [id, v] of live) { v.o.visible = false; const list = pools.get(v.o.userData.key) || []; pools.set(v.o.userData.key, list); list.push(v.o); } live.clear(); },
    setVisible(on) { root.visible = on; },
  };
}
