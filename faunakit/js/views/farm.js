// Farm (Larkfield round 3, 2026-12-02): the farm animals as a top-down farming game sees them.
//   day    — js/farm.js running a farm day: a cattle byre with its fenced pasture and gate, a coop with hens, chicks,
//            ducks and ducklings, a pond, bee hives and flowers, a dog for the dusk round. Time buttons send them out,
//            bring them in at dusk or in the rain.
//   poses  — the pose clips (js/poses.js) on the fal cow, sheep, goat, pig and pony; the hen sitting.
//   young  — each adult beside its young one (js/young.js bone scale; chick and duckling from js/birds.js).
//   birds  — the valley's birds (js/valley.js): the idle on House Kit roofs, fences, trees and two ponds; the geese V
//            behind its switch (off until the owner has looked).
// "Larkfield camera": the game's own view — looking north, pitched 50°, ~18 m across the short side, drawn on a coarse
// pixel grid (216 cells across the short side) — so we see what a player sees. "Free camera" orbits.
import { loadAnimal, loadPet, RIGS } from '../models.js';
import { loadYoung, YOUNG } from '../young.js';
import { createPoser, POSE_CLIPS } from '../poses.js';
import { createFarmAnimals, FARM_KINDS, FARM_LOOK } from '../farm.js';
import { makeBird, makeCritter } from '../draw.js';
import { planValleyBirds, perchesFromFences } from '../valley.js';
import { makeValleyBirds, perchesFromRoofs, valleyLookNames } from '../valley-draw.js';
import { QUAD_RIG } from '../gait.js';
import { createHouseKit } from '../../../housekit/js/housekit.js';
import { makeTree } from '../../../treekit/js/kit.js';

const MODES = ['day', 'poses', 'young', 'birds', 'pets'];
let HK = null;
const houseKit = () => (HK ||= createHouseKit({ quality: 'medium' }));

export async function mount(ctx) {
  const { THREE, scene, camera, controls, renderer, ui, frameSun, q, label, setDay, groundDisc, stage } = ctx;
  const st = {
    mode: MODES.includes(q.get('mode')) ? q.get('mode') : 'day',
    cam: q.get('cam') === 'free' ? 'free' : 'lark', size: q.get('size') === 'true' ? 'true' : 'farm',
    time: q.get('time') || 'morning', dog: q.get('dog') !== '0', clip: POSE_CLIPS[q.get('clip')] ? q.get('clip') : 'lie',
    season: q.get('season') || 'summer', bt: q.get('bt') || 'day', geese: q.get('geese') === '1', speed: +(q.get('speed') || 1), perches: q.get('perches') === '1', youngBones: q.get('young') === 'bones',
  };
  const keep = { fov: camera.fov, pr: renderer.getPixelRatio() };
  const root = new THREE.Group(); root.name = 'farm view'; scene.add(root);
  const ticks = [], disposers = [];
  let hudRows = () => [];
  let focus = new THREE.Vector3(0, 0, 8);

  // ---------------------------------------------------------------- the two cameras
  function applyCamera() {
    const lark = st.cam === 'lark';
    controls.enabled = !lark;
    renderer.domElement.style.imageRendering = lark ? 'pixelated' : '';
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setPixelRatio(lark ? Math.min(1, 216 / Math.min(w, h)) : keep.pr);
    renderer.setSize(w, h, false);
    camera.fov = lark ? 10 : keep.fov; camera.updateProjectionMatrix();
    if (!lark) { controls.target.copy(focus); camera.position.set(focus.x + 10, focus.y + 9, focus.z + 16); controls.update(); }
  }
  function larkCamera() {
    if (st.cam !== 'lark') return;
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1, aspect = w / h, pitch = 50 * Math.PI / 180;
    // Larkfield: 18 m of ground across the short side (portrait: 0.72 of that across the width)
    const H = aspect >= 1 ? 18 * Math.sin(pitch) : 18 * 0.72 / aspect;
    const D = H / (2 * Math.tan(camera.fov * Math.PI / 360));
    camera.position.set(focus.x, focus.y + Math.sin(pitch) * D, focus.z + Math.cos(pitch) * D);
    camera.lookAt(focus);
    if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
  }

  const side = ui.card('Farm animals', 'Larkfield round 3: how the farm animals live and look from the game\'s top-down camera.');
  ui.seg(side, 'Show', [['day', 'Farm day'], ['poses', 'Poses'], ['young', 'Young'], ['birds', 'Valley birds'], ['pets', 'Pet test']], st.mode, v => go({ mode: v }));
  ui.seg(side, 'Camera', [['lark', 'Larkfield camera'], ['free', 'Free camera']], st.cam, v => { st.cam = v; url(); applyCamera(); });
  function url() { const u = new URL(location.href); for (const [k, v] of Object.entries({ mode: st.mode, cam: st.cam, size: st.size, time: st.time, clip: st.clip, season: st.season, bt: st.bt, geese: st.geese ? 1 : 0, young: st.youngBones ? 'bones' : 'model' })) u.searchParams.set(k, v); history.replaceState(null, '', u); }
  function go(o) { const u = new URL(location.href); Object.assign(st, o); url(); location.reload(); }

  // ---------------------------------------------------------------- shared ground
  const grass = groundDisc(90, 'grass', 30); root.add(grass);
  const waterMat = new THREE.MeshStandardMaterial({ color: '#3f6f86', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88 });
  function pond(x, z, r, y) {
    const g = new THREE.Group();
    const w = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), waterMat); w.position.set(x, y, z); w.receiveShadow = true;
    const bank = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.6, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6b5a3c', roughness: 1 })); bank.position.set(x, 0.01, z);
    g.add(w, bank); root.add(g); return g;
  }
  const readScale = kind => (st.size === 'farm' ? (FARM_LOOK[kind] ?? 1) : 1);

  // ================================================================= FARM DAY
  if (st.mode === 'day') {
    const hk = await houseKit();
    const RECT = [-13, 13, 13, 36], GATE = { at: [3, 13], side: 's', width: 2.6 };
    const desc = { seed: 5, houses: [{ kind: 'byre', at: [0, 2], facing: Math.PI, id: 'byre' }], props: [
      { kind: 'chicken-coop', at: [-14, 2], facing: Math.PI }, { kind: 'hen-run', at: [-17.5, 3], facing: Math.PI },
      { kind: 'trough-water', at: [4, 8], facing: 0 }, { kind: 'hay-rack', at: [-9, 8], facing: 0 },
      { kind: 'beehives', at: [17, 18], facing: -Math.PI / 2 },
    ], fences: [] };
    // the pasture fence from the kit's own fence pieces, the same rect the farm sim fences (with the gate gap)
    const [x0, z0, x1, z1] = RECT, g0 = GATE.at[0] - GATE.width / 2, g1 = GATE.at[0] + GATE.width / 2;
    for (const [a, b] of [[[x0, z0], [g0, z0]], [[g1, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]]) desc.fences.push({ a, b, kind: 'wood' });
    const built = hk.build(desc, { groundAt: () => 0 }); root.add(built.group); disposers.push(() => built.dispose?.());
    const byre = built.houses.find(h => h.id === 'byre');
    const bdoor = byre?.door ? [byre.door[0], byre.door[1] + 1.6] : [0, 7];
    pond(15, 4, 4, 0.03);
    const farm = createFarmAnimals({
      seed: 4,
      buildings: [{ id: 'byre', kind: 'barn', at: [0, 2], footprint: [-(byre?.w || 12) / 2, 2 - (byre?.d || 6) / 2, (byre?.w || 12) / 2, 2 + (byre?.d || 6) / 2], door: bdoor }, { id: 'coop', kind: 'coop', at: [-14, 2], r: 1.3, door: [-14, 4.2] }],
      pastures: [{ id: 'p', building: 'byre', rect: RECT, gate: GATE }],
      ponds: [{ x: 15, z: 4, r: 4, y: 0.03 }],
      obstacles: [{ x: -17.5, z: 3, r: 1.6 }, { x: 4, z: 8, r: 0.9 }, { x: -9, z: 8, r: 0.8 }, { x: 17, z: 18, r: 1.4 }],
    });
    const list = [
      ...['c0', 'c1', 'c2', 'c3'].map(id => ({ id, kind: 'cow', home: 'byre', adult: true })), { id: 'calf', kind: 'cow', home: 'byre', adult: false, mother: 'c0' },
      ...['s0', 's1', 's2'].map(id => ({ id, kind: 'sheep', home: 'byre', adult: true })), { id: 'lamb', kind: 'sheep', home: 'byre', adult: false, mother: 's0' },
      ...[0, 1, 2, 3, 4].map(i => ({ id: 'h' + i, kind: 'chicken', home: 'coop', adult: true })), ...[0, 1, 2].map(i => ({ id: 'k' + i, kind: 'chicken', home: 'coop', adult: false, mother: 'h0' })),
      ...[0, 1].map(i => ({ id: 'd' + i, kind: 'duck', home: 'coop', adult: true })), ...[0, 1, 2].map(i => ({ id: 'dl' + i, kind: 'duck', home: 'coop', adult: false, mother: 'd0' })),
    ];
    farm.sync(list);
    const bodies = new Map();
    const HEN_LOOK = [0, 1, 2, 3, 4];
    for (const a of list) {
      let b;
      if (a.kind === 'chicken' || a.kind === 'duck') {
        const kind = a.kind === 'chicken' ? (a.adult ? 'hen' : 'chick') : (a.adult ? 'duck' : 'duckling');
        const one = makeBird(kind, { seed: 3 + bodies.size, look: kind === 'hen' ? HEN_LOOK[bodies.size % 5] : kind === 'duck' ? (bodies.size % 2 ? 1 : 0) : 0, quality: 'high' });
        const g = new THREE.Group(); g.add(one.object); root.add(g);
        b = { g, bird: one, kind, t: Math.random() * 9 };
      } else {
        const m = a.adult ? await loadAnimal(a.kind === 'cow' ? 'fa_cow' : 'fa_sheep') : await loadYoung(a.kind === 'cow' ? 'calf' : 'lamb');
        root.add(m.group);
        b = { g: m.group, m, pose: createPoser(m.group, QUAD_RIG), kind: a.kind };
      }
      b.g.visible = false; bodies.set(a.id, b);
    }
    const dogM = await loadAnimal('fa_dog'); root.add(dogM.group); dogM.group.visible = false;
    const flowers = [];
    const flowerMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.4, 6).translate(0, 0.2, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 60);
    for (let i = 0; i < 60; i++) {
      const x = 20 + (i % 6) * 0.9 + Math.sin(i * 7) * 0.3, z = 14 + Math.floor(i / 6) * 0.9 + Math.cos(i * 5) * 0.3;
      flowerMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)); flowerMesh.setColorAt(i, new THREE.Color(['#e8d24a', '#c87ae0', '#f0f0f0', '#e86a8a'][i % 4]));
      flowers.push({ x, y: 0.42, z });
    }
    root.add(flowerMesh);
    const bees = makeCritter('bee', { count: 14, area: { x: 20, z: 18, r: 7 }, home: { x: 16.6, y: 0.55, z: 18 }, flowers, seed: 3, quality: 'high', scale: st.size === 'farm' ? FARM_LOOK.bee : 1 });
    bees.group.scale.setScalar(1); root.add(bees.group); disposers.push(() => bees.dispose());

    const TIMES = { morning: [7 * 60, 'clear'], noon: [12 * 60, 'clear'], dusk: [19 * 60 + 40, 'clear'], rain: [11 * 60, 'rain'] };
    farm.setDoors('byre', true); farm.setDoors('coop', true);
    const c2 = ui.card('Farm day', 'Doors open. Morning: out they go — the herd through the 2.6 m gate. Dusk or rain: back in by themselves; with the dog on, it waits off the gate lane and walks the herd home.');
    ui.seg(c2, 'Time', [['morning', 'Morning'], ['noon', 'Noon'], ['dusk', 'Dusk'], ['rain', 'Rain']], st.time, v => { st.time = v; url(); });
    ui.seg(c2, 'Dog', [['1', 'On'], ['0', 'Off']], st.dog ? '1' : '0', v => { st.dog = v === '1'; });
    ui.seg(c2, 'Size', [['farm', 'Farm-camera size'], ['true', 'True size']], st.size, v => { st.size = v; url(); });
    ui.seg(c2, 'Speed', [['1', '1×'], ['3', '3×'], ['8', '8×']], String(st.speed), v => { st.speed = +v; });
    const LOOK = { yard: [-8, 0, 7], pasture: [2, 0, 20], pond: [15, 0, 10] }, look0 = LOOK[q.get('look')] ? q.get('look') : 'yard';
    ui.seg(c2, 'Look at', [['yard', 'Yard'], ['pasture', 'Pasture'], ['pond', 'Pond and hives']], look0, v => { focus.set(...LOOK[v]); applyCamera(); });
    focus.set(...LOOK[look0]);
    let simT = 0;
    ticks.push((dt, t) => {
      const [minute, weather] = TIMES[st.time];
      const n = Math.max(1, Math.round(st.speed));
      for (let i = 0; i < n; i++) farm.update(dt, { minute, weather, dog: st.dog });
      simT += dt * n;
      for (const a of farm.animals) {
        const b = bodies.get(a.id); if (!b) continue;
        b.g.visible = !a.inside;
        if (a.inside) continue;
        const s = readScale(b.kind) * (b.bird ? 1 : 1);
        b.g.position.set(a.x, a.y ?? 0, a.z); b.g.rotation.y = a.heading;
        if (b.bird) {
          b.t += dt * (a.moving > 0.12 ? 1.6 : 1);
          b.g.scale.setScalar(s);
          b.bird.pose({ mode: a.pose === 'lie' ? 'sit' : 'perch', t: b.t, at: [0, a.moving > 0.12 && a.pose !== 'swim' ? Math.abs(Math.sin(b.t * 9)) * 0.02 : 0, 0] });
        } else {
          b.g.scale.setScalar(s);
          b.m.gait.pose = a.pose === 'graze' ? 'graze' : 'auto';
          b.m.update(dt * n);
          b.pose.play(a.pose === 'lie' ? 'lie' : null);
          b.pose.update(dt * n);
        }
      }
      const d = farm.dog;
      dogM.group.visible = !!d;
      if (d) { dogM.group.position.set(d.x, 0, d.z); dogM.group.rotation.y = d.heading; dogM.update(dt * n); }
      for (const [k, b] of [['bees', bees]]) b.group.visible = st.time !== 'rain' && st.time !== 'dusk';
    });
    hudRows = () => { const s = farm.stats(); return [['Animals', `${s.animals}: ${s.out} out, ${s.inside} inside, ${s.moving} on the way`], ['Dog', farm.dog ? farm.dog.job : 'off'], ['Time', st.time]]; };
    window.__fk.farm = farm;
  }

  // ================================================================= POSES
  if (st.mode === 'poses') {
    const row = [['fa_cow', 'Cow'], ['fa_sheep', 'Sheep'], ['fa_goat', 'Goat'], ['fa_pig', 'Pig'], ['fa_pony', 'Pony']];
    const items = [];
    let x = -7;
    for (const [id, name] of row) {
      const m = await loadAnimal(id); m.group.position.set(x, 0, 0); root.add(m.group);
      const p = createPoser(m.group, QUAD_RIG, { side: 1 }); items.push({ m, p });
      label(name, null, new THREE.Vector3(x, 2.1, 0)); x += 3.4;
    }
    const hen = makeBird('hen', { seed: 2, look: 0, quality: 'high' }); const hg = new THREE.Group(); hg.add(hen.object); hg.position.set(x, 0, 0); hg.scale.setScalar(readScale('chicken')); root.add(hg);
    label('Hen', null, new THREE.Vector3(x, 1.1, 0));
    const c2 = ui.card('Pose clips', 'Layered over the four-leg gait (js/poses.js). Loops cross-fade; shake, startle and hop-up play once and hand back.');
    const opts = Object.entries(POSE_CLIPS).map(([k, v]) => [k, v.label]);
    ui.seg(c2, 'Clip', opts, st.clip, v => { st.clip = v; url(); for (const it of items) it.p.play(v); });
    for (const it of items) it.p.play(st.clip);
    focus.set(1.5, 0.5, 0);
    let rep = 0;
    ticks.push((dt, t) => {
      for (const it of items) { it.m.update(dt, { speed: 0 }); it.p.update(dt); it.m.group.position.y = it.p.lift; }
      if (!POSE_CLIPS[st.clip].loop) { rep += dt; if (rep > POSE_CLIPS[st.clip].len + 1.2) { rep = 0; for (const it of items) it.p.play(st.clip); } }
      hen.pose({ mode: st.clip === 'lie' || st.clip === 'sleep' ? 'sit' : 'perch', t });
    });
    if (st.cam === 'free') { /* side-on default below */ }
    hudRows = () => [['Clip', POSE_CLIPS[st.clip].label]];
  }

  // ================================================================= YOUNG
  if (st.mode === 'young') {
    const pairs = [['fa_cow', 'calf', 'Cow and calf'], ['fa_sheep', 'lamb', 'Sheep and lamb'], ['fa_pig', 'piglet', 'Pig and piglet'], ['fa_goat', 'kid', 'Goat and kid'], ['fa_pony', 'foal', 'Pony and foal']];
    const walkers = [];
    let x = -9;
    for (const [adult, young, name] of pairs) {
      const a = await loadAnimal(adult), y = await loadYoung(young, { bones: st.youngBones });
      a.group.position.set(x, 0, -0.9); y.group.position.set(x + 0.2, 0, 1.0); root.add(a.group, y.group);
      const how = y.how === 'model' ? `${YOUNG[young].label}: its own model` : `${YOUNG[young].label}: head × ${YOUNG[young].scale.head}, legs × ${YOUNG[young].scale.legs}, body × ${YOUNG[young].scale.body}`;
      walkers.push(a, y); label(name, how, new THREE.Vector3(x, 2.2, 0)); x += 3.6;
    }
    for (const [adult, young, name] of [['hen', 'chick', 'Hen and chicks'], ['duck', 'duckling', 'Duck and ducklings']]) {
      const A = makeBird(adult, { seed: 3, look: adult === 'duck' ? 1 : 0, quality: 'high' }), g = new THREE.Group(); g.add(A.object); g.position.set(x, 0, -0.5); root.add(g);
      const kids = [0, 1, 2].map(i => { const k = makeBird(young, { seed: 7 + i, look: i % 2, quality: 'high' }); const kg = new THREE.Group(); kg.add(k.object); kg.position.set(x - 0.3 + i * 0.3, 0, 0.5); root.add(kg); return { k, kg }; });
      walkers.push({ bird: A, g, kids, adultKind: adult });
      label(name, null, new THREE.Vector3(x, 1.0, 0)); x += 2.2;
    }
    const c2 = ui.card('Young animals', 'Calf, kid and foal have their own models: no horns, floppy ears, a short fuzzy mane, long legs. Lamb and piglet are the adult\'s model scaled by its bones: the body shrinks, the head and the legs grow back. Chicks and ducklings are their own bird kinds.');
    ui.seg(c2, 'Calf, kid, foal', [['model', 'Own models'], ['bones', 'Bone-scaled adults']], st.youngBones ? 'bones' : 'model', v => go({ youngBones: v === 'bones' }));
    ui.seg(c2, 'Move', [['stand', 'Standing'], ['walk', 'Walking']], q.get('walk') === '1' ? 'walk' : 'stand', v => { st.walk = v === 'walk'; });
    st.walk = q.get('walk') === '1';
    ui.seg(c2, 'Size', [['farm', 'Farm-camera size'], ['true', 'True size']], st.size, v => { st.size = v; url(); });
    focus.set(3.5, 0.5, 0);
    ticks.push((dt, t) => {
      for (const w of walkers) {
        if (w.bird) {
          const s = readScale(w.adultKind === 'hen' ? 'chicken' : 'duck'), sk = readScale(w.adultKind === 'hen' ? 'chick' : 'duckling');
          w.g.scale.setScalar(s); w.bird.pose({ mode: 'perch', t });
          for (const { k, kg } of w.kids) { kg.scale.setScalar(sk); k.pose({ mode: 'perch', t: t * 1.3 + kg.position.x * 3 }); }
        } else w.update(dt, st.walk ? { speed: 0.0001, fallback: 1.1 } : { speed: 0 });
      }
    });
    hudRows = () => [];
  }

  // ================================================================= VALLEY BIRDS
  if (st.mode === 'birds') {
    const hk = await houseKit();
    const desc = { seed: 11, houses: [
      { at: [-12, -14], facing: Math.PI, cells: [3, 2], storeys: 2, id: 'farmhouse' },
      { at: [6, -16], facing: Math.PI, cells: [2, 2], storeys: 1, type: 'cottage', id: 'cottage' },
      { kind: 'byre', at: [20, -12], facing: Math.PI, id: 'byre' },
    ], fences: [] };
    const fenceLines = [{ a: [-24, 4], b: [24, 4] }, { a: [-24, 4], b: [-24, 26] }, { a: [24, 4], b: [24, 26] }];
    for (const f of fenceLines) desc.fences.push({ ...f, kind: 'wood' });
    const built = hk.build(desc, { groundAt: () => 0 }); root.add(built.group); disposers.push(() => built.dispose?.());
    const ponds = [{ x: 8, z: 16, r: 6, y: 0.03 }, { x: -30, z: -2, r: 4, y: 0.03 }];
    for (const p of ponds) pond(p.x, p.z, p.r, p.y);
    const treeSpots = [[-30, 16, 'oak', 12], [30, 18, 'oak', 11], [-6, 28, 'birch', 10], [34, -2, 'beech', 13]];
    const trees = [];
    for (const [tx, tz, sp, h] of treeSpots) { try { const t = await makeTree(sp, { seed: tx, height: h, quality: 'medium' }); t.position.set(tx, 0, tz); root.add(t); trees.push({ x: tx, y: h * 0.92, z: tz }); } catch (e) { console.warn('tree', e.message); } }
    const roofs = perchesFromRoofs(built);
    const fences = perchesFromFences(fenceLines, { groundAt: () => 0, height: 1.05 });
    const treePerches = trees.flatMap(t => [0, 1, 2, 3, 4, 5].map(i => ({ x: t.x + Math.cos(i) * 2.2, y: t.y - (i % 3) * 0.8, z: t.z + Math.sin(i) * 2.2 })));
    const plan = planValleyBirds({ area: { x: 0, z: 4, r: 40 }, ponds, roofs, fences, trees: treePerches, season: st.season, time: st.bt, seed: 5, geeseV: st.geese, lookNames: valleyLookNames() });
    const birds = makeValleyBirds(plan, { groundAt: () => 0, quality: 'high', readable: st.size === 'farm' });
    root.add(birds.group); disposers.push(() => birds.dispose());
    if (st.perches) {
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff3a8a' }), roofs.length + fences.length + treePerches.length);
      [...roofs, ...fences, ...treePerches].forEach((p, i) => dots.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
      root.add(dots);
    }
    setDay(st.bt === 'night' ? 'night' : st.bt === 'dusk' ? 'dusk' : 'day');
    const c2 = ui.card('Valley birds', 'Owner ruling 12: the birds\' idle — sit, peck, swim, then fly one arc to a roof, a fence, a tree or a pond and land. No swarm. The geese V stays off until the owner has looked.');
    ui.seg(c2, 'Time', [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], st.bt, v => go({ bt: v }));
    ui.seg(c2, 'Season', [['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']], st.season, v => go({ season: v }));
    ui.seg(c2, 'Geese V (owner to look)', [['0', 'Off'], ['1', 'On']], st.geese ? '1' : '0', v => go({ geese: v === '1' }));
    ui.seg(c2, 'Perches', [['0', 'Hidden'], ['1', 'Shown']], st.perches ? '1' : '0', v => go({ perches: v === '1' }));
    ui.seg(c2, 'Size', [['farm', 'Farm-camera size'], ['true', 'True size']], st.size, v => go({ size: v }));
    const BLOOK = { farm: [-6, 0, -10], pond: [6, 0, 12], fence: [-8, 0, 6] }, bl = BLOOK[q.get('look')] ? q.get('look') : 'pond';
    ui.seg(c2, 'Look at', [['farm', 'Farmhouse'], ['pond', 'Pond'], ['fence', 'Fence']], bl, v => { focus.set(...BLOOK[v]); applyCamera(); });
    focus.set(...BLOOK[bl]);
    hudRows = () => { const s = birds.stats(); return [['Birds', `${s.birds} in ${s.flocks} groups (${s.draws} draws)`], ['Perches', `${roofs.length} roof, ${fences.length} fence, ${treePerches.length} tree`], ['Kinds', plan.flocks.map(f => f.lookName).join(', ')]]; };
    window.__fk.valley = { plan, roofs: roofs.length, fences: fences.length };
  }

  // ================================================================= PET TEST (F5: CC0 finds vs the fal village dog and cat vs the code-built pet kit)
  if (st.mode === 'pets') {
    const rows = [
      ['Free CC0 (Quaternius)', -4, ['shiba_cc0', 'husky_cc0', 'dog_cc0', 'pug_cc0', 'cat_cc0'].map(id => ({ id }))],
      ['fal.ai (paid, have)', 0, ['fa_dog', 'fa_cat'].map(id => ({ id }))],
      ['Code-built pet kit (js/pets.js)', 4, [
        { pet: { species: 'dog', type: 'collie', coat: { pattern: 'tricolour', base: 'black', second: 'white', third: 'tan' } } },
        { pet: { species: 'dog', type: 'retriever', coat: { pattern: 'solid', base: 'gold' } } },
        { pet: { species: 'dog', type: 'terrier', coat: { pattern: 'black-and-tan', base: 'black', third: 'tan' } } },
        { pet: { species: 'dog', type: 'low_herder', coat: { pattern: 'bicolour', base: 'red', second: 'white' } } },
        { pet: { species: 'dog', type: 'sled', coat: { pattern: 'sable', base: 'grey', second: 'white', third: 'black' }, eyes: 'blue' } },
        { pet: { species: 'dog', type: 'long_hound', coat: { pattern: 'solid', base: 'chocolate' } } },
        { pet: { species: 'dog', type: 'mastiff', coat: { pattern: 'brindle', base: 'fawn', third: 'brown' } } },
        { pet: { species: 'cat', type: 'shorthair', coat: { pattern: 'tabby', base: 'ginger', second: 'cream', third: 'red' }, eyes: 'green' } },
        { pet: { species: 'cat', type: 'shorthair', coat: { pattern: 'tuxedo', base: 'black', second: 'white' } } },
        { pet: { species: 'cat', type: 'longhair', coat: { pattern: 'calico', base: 'white', second: 'white', third: 'ginger' } } },
        { pet: { species: 'cat', type: 'point', coat: { pattern: 'points', base: 'cream', third: 'brown' }, eyes: 'blue' } },
      ]],
    ];
    const all = [];
    for (const [name, z, list] of rows) {
      let x = -((list.length - 1) * 1.35) / 2;
      for (const it of list) {
        try {
          const a = it.pet ? loadPet({ ...it.pet, seed: all.length }) : await loadAnimal(it.id);
          a.group.position.set(x, 0, z); a.group.scale.multiplyScalar(readScale(a.pet ? a.pet.species : RIGS.models[it.id].kind)); root.add(a.group); all.push(a);
          const def = it.pet ? null : RIGS.models[it.id];
          label(it.pet ? a.pet.label : def.label.replace(/ \(.*$/, ''), `${a.stats.triangles} triangles`, new THREE.Vector3(x, (a.def.height || 0.5) + 0.35, z));
        } catch (e) { console.warn('pet', it, e.message); }
        x += 1.35;
      }
      label(name, null, new THREE.Vector3(-((list.length + 1) * 1.35) / 2 - 1.2, 0.4, z));
    }
    const c2 = ui.card('Pet test', 'The owner\'s pets (ruling 14): free CC0 dog and cat models, the fal.ai village dog and cat we already have, and the code-built pet kit — same light, same gait.');
    st.walk = q.get('walk') === '1';
    ui.seg(c2, 'Move', [['stand', 'Standing'], ['walk', 'Walking']], st.walk ? 'walk' : 'stand', v => { st.walk = v === 'walk'; });
    ui.seg(c2, 'Size', [['farm', 'Farm-camera size'], ['true', 'True size']], st.size, v => go({ size: v }));
    focus.set(0, 0.3, 0);
    ticks.push(dt => { for (const a of all) a.update(dt, st.walk ? { fallback: 1.2 } : { speed: 0 }); });
    hudRows = () => [['Pets', String(all.length)]];
  }

  frameSun(new THREE.Vector3(focus.x, 0, focus.z), 40);
  applyCamera();
  if (st.cam === 'free') {
    if (st.mode === 'pets') { camera.position.set(0, 7, 13); controls.target.copy(focus); controls.update(); }
    if (st.mode === 'poses' || st.mode === 'young') { const span = st.mode === 'young' ? 27 : 21; camera.position.set(focus.x, 4.5, span * 0.95); controls.target.copy(focus); controls.update(); }
  }
  ctx.setHint(st.cam === 'lark' ? 'Larkfield camera: the game\'s own view and pixel grid. Switch to Free camera to orbit.' : 'Drag to orbit, scroll to zoom.');
  return {
    tick(dt, t) { larkCamera(); for (const f of ticks) f(dt, t); },
    hud: () => hudRows(),
    stats: () => ({ mode: st.mode, ...(window.__fk.farm ? window.__fk.farm.stats() : {}) }),
    dispose() {
      for (const d of disposers) { try { d(); } catch (e) { console.warn(e); } }
      root.removeFromParent();
      controls.enabled = true; renderer.domElement.style.imageRendering = ''; renderer.setPixelRatio(keep.pr); camera.fov = keep.fov; camera.updateProjectionMatrix();
      delete window.__fk.farm; delete window.__fk.valley;
    },
  };
}
