// In a biome: a Biome Kit biome (its own trees, rocks, props and grass — biomekit is imported, not changed) with the
// animals the matrix says live there, placed by planFauna: birds perching in its tree crowns, small animals by its
// water, flowers and rocks, and the large animals we have good models for walking on the four-leg gait.
// The large animals move through the Crowd Kit (shared/crowd.js — owner 2026-11-30: "boars move through each other",
// "bears walking into trees"): each group is a herd (wolves a pack) that grazes, moves on and runs from you together,
// nobody walks through anybody, and every tree trunk, rock and prop in the plan is a solid thing sized as drawn.
import { biomeList, planBiome, buildBiome, tickGrass, planWaterScene, buildWaterScene } from '../../../biomekit/js/kit.js';
import { waterGrid, keepOff, standsOn } from '../shore.js';
import { createWind, WIND_PRESETS } from '../../../treekit/js/kit.js';
import { planFauna, faunaFor, faunaKind, STATUS_LABEL, FAUNA } from '../plan.js';
import { makeFlock, makeCritter } from '../draw.js';
import { loadAnimal, RIGS } from '../models.js';
import { BIRDS } from '../birds.js';
import { createCrowd } from '../../../shared/crowd.js';

// which rigged model draws a large animal here (only good ones: fal models; the Quaternius stag for deer until a fal one is bought)
// the model each large animal uses today (fauna.json set: fal.ai by default, CC0 as the fallback; plain, not saddled)
const modelOf = kind => { const s = FAUNA.kinds[kind]?.set; if (!s) return null; const m = s.fal.find(x => x.role !== 'monster' && x.dress !== 'saddled' && !x.tint) || s.fal.find(x => x.tint) || s.cc0[0] || s.fal[0] || s.procedural.find(x => x.model); return m?.model || null; };
const MODEL_FOR = new Proxy({}, { get: (_, k) => modelOf(k) });
const TINT = { shadow_hound: '#2a2238' };
const PACK = new Set(['wolf', 'shadow_hound']);
// F2 (2026-12-16): the water each biome's animals need — the Biome Kit's own water scene cut into the place (seals haul out
// on a sea shore, otters on a river or pond bank). The plan's middle moves toward it so the shore is inside the place.
export const WATER_FOR = Object.freeze({ beach: 'sea', tide_shore: 'sea', sea_cliffs: 'sea', mangrove_coast: 'sea', glacier: 'lake', riparian: 'river', temperate_rainforest: 'river', tropical_rainforest: 'river', swamp_wetland: 'pond', fen: 'pond', haunted_marsh: 'pond' });
const RUN = { seal: 1.6, otter: 3, wolf: 5.5, shadow_hound: 5.5, mountain_lion: 5, bear: 4.2, boar: 4.4, camel: 4, deer: 6 };   // top speed (m/s); they walk at ~a third

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, q, setDay } = ctx;
  const biomes = biomeList();
  const st = { biome: biomes.some(b => b.id === q.get('biome')) ? q.get('biome') : 'temperate_deciduous', time: ['day', 'dusk', 'night'].includes(q.get('time')) ? q.get('time') : 'day', seed: 1, quality: 'medium' };
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
  const ground0 = (x, z) => 1.1 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.04 - 0.4) + 0.4 * Math.sin(x * 0.11 + z * 0.08);
  let gnd = ground0, P = null, water = null, WG = null, mid = [0, 0];
  const groundAt = (x, z) => gnd(x, z);   // the land, with the water scene cut into it when there is one
  let land = null, groups = [], beasts = [], plan = null, fauna = null, clock = 0, token = 0, crowd = null;
  const threat = { x: 0, z: 0, range: 0 };
  const c1 = ui.card('In a biome', 'A Biome Kit biome with the animals the matrix puts there, placed from what the biome holds: birds in its tree crowns, frogs and herons by its water, butterflies on its flowers, lizards on its rocks. Large animals we have good models for walk on the new four-leg gait.');
  ui.seg(c1, 'Time', [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], st.time, v => { st.time = v; build(); });
  const bar = document.createElement('div'); bar.className = 'fk-row';
  const again = document.createElement('button'); again.type = 'button'; again.className = 'fk-btn'; again.textContent = 'Place again';
  again.onclick = () => { st.seed++; build(); }; bar.appendChild(again); c1.appendChild(bar);
  const here = ui.card('Living here');
  const c3 = ui.card('Every biome');
  ui.list(c3, biomes.map(b => ({ id: b.id, label: b.label, note: `${Object.keys(FAUNA.biomes[b.id] || {}).length} animals`, fant: b.kind === 'fantasy' })), st.biome, id => { st.biome = id; build(); });

  function clear() {
    for (const g of groups) g.dispose(); groups = [];
    for (const b of beasts) b.group.removeFromParent(); beasts = []; crowd = null;
    if (land) { land.userData.dispose?.(); land.removeFromParent(); land = null; }
    if (water) { water.dispose(); water = null; }
  }
  async function build() {
    const my = ++token;
    clear();
    setDay(st.time);
    // the water this biome's animals live by (F2): a sea shore, a river or a pond, cut into the land; the planting keeps off it
    const wid = WATER_FOR[st.biome] || null;
    P = wid ? planWaterScene(wid, { biome: st.biome, groundAt: ground0, seed: 4 }) : null;
    gnd = P ? P.groundAt : ground0;
    mid = P ? [0, 20] : [0, 0];
    plan = planBiome(st.biome, { size: 110, seed: 4, groundAt, density: 0.8, center: mid, avoid: P?.avoid || null });
    const group = await buildBiome(plan, { quality: st.quality, wind, groundAt, avoid: P?.avoid || null, groundSize: P ? 240 : null });
    if (my !== token) { group.userData.dispose?.(); return; }
    land = group; scene.add(group);
    if (P) {
      const w = await buildWaterScene(P, { quality: st.quality, wind, seed: 4 });
      if (my !== token) { w.dispose(); return; }
      water = w; scene.add(w.group);
    }
    WG = P ? waterGrid({ bounds: [mid[0] - 70, mid[1] - 70, mid[0] + 70, mid[1] + 70], step: 1, depthAt: waterDepth(P), surfaceAt: (x, z) => waterSurface(P, x, z) }) : null;
    fauna = planFauna(plan, { seed: st.seed, time: st.time, groundAt, density: 1.6, waterGrid: WG });
    // for the review: if the dice placed none of the large animals we have models for, place one group of the most common
    if (!fauna.spawns.some(s => MODEL_FOR[s.kind])) {
      const f = faunaFor(st.biome, { time: st.time }).find(x => MODEL_FOR[x.id]);
      const k = f && FAUNA.kinds[f.id], spot = f && WG ? WG.shoreSpots.concat(plan.trees.map(t => ({ x: t.x + 9, z: t.z + 6 }))).find(p => standsOn(k.habitat, WG.at(p.x, p.z))) : null;
      if (f && WG && spot) { const x = spot.x, z = spot.z; fauna.spawns.push({ kind: f.id, label: f.label, drawn: 'model', count: Math.min(3, f.group[1]), x, y: groundAt(x, z), z, radius: 8, seed: 7 }); }
      else if (f) { const t = plan.trees[0], x = t ? t.x + 9 : 10, z = t ? t.z + 6 : 10; fauna.spawns.push({ kind: f.id, label: f.label, drawn: 'model', count: Math.min(3, f.group[1]), x, y: groundAt(x, z), z, radius: 8, seed: 7 }); }
    }
    // F2: with water here, every water-side animal we have a model for shows by it (one group, if the dice placed none)
    if (WG) for (const f of faunaFor(st.biome, { time: st.time })) {
      const k = FAUNA.kinds[f.id];
      if (!MODEL_FOR[f.id] || fauna.spawns.some(x => x.kind === f.id) || !k.habitat.some(h => h === 'shore' || h === 'water' || h === 'water_edge') || k.habitat.some(h => h === 'trees' || h === 'open' || h === 'ground')) continue;
      const spots = WG.shoreSpots.filter(p => standsOn(k.habitat, WG.at(p.x, p.z)) && Math.hypot(p.x - mid[0], p.z - mid[1]) < 48);
      const p = spots[(st.seed * 7) % Math.max(1, spots.length)];
      if (p) fauna.spawns.push({ kind: f.id, label: f.label, drawn: 'model', count: Math.min(3, f.group[1]), x: p.x, y: groundAt(p.x, p.z), z: p.z, radius: 6, seed: 11, habitat: 'shore' });
    }
    // one crowd for the large animals: the plan's colliders (tree trunks as drawn, rocks, props) are solid
    // with water: each animal keeps to its own ground (Crowd Kit blocked, per agent: a seal to the shore, a deer off the water)
    crowd = createCrowd({ seed: st.seed, obstacles: plan.colliders, bounds: { x: mid[0], z: mid[1], r: 53 }, threats: [threat], blocked: WG ? (x, z, a) => !!(a?.data?.keep && a.data.keep(x, z)) : null });
    for (const s of fauna.spawns) {
      if (s.drawn === 'bird') {
        const r = BIRDS[s.kind] ? s.radius : 20;
        const f = makeFlock({ kind: s.kind, count: s.count, area: { x: s.x, z: s.z, r: Math.max(8, r) }, perches: s.perches || [], groundAt, seed: s.seed % 1000, quality: st.quality, looks: s.kind === 'songbird' ? 1 : 2, water: s.water ? { y: s.y + 0.02 } : null });
        scene.add(f.group); groups.push(f);
      } else if (s.drawn === 'critter') {
        const g = makeCritter(s.kind, { count: s.count, area: { x: s.x, z: s.z, r: Math.max(2, s.radius) }, groundAt, seed: s.seed % 1000, quality: st.quality, looks: 2, water: { y: s.y + 0.02 } });
        scene.add(g.group); groups.push(g);
      } else if (MODEL_FOR[s.kind] && beasts.length < 12) {
        const members = [], keep = WG ? keepOff(FAUNA.kinds[s.kind]?.habitat || ['ground'], WG) : null;
        for (let i = 0; i < Math.min(s.count, 5); i++) {
          const a = await loadAnimal(MODEL_FOR[s.kind], { groundAt });
          if (my !== token) return;
          if (TINT[s.kind]) a.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.set(TINT[s.kind]); } });
          // its body: a circle as wide as the animal, reaching most of the way to nose and tail
          const box = new THREE.Box3().setFromObject(a.group), len = box.max.z - box.min.z, wid = box.max.x - box.min.x;
          const r = Math.max(0.25, Math.max(wid * 0.5, len * 0.36));
          // a free spot near the group's place (never inside a trunk or a rock)
          let x = s.x, z = s.z;
          for (let k = 0; k < 40; k++) { const ang = k * 2.39996 + i, d = 1.5 + Math.sqrt(k + i) * r * 1.6; x = s.x + Math.cos(ang) * d; z = s.z + Math.sin(ang) * d; if (crowd.isFree(x, z, r * 1.1) && (!keep || !keep(x, z)) && !crowd.agents.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.2)) break; }
          if (keep && keep(x, z)) continue;   // no ground of its own near the group's spot: leave this one out
          a.group.position.set(x, groundAt(x, z), z);
          a.kind = s.kind;
          a.agent = crowd.add({ x, z, r, speed: RUN[s.kind] || 4.5, accel: 6, mass: r * r * 4, kind: s.kind, data: keep ? { keep } : null });
          scene.add(a.group); beasts.push(a); members.push(a.agent);
        }
        if (members.length) (PACK.has(s.kind) ? crowd.pack : crowd.herd)(members, { home: [s.x, s.z], radius: Math.max(9, s.radius * 2), spread: Math.max(2.2, members[0].r * 3.2), pace: PACK.has(s.kind) ? 0.42 : 0.3, scare: 9 });
      }
    }
    focus(beasts[0] ? beasts[0].kind : (fauna.spawns.find(x => ['duck', 'goose', 'hen', 'heron'].includes(x.kind)) || fauna.spawns.find(x => x.drawn === 'critter' && !/fly|moth|midge|ray|beetle/.test(x.kind)) || fauna.spawns[0])?.kind);
    frameSun(new THREE.Vector3(mid[0], 0, mid[1]), 60);
    // the list of who lives here
    here.querySelector('.fk-list')?.remove();
    const list = faunaFor(st.biome, { time: st.time });
    const placed = new Set(fauna.spawns.map(s => s.kind));
    ui.list(here, list.map(f => ({ id: f.id, label: f.label, note: `${f.levelLabel.toLowerCase()} · ${f.drawn === 'model' ? (MODEL_FOR[f.id] ? 'model' : STATUS_LABEL[f.status].toLowerCase()) : placed.has(f.id) ? 'here now' : 'not placed this time'}`, fant: f.fantasy })), null, id => focus(id));
    ui.facts(here, [['Animal groups', ui.n0(fauna.counts.groups)], ['Animals', ui.n0(fauna.counts.animals + beasts.length)], ['Not drawn yet', ui.n0(list.filter(f => f.drawn === 'model' && !MODEL_FOR[f.id]).length) + ' kinds (need a model)']]);
  }

  // look at one kind: the camera goes to its group (pick a row in the list)
  function focus(kind) {
    const b = beasts.find(x => x.kind === kind), s = fauna?.spawns.find(x => x.kind === kind);
    const p = b ? [b.group.position.x, b.group.position.y, b.group.position.z] : s ? [s.x, s.y + (s.drawn === 'bird' ? 2 : 0), s.z] : [0, groundAt(0, 0), 0];
    const far = b ? 10 : s?.drawn === 'bird' ? 16 : 7;
    // pick the side with the clearest view: away from tree trunks along the line of sight
    let best = null;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, cx = p[0] + Math.cos(a) * far, cz = p[2] + Math.sin(a) * far;
      let clear = Infinity;
      for (const t of plan.colliders) for (const f of [0.25, 0.5, 0.75, 1]) clear = Math.min(clear, Math.hypot(t.x - (p[0] + (cx - p[0]) * f), t.z - (p[2] + (cz - p[2]) * f)) - (0.8 + t.r));   // the drawn trunks / rocks
      // F2: an animal of the water's edge is seen from the land side, the water behind it (a seal on its beach, the sea beyond)
      const wet = WG && b && /shore|water/.test((FAUNA.kinds[kind]?.habitat || []).join()) ? Math.min(WG.at(cx, cz).dist, 12) * 0.6 : 0;
      if (WG && WG.at(cx, cz).depth > 0.02) clear -= 6;
      clear += wet;
      if (!best || clear > best.clear) best = { clear, cx, cz };
    }
    camera.position.set(best.cx, p[1] + far * 0.62, best.cz); controls.target.set(p[0], p[1] + (b ? 0.8 : 0.2), p[2]); controls.update();
  }

  // the crowd moved it: put the model where its body is, facing where it walks, the gait at its real speed
  function place(a, dt) {
    const g = a.group, ag = a.agent;
    g.position.set(ag.rx, groundAt(ag.rx, ag.rz), ag.rz);
    g.rotation.y = ag.heading;
    a.update(dt, { speed: Math.hypot(ag.vx, ag.vz) });
  }
  // you are a threat when the camera comes down near them (they run together, then settle)
  function threatFrom(cam) {
    const gy = groundAt(cam.x, cam.z);
    threat.x = cam.x; threat.z = cam.z; threat.range = cam.y - gy < 4 ? 9 : 0;   // only when you come down among them
  }

  await build();
  return {
    tick(dt) { clock += dt; wind.update(dt); water?.update(clock, { wind: 0.3 }); tickGrass(wind, clock); land?.userData?.grass?.update(camera.position); if (crowd) { threatFrom(camera.position); crowd.update(dt); for (const b of beasts) place(b, dt); } },
    hud: () => [['Biome', biomes.find(b => b.id === st.biome)?.label || ''], ['Animals', ui.n0((fauna?.counts.animals || 0) + beasts.length)]],
    stats: () => ({ water: P ? P.id : null, biome: st.biome, time: st.time, spawns: fauna?.spawns.length, animals: fauna?.counts.animals, beasts: beasts.length, groups: groups.length, crowd: crowd ? { ...crowd.stats(), minGap: crowd.agents.length > 1 ? crowd.minGap() : null, inTrunk: crowd.agents.filter(a => crowd.obstacles?.hit(a.x, a.z, a.r * 0.8)).length, herds: crowd.groups.map(g => g.state), kinds: [...new Set(beasts.map(b => b.kind))], at: beasts.length ? [beasts[0].agent.x, groundAt(beasts[0].agent.x, beasts[0].agent.z), beasts[0].agent.z] : null } : null }),
    /** For tests and screenshots: where the large animals stand ({ kind, x, z, r }), and scaring them from a point. */
    beasts: () => beasts.map(b => ({ kind: b.kind, x: b.agent.x, z: b.agent.z, r: b.agent.r, ...(WG ? WG.at(b.agent.x, b.agent.z) : {}) })),
    /** F2 checks: every placed group and beast against its habitat ({ kind, habitat, depth, dist, ok }). */
    habitats: () => !WG ? [] : [...fauna.spawns.filter(s => s.habitat).map(s => ({ kind: s.kind, habitat: s.habitat, ...WG.at(s.x, s.z) })), ...beasts.map(b => ({ kind: b.kind, beast: true, ...WG.at(b.agent.x, b.agent.z), ok: standsOn(FAUNA.kinds[b.kind]?.habitat || ['ground'], WG.at(b.agent.x, b.agent.z)) }))],
    scare: (x, z) => { for (const g of crowd?.groups || []) g.flee(x, z, 20); },
    dispose() { token++; clear(); },
  };
}

// how deep the scene's water is at (x, z) (≤ 0 = dry) and where its surface is
function waterSurface(P, x, z) {
  if (P.kind === 'river') return P.river.near(x, z).surf;
  return P.level;
}
function waterDepth(P) {
  if (P.kind === 'river') return (x, z) => { const n = P.river.near(x, z); return n.d < n.half + 0.5 ? n.surf - P.groundAt(x, z) : 0; };
  return (x, z) => P.level - P.groundAt(x, z);
}
