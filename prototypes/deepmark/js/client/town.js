// Deepmark — Millbridge, the starting town, seen from the top-down camera (round D2, owner 2026-12-06: "I would like to
// start outdoors in a town before diving into the dungeon"). A place for play.js's startPlace (the same hero, sim,
// camera and windows as a cellar):
//   * the town: js/rules/town.js plans it from the world seed (House Kit description + layout, stream, Biome Kit wood);
//     the House Kit draws the houses, streets, square, bridge, cellar door and waystone (one material, chunked); the
//     Biome Kit the painted ground, its ground cover, rocks and flowers and the Tree Kit trees round the town in the ONE
//     wind; the Water Kit the stream; roofs and trees between the camera and the hero thin out (camera.js seeThrough)
//   * the walk: js/rules/townwalk.js on every collider (houses, fences, props, bridge rails, trunks, rocks), the stream
//     blocked except on the bridge's deck (its height walked too)
//   * the named people (reeve, smith, healer: talk to them) and the townsfolk on Schedule Kit days (shared/schedule.js on
//     the House Kit's lots and anchors, dressed by job from Tabard's town & trades wardrobe), drawn near the hero
//   * the spots: the cellar door (walk up and press E / tap it: down into the first cellar) and the waystone
//   * a safe town: no monsters, weapons stay sheathed.
//
//   const P = await startTown(app, { char, arrive: 'new' | 'died' | 'back' | 'fields' | 'west', town: 'millbridge' | 'stonecross', progress })
// Round D9: any town of data/town.json — Stonecross, act 2's (no cellar; a road back west to the Broken Keep).
import * as THREE from 'three';
import { createHouseKit } from '../../../../housekit/js/housekit.js';
import { settlementFromBuild } from '../../../../housekit/js/settlement.js';
import { buildBiome, tickGrass } from '../../../../biomekit/js/kit.js';
import { createWind } from '../../../../treekit/js/kit.js';
import { createWaterWorld, createWaterView } from '../../../../waterkit/js/kit.js';
import { createTown, townFromSettlement, makeRoster, createTownLife } from '../../../../shared/schedule.js';
import { loadTrades, dressFor } from '../../../../avatar-3d/tabard/js/trades.js';
import { loadTabardData } from '../../../../avatar-3d/tabard/js/tabard.js';
import { OATHWILD_SCHEDULE, OATHWILD_CLIP, townClock } from '../../../oathwild/js/world/townsfolk.js';
import { lineDist } from '../rules/town.js';
import { simTown } from '../rules/sim-place.js';
import { startPlace } from './play.js';
import { deepUnlocked } from '../rules/deep.js';
import { hubOf } from '../rules/zones.js';
import { seeThrough } from './camera.js';

// townsfolk are drawn only inside Tabard's near level of detail (LOD_TIERS far: 30 m, 25 m on Low, less its 3 m band):
// a body fading between its near and far looks swaps in a dithered copy of its hair, and drawing that copy builds a
// shader (100-370 ms frames, measured in round D2) — out here they fade while hidden. The top-down view shows ~15 m round
// the hero, so nobody pops in on screen.
// (measured from the CAMERA along the ground, as actors.js feeds Tabard's LOD: far − band − 1.5 m)
const SHOW_CAM = { low: 20.5, medium: 25.5, high: 30.5 };
let townData = null, presetsP = null;
const url = p => new URL(p, import.meta.url);
const lerpAngle = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };

/** Everything that is the same every visit: the House Kit (one per page) and the town's data. */
async function townKit(app) {
  app.hk ??= await createHouseKit({ quality: app.quality === 'low' ? 'low' : 'medium' });
  townData ??= await fetch(url('../../data/town.json')).then(r => r.json());
  presetsP ??= fetch(url('../../../../housekit/data/settlements.json')).then(r => r.json());
  return { hk: app.hk, TOWN: townData };
}
export const loadTownData = async () => (townData ??= await fetch(url('../../data/town.json')).then(r => r.json()));

async function townPlace(app, { char, arrive = 'new', town = 'millbridge', progress = () => {} }) {
  const { view } = app;
  progress(`Walking into ${app.TOWN?.[town]?.name || 'town'}`, 0.12);
  const { hk, TOWN } = await townKit(app);
  const seed = app.worldSeed || 1;
  const S0 = simTown(TOWN, hk.styles, { worldSeed: seed, arrive, town });
  const plan = S0.plan;
  town = S0.town;
  const root = new THREE.Group(); root.name = town;
  view.scene.add(root);
  // ---------------------------------------------------------------- the houses, streets, bridge (House Kit)
  progress('Raising the houses', 0.2);
  const built = hk.build(plan.desc, { groundAt: plan.groundAt, chunk: 32, shadows: app.quality !== 'low' });
  root.add(built.group);
  // ---------------------------------------------------------------- the ground, its cover, the wood (Biome Kit + Tree Kit)
  progress('Growing the trees', 0.3);
  const wind = createWind({ strength: 0.25, gust: 0.4 });
  const biome = await buildBiome(plan.biome, { quality: app.quality === 'low' ? 'low' : 'medium', wind, groundAt: plan.groundAt, avoid: plan.bare, foliage: 0.85 });
  root.add(biome);
  const grass = biome.userData.grass;
  // ---------------------------------------------------------------- the stream (Water Kit)
  progress('Filling the stream', 0.4);
  const waterWorld = createWaterWorld({ groundAt: plan.groundAt });
  waterWorld.add({ kind: 'river', style: plan.stream.style, path: plan.stream.pts, surface: plan.stream.pts.map(() => plan.stream.surface), width: plan.stream.width });
  const water = createWaterView(waterWorld, { quality: app.quality === 'low' ? 'low' : 'medium' });
  root.add(water.group);
  // roofs, walls and crowns between the camera and the hero thin out (the dungeon's see-through circle)
  biome.traverse(o => { if (o.name === 'biome ground') o.userData.dmNoSee = true; });
  seeThrough(built.group); seeThrough(biome);
  // ---------------------------------------------------------------- the walk
  const { walk, where, st } = S0;
  // ---------------------------------------------------------------- the view's air: a clear late morning
  const fog = view.scene.fog, keepFog = { near: fog.near, far: fog.far };
  fog.near = 70; fog.far = 190;
  view.afterWeather = null;
  // ---------------------------------------------------------------- the people who talk
  // (round D8) someone who comes only later: Ione at the waystone once Lord Hadric has fallen (unlock 'deep')
  const npcs = plan.people.filter(p => !p.unlock || (p.unlock === 'deep' && deepUnlocked(app.D, char))).map(p => {
    const s = walk.standAt(p.x, p.z);
    return { id: p.id, talk: p.talk, name: p.name, job: p.job, x: s.x, z: s.z, face: p.face, body: { kind: 'tabard', ...p.body } };
  });
  // ---------------------------------------------------------------- the townsfolk's days (Schedule Kit)
  progress('Waking the townsfolk', 0.5);
  const folk = [];
  const showCam = SHOW_CAM[app.quality] || SHOW_CAM.medium, cp = view.camera.position;
  /** Drawn only while their body is at its near look (see SHOW_CAM). */
  const near = (x, z) => Math.hypot(x - cp.x, z - cp.z) < showCam;   // (along the ground, as actors.js measures Tabard's LOD; round D3: the camera stands further back outdoors)
  let life = null;
  try {
    const [presets, W, TD] = await Promise.all([presetsP, loadTrades().catch(() => null), loadTabardData().catch(() => null)]);
    const P = settlementFromBuild(plan.desc, built, presets, { id: town, label: plan.name, bounds: plan.walkBounds });
    const town = createTown({ ...townFromSettlement(P), route: (a, b) => { const r = walk.path({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }); return r ? [a, ...r.map(q => [q.x, q.z])] : null; } });
    const count = app.quality === 'low' ? plan.townsfolk.countLow : plan.townsfolk.count;
    const roster = makeRoster(town, OATHWILD_SCHEDULE, { seed, count, jobs: false });
    life = createTownLife({ town, data: OATHWILD_SCHEDULE, roster, rate: plan.townsfolk.rate, near: 32, slices: 4, seed });
    for (const p of life.people) {
      const h = p.npc.seed ?? 1, sex = (h % 2) ? 'female' : 'male';
      const body = { kind: 'tabard', sex, age: (h % 7) === 0 ? 'old' : 'middle', outfit: 'cloth' };
      // O20 (2026-12-08): dressed by wealth too — Tabard's civilian tiers from the resident's role (labourers Plain, villagers
      // Common with a few a step poorer or richer, elders Common to Fine; trades.json tiers.roles), with the tier's extras
      if (W && TD) { const d = dressFor(p.npc, W, TD.items, { sex, tools: false, wealth: 'auto' }); if (d.items.length) body.items = d.items; }
      folk.push({ p, npc: { id: p.npc.id, name: 'Townsperson', villager: true, body }, shown: false, facing: p.heading });
    }
  } catch (e) { console.warn('[deepmark] townsfolk', e); }
  const t0 = performance.now() / 1000 - 600;          // the town's clock opens at about half past nine
  const clock = () => townClock(performance.now() / 1000 - t0);
  if (life) { const c = clock(); life.update(0, { ...c }); }
  /** Everyone keeps their body for the whole visit (all built behind the loading screen: a body built in play costs
   *  100+ ms frames); someone indoors or far away is only hidden. */
  function folkUpdate(dt, me, { actors, heightAt }, all = false) {
    if (!life || !me) return;
    const c = clock();
    life.update(dt, { ...c, focus: [me.x, me.z], hero: { x: me.x, z: me.z, r: 0.45 } });
    for (const q of folk) {
      const p = q.p, show = all || (!p.inside && near(p.x, p.z));
      const a = actors.npc(q.npc);
      a.villager = true;
      if (a.root.visible !== show) a.root.visible = show;
      q.shown = true;
      if (!show) continue;
      q.facing = lerpAngle(q.facing, p.heading, Math.min(1, dt * 6));
      a.place(p.x, heightAt(p.x, p.z), p.z, q.facing);
      if (p.moving) actors.moveClip(a, Math.min(2.4, Math.max(0.6, p.speedNow ?? p.npc.speed)));
      else actors.playLoop(a, OATHWILD_CLIP[p.clip] || 'idle');
    }
  }
  // ---------------------------------------------------------------- the spots
  const cf = plan.cellar?.facing || 0, cdx = -Math.sin(cf), cdz = -Math.cos(cf);
  const cellarFront = plan.cellar ? walk.standAt(plan.cellar.at[0] + cdx * 2.6, plan.cellar.at[1] + cdz * 2.6) : null;
  const spots = [
    ...(plan.cellar ? [{ id: 'cellar', name: plan.cellar.name, x: cellarFront.x, z: cellarFront.z, r: 1.6, mark: [plan.cellar.at[0], 1.4, plan.cellar.at[1]], use: () => app.enterCellar?.() }] : []),
    { id: 'waystone', name: 'Waystone', x: plan.waystone.at[0], z: plan.waystone.at[1] + 1.8, r: 1.6, mark: [plan.waystone.at[0], 2.9, plan.waystone.at[1]], use: () => app.useWaystone?.(town) },
  ];
  // the hero's strongbox by the inn's door (round D3): stand at its front (its −z side, turned by the inn's facing)
  if (plan.stash) { const f = plan.stash.facing || 0, front = walk.standAt(plan.stash.at[0] - Math.sin(f) * 1.3, plan.stash.at[1] - Math.cos(f) * 1.3); spots.push({ id: 'stash', name: plan.stash.name, x: front.x, z: front.z, r: 1.3, mark: [plan.stash.at[0], 1.2, plan.stash.at[1]], use: () => app.stash?.() }); }
  // the notice board (round D13): how deep this hero has gone in the Endless Deep (js/client/deeprecord.js) — the House
  // Kit's own board on the square, in every town; stand at its front
  const board = (plan.desc?.props || []).find(p => p.kind === 'notice-board');
  if (board) { const f = board.facing || 0, front = walk.standAt(board.at[0] - Math.sin(f) * 1.4, board.at[1] - Math.cos(f) * 1.4); spots.push({ id: 'board', name: 'Notice board', x: front.x, z: front.z, r: 1.3, mark: [board.at[0], 2.3, board.at[1]], use: () => app.deepRecord?.() }); }
  // the road out to the Mill Fields (round D3): the east end of the mill lane
  if (plan.road) spots.push({ id: 'road', name: plan.road.name, x: plan.road.at[0], z: plan.road.at[1], r: 2.2, mark: [plan.road.at[0], 2.2, plan.road.at[1]], use: () => app.toFields?.('road') });
  // the road back west (round D9, Stonecross: to the Broken Keep's east road)
  if (plan.west) spots.push({ id: 'west', name: plan.west.name, x: plan.west.at[0], z: plan.west.at[1], r: 2.2, mark: [plan.west.at[0], 2.2, plan.west.at[1]], use: () => app.toZone?.(plan.west.to, plan.west.arrive || 'east') });
  let wt = 0;
  return {
    kind: 'town', name: plan.name, zone: { id: town, name: hubOf(app.D, town)?.actName || 'The Greywater Reach' }, townId: town, seed, safe: true, plan, built,
    walk, sees: (p, q) => walk.sees(p, q), towards: (u, p) => walk.towards(u, p),
    start: { x: st.x, z: st.z, facing: where.facing }, arriveWhy: where.why, sim: S0,
    npcs, spots, folk,
    /** The ground under a point, for footsteps (round D4): the bridge's stones, the stream, a street or the square, else grass. */
    groundKind(x, z) { if (walk.y(x, z) > plan.groundAt(x, z) + 0.15) return 'stone'; if (plan.wet(x, z)) return 'water'; return plan.bare(x, z) ? 'gravel' : 'grass'; },
    bodyIds: () => [],
    update(dt, me, ctx) {
      wt += dt;
      wind.update(dt);
      tickGrass(wind, wt);
      grass?.update?.(view.camera.position, view.camera, me ? { x: me.x, y: me.y, z: me.z } : null);
      water.update(dt, { sky: view.scene.fog.color });
      folkUpdate(dt, me, ctx);
    },
    async prepare(say, { actors, tick }) {
      say('Lighting the town', 0.86);
      try { await water.warm(view.renderer, view.camera, { scene: view.scene, into: [view.post ? 'target' : 'screen'] }); } catch { /* a warm-up only */ }
      try { if (grass?.cover?.warm) grass.cover.warm(view.renderer, view.camera, view.scene); } catch { /* a warm-up only */ }
      // every townsperson's body before the curtain lifts (they keep it for the whole visit)
      const me = { x: st.x, y: walk.y(st.x, st.z), z: st.z };
      folkUpdate(0.016, me, { actors, heightAt: walk.y }, true);
      const ids = folk.map(q => 'npc:' + q.npc.id), until = performance.now() + 30000;
      for (;;) {
        actors.budget(st.x, st.z); actors.update(1 / 60);
        const ready = ids.filter(id => actors.get(id)?.body).length;
        say(`Waking the townsfolk (${ready} of ${ids.length})`, 0.88 + 0.08 * ready / Math.max(1, ids.length));
        if (ready >= ids.length || performance.now() > until) break;
        await tick();
      }
      // (left standing where they are, all shown, so the scene's warm-up that follows builds every body's shaders;
      // the first real frames hide whoever is indoors or far away)
    },
    /** The sun's shadow box round every corner of the town once (a thing first caught in it builds its shadow shader). */
    async afterWarm({ tick }) {
      const [x0, z0, x1, z1] = plan.walkBounds;
      for (let z = z0 + 12; z <= z1; z += 24) for (let x = x0 + 12; x <= x1; x += 24) { view.follow(x, 0, z); view.render(); await tick(); }
      view.follow(st.x, walk.y(st.x, st.z), st.z);
    },
    dispose() {
      for (const q of folk) if (q.shown) app.play?.actors?.drop?.('npc:' + q.npc.id);
      built.dispose(); biome.userData.dispose?.(); water.dispose?.(); root.removeFromParent();
      fog.near = keepFog.near; fog.far = keepFog.far;
    },
  };
}

export async function startTown(app, { char, arrive = 'new', town = 'millbridge', progress = () => {} }) {
  const place = await townPlace(app, { char, arrive, town, progress });
  const P = await startPlace(app, { char, place, progress });
  // townsfolk bodies go when the place goes (startPlace's dispose drops units and named people)
  const base = P.dispose;
  P.dispose = () => { for (const q of place.folk) if (q.shown) P.actors.drop('npc:' + q.npc.id); base(); };
  return P;
}
