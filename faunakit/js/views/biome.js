// In a biome: a Biome Kit biome (its own trees, rocks, props and grass — biomekit is imported, not changed) with the
// animals the matrix says live there, placed by planFauna: birds perching in its tree crowns, small animals by its
// water, flowers and rocks, and the large animals we have good models for walking on the four-leg gait.
import { biomeList, planBiome, buildBiome, tickGrass } from '../../../biomekit/js/kit.js';
import { createWind, WIND_PRESETS } from '../../../treekit/js/kit.js';
import { planFauna, faunaFor, faunaKind, STATUS_LABEL, FAUNA } from '../plan.js';
import { makeFlock, makeCritter } from '../draw.js';
import { loadAnimal, RIGS } from '../models.js';
import { BIRDS } from '../birds.js';

// which rigged model draws a large animal here (only good ones: fal models; the Quaternius stag for deer until a fal one is bought)
const MODEL_FOR = { wolf: 'wolf_fal', bear: 'bear_fal', boar: 'boar_fal', mountain_lion: 'lion_fal', camel: 'camel_fal', shadow_hound: 'wolf_fal' };
const TINT = { shadow_hound: '#2a2238' };

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, q, setDay } = ctx;
  const biomes = biomeList();
  const st = { biome: biomes.some(b => b.id === q.get('biome')) ? q.get('biome') : 'temperate_deciduous', time: ['day', 'dusk', 'night'].includes(q.get('time')) ? q.get('time') : 'day', seed: 1, quality: 'medium' };
  const wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
  const groundAt = (x, z) => 1.1 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.04 - 0.4) + 0.4 * Math.sin(x * 0.11 + z * 0.08);
  let land = null, groups = [], beasts = [], plan = null, fauna = null, clock = 0, token = 0;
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
    for (const b of beasts) b.group.removeFromParent(); beasts = [];
    if (land) { land.userData.dispose?.(); land.removeFromParent(); land = null; }
  }
  async function build() {
    const my = ++token;
    clear();
    setDay(st.time);
    plan = planBiome(st.biome, { size: 110, seed: 4, groundAt, density: 0.8 });
    const group = await buildBiome(plan, { quality: st.quality, wind, groundAt });
    if (my !== token) { group.userData.dispose?.(); return; }
    land = group; scene.add(group);
    fauna = planFauna(plan, { seed: st.seed, time: st.time, groundAt, density: 1.6 });
    // for the review: if the dice placed none of the large animals we have models for, place one group of the most common
    if (!fauna.spawns.some(s => MODEL_FOR[s.kind])) {
      const f = faunaFor(st.biome, { time: st.time }).find(x => MODEL_FOR[x.id]);
      if (f) { const t = plan.trees[0], x = t ? t.x + 9 : 10, z = t ? t.z + 6 : 10; fauna.spawns.push({ kind: f.id, label: f.label, drawn: 'model', count: Math.min(3, f.group[1]), x, y: groundAt(x, z), z, radius: 8, seed: 7 }); }
    }
    const pondY = groundAt(0, 0);
    for (const s of fauna.spawns) {
      if (s.drawn === 'bird') {
        const r = BIRDS[s.kind] ? s.radius : 20;
        const f = makeFlock({ kind: s.kind, count: s.count, area: { x: s.x, z: s.z, r: Math.max(8, r) }, perches: s.perches || [], groundAt, seed: s.seed % 1000, quality: st.quality, looks: s.kind === 'songbird' ? 1 : 2, water: s.water ? { y: s.y + 0.02 } : null });
        scene.add(f.group); groups.push(f);
      } else if (s.drawn === 'critter') {
        const g = makeCritter(s.kind, { count: s.count, area: { x: s.x, z: s.z, r: Math.max(2, s.radius) }, groundAt, seed: s.seed % 1000, quality: st.quality, looks: 2, water: { y: s.y + 0.02 } });
        scene.add(g.group); groups.push(g);
      } else if (MODEL_FOR[s.kind] && beasts.length < 8) {
        for (let i = 0; i < Math.min(s.count, 3); i++) {
          const a = await loadAnimal(MODEL_FOR[s.kind], { groundAt });
          if (my !== token) return;
          if (TINT[s.kind]) a.group.traverse(o => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.set(TINT[s.kind]); } });
          const x = s.x + i * 2.5, z = s.z + i * 1.5;
          a.group.position.set(x, groundAt(x, z), z);
          a.kind = s.kind;
          a.wander = { home: [s.x, s.z], r: Math.max(6, s.radius * 2), target: null, speed: 0, t: i * 1.3 };
          scene.add(a.group); beasts.push(a);
        }
      }
    }
    focus(beasts[0] ? beasts[0].kind : (fauna.spawns.find(x => ['duck', 'goose', 'hen', 'heron'].includes(x.kind)) || fauna.spawns.find(x => x.drawn === 'critter' && !/fly|moth|midge|ray|beetle/.test(x.kind)) || fauna.spawns[0])?.kind);
    frameSun(new THREE.Vector3(0, 0, 0), 60);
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
      for (const t of plan.trees) for (const f of [0.25, 0.5, 0.75, 1]) clear = Math.min(clear, Math.hypot(t.x - (p[0] + (cx - p[0]) * f), t.z - (p[2] + (cz - p[2]) * f)) - (1 + t.h * 0.08));
      if (!best || clear > best.clear) best = { clear, cx, cz };
    }
    camera.position.set(best.cx, p[1] + far * 0.62, best.cz); controls.target.set(p[0], p[1] + (b ? 0.8 : 0.2), p[2]); controls.update();
  }

  function wander(a, dt) {
    const w = a.wander; w.t -= dt;
    if (!w.target || w.t < 0) {
      const r = Math.random();
      w.speed = r < 0.35 ? 0 : r < 0.85 ? 1.3 : 3.6; w.t = 3 + Math.random() * 6;
      const ang = Math.random() * 6.28, d = Math.random() * w.r;
      w.target = [w.home[0] + Math.cos(ang) * d, w.home[1] + Math.sin(ang) * d];
    }
    const g = a.group, dx = w.target[0] - g.position.x, dz = w.target[1] - g.position.z, dist = Math.hypot(dx, dz);
    let sp = dist < 0.8 ? 0 : w.speed;
    if (sp > 0) {
      const yaw = Math.atan2(dx, dz); let d = yaw - g.rotation.y; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      g.rotation.y += d * Math.min(1, dt * 2); if (Math.abs(d) > 1) sp *= 0.4;
      g.position.x += Math.sin(g.rotation.y) * sp * dt; g.position.z += Math.cos(g.rotation.y) * sp * dt;
    }
    g.position.y = groundAt(g.position.x, g.position.z);
    a.update(dt, { speed: sp });
  }

  await build();
  return {
    tick(dt) { clock += dt; wind.update(dt); tickGrass(wind, clock); land?.userData?.grass?.update(camera.position); for (const b of beasts) wander(b, dt); },
    hud: () => [['Biome', biomes.find(b => b.id === st.biome)?.label || ''], ['Animals', ui.n0((fauna?.counts.animals || 0) + beasts.length)]],
    stats: () => ({ biome: st.biome, time: st.time, spawns: fauna?.spawns.length, animals: fauna?.counts.animals, beasts: beasts.length, groups: groups.length }),
    dispose() { token++; clear(); },
  };
}
