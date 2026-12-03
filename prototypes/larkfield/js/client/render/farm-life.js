// Larkfield — the round-2 farm life drawn (PLAN §7 Round 2 "Lead"; helper B's notes in agent/larkfield-checklist.md
// "Round 2 — helper B notes"): the woodpile stacking up in 10 steps by the chopping block, the fishing line and bobber
// (nibble twitch, bite splash, the fish's run), forage glints, the campfire ring by the pond (flames while it burns),
// the lightning bolt + flash on storm days, the fruit waiting on orchard trees (snapshot forest.fruit: a clump of
// fruit in the crown, more the more is waiting), and the farm animals and their buildings.
//
// Felled trees, stumps and saplings are NOT here: they are the Tree Kit's own states, so the chunk that holds the tree
// is rebuilt (world-source.js forest overrides + chunks.rebuild).
//
// Animals (round 3): each building is its House Kit farm yard on its map.json plot (data/world/pieces.json), the barn
// and stable with a fenced pasture; the Fauna Kit's farm days (faunakit/js/farm.js) walk the animals out and in (see
// "the animals" below). Forage spots are the Biome Kit's own forage props (one instanced draw per kind); a caught fish
// is held up for a moment (fishGeometry); a picked crop pops up as its produce model (produceGeometry).
//
//   const life = createFarmLife(scene, { heightAt, waterAt, style, hk, pieces })   pieces = data/world/pieces.json
//   life.setPlaces({ woodpile: [x, z], fire: [x, z], farm: { origin, plots }, pond: { x, z, r, y } })
//   life.produce(item, [x, y, z]) · life.caught(fishId)       a picked crop pops up; the catch held up by the farmer
//   life.update(dt, { snap, me: [x, y, z], yaw, minute, t, camera }) → { flash }     once a frame, before the pixel pass
//   life.strike([x, z]) · life.campfire([x, z], untilMinute)
//   life.animalAt(id) → { group, pos } · life.animalsNear([x, z], r) → [{ id, d, pos }]
//   life.buildingsNear([x, z], r) → [{ id, kind, d, door }]
//   life.bobber() → [x, y, z] | null      (the fishing meter sits by it)
//   life.stats → { animals, bodies, buildings, logs, forage }
import * as THREE from 'three';
import { PEOPLE_LAYER } from './pixel.js';
import { forageGeometry, forageMaterial, forageList } from '../../../../../biomekit/js/forage.js';
import { fishGeometry, fishMaterial } from '../../../../../biomekit/js/fish.js';
import { produceGeometry, cropMaterial } from '../../../../../biomekit/js/crops.js';
import { foodGeometry, foodMaterial, foodList } from '../../../../../biomekit/js/food.js';
const FOOD_KIT = new Set(foodList());

const FORAGE_KIT = new Set(forageList());
const PROP_READ = 2.2;          // small props drawn bigger for the top-down camera (a 10 cm mushroom is one cell)

const rnd = k => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function createFarmLife(scene, { heightAt = () => 0, waterAt = () => null, style = null, hk = null, pieces = null } = {}) {
  const root = new THREE.Group(); root.name = 'farm life'; scene.add(root);
  const styled = o => { style?.(o); return o; };
  let places = { woodpile: null, fire: null, farm: null, pond: null, garage: null }, garagePad = null, garageKey = '';

  // ---------------------------------------------------------------- the woodpile: split pieces stacked in 10 steps
  const LOGS_PER_STEP = 8;
  const logGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.62, 6); logGeo.rotateZ(Math.PI / 2);
  const logMat = new THREE.MeshLambertMaterial({ color: '#9a6a3e' });
  const logs = new THREE.InstancedMesh(logGeo, logMat, 10 * LOGS_PER_STEP);
  logs.name = 'woodpile logs'; logs.count = 0; logs.castShadow = true; logs.frustumCulled = false;
  root.add(styled(logs));
  let pileSteps = -1;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  function stack(steps) {
    if (steps === pileSteps || !places.woodpile) return;
    pileSteps = steps;
    const [x0, z0] = places.woodpile, y0 = heightAt(x0, z0), n = Math.max(0, Math.min(10, steps | 0)) * LOGS_PER_STEP;
    // rows of 8 along the wall, each row a little shorter, ends out (the cut faces show)
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 8), k = i % 8, sh = (row % 2) * 0.1;
      const x = x0 + (k - 3.5) * 0.2 + sh, y = y0 + 0.1 + row * 0.17, z = z0 + (rnd(i) - 0.5) * 0.08;
      q.setFromAxisAngle(up, Math.PI / 2 + (rnd(i + 9) - 0.5) * 0.15);
      logs.setMatrixAt(i, m4.compose(v3.set(x, y, z), q, s3));
      logs.setColorAt(i, new THREE.Color().setHSL(0.07 + rnd(i + 3) * 0.03, 0.42, 0.32 + rnd(i + 5) * 0.12));
    }
    logs.count = n; logs.instanceMatrix.needsUpdate = true; if (logs.instanceColor) logs.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- fishing: the line from the rod tip, the bobber
  const lineGeo = new THREE.BufferGeometry(); const LP = 16;
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LP * 3), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#f4f0e4' }));
  line.name = 'fishing line'; line.frustumCulled = false; line.visible = false; root.add(line);
  const bob = new THREE.Group(); bob.name = 'bobber'; bob.visible = false;
  const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#e8352a', emissive: '#5a0c08' }));
  const bobLow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f6f2e8' }));
  bob.add(bobTop, bobLow); root.add(styled(bob));
  const rodGeo = new THREE.CylinderGeometry(0.015, 0.03, 2.2, 5); rodGeo.translate(0, 1.1, 0);
  const rod = new THREE.Mesh(rodGeo, new THREE.MeshLambertMaterial({ color: '#5a3a22' })); rod.name = 'fishing rod'; rod.visible = false; root.add(styled(rod));
  let bobAt = null, lastPhase = null, splashT = 0, castT = 0;
  const events = [];      // 'splash' | 'bite' | 'run' | 'reel' for the app's sounds

  // ---------------------------------------------------------------- forage glints: a small leafy tuft + a twinkle
  const tuftGeo = new THREE.IcosahedronGeometry(0.16, 0); tuftGeo.scale(1, 0.6, 1);
  const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), 48);
  tufts.name = 'forage'; tufts.count = 0; tufts.frustumCulled = false; root.add(styled(tufts));
  let forageKey = '', glints = [];
  const forageMeshes = new Map(), pops = [];
  let held = null, dishOut = null;
  const FORAGE_TINT = { mushroom: '#d8b48a', berry: '#c8344a', flower: '#e8d24a', herb: '#6aa84a', nut: '#8a5a32', shell: '#f0e6d4' };
  const tintOf = item => { for (const [k, c] of Object.entries(FORAGE_TINT)) if (String(item).includes(k)) return c; return /chanterelle|morel|cap|bolete/.test(item) ? '#d8a050' : /cress|leek|garlic|fern|nettle|mint/.test(item) ? '#5aa04a' : '#e0c050'; };

  // ---------------------------------------------------------------- fruit on the orchard trees (forest.fruit)
  const FRUIT = { apple: '#d8342a', pear: '#c8c040', plum: '#6a2a7a', cherry: '#c8102a' };
  const fruitMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), 160);
  fruitMesh.name = 'fruit'; fruitMesh.count = 0; fruitMesh.frustumCulled = false; root.add(styled(fruitMesh));
  let fruitKey = '';
  function hangFruit(list = []) {
    const k = list.map(f => f.key + ':' + f.n).join();
    if (k === fruitKey) return;
    fruitKey = k;
    let i = 0;
    for (const f of list) {
      if (!f.n) continue;
      const y0 = heightAt(f.at[0], f.at[1]), c = new THREE.Color(FRUIT[f.item] || '#d8342a');
      // 5 fruit a waiting one, round the crown's outside (seen from above), a little lower than the top
      for (let j = 0; j < f.n * 5 && i < 160; j++, i++) {
        const a = rnd(f.at[0] * 3 + j) * Math.PI * 2, r = 1.2 + rnd(f.at[1] + j * 7) * 1.4, h = 3.2 + rnd(j * 13 + f.at[0]) * 2.2;
        fruitMesh.setMatrixAt(i, m4.compose(v3.set(f.at[0] + Math.cos(a) * r, y0 + h, f.at[1] + Math.sin(a) * r), q.identity(), s3));
        fruitMesh.setColorAt(i, c);
      }
    }
    fruitMesh.count = i; fruitMesh.instanceMatrix.needsUpdate = true; if (fruitMesh.instanceColor) fruitMesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the campfire ring by the pond (flames while lit)
  const fire = new THREE.Group(); fire.name = 'campfire'; root.add(fire);
  const stoneGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const stones = new THREE.InstancedMesh(stoneGeo, new THREE.MeshLambertMaterial({ color: '#8a8478' }), 9);
  const flameGeo = new THREE.ConeGeometry(0.22, 0.7, 5); flameGeo.translate(0, 0.35, 0);
  const flames = [0, 1, 2].map(i => { const m = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: i ? '#ffb02a' : '#ff6a1a' })); m.name = 'flame'; return m; });
  const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 5), new THREE.MeshLambertMaterial({ color: '#5a3a22' }), 4);
  fire.add(stones, sticks, ...flames); styled(fire);
  let fireUntil = -1, firePlaced = false;
  function placeFire() {
    if (firePlaced || !places.fire) return;
    firePlaced = true;
    const [x, z] = places.fire, y = heightAt(x, z);
    fire.position.set(x, y, z);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; stones.setMatrixAt(i, m4.compose(v3.set(Math.cos(a) * 0.48, 0.06, Math.sin(a) * 0.48), q.setFromAxisAngle(up, a), s3)); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; q.setFromEuler(new THREE.Euler(1.1, a, 0)); sticks.setMatrixAt(i, m4.compose(v3.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12), q, s3)); }
    stones.instanceMatrix.needsUpdate = sticks.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- lightning: a jagged bolt from the clouds + the flash
  // a jagged tube (a line is one pixel at the pixel pass's cell size: it read as a hair), a fork off it, a glow round both
  // the core is far brighter than the pixel pass's reserved-colour threshold (palettes.json reserved.threshold), so it lands
  // on the reserved lightning white and reads as a bright bolt, never a pale streak; the glow adds on top (also lit past 1)
  const boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(9), fog: false, toneMapped: false }), glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.8, 1).multiplyScalar(3.2), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  boltMat.userData.bsSkip = true; glowMat.userData.bsSkip = true;
  const bolt = new THREE.Group(); bolt.name = 'lightning'; bolt.visible = false; bolt.renderOrder = 9; root.add(bolt);
  const boltWide = bolt;      // (one group: the flicker toggles it)
  let boltT = 0, flash = 0;
  function jag(from, to, n, amp, seed) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, e = i === 0 || i === n ? 0 : 1;
      pts.push(new THREE.Vector3(from[0] + (to[0] - from[0]) * k + (rnd(seed + i * 7.3) - 0.5) * amp * e, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k + (rnd(seed + i * 3.1) - 0.5) * amp * e));
    }
    const path = new THREE.CurvePath(); for (let i = 0; i < n; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    return { path, pts };
  }
  function strike(at) {
    const [x, z] = at, y = heightAt(x, z);
    for (const c of [...bolt.children]) { bolt.remove(c); c.geometry.dispose(); }
    const main = jag([x + 8, y + 46, z - 5], [x, y, z], 12, 5.5, x + z);
    const fork = jag([main.pts[5].x, main.pts[5].y, main.pts[5].z], [main.pts[5].x + 4, main.pts[5].y - 14, main.pts[5].z + 2], 5, 2, x * 3);
    for (const [p, r, segs] of [[main.path, 0.38, 48], [fork.path, 0.24, 20]]) {
      bolt.add(new THREE.Mesh(new THREE.TubeGeometry(p, segs, r, 4, false), boltMat));
      bolt.add(new THREE.Mesh(new THREE.TubeGeometry(p, segs, r * 2, 5, false), glowMat));
    }
    bolt.traverse(o => { o.frustumCulled = false; o.renderOrder = 9; });
    boltT = 0.55; flash = 1;
  }

  // ---------------------------------------------------------------- animal buildings: House Kit farm yards (A8)
  // data/world/pieces.json says which House Kit workyard draws each building (farm-coop / -big / -deluxe, farm-barn …,
  // farm-stable, farm-silo) — the whole yard on its map.json plot, its front (local −z) to the farmyard; a bee hive or a
  // water trough is a single prop in a row along the farmyard's north side. A building with grazers gets a fenced
  // pasture beside its plot (the Fauna Kit herds them through its gate; the gate leaf stands open while they pass).
  const builtB = new Map();     // building id → { kind, group, at, facing, door, rect, footprint, r, pasture? }
  const COOP_AT = { 'farm-coop': [[-2.5, 0.5], 1.6], 'farm-coop-big': [[-3, 1], 2], 'farm-coop-deluxe': [[-3.6, 1.2], 2.4] };
  const PASTURE = { barn: { rect: [-62, 30, -34, 52], gate: [-44, 30] }, stable: { rect: [38, 27, 66, 42], gate: [50, 27] } };
  const plotOf = kind => (/coop/.test(kind) ? 'coop' : /barn/.test(kind) ? 'barn' : kind === 'stable' ? 'stable' : kind === 'silo' ? 'silo' : null);
  function plotRect(plot, i = 0) {
    const F = places.farm; if (!F) return null;
    const p = F.plots?.[plot], o = F.origin;
    if (p) return [o[0] + p[0], o[1] + p[1], o[0] + p[2], o[1] + p[3]];
    const x = o[0] + 8 + i * 4, z = o[1] - 34;           // no plot (bee hives, a trough): a row along the farmyard's north side
    return [x - 1.5, z - 1.5, x + 1.5, z + 1.5];
  }
  function buildingFor(b, i) {
    const look = pieces?.buildings?.[b.kind]; const rect = plotRect(b.plot || plotOf(b.kind), i);
    if (!look || !rect || !hk) return null;
    // where it stands: the sim's own place for it (js/sim/farm-places.js: s.d.buildings[].place — the sim, the Fauna Kit and
    // this drawing agree), else the plot's middle with its front to the farmyard
    const pl = b.place || null;
    const cx = pl ? pl.at[0] : (rect[0] + rect[2]) / 2, cz = pl ? pl.at[1] : (rect[1] + rect[3]) / 2;
    const east = cx > (places.farm?.origin?.[0] ?? cx);
    const facing = pl ? pl.facing : east ? Math.PI / 2 : -Math.PI / 2;    // the front looks along (−sin f, −cos f): toward the farmyard
    const front = pl?.front || [-Math.sin(facing), -Math.cos(facing)];
    const T = (x, z) => [cx + x * Math.cos(facing) + z * Math.sin(facing), cz - x * Math.sin(facing) + z * Math.cos(facing)];
    const desc = look.workyard ? { seed: 7 + i, workyards: [{ kind: look.workyard, at: [cx, cz], facing, seed: 7 + i }] } : { seed: 7 + i, props: [{ kind: look.prop, at: [cx, cz], facing }] };
    let built;
    try { built = hk.build(desc, { groundAt: heightAt, chunk: 0 }); } catch (e) { console.warn('[larkfield] farm building', b.kind, e?.message); return null; }
    built.group.name = 'farm building ' + b.kind;
    styled(built.group); root.add(built.group);
    const h = built.houses?.[0] || null;
    let at, door, footprint = null, r = 1.4;
    if (h) {
      at = h.at.slice();
      const hw = (h.w || 10) / 2, hd = (h.d || 8) / 2;
      footprint = [at[0] - hd, at[1] - hw, at[0] + hd, at[1] + hw];        // turned a quarter: its depth runs along x
      door = h.door?.at ? [h.door.at[0] + front[0] * 1.2, h.door.at[1] + front[1] * 1.2] : [at[0] + front[0] * (hd + 1.8), at[1] + front[1] * (hd + 1.8)];
      r = Math.max(hw, hd);
    } else if (COOP_AT[look.workyard]) {
      const [p, rr] = COOP_AT[look.workyard]; at = T(p[0], p[1]); r = rr;
      door = [at[0] + front[0] * (rr + 0.9), at[1] + front[1] * (rr + 0.9)];
    } else { at = [cx, cz]; door = [cx + front[0] * 2.2, cz + front[1] * 2.2]; r = look.workyard === 'farm-silo' ? 2.6 : 1.1; }
    if (pl?.door) door = pl.door.slice();
    if (pl?.footprint) footprint = pl.footprint.slice();
    const rec = { kind: b.kind, group: built.group, built, at, facing, door, rect, footprint, r, dispose: () => { root.remove(built.group); built.dispose?.(); } };
    // a pasture with its fence (a gap at the gate; the gate leaf drawn shut or open from the Fauna Kit's gate state)
    const pk = /barn/.test(b.kind) ? 'barn' : b.kind === 'stable' ? 'stable' : null;
    if (b.pasture) {
      // the sim's pasture (map.json farm.pastures): its fence runs are farm dressing (drawn and walked with the farm); the
      // gate leaf is drawn here, open while the herd passes
      rec.pasture = { rect: b.pasture.rect.slice(), gate: { ...b.pasture.gate } };
      const was = rec.dispose; rec.dispose = () => { was(); if (rec.gateLeaf) { root.remove(rec.gateLeaf.group); rec.gateLeaf.dispose?.(); } };
      setGate(rec, false);
    } else if (pk && places.farm) {
      const o = places.farm.origin, P = PASTURE[pk];
      const pr = [o[0] + P.rect[0], o[1] + P.rect[1], o[0] + P.rect[2], o[1] + P.rect[3]], gate = { at: [o[0] + P.gate[0], o[1] + P.gate[1]], side: 's', width: 2.6 };
      rec.pasture = { rect: pr, gate };
      const [x0, z0, x1, z1] = pr, g0 = gate.at[0] - 1.3, g1 = gate.at[0] + 1.3;
      const fences = [[[x0, z0], [g0, z0]], [[g1, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]].map(([a, bb]) => ({ a, b: bb, kind: 'wood' }));
      try { const f = hk.build({ seed: 3, fences }, { groundAt: heightAt, chunk: 0 }); f.group.name = 'pasture fence'; styled(f.group); root.add(f.group); rec.fence = f; } catch (e) { console.warn('[larkfield] pasture fence', e?.message); }
      const was = rec.dispose; rec.dispose = () => { was(); if (rec.fence) { root.remove(rec.fence.group); rec.fence.dispose?.(); } if (rec.gateLeaf) { root.remove(rec.gateLeaf.group); rec.gateLeaf.dispose?.(); } };
      setGate(rec, false);
    }
    return rec;
  }
  function setGate(rec, open) {
    if (!rec.pasture || rec.gateOpen === open || !hk) return;
    rec.gateOpen = open;
    if (rec.gateLeaf) { root.remove(rec.gateLeaf.group); rec.gateLeaf.dispose?.(); rec.gateLeaf = null; }
    try {
      const g = rec.pasture.gate;
      const along = g.side === 'e' || g.side === 'w' ? Math.PI / 2 : 0;
      rec.gateLeaf = hk.build({ seed: 4, props: [{ kind: 'gate-rail', at: g.at, facing: along, ...(open ? { look: 'open' } : {}), w: g.width ?? 2.4 }] }, { groundAt: heightAt, chunk: 0 });
      styled(rec.gateLeaf.group); root.add(rec.gateLeaf.group);
    } catch (e) { console.warn('[larkfield] pasture gate', e?.message); }
  }
  let bKey = '';
  function syncBuildings(list = []) {
    const want = new Set();
    list.forEach((b, i) => {
      if (b.built === false) return;                          // ordered, not up yet
      want.add(b.id);
      const have = builtB.get(b.id);
      if (have && have.kind === b.kind && (!b.place || have.placeKey === JSON.stringify(b.place))) return;
      have?.dispose();
      const nb = buildingFor(b, i);
      if (nb) { nb.placeKey = b.place ? JSON.stringify(b.place) : null; builtB.set(b.id, nb); } else builtB.delete(b.id);
    });
    for (const [id, b] of builtB) if (!want.has(id)) { b.dispose(); builtB.delete(id); }
    const k = [...builtB].map(([id, b]) => id + ':' + b.kind).join();
    if (k !== bKey) { bKey = k; remakeFarm(); }
  }

  // ---------------------------------------------------------------- the animals (Fauna Kit farm days: faunakit/js/farm.js)
  // The sim knows who lives where; the Fauna Kit decides where they walk: out through the door on a fair day with the
  // doors open (hens round the yard, ducks to the pond, grazers through the pasture gate as one herd), back in at rain
  // or dusk, the young keeping to their mother, nobody walking through anybody (the farmer is a fixed body). Bodies: the
  // kit's hen / chick / duck / duckling (birds.js), rabbit (critters.js), the fal cow / sheep / goat / pig / pony on the
  // kit's four-leg gait with its pose clips (lie, graze), the bone-scaled young (calf, lamb, kid, piglet, foal). Each
  // kind is drawn at FARM_LOOK size for the top-down camera. Bees: a small swarm between the hive and the field.
  let FARM = null, FK = null, K = null;
  const kit = () => (FK ||= Promise.all([import('../../../../../faunakit/js/farm.js'), import('../../../../../faunakit/js/draw.js'), import('../../../../../faunakit/js/models.js'), import('../../../../../faunakit/js/young.js'), import('../../../../../faunakit/js/poses.js'), import('../../../../../faunakit/js/gait.js')])
    .then(([farm, draw, models, young, poses, gait]) => ({ farm, draw, models, young, poses, gait })));
  const A = new Map();          // animal id → { id, kind, adult, group, body, loading }
  let lastList = [], lastDoors = new Map(), bees = null, beesFor = null;
  const MODEL = { cow: 'fa_cow', sheep: 'fa_sheep', goat: 'fa_goat', pig: 'fa_pig', horse: 'fa_pony' };
  const YOUNG = { cow: 'calf', sheep: 'lamb', goat: 'kid', pig: 'piglet', horse: 'foal' };
  const STILL = new Set(['silo', 'bee_hive', 'water_trough']);
  function remakeFarm() {
    if (!K) return;
    const bl = [...builtB].filter(([, b]) => !STILL.has(b.kind));
    FARM = K.farm.createFarmAnimals({
      seed: 7,
      buildings: bl.map(([id, b]) => ({ id, kind: /coop/.test(b.kind) ? 'coop' : /barn/.test(b.kind) ? 'barn' : b.kind, at: b.at, door: b.door, ...(b.footprint ? { footprint: b.footprint } : { r: b.r }) })),
      pastures: bl.filter(([, b]) => b.pasture).map(([id, b]) => ({ id: 'p-' + id, building: id, rect: b.pasture.rect, gate: b.pasture.gate })),
      ponds: places.pond ? [places.pond] : [],
      obstacles: [...builtB.values()].filter(b => STILL.has(b.kind)).map(b => ({ x: b.at[0], z: b.at[1], r: b.r })),
    });
    for (const [id, open] of lastDoors) FARM.setDoors(id, open);
    FARM.sync(lastList);
  }
  kit().then(k => { K = k; remakeFarm(); }).catch(e => console.warn('[larkfield] fauna kit', e?.message));
  let loadingBodies = 0;
  async function makeBody(kind, adult, seed) {
    const group = new THREE.Group(); group.name = 'animal ' + kind;
    const D = K.draw;
    if (kind === 'chicken' || kind === 'duck' || kind === 'rabbit') {
      const k = kind === 'chicken' ? (adult ? 'hen' : 'chick') : kind === 'duck' ? (adult ? 'duck' : 'duckling') : 'rabbit';
      const one = kind === 'rabbit' ? D.makeCritterOne('rabbit', { seed, look: null, quality: 'high' }) : D.makeBird(k, { seed, look: kind === 'chicken' && adult ? seed % 5 : seed % 2, quality: 'high' });
      one.object.castShadow = true; one.object.frustumCulled = false; group.add(one.object);
      let t = rnd(seed) * 10;
      return { group, look: K.farm.FARM_LOOK[k] ?? 1, small: true, update(dt, a) {
        const moving = (a.moving || 0) > 0.12; t += dt * (moving ? 1.6 : 1);
        if (kind === 'rabbit') one.pose({ t, at: [0, 0, 0], yaw: 0, moving });
        else one.pose({ mode: a.pose === 'lie' ? 'sit' : 'perch', t, at: [0, moving && a.pose !== 'swim' ? Math.abs(Math.sin(t * 9)) * 0.02 : 0, 0], yaw: 0, pitch: a.pose === 'peck' && !moving && Math.sin(t * 1.7 + seed) > 0.4 ? -0.5 : 0 });
      }, dispose() { one.dispose?.(); } };
    }
    if (!MODEL[kind]) return null;
    const m = adult ? await K.models.loadAnimal(MODEL[kind]) : await K.young.loadYoung(YOUNG[kind]);
    group.add(m.group);
    const poser = K.poses.createPoser(m.group, K.gait.QUAD_RIG);
    return { group, look: K.farm.FARM_LOOK[kind] ?? 1, update(dt, a) {
      m.gait.pose = a.pose === 'graze' ? 'graze' : 'auto';
      m.update(dt);
      poser.play(a.pose === 'lie' ? 'lie' : null);
      poser.update(dt);
    }, dispose() {} };
  }
  const pets = { dog: null, cat: null };
  function syncPets(list) {
    for (const sp of ['dog', 'cat']) {
      const has = list.some(p => (p.species || p.kind) === sp);
      if (has && !pets[sp] && K) {
        const rec = pets[sp] = { group: new THREE.Group(), body: null }; rec.group.name = 'pet ' + sp; rec.group.visible = false; root.add(rec.group);
        K.models.loadAnimal(sp === 'dog' ? 'fa_dog' : 'fa_cat').then(m => {
          const poser = K.poses.createPoser(m.group, K.gait.QUAD_RIG);
          m.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); o.layers.enable(PEOPLE_LAYER); } });
          styled(m.group); rec.group.add(m.group); rec.group.scale.setScalar(K.farm.FARM_LOOK[sp] ?? 1);
          rec.body = { update(dt, a) { m.gait.pose = 'auto'; m.update(dt); poser.play(a.pose === 'lie' ? 'lie' : null); poser.update(dt); } };
        }).catch(e => console.warn('[larkfield] pet', sp, e?.message));
      } else if (!has && pets[sp]) { root.remove(pets[sp].group); pets[sp] = null; }
    }
  }
  // what waits to be collected stands by the door: an egg basket by the coop, a milk churn by the barn (pieces.json goods)
  let goodsKey = '', goodsBuilt = null;
  function syncGoods(list) {
    if (!hk || !pieces?.goods) return;
    const want = [];
    for (const [id, b] of builtB) {
      const items = [...new Set(list.filter(a => a.home === id).flatMap(a => a.ready || []).map(r => (typeof r === 'string' ? r : r.item)))];
      items.slice(0, 2).forEach((it, k) => { const g = pieces.goods[it]; if (g?.prop) want.push({ kind: g.prop, ...(g.look ? { look: g.look } : {}), at: [b.door[0] + (k ? 0.9 : -0.9) * Math.cos(b.facing), b.door[1] - (k ? 0.9 : -0.9) * Math.sin(b.facing)], facing: b.facing }); });
    }
    const k = JSON.stringify(want);
    if (k === goodsKey) return; goodsKey = k;
    if (goodsBuilt) { root.remove(goodsBuilt.group); goodsBuilt.dispose?.(); goodsBuilt = null; }
    if (!want.length) return;
    try { goodsBuilt = hk.build({ seed: 6, props: want }, { groundAt: heightAt, chunk: 0 }); goodsBuilt.group.name = 'goods waiting'; styled(goodsBuilt.group); root.add(goodsBuilt.group); } catch (e) { console.warn('[larkfield] goods', e?.message); }
  }
  // round 3: what stands on farm tiles (s.d.placed: sprinklers, scarecrows, chests, lightning rods, cloches) — the House
  // Kit's own farm pieces (data/world/pieces.json placeables), all of them ONE built group (one rebuild when the list changes)
  let placedKey = '', placedBuilt = null, placedN = 0;
  function syncPlaced(list = []) {
    if (!hk || !pieces?.placeables) return;
    const k = list.map(p => p.kind + '@' + p.id).join();
    if (k === placedKey) return; placedKey = k;
    if (placedBuilt) { root.remove(placedBuilt.group); placedBuilt.dispose?.(); placedBuilt = null; }
    const want = list.map(p => { const g = pieces.placeables[p.kind]; return g?.prop ? { kind: g.prop, at: p.at.slice(), facing: 0, ...(g.look ? { look: g.look } : {}) } : null; }).filter(Boolean);
    placedN = want.length;
    if (!want.length) return;
    try { placedBuilt = hk.build({ seed: 8, props: want }, { groundAt: heightAt, chunk: 0 }); placedBuilt.group.name = 'placed farm pieces'; styled(placedBuilt.group); root.add(placedBuilt.group); } catch (e) { console.warn('[larkfield] placed pieces', e?.message); }
  }
  let syncKey = '';
  function syncAnimals(list = [], buildings = []) {
    lastList = list.filter(a => builtB.has(a.home) && a.kind !== 'bees').map(a => ({ id: a.id, kind: a.kind, home: a.home, adult: a.adult !== false, mother: a.mother || null }));
    lastDoors = new Map(buildings.map(b => [b.id, !!b.out]));
    const k = [...lastDoors].join() + '|' + lastList.map(a => a.id + a.home + a.adult).join();
    if (FARM && k !== syncKey) { syncKey = k; for (const [id, o] of lastDoors) FARM.setDoors(id, o); FARM.sync(lastList); }
    const seen = new Set(lastList.map(a => a.id));
    for (const a of lastList) {
      let r = A.get(a.id);
      if (r && r.adult !== a.adult) { r.body?.dispose(); root.remove(r.group); A.delete(a.id); r = null; }
      if (!r) { r = { id: a.id, kind: a.kind, adult: a.adult, group: new THREE.Group(), body: null, loading: false }; r.group.name = 'animal ' + a.id; r.group.visible = false; root.add(r.group); A.set(a.id, r); }
      r.data = list.find(x => x.id === a.id);
      if (K && !r.body && !r.loading && loadingBodies < 2) {
        r.loading = true; loadingBodies++;
        makeBody(a.kind, a.adult, 3 + A.size).then(body => {
          if (!body) return;
          if (!A.has(a.id)) { body.dispose(); return; }
          body.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); o.layers.enable(PEOPLE_LAYER); } });
          styled(body.group);
          r.body = body; r.group.add(body.group);
        }).catch(e => console.warn('[larkfield] animal body', a.kind, e?.message)).finally(() => { r.loading = false; loadingBodies--; });
      }
    }
    for (const [id, r] of A) if (!seen.has(id)) { r.body?.dispose(); root.remove(r.group); A.delete(id); }
    // bees: a swarm between the hive and the field on fair days (the sim's bee colony lives in the hive)
    const hive = [...builtB.values()].find(b => b.kind === 'bee_hive');
    if (K && hive && beesFor !== hive) {
      bees?.dispose(); beesFor = hive;
      const F = places.farm, fx = F ? F.origin[0] - 10 : hive.at[0], fz = F ? F.origin[1] + 40 : hive.at[1] + 8;
      const flowers = Array.from({ length: 24 }, (_, i) => ({ x: (i % 2 ? hive.at[0] : fx) + (rnd(i) - 0.5) * 8, y: heightAt(hive.at[0], hive.at[1]) + 0.4, z: (i % 2 ? hive.at[1] + 4 : fz) + (rnd(i + 5) - 0.5) * 8 }));
      try { bees = K.draw.makeCritter('bee', { count: 12, area: { x: hive.at[0], z: hive.at[1] + 3, r: 8 }, home: { x: hive.at[0], y: heightAt(hive.at[0], hive.at[1]) + 0.55, z: hive.at[1] }, flowers, seed: 3, quality: 'high', scale: K.farm.FARM_LOOK.bee }); styled(bees.group); root.add(bees.group); }
      catch (e) { console.warn('[larkfield] bees', e?.message); bees = null; }
    } else if (!hive && bees) { bees.dispose(); bees = null; beesFor = null; }
  }

  const api = {
    root,
    setPlaces(p) {
      places = { ...places, ...p }; pileSteps = -1; firePlaced = false; placeFire(); if (p.pond) remakeFarm();
      if (p.garage) api.setGarage([p.garage]);
    },
    /** the garage spots (the sim's bays, s.d.garage.bays: 2 at the start, 4 with the extension): a 4 × 7 m gravel pad each
     *  (House Kit path-gravel tiles) where a vehicle parks; rebuilt when the bays change */
    setGarage(bays = []) {
      const k = JSON.stringify(bays.map(b => [b.at, b.yaw]));
      if (!hk || k === garageKey || !bays.length) return;
      garageKey = k;
      if (garagePad) { root.remove(garagePad.group); garagePad.dispose?.(); garagePad = null; }
      const props = [];
      for (const g of bays) {
        const c = Math.cos(g.yaw || 0), sn = Math.sin(g.yaw || 0);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const lx = i - 1.5, lz = j - 3; props.push({ kind: 'path-gravel', at: [g.at[0] + lx * c + lz * sn, g.at[1] - lx * sn + lz * c], facing: g.yaw || 0 }); }
      }
      try { garagePad = hk.build({ seed: 9, props }, { groundAt: heightAt, chunk: 0 }); garagePad.group.name = 'garage spots'; styled(garagePad.group); root.add(garagePad.group); } catch (e) { console.warn('[larkfield] garage spot', e?.message); }
    },
    strike,
    campfire(at, until) { if (at) { places.fire = at; firePlaced = false; placeFire(); } fireUntil = until; },
    events,
    update(dt, { snap = null, me = null, yaw = 0, minute = 720, t = 0, weather = 'clear', others = null } = {}) {
      // woodpile
      if (snap?.woodpile) stack(snap.woodpile.steps ?? 0);
      hangFruit(snap?.forest?.fruit || []);
      // buildings + animals
      syncBuildings(snap?.buildings || []);
      syncAnimals(snap?.animals || [], snap?.buildings || []);
      syncGoods(snap?.animals || []);
      if (snap?.placed) syncPlaced(snap.placed);
      if (FARM) {
        FARM.update(Math.min(dt, 0.1), { dog: !!pets.dog, minute: snap?.farmDay?.minute != null ? minute : minute, weather: snap?.farmDay?.weather || weather || 'clear', people: me ? [[me[0], me[2]], ...(others || [])] : others || [] });
        for (const p of FARM.pastures) { const b = builtB.get(p.building); if (b) setGate(b, !!p.open); }
        // pets (placeholder until round 4's pet sim): the fal village dog does the Fauna Kit's dusk round, the cat sits by
        // the porch — one look each (helper F's F5 decision: CC0 / code-built pets come with round 4)
        syncPets(snap?.pets || []);
        if (pets.dog?.body) { const d = FARM.dog; pets.dog.group.visible = !!d; if (d) { pets.dog.group.position.set(d.x, heightAt(d.x, d.z), d.z); pets.dog.group.rotation.y = d.heading; pets.dog.body.update(dt, { moving: d.moving, pose: d.moving > 0.1 ? 'walk' : 'idle' }); } }
        if (pets.cat?.body && places.porch) { pets.cat.group.visible = true; pets.cat.group.position.set(places.porch[0], heightAt(places.porch[0], places.porch[1]), places.porch[1]); pets.cat.body.update(dt, { pose: 'lie' }); }
        for (const a of FARM.animals) {
          const r = A.get(a.id); if (!r) continue;
          r.state = a; r.out = !a.inside;
          r.group.visible = !a.inside && !!r.body;
          // inside (doors shut, rain, night): it is cared for at its building's door — that is where the drawing says it is
          if (a.inside) { const b = builtB.get(r.data?.home); if (b) r.group.position.set(b.door[0], heightAt(b.door[0], b.door[1]), b.door[1]); continue; }
          r.group.position.set(a.x, a.y ?? heightAt(a.x, a.z), a.z);
          r.group.rotation.y = a.heading ?? 0;
          // the bodies are drawn at FARM_LOOK size (the kit's crowd bodies are grown to match); the young are bone-scaled
          // fal models (grazers) or the kit's own chick / duckling, so no extra shrink
          r.group.scale.setScalar(r.body?.look ?? 1);
          r.body?.update(dt, a);
        }
      }
      // forage glints
      const fl = snap?.forage || [];
      const fk = fl.map(f => f.id).join();
      if (fk !== forageKey) {
        forageKey = fk; glints = [];
        // the Biome Kit's own prop for each item (one instanced draw per kind); an item the kit has no look for keeps the tuft
        const byKind = new Map(), plain = [];
        for (const f of fl.slice(0, 96)) { if (FORAGE_KIT.has(f.item)) { if (!byKind.has(f.item)) byKind.set(f.item, []); byKind.get(f.item).push(f); } else plain.push(f); }
        for (const [k, m] of forageMeshes) if (!byKind.has(k)) m.count = 0;
        const sc = new THREE.Vector3(PROP_READ, PROP_READ, PROP_READ);
        for (const [k, list] of byKind) {
          let m = forageMeshes.get(k);
          if (!m || m.instanceMatrix.count < list.length) {
            if (m) { root.remove(m); m.dispose(); }
            try { m = new THREE.InstancedMesh(forageGeometry(k), forageMaterial(), Math.max(4, list.length * 2)); } catch { plain.push(...list); continue; }
            m.name = 'forage ' + k; m.frustumCulled = false; m.castShadow = true; root.add(styled(m)); forageMeshes.set(k, m);
          }
          list.forEach((f, i) => { const y = heightAt(f.at[0], f.at[1]); m.setMatrixAt(i, m4.compose(v3.set(f.at[0], y, f.at[1]), q.setFromAxisAngle(up, rnd(i + f.at[0]) * 6), sc)); glints.push([f.at[0], y + 0.25, f.at[1]]); });
          m.count = list.length; m.instanceMatrix.needsUpdate = true;
        }
        tufts.count = Math.min(48, plain.length);
        for (let i = 0; i < tufts.count; i++) {
          const f = plain[i], y = heightAt(f.at[0], f.at[1]);
          tufts.setMatrixAt(i, m4.compose(v3.set(f.at[0], y + 0.06, f.at[1]), q.setFromAxisAngle(up, rnd(i) * 6), s3));
          tufts.setColorAt(i, new THREE.Color(tintOf(f.item)));
          glints.push([f.at[0], y + 0.2, f.at[1]]);
        }
        tufts.instanceMatrix.needsUpdate = true; if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
      }
      // a picked crop's produce rising and spinning (1 s); the catch held up over the farmer's head (2 s)
      for (const p of pops) { p.t += dt; p.mesh.position.y = p.y0 + Math.min(1, p.t * 2.5) * 0.9; p.mesh.rotation.y += dt * 5; p.mesh.visible = p.t < 1.1; }
      for (const p of pops.filter(p => p.t >= 1.1)) { root.remove(p.mesh); p.mesh.geometry.dispose(); pops.splice(pops.indexOf(p), 1); }
      if (dishOut && performance.now() > dishOut.until) { root.remove(dishOut.mesh); dishOut.mesh.geometry.dispose(); dishOut = null; }
      if (held) {
        held.t += dt;
        if (me) { held.mesh.position.set(me[0] + Math.sin(yaw) * 0.3, me[1] + 2.05, me[2] + Math.cos(yaw) * 0.3); held.mesh.rotation.set(0, yaw + Math.PI / 2, Math.sin(held.t * 9) * 0.25); }
        if (held.t > 2.2) { root.remove(held.mesh); held.mesh.geometry.dispose(); held = null; }
      }
      // fishing
      const fv = snap?.fishing || null;
      const phase = fv?.phase || null;
      const fishing = !!(fv && phase && phase !== 'done' && me);
      const showLine = fishing && phase !== 'aim' && Array.isArray(fv.bobber);
      rod.visible = !!(fishing || (phase === 'done' && me && castT > 0));
      if (rod.visible && me) {
        rod.position.set(me[0] + Math.sin(yaw + 0.5) * 0.35, me[1] + 0.95, me[2] + Math.cos(yaw + 0.5) * 0.35);
        const pull = phase === 'aim' ? -0.5 - (fv.power || 0) * 0.9 : phase === 'reel' ? 0.35 + (fv.tension || 0) * 0.3 : 0.75;
        rod.rotation.set(0, yaw, 0); rod.rotateX(pull);
        rod.updateMatrixWorld();
      }
      if (showLine) {
        const w = waterAt(fv.bobber[0], fv.bobber[1]);
        const wy = w?.surface ?? heightAt(fv.bobber[0], fv.bobber[1]);
        const twitch = phase === 'wait' && fv.nibble ? Math.sin(t * 40) * 0.04 : phase === 'bite' ? -0.12 : phase === 'reel' ? Math.sin(t * 25) * 0.05 * (fv.run ? 2 : 1) : 0;
        const jerk = phase === 'reel' && fv.run ? [Math.sin(t * 13) * 0.25, Math.cos(t * 11) * 0.25] : [0, 0];
        bobAt = [fv.bobber[0] + jerk[0], wy + 0.03 + twitch, fv.bobber[1] + jerk[1]];
        bob.visible = true; bob.position.set(...bobAt);
        // the line: the rod tip → a sag → the bobber
        const tip = new THREE.Vector3(0, 2.2, 0).applyMatrix4(rod.matrixWorld);
        const P = lineGeo.attributes.position.array, sag = phase === 'reel' ? 0.1 : 0.8;
        for (let i = 0; i < LP; i++) {
          const k = i / (LP - 1);
          P[i * 3] = tip.x + (bobAt[0] - tip.x) * k; P[i * 3 + 1] = tip.y + (bobAt[1] - tip.y) * k - Math.sin(k * Math.PI) * sag; P[i * 3 + 2] = tip.z + (bobAt[2] - tip.z) * k;
        }
        lineGeo.attributes.position.needsUpdate = true; lineGeo.computeBoundingSphere();
        line.visible = true;
      } else { bob.visible = false; line.visible = false; if (!fishing) bobAt = null; }
      if (phase !== lastPhase) {
        if (phase === 'wait' && lastPhase === 'aim') { events.push('splash'); splashT = 0.4; castT = 1; }
        if (phase === 'bite') events.push('bite');
        if (phase === 'reel') events.push('reel');
        if (phase === 'done' && fv.result === 'caught') events.push('caught');
        lastPhase = phase;
      }
      if (phase === 'reel' && fv.run && !api._run) events.push('run');
      api._run = !!(phase === 'reel' && fv.run);
      if (phase !== 'done') castT = 0; else castT = Math.max(0, castT - dt);
      splashT = Math.max(0, splashT - dt);
      // the campfire: flames flicker while it burns
      placeFire();
      const lit = minute < fireUntil;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i]; f.visible = lit;
        if (lit) { const k = 0.75 + 0.3 * Math.sin(t * (9 + i * 3) + i * 2); f.scale.set(1 - i * 0.25, k * (1 - i * 0.2), 1 - i * 0.25); f.position.set(Math.sin(i * 2.1) * 0.08, 0.05, Math.cos(i * 2.1) * 0.08); f.rotation.y = t * (1 + i); }
      }
      // lightning
      boltT = Math.max(0, boltT - dt);
      bolt.visible = boltT > 0 && (boltT > 0.38 || (boltT > 0.12 && boltT < 0.24));   // a double flicker
      flash = Math.max(0, flash - dt * 2.6);
      return { flash, glints };
    },
    get flashNow() { return flash; },
    bobber: () => bobAt,
    /** a picked crop pops up from its tile as the Biome Kit's produce model */
    produce(item, at) {
      if (!at) return false;
      try {
        const m = new THREE.Mesh(produceGeometry(item), cropMaterial()); m.scale.setScalar(PROP_READ * 0.8); m.position.set(at[0], at[1], at[2]); m.name = 'produce ' + item;
        root.add(styled(m)); pops.push({ mesh: m, t: 0, y0: at[1] }); return true;
      } catch { return false; }
    },
    /** the catch, held up over the farmer's head for a moment */
    caught(fish) {
      if (held) { root.remove(held.mesh); held.mesh.geometry.dispose(); held = null; }
      try { const m = new THREE.Mesh(fishGeometry(fish, { scale: 1.6 }), fishMaterial()); m.name = 'catch ' + fish; root.add(styled(m)); held = { mesh: m, t: 0 }; return true; } catch { return false; }
    },
    get held() { return held ? held.mesh.name : null; },
    /** a cooked dish set down by the stove (or the campfire) for a while — the Biome Kit's food prop */
    dish(id, at, seconds = 40) {
      if (!at || !FOOD_KIT.has(id)) return false;
      if (dishOut) { root.remove(dishOut.mesh); dishOut.mesh.geometry.dispose(); dishOut = null; }
      const m = new THREE.Mesh(foodGeometry(id), foodMaterial()); m.name = 'dish ' + id; m.scale.setScalar(1.8); m.position.set(at[0], at[1], at[2]);
      root.add(styled(m)); dishOut = { mesh: m, until: performance.now() + seconds * 1000 }; return true;
    },
    get dishOut() { return dishOut ? dishOut.mesh.name : null; },
    kindOf: id => A.get(id)?.kind || null,
    animalAt(id) { const r = A.get(id); return r ? { group: r.body ? r.group : null, out: !!r.out, state: r.state?.state || 'inside', pose: r.state?.pose || null, pos: [r.group.position.x, r.group.position.y, r.group.position.z] } : null; },
    animalsNear(p, rad) { const out = []; for (const r of A.values()) { if (!r.out) continue; const d = Math.hypot(r.group.position.x - p[0], r.group.position.z - p[1]); if (d <= rad) out.push({ id: r.id, kind: r.kind, d, pos: [r.group.position.x, r.group.position.z] }); } return out.sort((a, b) => a.d - b.d); },
    buildingsNear(p, rad) { const out = []; for (const [id, b] of builtB) { const d = Math.hypot(b.door[0] - p[0], b.door[1] - p[1]); if (d <= rad) out.push({ id, kind: b.kind, d, door: b.door }); } return out.sort((a, b) => a.d - b.d); },
    get buildings() { return [...builtB].map(([id, b]) => ({ id, kind: b.kind, at: b.at, door: b.door })); },
    get stats() { return { animals: A.size, bodies: [...A.values()].filter(r => r.body).length, out: [...A.values()].filter(r => r.out).length, outIds: [...A.values()].filter(r => r.out).map(r => `${r.id}:${r.state?.state}:${r.state ? Math.round(r.state.x) + ',' + Math.round(r.state.z) : ''}`), bees: !!bees, pets: Object.keys(pets).filter(k => pets[k]?.body), pastures: [...builtB.values()].filter(b => b.pasture).map(b => ({ gate: b.pasture.gate.at, open: !!b.gateOpen })), buildings: builtB.size, logs: logs.count, forage: tufts.count + [...forageMeshes.values()].reduce((a, m) => a + m.count, 0), forageKinds: [...forageMeshes.values()].filter(m => m.count).length, fruit: fruitMesh.count, placed: placedN, fishing: lastPhase, fire: fireUntil }; },
  };
  return api;
}
