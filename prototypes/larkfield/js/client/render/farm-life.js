// Larkfield — the round-2 farm life drawn (PLAN §7 Round 2 "Lead"; helper B's notes in agent/larkfield-checklist.md
// "Round 2 — helper B notes"): the woodpile stacking up in 10 steps by the chopping block, the fishing line and bobber
// (nibble twitch, bite splash, the fish's run), forage glints, the campfire ring by the pond (flames while it burns),
// the lightning bolt + flash on storm days, the fruit waiting on orchard trees (snapshot forest.fruit: a clump of
// fruit in the crown, more the more is waiting), and the farm animals and their buildings.
//
// Felled trees, stumps and saplings are NOT here: they are the Tree Kit's own states, so the chunk that holds the tree
// is rebuilt (world-source.js forest overrides + chunks.rebuild).
//
// Animals: the sim has no positions for them (B13: "the Fauna Kit behaviour owns that"). Each building is drawn on its
// map.json farm plot (House Kit pieces — the real animal-building looks are round 3, A8), and its animals live round it:
// with the doors open they wander the whole pen; with them shut they are inside (not drawn; the door is where you
// feed and water them, and "Open the doors" lets them out). The Crowd Kit (shared/crowd.js)
// steers them so nobody walks through anybody (or the farmer, or the building). Bodies: the Fauna Kit's own hen /
// duck (birds.js) and rabbit (critters.js), the fal.ai cow / goat / sheep / pig / pony on the kit's four-leg gait;
// a young one is drawn at 0.6 ×. A standing grazer dips its head now and then (graze); everyone else idles / walks.
//
//   const life = createFarmLife(scene, { heightAt, waterAt, style, hk, tune })
//   life.setPlaces({ woodpile: [x, z], fire: [x, z], farm: { origin, plots } })
//   life.update(dt, { snap, me: [x, y, z], yaw, minute, t, camera }) → { flash }     once a frame, before the pixel pass
//   life.strike([x, z]) · life.campfire([x, z], untilMinute)
//   life.animalAt(id) → { group, pos } · life.animalsNear([x, z], r) → [{ id, d, pos }]
//   life.buildingsNear([x, z], r) → [{ id, kind, d, door }]
//   life.bobber() → [x, y, z] | null      (the fishing meter sits by it)
//   life.stats → { animals, bodies, buildings, logs, forage }
import * as THREE from 'three';
import { createCrowd } from '../../../../../shared/crowd.js';
import { PEOPLE_LAYER } from './pixel.js';

const FAL = { cow: 'avatar-3d/fal/models/final/fa-cow.glb', goat: 'avatar-3d/fal/models/final/fa-goat.glb', sheep: 'avatar-3d/fal/models/final/fa-sheep.glb', pig: 'avatar-3d/fal/models/final/fa-pig.glb', horse: 'avatar-3d/fal/models/final/fa-pony.glb' };
const KIT = { chicken: ['bird', 'hen'], duck: ['bird', 'duck'], rabbit: ['critter', 'rabbit'] };
const SIZE = { chicken: 0.3, duck: 0.3, rabbit: 0.25, cow: 0.85, goat: 0.5, sheep: 0.55, pig: 0.55, horse: 0.8 };
const SPEED = { chicken: 0.9, duck: 0.8, rabbit: 1.4, cow: 1.0, goat: 1.2, sheep: 1.0, pig: 0.9, horse: 1.3 };
const SMALL = new Set(['chicken', 'duck', 'rabbit']);
const GRAZERS = new Set(['cow', 'goat', 'sheep', 'horse', 'pig']);
/** a building kind → House Kit pieces (the animal-building looks proper are round 3, A8): a landmark (houses) or props */
const LOOK = {
  coop: { props: [['chicken-coop', [0, 0], 0]] },
  big_coop: { props: [['chicken-coop', [-1.6, 0], 0], ['hen-run', [2.2, 0.4], 0]] },
  deluxe_coop: { props: [['chicken-coop', [-2.4, 0], 0], ['chicken-coop', [0.6, 0], 0], ['hen-run', [3.6, 0.4], 0]] },
  barn: { house: 'byre', props: [['trough-feed', [0, 6.5], 0], ['hay-rack', [3.4, 6.2], 0]] },
  big_barn: { house: 'barn', props: [['trough-feed', [0, 8], 0], ['trough-water', [3.6, 8], 0], ['hay-rack', [-3.6, 8], 0]] },
  deluxe_barn: { house: 'barn', props: [['trough-feed', [0, 8], 0], ['trough-water', [3.6, 8], 0], ['hay-rack', [-3.6, 8], 0]] },
  stable: { house: 'stable', props: [['trough-water', [2.5, 6], 0]] },
  silo: { props: [['silo', [0, 0], 0]] },
  bee_hive: { props: [['beehives', [0, 0], 0]] },
  water_trough: { props: [['trough-water', [0, 0], 0]] },
};
const DOOR = { coop: 2.2, big_coop: 2.6, deluxe_coop: 2.8, barn: 6, big_barn: 7.5, deluxe_barn: 7.5, stable: 5.5, silo: 3, bee_hive: 2, water_trough: 1.6 };
const rnd = k => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function createFarmLife(scene, { heightAt = () => 0, waterAt = () => null, style = null, hk = null } = {}) {
  const root = new THREE.Group(); root.name = 'farm life'; scene.add(root);
  const styled = o => { style?.(o); return o; };
  let places = { woodpile: null, fire: null, farm: null };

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
  const boltMat = new THREE.MeshBasicMaterial({ color: '#ffffff' }), glowMat = new THREE.MeshBasicMaterial({ color: '#b8ccff', transparent: true, opacity: 0.55, depthWrite: false });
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
    const main = jag([x + 8, y + 46, z - 5], [x, y, z], 12, 3.2, x + z);
    const fork = jag([main.pts[5].x, main.pts[5].y, main.pts[5].z], [main.pts[5].x + 4, main.pts[5].y - 14, main.pts[5].z + 2], 5, 2, x * 3);
    for (const [p, r, segs] of [[main.path, 0.32, 48], [fork.path, 0.2, 20]]) {
      bolt.add(new THREE.Mesh(new THREE.TubeGeometry(p, segs, r, 4, false), boltMat));
      bolt.add(new THREE.Mesh(new THREE.TubeGeometry(p, segs, r * 3.2, 4, false), glowMat));
    }
    bolt.traverse(o => { o.frustumCulled = false; o.renderOrder = 9; });
    boltT = 0.55; flash = 1;
  }

  // ---------------------------------------------------------------- animal buildings (House Kit pieces on their plots)
  const builtB = new Map();     // building id → { kind, group, at, facing, door, plot, r }
  function plotRect(plot, i = 0) {
    const F = places.farm; if (!F) return null;
    const p = F.plots?.[plot];
    const o = F.origin;
    if (p) return [o[0] + p[0], o[1] + p[1], o[0] + p[2], o[1] + p[3]];
    // no plot (bee hives, a trough): a row along the farmyard's north side
    const x = o[0] + 8 + i * 4, z = o[1] - 34;
    return [x - 1.5, z - 1.5, x + 1.5, z + 1.5];
  }
  function buildingFor(b, i) {
    const look = LOOK[b.kind]; const rect = plotRect(b.plot, i);
    if (!look || !rect || !hk) return null;
    // the building on the back half of its plot, its door facing the farmyard (+x on the west plots, −x on the east)
    const cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2, w = rect[2] - rect[0];
    const east = cx > (places.farm?.origin?.[0] ?? cx);
    const facing = east ? Math.PI / 2 : -Math.PI / 2;          // House Kit: facing turns the front (+z out of the door)
    const back = look.house ? w * 0.18 : w * 0.12;
    const at = [cx + (east ? back : -back), cz];
    const dir = [Math.sin(facing), Math.cos(facing)];            // out of the front door
    const rot = (p, f) => [at[0] + p[0] * Math.cos(f) + p[1] * Math.sin(f), at[1] - p[0] * Math.sin(f) + p[1] * Math.cos(f)];
    const desc = { seed: 7 + i, houses: [], props: [] };
    if (look.house) desc.houses.push({ kind: look.house, at, facing, id: 'farm-' + b.id });
    for (const [kind, p, yaw] of look.props) desc.props.push({ kind, at: rot(p, facing), facing: facing + yaw });
    let built;
    try { built = hk.build(desc, { groundAt: heightAt, chunk: 0 }); } catch (e) { console.warn('[larkfield] farm building', b.kind, e?.message); return null; }
    built.group.name = 'farm building ' + b.kind;
    styled(built.group);
    root.add(built.group);
    const r = look.house ? Math.min(w, rect[3] - rect[1]) * 0.28 : 1.4;
    const door = [at[0] + dir[0] * (DOOR[b.kind] || 2), at[1] + dir[1] * (DOOR[b.kind] || 2)];
    return { kind: b.kind, group: built.group, built, at, facing, door, rect, r, dispose: () => { root.remove(built.group); built.dispose?.(); } };
  }
  function syncBuildings(list = []) {
    const want = new Set();
    list.forEach((b, i) => {
      if (b.built === false) return;                          // ordered, not up yet
      want.add(b.id);
      const have = builtB.get(b.id);
      if (have && have.kind === b.kind) return;
      have?.dispose();
      const nb = buildingFor(b, i);
      if (nb) builtB.set(b.id, nb); else builtB.delete(b.id);
    });
    for (const [id, b] of builtB) if (!want.has(id)) { b.dispose(); builtB.delete(id); }
  }

  // ---------------------------------------------------------------- the animals
  const crowd = createCrowd({ seed: 11, bounds: null });
  const farmer = crowd.add({ x: 0, z: 0, r: 0.45, mass: Infinity, fixed: true });
  const A = new Map();          // animal id → { id, kind, agent, body, loading, group, adult, grazeT, phase }
  let FK = null, FAL_MOD = null;
  const faunaKit = () => (FK ||= import('../../../../../faunakit/js/draw.js'));
  const falKit = () => (FAL_MOD ||= import('../../../../../avatar-3d/fal/js/fal.js'));
  async function makeBody(kind, seed) {
    const group = new THREE.Group(); group.name = 'animal ' + kind;
    if (KIT[kind]) {
      const K = await faunaKit();
      const [what, k] = KIT[kind];
      const one = what === 'bird' ? K.makeBird(k, { seed, look: null, quality: 'high' }) : K.makeCritterOne(k, { seed, look: null, quality: 'high' });
      one.object.castShadow = true; one.object.frustumCulled = false; group.add(one.object);
      let t = rnd(seed) * 10, peck = 0;
      return { group, update(dt, moving, graze) {
        t += dt * (moving ? 1.6 : 1);
        peck = Math.max(0, peck - dt);
        if (what === 'bird') one.pose({ mode: 'perch', t, at: [0, moving ? Math.abs(Math.sin(t * 9)) * 0.03 : 0, 0], yaw: 0, pitch: graze ? -0.5 : 0 });
        else one.pose({ t, at: [0, 0, 0], yaw: 0, moving });
      }, dispose() { one.dispose?.(); } };
    }
    if (FAL[kind]) {
      const F = await falKit();
      const c = await F.createFalAnimal(FAL[kind], 'farm_' + kind);
      group.add(c.group);
      const neck = c.bones?.neck || null, head = c.bones?.head || null, qx = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0);
      let clip = 'idle', dip = 0;
      return { group, update(dt, moving, graze) {
        const want = moving ? 'walk' : 'idle';
        if (want !== clip) { c.play(want); clip = want; }
        c.update(dt);
        dip += ((graze && !moving ? 1 : 0) - dip) * Math.min(1, dt * 2.5);
        if (dip > 0.01) { if (neck) neck.quaternion.multiply(qx.setFromAxisAngle(ax, 0.75 * dip)); if (head) head.quaternion.multiply(qx.setFromAxisAngle(ax, 0.35 * dip)); }
      }, dispose() {} };
    }
    return null;
  }
  let loadingBodies = 0;
  function syncAnimals(list = [], buildings = []) {
    const seen = new Set();
    const byB = new Map(buildings.map(b => [b.id, b]));
    for (const a of list) {
      const home = builtB.get(a.home); if (!home) continue;
      seen.add(a.id);
      let r = A.get(a.id);
      if (!r) {
        const i = A.size, sx = home.door[0] + (rnd(i + 1) - 0.5) * 2, sz = home.door[1] + (rnd(i + 2) - 0.5) * 2;
        r = { id: a.id, kind: a.kind, agent: crowd.add({ x: sx, z: sz, r: (SIZE[a.kind] || 0.4) * (a.adult === false ? 0.6 : 1), speed: SPEED[a.kind] || 1 }), body: null, loading: false, group: new THREE.Group(), grazeT: rnd(i) * 6, graze: false };
        r.group.name = 'animal ' + a.id; root.add(r.group);
        A.set(a.id, r);
      }
      r.data = a;
      const b = byB.get(a.home), out = !!(b?.out ?? a.out);
      r.out = out;
      const pen = home.rect, cx = (pen[0] + pen[2]) / 2, cz = (pen[1] + pen[3]) / 2;
      const want = out ? { home: [cx + (home.door[0] - home.at[0]) * 0.35, cz], radius: Math.max(2, Math.min(pen[2] - pen[0], pen[3] - pen[1]) / 2 - 1.5), pause: GRAZERS.has(a.kind) ? 7 : 3 }
        : { home: home.door, radius: 1.8, pause: 4 };
      const key = `${want.home[0].toFixed(1)},${want.home[1].toFixed(1)},${want.radius}`;
      if (r.wantKey !== key) { r.wantKey = key; r.agent.wander(want); }
      r.agent.r = (SIZE[a.kind] || 0.4) * (a.adult === false ? 0.6 : 1);
      if (!r.body && !r.loading && loadingBodies < 2) {
        r.loading = true; loadingBodies++;
        makeBody(a.kind, 3 + A.size).then(body => {
          if (!body) return;
          if (!A.has(a.id)) { body.dispose(); return; }
          body.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); o.layers.enable(PEOPLE_LAYER); } });
          styled(body.group);
          r.body = body; r.group.add(body.group);
        }).catch(e => console.warn('[larkfield] animal body', a.kind, e?.message)).finally(() => { r.loading = false; loadingBodies--; });
      }
    }
    for (const [id, r] of A) if (!seen.has(id)) { crowd.remove(r.agent); r.body?.dispose(); root.remove(r.group); A.delete(id); }
    // the buildings themselves are obstacles (a circle round each)
    const obs = [...builtB.values()].map(b => ({ x: b.at[0], z: b.at[1], r: b.r }));
    const ok = obs.map(o => `${o.x},${o.z},${o.r}`).join(';');
    if (ok !== obsKey) { obsKey = ok; crowd.setObstacles(obs); }
  }
  let obsKey = '';

  const api = {
    root,
    setPlaces(p) { places = { ...places, ...p }; pileSteps = -1; firePlaced = false; placeFire(); },
    strike,
    campfire(at, until) { if (at) { places.fire = at; firePlaced = false; placeFire(); } fireUntil = until; },
    events,
    update(dt, { snap = null, me = null, yaw = 0, minute = 720, t = 0 } = {}) {
      // woodpile
      if (snap?.woodpile) stack(snap.woodpile.steps ?? 0);
      hangFruit(snap?.forest?.fruit || []);
      // buildings + animals
      syncBuildings(snap?.buildings || []);
      syncAnimals(snap?.animals || [], snap?.buildings || []);
      if (me) { farmer.x = me[0]; farmer.z = me[2]; }
      crowd.update(dt);
      for (const r of A.values()) {
        const a = r.agent, y = heightAt(a.rx ?? a.x, a.rz ?? a.z);
        r.group.position.set(a.rx ?? a.x, y, a.rz ?? a.z);
        r.group.rotation.y = a.heading ?? 0;
        r.group.visible = !!r.out;
        r.group.scale.setScalar((r.data?.adult === false ? 0.6 : 1) * (SMALL.has(r.kind) ? 1.25 : 1));   // hens read a touch bigger from above
        const moving = (a.moving || 0) > 0.12;
        if (!moving) { r.grazeT -= dt; if (r.grazeT < 0) { r.graze = !r.graze; r.grazeT = r.graze ? 2.5 + rnd(t + r.agent.id) * 4 : 3 + rnd(t * 3 + r.agent.id) * 5; } } else r.graze = false;
        r.body?.update(dt, moving, r.graze && (GRAZERS.has(r.kind) || r.kind === 'chicken' || r.kind === 'duck'));
      }
      // forage glints
      const fl = snap?.forage || [];
      const fk = fl.map(f => f.id).join();
      if (fk !== forageKey) {
        forageKey = fk; glints = [];
        tufts.count = Math.min(48, fl.length);
        for (let i = 0; i < tufts.count; i++) {
          const f = fl[i], y = heightAt(f.at[0], f.at[1]);
          tufts.setMatrixAt(i, m4.compose(v3.set(f.at[0], y + 0.06, f.at[1]), q.setFromAxisAngle(up, rnd(i) * 6), s3));
          tufts.setColorAt(i, new THREE.Color(tintOf(f.item)));
          glints.push([f.at[0], y + 0.2, f.at[1]]);
        }
        tufts.instanceMatrix.needsUpdate = true; if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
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
    kindOf: id => A.get(id)?.kind || null,
    animalAt(id) { const r = A.get(id); return r ? { group: r.body ? r.group : null, out: !!r.out, pos: [r.group.position.x, r.group.position.y, r.group.position.z] } : null; },
    animalsNear(p, rad) { const out = []; for (const r of A.values()) { if (!r.out) continue; const d = Math.hypot(r.group.position.x - p[0], r.group.position.z - p[1]); if (d <= rad) out.push({ id: r.id, kind: r.kind, d, pos: [r.group.position.x, r.group.position.z] }); } return out.sort((a, b) => a.d - b.d); },
    buildingsNear(p, rad) { const out = []; for (const [id, b] of builtB) { const d = Math.hypot(b.door[0] - p[0], b.door[1] - p[1]); if (d <= rad) out.push({ id, kind: b.kind, d, door: b.door }); } return out.sort((a, b) => a.d - b.d); },
    get buildings() { return [...builtB].map(([id, b]) => ({ id, kind: b.kind, at: b.at, door: b.door })); },
    get stats() { return { animals: A.size, bodies: [...A.values()].filter(r => r.body).length, buildings: builtB.size, logs: logs.count, forage: tufts.count, fruit: fruitMesh.count, fishing: lastPhase, fire: fireUntil }; },
  };
  return api;
}
