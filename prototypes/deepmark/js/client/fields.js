// Deepmark — the Mill Fields, the first outdoor zone past Millbridge (round D3). A place for play.js's startPlace (the same
// hero, sim, camera and windows as the town and the cellars), drawn from js/rules/fields.js's plan:
//   * the House Kit: the country road, fenced fields with their gates, tracks and hay stores, the brook's wooden bridge,
//     farm props, the signpost, the waystone, the fallen trees that close the road on to Rookwood
//   * the Biome Kit: the meadow's painted ground, its grass and flowers, rocks and a few lone trees; a wood belt of Tree
//     Kit trees further out (all in the ONE wind); the crops in rows (Biome Kit crops, one draw per crop × stage)
//   * the Water Kit: the brook
//   * the walk: js/rules/townwalk.js on every collider (fences, buildings, props, trunks), the brook blocked except on the
//     bridge's deck
//   * the monsters: the plan's packs through spawns.js planSpawns (nobody at or in sight of where you arrive, elites
//     capped over a new hero) with Oathwild's monster models; they see and walk round fences and trees (world.sight /
//     world.steer on the walk grid), notice and shoot only from about the screen (limitReach)
//   * the spots: the way back to Millbridge (west end), the waystone (found when you first walk up to it; then the town's
//     waystone can bring you straight here), the fallen trees on the road east
//
//   const P = await startFields(app, { char, arrive: 'town' | 'waystone', progress })
import * as THREE from 'three';
import { createHouseKit } from '../../../../housekit/js/housekit.js';
import { buildBiome, tickGrass } from '../../../../biomekit/js/kit.js';
import { createCropField } from '../../../../biomekit/js/crops.js';
import { createWind } from '../../../../treekit/js/kit.js';
import { createWaterWorld, createWaterView } from '../../../../waterkit/js/kit.js';
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';
import { planFields } from '../rules/fields.js';
import { lineDist } from '../rules/town.js';
import { createTownWalk } from '../rules/townwalk.js';
import { planSpawns, limitReach } from '../rules/spawns.js';
import { zoneOf, zoneState, dungeonOf } from '../rules/zones.js';
import { startPlace } from './play.js';
import { seeThrough, SEE } from './camera.js';

const url = p => new URL(p, import.meta.url);
let fieldsData = null, stylesP = null;

async function fieldsPlace(app, { char, arrive = 'town', zone = 'mill-fields', progress = () => {} }) {
  const { view, D } = app;
  progress(zone === 'rookwood' ? 'Walking into Rookwood' : 'Walking out into the fields', 0.12);
  app.hk ??= await createHouseKit({ quality: app.quality === 'low' ? 'low' : 'medium' });
  fieldsData ??= await fetch(url('../../data/fields.json')).then(r => r.json());
  stylesP ??= fetch(url('../../../../housekit/data/styles.json')).then(r => r.json());
  const hk = app.hk, STYLES = await stylesP;
  // the same fields every visit for this hero (their world seed); the packs come back each visit
  const seed = ((app.worldSeed || 1) * 31 + 7) >>> 0;
  // what is open decides a prop or two (the fallen trees on the Mill Fields' east road give way once Rookwood opens)
  const open = Object.fromEntries(Object.keys(fieldsData).filter(k => !k.startsWith('_')).map(k => [k, zoneState(D, char, k).state === 'open']));
  const F = planFields(fieldsData, D, zone, seed, STYLES, { open });
  const root = new THREE.Group(); root.name = 'fields';
  view.scene.add(root);
  progress('Mending the fences', 0.2);
  const built = hk.build(F.desc, { groundAt: F.groundAt, chunk: 32, shadows: app.quality !== 'low' });
  root.add(built.group);
  progress('Growing the meadow', 0.28);
  const wind = createWind({ strength: 0.3, gust: 0.45 });
  const q = app.quality === 'low' ? 'low' : 'medium';
  const biome = await buildBiome(F.biome, { quality: q, wind, groundAt: F.groundAt, avoid: F.bare, foliage: 0.85 });
  root.add(biome);
  const wood = await buildBiome(F.wood, { quality: q, wind, groundAt: F.groundAt, ground: false, grass: false, cover: false });
  root.add(wood);
  const grass = biome.userData.grass;
  progress('Sowing the crops', 0.34);
  const crops = createCropField({ max: 4096 });
  crops.set(F.crops.map(c => ({ ...c, y: F.groundAt(c.x, c.z) })));
  root.add(crops.group);
  progress('Filling the brook', 0.4);
  const waterWorld = createWaterWorld({ groundAt: F.groundAt });
  waterWorld.add({ kind: 'river', style: F.stream.style, path: F.stream.pts, surface: F.stream.pts.map(() => F.stream.surface), width: F.stream.width });
  const water = createWaterView(waterWorld, { quality: q });
  root.add(water.group);
  biome.traverse(o => { if (o.name === 'biome ground') o.userData.dmNoSee = true; });
  seeThrough(built.group); seeThrough(biome); seeThrough(wood);
  // ---------------------------------------------------------------- the walk
  const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
  const where = F.arrive[arrive] || F.arrive.town;
  const st = walk.standAt(where.at[0], where.at[1]);
  const fog = view.scene.fog, keepFog = { near: fog.near, far: fog.far };
  const air = F.air, keepAir = { fog: fog.color.clone(), hemi: view.hemi.color.clone(), hemiG: view.hemi.groundColor.clone(), sun: view.sun.intensity, hemiK: view.hemi.intensity, exp: view.renderer.toneMappingExposure, bg: view.scene.background?.isColor ? view.scene.background.clone() : null };
  fog.near = air?.near ?? 70; fog.far = air?.far ?? 190;
  // a zone's own light (round D4, Rookwood: a greener, nearer fog, a weaker sun under the leaves, a warm fill) — laid over
  // the weather's every frame; the Mill Fields keep the open sky
  view.afterWeather = air ? () => {
    fog.color.set(air.fog); fog.near = air.near ?? 70; fog.far = air.far ?? 190;
    if (view.scene.background?.isColor) view.scene.background.set(air.fog);
    view.sun.intensity = keepAir.sun * (air.sun ?? 1);
    if (air.hemi) view.hemi.color.set(air.hemi);
    if (air.hemiGround) view.hemi.groundColor.set(air.hemiGround);
    view.hemi.intensity = keepAir.hemiK * (air.hemiK ?? 1);
    view.renderer.toneMappingExposure = keepAir.exp * (air.exposure ?? 1);
  } : null;
  // ---------------------------------------------------------------- the spots
  const ws = F.waystone.at, trip = char.dm.trip ||= {};
  const known = () => (trip.waystones ||= ['millbridge']);
  const wsSpot = walk.standAt(ws[0], ws[1] + Math.sign(ws[1] - F.roadZ(ws[0]) || 1) * -2.6);
  /** An end of the road: back the way you came, or on to the next zone when it is open (else why not). */
  const endUse = (e, side) => () => {
    if (e.to === 'millbridge') return app.toTown?.('fields');
    const st2 = e.to ? zoneState(D, char, e.to) : { state: 'closed', why: e.blocked };
    if (st2.state === 'open') return app.toZone?.(e.to, side === 'east' ? 'town' : 'east');
    app.toast(st2.why || e.blocked, 'place', 3400);
  };
  const spots = [
    { id: 'west', name: F.ends.west.name, x: F.ends.west.at[0] + 1, z: F.ends.west.at[1], r: 2.4, mark: [F.ends.west.at[0] + 1, 2.2, F.ends.west.at[1]], use: endUse(F.ends.west, 'west') },
    { id: 'waystone', name: 'Waystone', x: wsSpot.x, z: wsSpot.z, r: 1.6, mark: [ws[0], 2.9, ws[1]], use: () => app.useWaystone?.(zone) },
    { id: 'east', name: F.ends.east.name, x: F.ends.east.at[0] - 3, z: F.ends.east.at[1], r: 2.6, mark: [F.ends.east.at[0] - 3, 2.4, F.ends.east.at[1]], use: endUse(F.ends.east, 'east') },
  ];
  // the zone's own dungeon out in the fields (round D4: the barrow mound's door)
  if (F.mound && dungeonOf(D, zone, 0)) spots.push({ id: 'barrow', name: F.mound.name || 'The barrow', x: F.mound.front[0], z: F.mound.front[1], r: 1.7, mark: [F.mound.door[0], 2.4, F.mound.door[1]], use: () => app.enterDungeon?.(zone) });
  const Z = zoneOf(D, zone);
  let wt = 0, found = known().includes(zone);
  return {
    kind: 'fields', name: F.name, zone: { id: zone, name: Z?.actName || F.name, index: Z?.index ?? 0 }, zoneId: zone, seed, safe: false, plan: F, built,
    walk, sees: (p, q2) => walk.sees(p, q2), towards: (u, p) => walk.towards(u, p),
    start: { x: st.x, z: st.z, facing: where.facing }, arriveWhy: where.why,
    npcs: [], spots,
    /** The ground under a point, for footsteps (round D4): the brook, a bridge's planks, the road / path, else grass or forest floor. */
    groundKind(x, z) {
      if (F.layout.bridges.some(b => walk.y(x, z) > F.groundAt(x, z) + 0.15)) return 'wood';
      if (F.wet(x, z)) return 'water';
      for (const d of F.drives) if (lineDist(d.pts, x, z) < d.width / 2 + 0.3) return d.surface === 'earth' ? 'dirt' : 'gravel';
      return zone === 'rookwood' ? 'forest' : 'grass';
    },
    /** The packs along the road (spawns.js: nobody at or in sight of the way in; elites capped over a new hero). */
    populate(world) {
      world.walkable = (x, z) => walk.walkable(x, z);
      world.sight = (m, t, r) => Math.hypot(t.x - m.x, t.z - m.z) <= r && walk.sees(m, t);
      world.steer = (u, p) => walk.towards(u, p);
      let monsters = 0;
      const at = { x: st.x, z: st.z };
      for (const sp of planSpawns(D, F.packs, { arrive: at, heroLevel: char.level || 1, firstZone: (Z?.index ?? 0) === 0, sees: (p, q2) => walk.sees(p, q2) })) {
        const { pack: pk, member: m } = sp;
        const p = walk.standAt(m.at[0], m.at[1]);
        const u = spawnMonster(world, m.monster, sp.level, [p.x, p.z], { rank: sp.rank, camp: pk.id, home: pk.home });
        if (!u) continue;
        limitReach(D, u);
        if (m.name) u.name = m.name;
        u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * sp.hpK)); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * sp.dmgK)));
        u.facing = Math.atan2(at.x - p.x, at.z - p.z);
        monsters++;
      }
      return { bossId: null, monsters };
    },
    update(dt, me) {
      wt += dt;
      // a wood's roof of leaves opens round the hero (round D4); the open fields need none
      SEE.uCanR.value = air?.canopy ? (app.T.canopyCut?.value ?? app.T.canopyCut ?? 0.6) : 0; SEE.uCanH.value = app.T.canopyHeight?.value ?? app.T.canopyHeight ?? 5;
      wind.update(dt);
      tickGrass(wind, wt);
      grass?.update?.(view.camera.position, view.camera, me ? { x: me.x, y: me.y, z: me.z } : null);
      water.update(dt, { sky: view.scene.fog.color });
      // the waystone is found by walking up to it
      if (!found && me && Math.hypot(me.x - ws[0], me.z - ws[1]) < 7) {
        found = true; known().push(zone); app.save?.();
        app.cue('waystone.found');
        app.toast(`Waystone found: ${F.name}. Any waystone you have found can bring you here.`, 'good', 4200);
      }
    },
    async prepare(say) {
      say('Lighting the fields', 0.86);
      try { await water.warm(view.renderer, view.camera, { scene: view.scene, into: [view.post ? 'target' : 'screen'] }); } catch { /* a warm-up only */ }
      try { if (grass?.cover?.warm) grass.cover.warm(view.renderer, view.camera, view.scene); } catch { /* a warm-up only */ }
    },
    /** The sun's shadow box along the whole road once (a thing first caught in it builds its shadow shader). */
    async afterWarm({ tick }) {
      for (let x = 0; x <= F.length; x += 24) for (const dz of [-14, 14]) { view.follow(x, 0, F.roadZ(x) + dz); view.render(); await tick(); }
      view.follow(st.x, walk.y(st.x, st.z), st.z);
    },
    dispose() {
      built.dispose(); biome.userData.dispose?.(); wood.userData.dispose?.(); crops.dispose(); water.dispose?.(); root.removeFromParent();
      fog.near = keepFog.near; fog.far = keepFog.far;
      fog.color.copy(keepAir.fog); view.hemi.color.copy(keepAir.hemi); view.hemi.groundColor.copy(keepAir.hemiG); view.afterWeather = null;
      SEE.uCanR.value = 0;
      view.sun.intensity = keepAir.sun; view.hemi.intensity = keepAir.hemiK; view.renderer.toneMappingExposure = keepAir.exp;
      if (keepAir.bg && view.scene.background?.isColor) view.scene.background.copy(keepAir.bg);
    },
  };
}

export async function startFields(app, { char, arrive = 'town', zone = 'mill-fields', progress = () => {} }) {
  const place = await fieldsPlace(app, { char, arrive, zone, progress });
  return startPlace(app, { char, place, progress });
}
