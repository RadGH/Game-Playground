// Tree Kit page — the Felling view (V2, 2026-12-10): chop and fell any species at any size, see the notch rule, the
// fall, the leaves, the stump and what lies there; drive Vehicle Kit's jeep into it at a chosen speed and weight.
// Uses only the kit's own felling parts (js/edits.js, js/fell.js, js/fall-fx.js) — the same ones a game uses.
//
//   const fv = createFellView({ THREE, scene, camera, controls, wind, person, frameSun, ui })
//   await fv.build(opts)  (re)plant: opts = { id, size, lie } → { group, dispose }
//   fv.chop() · fv.fellNow() · fv.drive({ kmh, mass }) · fv.update(dt) · fv.info() (facts for the panel)
import { SPECIES } from './species.js';
import { buildStoryTree } from './build.js';
import { tuftAtlas } from './tufts.js';
import { treeMaterials } from './materials.js';
import { createTreeEdits, treeId } from './edits.js';
import { createFelling, treeHp, breakEnergy, trunkDiameter, woodHardness, leafColours, isShrubby } from './fell.js';
import { createFallFx } from './fall-fx.js';
import { footprints } from '../../shared/tool-stage.js';

/** A tree's height at each size, the way Realm Kit plants them (grown 1.6× the species' own size, 5–32 m). */
export const FELL_SIZES = { sapling: 0.3, young: 0.6, grown: 1, ancient: 1.35 };
const FROM = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
export const heightOf = (id, size) => Math.max(1, Math.min(32, (SPECIES[id]?.size?.height || 10) * 1.6)) * (FELL_SIZES[size] ?? 1) * (isShrubby(id) ? 0.6 : 1);

export function createFellView({ THREE, scene, camera, controls, wind, person, frameSun }) {
  const ground = () => 0;
  const fx = createFallFx({ THREE, scene, groundAt: ground, quality: 'high', shadows: true });
  let vkMod = null, edits = createTreeEdits(), cur = null, felling = null, group = null, jeep = null, jeepModel = null, car = null, lastImpact = null, lastChop = null;
  const VK = import('../../vehiclekit/js/kit.js').catch(e => { console.warn('treekit: vehicle kit', e.message); return null; });

  function meshes(t, mats, k, cutOnly = false) {
    const g = new THREE.Group();
    for (const [geo, mat, depth, leafy] of [[t.bark, mats.barkFor(t.barkPicture), mats.barkDepth, false], [t.foliage, mats.foliageFor(t), mats.foliageDepthFor(t), true], [t.tufts, mats.tuft.color, mats.tuft.depth, true]]) {
      if (!geo || (cutOnly && leafy)) continue;
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; if (depth) m.customDepthMaterial = depth;
      m.scale.setScalar(k); m.userData.leafy = leafy; g.add(m);
    }
    return g;
  }

  async function build({ id, size, lie }) {
    dispose();
    const mats = await treeMaterials({ cheap: false, wind });
    const h = heightOf(id, size), state = size === 'sapling' ? 'sapling' : size === 'ancient' ? 'ancient' : 'mature';
    const t = buildStoryTree(id, { seed: 7, lod: 1, tufts: tuftAtlas(), state });
    const k = h / t.height;
    group = new THREE.Group(); group.name = 'felling';
    const tree = meshes(t, mats, k);
    group.add(tree);
    const x = 0, z = 0, tid = treeId(x, z, id);
    cur = { id: tid, species: id, x, y: 0, z, h, state: size === 'sapling' ? 'sapling' : 'mature', t, k, tree, mats, size, lie, standing: true };
    edits = createTreeEdits();
    felling = createFelling({
      edits, lie: { chop: lie, vehicle: lie }, find: q => (q === tid && cur.standing ? cur : null),
      onHit({ from, creak }) {
        const dx = from[0] - x, dz = from[1] - z, l = Math.hypot(dx, dz) || 1, tr = trunkDiameter(id, h, cur.state) / 2;
        fx.chips({ at: [x + dx / l * tr, 0.9, z + dz / l * tr], toward: [dx, dz], n: creak ? 14 : 9 });
        const ax = new THREE.Vector3(-dz / l, 0, dx / l);
        fx.shake(a => { tree.quaternion.setFromAxisAngle(ax, -(a + (creak ? 0.01 : 0))); }, { amp: Math.min(0.05, 0.6 / Math.max(4, h)), time: creak ? 0.8 : 0.45 });
      },
      onFell({ rec, fallDir, push }) {
        cur.standing = false; tree.visible = false;
        const parts = [[t.bark, mats.barkFor(t.barkPicture), false], [t.foliage, mats.foliageFor(t), true], [t.tufts, mats.tuft.color, true]];
        const cut = t.cut ? (rec.state === 'stump_broken' ? t.cut.broken : t.cut.cut) : null;
        // the stump (the same tree's own units: it matches the trunk) appears at once
        // (a sapling's trunk is drawn thinner than its grown plan: the stump is scaled to the trunk it stood on)
        if (rec.state !== 'gone') { const st = buildStoryTree(id, { seed: 7, lod: 1, state: rec.state }); const s = meshes(st, mats, k * Math.min(1, t.trunkRadius / st.trunkRadius), true); s.name = 'stump'; group.add(s); }
        const lyingT = rec.lie !== 'none' ? buildStoryTree(id, { seed: 7, lod: 1, state: rec.lie }) : null;
        fx.fall({ id: rec.id, parts, scale: k, x, y: 0, z, turn: 0, cut, h, fallDir, push, lie: rec.lie, leaves: leafColours(id), instanced: false,
          depth: [mats.barkDepth, mats.foliageDepthFor(t), mats.tuft.depth].filter((d, i) => parts[i][0]),
          onSettle: () => {
            if (!lyingT) return;
            const L = meshes(lyingT, mats, k, true); L.name = 'lying';
            L.rotation.y = fallDir - lyingT.lie;
            const off = t.trunkRadius * k * 1.15 + 0.2;          // beside the stump, not through it L.position.set(x + Math.sin(fallDir) * off, -0.05, z + Math.cos(fallDir) * off);
            group.add(L);
          } });
      },
    });
    // clear of the trunk and its roots (an ancient or buttressed tree reaches well past 1.4 m)
    const foot = Math.max(1.2, footprints(THREE, tree, [[0, 0]], { maxY: 2 })[0] + 0.6);
    const p = person(foot * 0.76, foot * 0.65, Math.PI + 0.9);
    if (p) { p.name = 'person'; group.add(p); }
    cur.person = p;
    scene.add(group);
    // the jeep parked on the approach lane (it drives along +z into the tree)
    const vk = await VK;
    vkMod = vk;
    if (vk) {
      jeepModel ||= vk.buildModel('jeep', { paint: 'sage' });
      jeep = jeepModel; jeep.position.set(0, 0, -34); jeep.rotation.y = 0; jeep.visible = true; group.add(jeep);
      jeep.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    }
    car = null; lastImpact = null; lastChop = null;
    const reach = Math.max(4, h);
    camera.position.set(reach * 1.35 + 6, Math.max(2.5, h * 0.45), reach * 0.55 + 10); controls.target.set(0, h * 0.38, -2); controls.update();
    frameSun(Math.max(30, h * 1.2 + 20));
    return { group, dispose };
  }
  function dispose() {
    fx.finishAll();
    if (jeep) jeep.removeFromParent();
    if (group) { group.removeFromParent(); group = null; }
    cur = null; car = null;
  }
  /** One swing from the side picked in the panel (where the person stands). */
  function chop(from = 'front') {
    if (!cur?.standing) return null;
    const f = FROM[from] || FROM.front, r = 1.4 + trunkDiameter(cur.species, cur.h, cur.state) / 2;
    if (cur.person) { cur.person.position.set(f[0] * r, 0, f[1] * r); cur.person.rotation.y = Math.atan2(-f[0], -f[1]); }
    lastChop = felling.chop(cur.id, { power: 1, from: [f[0] * r, f[1] * r] });
    return lastChop;
  }
  /** Chop until it falls: the notch from `from`, the back cut from the far side (it falls toward `from`). */
  function fellNow(from = 'front') {
    if (!cur?.standing) return null;
    const far = { front: 'back', back: 'front', left: 'right', right: 'left' }[from];
    let r = null, n = 0;
    while (cur.standing && n++ < 200) {
      const d = felling.damage(cur.id);
      r = chop(!d || d.hp > d.max / 2 ? from : far);
    }
    return r;
  }
  /** The jeep from 34 m back at kmh into the trunk (mass kg). */
  function drive({ kmh = 40, mass = 1250 } = {}) {
    if (!jeep || !cur) return;
    jeep.position.set(0, 0, -34); jeep.visible = true;
    car = { v: kmh / 3.6, v0: kmh / 3.6, mass, hit: false, stopT: 0, bounce: 0 };
    if (cur.person) { cur.person.position.set(3.2, 0, 1.5); cur.person.rotation.y = -Math.PI / 2; }   // out of the lane
    lastImpact = null;
  }
  function stepCar(dt) {
    if (!car || !jeep) return;
    const front = jeep.position.z + (jeep.userData.dims?.length || 3.9) / 2;
    const trunkR = cur ? trunkDiameter(cur.species, cur.h, cur.state) / 2 : 0;
    if (!car.hit && cur?.standing && front + car.v * dt >= -trunkR) {
      car.hit = true;
      const r = felling.impact(cur.id, { mass: car.mass, speed: car.v, dir: [0, 1] });
      lastImpact = { ...r, speed: car.v };
      if (r.broken) car.v = Math.sqrt(2 * r.energyLeft / car.mass);
      else { car.v = -Math.min(1.5, car.v * 0.12); car.bounce = 0.5; jeep.position.z = -trunkR - (jeep.userData.dims?.length || 3.9) / 2; }
    }
    if (car.bounce > 0) { car.bounce -= dt; if (car.bounce <= 0) car.v = 0; }
    else if (car.hit) car.v = Math.max(0, car.v - 3.5 * dt);          // braking after the hit
    jeep.position.z += car.v * dt;
    vkMod?.animateModel(jeep, { roll: car ? car.v * dt : 0 });
    if (car.hit && Math.abs(car.v) < 0.01 && car.bounce <= 0) car = null;
  }
  function update(dt) { fx.update(dt); stepCar(dt); }
  function info() {
    if (!cur) return null;
    const d = felling.damage(cur.id);
    return {
      label: SPECIES[cur.species]?.label || cur.species, h: cur.h, diameter: trunkDiameter(cur.species, cur.h, cur.state), hardness: woodHardness(cur.species),
      hp: cur.standing ? (d ? d.hp : treeHp(cur.species, cur.h, cur.state)) : 0, max: treeHp(cur.species, cur.h, cur.state), hits: d?.hits || 0,
      needed: breakEnergy(cur.species, cur.h, cur.state), standing: cur.standing, chop: lastChop, impact: lastImpact, record: edits.get(cur.id),
      falling: fx.falling.size, leaves: fx.stats.leaves, fxMs: fx.stats.frameMs, startMs: fx.stats.startMs,
    };
  }
  return { build, dispose, chop, fellNow, drive, update, info, fx, get edits() { return edits; }, get jeep() { return jeep; }, warm: (r, c) => fx.warm(r, c) };
}
