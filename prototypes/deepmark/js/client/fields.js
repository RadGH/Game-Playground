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
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { propParts, place as placeParts } from '../../../../dungeonkit/js/props.js';
import { createHouseKit } from '../../../../housekit/js/housekit.js';
import { buildBiome, tickGrass } from '../../../../biomekit/js/kit.js';
import { createCropField } from '../../../../biomekit/js/crops.js';
import { createWind } from '../../../../treekit/js/kit.js';
import { createWaterWorld, createWaterView } from '../../../../waterkit/js/kit.js';
import { lineDist } from '../rules/town.js';
import { simFields, populateFields } from '../rules/sim-place.js';
import { zoneOf, zoneState, dungeonOf, hubOf } from '../rules/zones.js';
import { styleFor, waterStyle } from '../../../../waterkit/js/styles.js';
import { startPlace } from './play.js';
import { seeThrough, SEE } from './camera.js';

const url = p => new URL(p, import.meta.url);
let fieldsData = null, stylesP = null, mouthP = null;
/** How each zone's loading screen starts (round D5: every act-1 zone). */
const WALK_IN = { 'mill-fields': 'Walking out into the fields', rookwood: 'Walking into Rookwood', bleakmoor: 'Climbing onto the moor', cragpass: 'Climbing to the pass', 'broken-keep': 'Coming down to the Broken Keep', reedwater: 'Walking out onto the fens', mirewood: 'Poling over the channel into Mirewood', greymere: 'Coming down to the lake shore', saltreach: 'Walking down to the strand', duskmouth: 'Opening the tide gate', windscour: 'Climbing up onto the Windscour', rimewood: 'Climbing the scree into Rimewood', glassbarrens: 'Climbing the ice stair onto the Glass Barrens', stonewood: "Walking the old kings' road into the Stonewood", cinderscar: 'Coming down onto the Cinderscar' };
/** Which act-1 zones are open for this hero (the props that change when a way opens). */
export const fieldsOpen = (D, char, fieldsData) => Object.fromEntries(Object.keys(fieldsData).filter(k => !k.startsWith('_')).map(k => [k, zoneState(D, char, k).state === 'open']));
/** The fields' data (data/fields.json), loaded once. */
export const loadFieldsData = async () => (fieldsData ??= await fetch(url('../../data/fields.json')).then(r => r.json()));
export const walkInText = zone => WALK_IN[zone] || 'Walking on';
/** The ground's own name for footsteps (round D5): the forest floor in Rookwood, gravel and rock in the pass, else grass. */
const GROUND = { rookwood: 'forest', cragpass: 'gravel', mirewood: 'forest', windscour: 'gravel', rimewood: 'forest', glassbarrens: 'gravel', stonewood: 'gravel', cinderscar: 'gravel' };

/** A camp by the road (round D5): Dungeon Kit tents + a ring-of-stones fire on the House Kit atlas, and the fire's flames
 *  (two additive cones flickering on the CPU — no light added, so no shader is rebuilt; lessons 29). */
const CAMP_LOOK = { trim: 'fieldstone', trimTint: '#9a958c', wall: 'fieldstone', wallTint: '#9a958c' };
function buildCamp(hk, camp, groundAt) {
  const g = new THREE.Group(); g.name = 'camp';
  const sink = hk.kit.sink();
  const parts = [];
  for (const t of camp.tents) parts.push(...placeParts(propParts('tent', { look: CAMP_LOOK, rng: () => 0.5, S: hk.styles }), [t.at[0], groundAt(t.at[0], t.at[1]), t.at[1]], t.facing));
  parts.push(...placeParts(propParts('campfire', { look: CAMP_LOOK, rng: () => 0.5, S: hk.styles }), [camp.fire[0], groundAt(camp.fire[0], camp.fire[1]), camp.fire[1]], 0));
  hk.kit.addParts(sink, parts);
  const mesh = new THREE.Mesh(sink.geometry(), hk.material); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  const flames = [];
  for (const [c, h, r] of [['#ffb347', 1.1, 0.42], ['#ffe08a', 0.7, 0.24]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(camp.fire[0], groundAt(camp.fire[0], camp.fire[1]) + 0.18 + h / 2, camp.fire[1]); m.userData.h = h;
    g.add(m); flames.push(m);
  }
  return { group: g, tick(t) { flames.forEach((m, i) => { const k = 0.85 + 0.15 * Math.sin(t * (9 + i * 4) + i) + 0.08 * Math.sin(t * 23 + i * 2); m.scale.set(1, k, 1); m.rotation.y = t * (0.6 + i); }); },
    dispose() { mesh.geometry.dispose(); flames.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); g.removeFromParent(); } };
}

async function fieldsPlace(app, { char, arrive = 'town', zone = 'mill-fields', progress = () => {} }) {
  const { view, D } = app;
  progress(walkInText(zone), 0.12);
  app.hk ??= await createHouseKit({ quality: app.quality === 'low' ? 'low' : 'medium' });
  fieldsData ??= await fetch(url('../../data/fields.json')).then(r => r.json());
  stylesP ??= fetch(url('../../../../housekit/data/styles.json')).then(r => r.json());
  const hk = app.hk, STYLES = await stylesP;
  // the same fields every visit for this hero (their world seed); the packs come back each visit
  // what is open decides a prop or two (the fallen trees on the Mill Fields' east road give way once Rookwood opens) — in
  // a co-op room the leader's (app.net.open), so every client plans the same fields as the room server
  const open = app.netOpen || fieldsOpen(D, char, fieldsData);
  const S0 = simFields(D, { fields: fieldsData, styles: STYLES }, { zone, worldSeed: app.worldSeed || 1, open, arrive });
  const { F, seed } = S0;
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
  // (round D15, feel-log D14: "the hero sinks into the reeds") a zone's own ground cover: every plant's height × cover.scale,
  // and a wider, harder trodden ring round the hero (the kit's push: plants lean away and sink within `push` metres)
  const gcU = grass?.cover?.uniforms || null, COVER = F.cover || null;
  if (gcU && COVER?.scale) gcU.uGcScale.value = COVER.scale;
  // a camp by the road and a cave mouth (round D5)
  const camp = F.camp ? buildCamp(hk, F.camp, F.groundAt) : null;
  if (camp) root.add(camp.group);
  let mouth = null;
  if (F.mound?.kind === 'cave') {
    mouthP ??= new GLTFLoader().loadAsync(url('../../../../dungeonkit/models/cave-mouth.glb').href);
    const gl = await mouthP;
    mouth = gl.scene.clone(true);
    const dx = F.mound.door[0] - F.mound.u[0] * 1.6, dz = F.mound.door[1] - F.mound.u[1] * 1.6;   // backed into the hump
    mouth.position.set(dx, F.groundAt(dx, dz) - 0.15, dz); mouth.rotation.y = F.mound.facing;
    mouth.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    root.add(mouth);
  }
  progress('Sowing the crops', 0.34);
  const crops = createCropField({ max: 4096 });
  crops.set(F.crops.map(c => ({ ...c, y: F.groundAt(c.x, c.z) })));
  root.add(crops.group);
  progress('Filling the brook', 0.4);
  const waterWorld = createWaterWorld({ groundAt: F.groundAt });
  if (F.stream) waterWorld.add({ kind: 'river', style: F.stream.style, path: F.stream.pts, surface: F.stream.pts.map(() => F.stream.surface), width: F.stream.width });   // (Cragpass and the Broken Keep have no brook)
  // the Duskwater's standing pools (round D9): Water Kit ponds in the planner's hollows, in the zone's biome's pond look
  // (round D10: from the high camera a pool shows almost none of the sky — the look straight down is its own colour, so the
  // black-green swamp looks read as dark smears; a zone's `pondLook` lays lighter water, a shore line and less scum over it)
  const pondStyle = pd => {
    const base = pd.style || styleFor('pond', zoneOf(D, zone)?.biome || null).id, o = F.pondLook?.[pd.style ? 'lake' : 'pond'];
    return o ? { ...waterStyle(base), ...o, id: `${base}+${zone}` } : base;
  };
  for (const [i, pd] of (F.ponds || []).entries()) waterWorld.add({ id: `pond${i}`, kind: 'pond', style: pondStyle(pd), level: pd.level, shape: pd.poly, margin: 2 });
  const water = F.stream || F.ponds?.length ? createWaterView(waterWorld, { quality: q }) : null;
  if (water) root.add(water.group);
  biome.traverse(o => { if (o.name === 'biome ground') o.userData.dmNoSee = true; });
  seeThrough(built.group); seeThrough(biome); seeThrough(wood);
  if (camp) seeThrough(camp.group);
  // ---------------------------------------------------------------- the walk
  const { walk, where, st } = S0;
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
    // a road to a town (round D9: the Reedwater Fens' west end to Stonecross, the Broken Keep's road east to it)
    if (hubOf(D, e.to)) { const h = zoneState(D, char, e.to); if (h.state === 'open') return app.toHub?.(e.to, e.arrive || (side === 'west' ? 'fields' : 'west')); app.toast(h.why || e.blocked, 'place', 3400); return; }
    const st2 = e.to ? zoneState(D, char, e.to) : { state: 'closed', why: e.blocked };
    if (st2.state === 'open') return app.toZone?.(e.to, side === 'east' ? 'town' : 'east');
    app.toast(st2.why || e.blocked, 'place', 3400);
  };
  const spots = [
    { id: 'west', name: F.ends.west.name, x: F.ends.west.at[0] + 1, z: F.ends.west.at[1], r: 2.4, mark: [F.ends.west.at[0] + 1, 2.2, F.ends.west.at[1]], use: endUse(F.ends.west, 'west') },
    { id: 'waystone', name: 'Waystone', x: wsSpot.x, z: wsSpot.z, r: 1.6, mark: [ws[0], 2.9, ws[1]], use: () => app.useWaystone?.(zone) },
    ...(F.ends.east ? [{ id: 'east', name: F.ends.east.name, x: F.ends.east.at[0] - 3, z: F.ends.east.at[1], r: 2.6, mark: [F.ends.east.at[0] - 3, 2.4, F.ends.east.at[1]], use: endUse(F.ends.east, 'east') }] : []),
  ];
  // the zone's own dungeon out in the fields (round D4: the barrow mound's door)
  const D0 = dungeonOf(D, zone, 0), canDown = !!D0 && !D0.next;
  if (F.mound && canDown) spots.push({ id: F.mound.kind || 'barrow', name: F.mound.name || 'The barrow', x: F.mound.front[0], z: F.mound.front[1], r: F.mound.kind === 'cave' ? 2.2 : 1.7, mark: [F.mound.door[0], F.mound.kind === 'cave' ? 4.6 : 2.4, F.mound.door[1]], use: () => app.enterDungeon?.(zone) });
  // the ruined keep's cellar door in its bailey (round D5): the way down to the act's boss
  if (F.keep && canDown) spots.push({ id: 'keep', name: F.keep.name || 'The keep', x: F.keep.front[0], z: F.keep.front[1], r: 1.8, mark: [F.keep.foot[0], 2.4, F.keep.foot[1]], use: () => app.enterDungeon?.(zone) });
  const Z = zoneOf(D, zone);
  let wt = 0, found = known().includes(zone);
  return {
    kind: 'fields', name: F.name, zone: { id: zone, name: Z?.actName || F.name, index: Z?.index ?? 0 }, zoneId: zone, seed, safe: false, plan: F, built,
    walk, sees: (p, q2) => walk.sees(p, q2), towards: (u, p) => walk.towards(u, p),
    start: { x: st.x, z: st.z, facing: where.facing }, arriveWhy: where.why, sim: S0,
    named: new Map(),                                         // (round D5) the named elites' unit ids → their names
    npcs: F.camp ? [{ id: F.camp.npc.id, talk: F.camp.npc.talk, name: F.camp.npc.name, job: F.camp.npc.job, x: walk.standAt(F.camp.npc.x, F.camp.npc.z).x, z: walk.standAt(F.camp.npc.x, F.camp.npc.z).z, face: F.camp.npc.face, body: { kind: 'tabard', ...F.camp.npc.body } }] : [], spots,
    /** The ground under a point, for footsteps (round D4): the brook, a bridge's planks, the road / path, else grass or forest floor. */
    groundKind(x, z) {
      if (F.layout.bridges.some(b => walk.y(x, z) > F.groundAt(x, z) + 0.15)) return 'wood';
      if (F.wet(x, z)) return 'water';
      for (const d of F.drives) if (lineDist(d.pts, x, z) < d.width / 2 + 0.3) return d.surface === 'earth' || d.surface === 'dirt' || d.surface === 'peat' ? 'dirt' : d.surface === 'flagstone' || d.surface === 'concrete' ? 'stone' : 'gravel';
      return GROUND[zone] || 'grass';
    },
    /** The packs along the road (spawns.js: nobody at or in sight of the way in; elites capped over a new hero). */
    populate(world, { party = 1 } = {}) { return populateFields(world, D, S0, { heroLevel: char.level || 1, party, named: this.named }); },
    update(dt, me) {
      wt += dt;
      // a wood's roof of leaves opens round the hero (round D4); the open fields need none
      // a ruined keep's cutaway (round D7): low walls round the hero inside the keep's ground, tall further off
      if (F.keep) { const C = F.keep.cut || {}; SEE.uCutZone.value.set(F.keep.at[0], F.keep.at[1], C.zone ?? 46); SEE.uCutH.value = C.height ?? 3; SEE.uCutR.value = C.radius ?? 12; SEE.uCutRise.value = C.rise ?? 1.2; }
      SEE.uCanR.value = air?.canopy ? (app.T.canopyCut?.value ?? app.T.canopyCut ?? 0.6) : 0; SEE.uCanH.value = app.T.canopyHeight?.value ?? app.T.canopyHeight ?? 5;
      wind.update(dt);
      camp?.tick(wt);
      tickGrass(wind, wt);
      grass?.update?.(view.camera.position, view.camera, me ? { x: me.x, y: me.y, z: me.z } : null);
      if (gcU && COVER?.push && me) { gcU.uGcPush.value.z = COVER.push; gcU.uGcPush.value.w = COVER.pushK ?? 1; }
      water?.update(dt, { sky: view.scene.fog.color });
      // the waystone is found by walking up to it
      if (!found && me && Math.hypot(me.x - ws[0], me.z - ws[1]) < 7) {
        found = true; known().push(zone); app.save?.();
        app.cue('waystone.found');
        app.toast(`Waystone found: ${F.name}. Any waystone you have found can bring you here.`, 'good', 4200);
      }
    },
    async prepare(say) {
      say('Lighting the fields', 0.86);
      if (water) try { await water.warm(view.renderer, view.camera, { scene: view.scene, into: [view.post ? 'target' : 'screen'] }); } catch { /* a warm-up only */ }
      try { if (grass?.cover?.warm) grass.cover.warm(view.renderer, view.camera, view.scene); } catch { /* a warm-up only */ }
    },
    /** The sun's shadow box along the whole road once (a thing first caught in it builds its shadow shader). */
    async afterWarm({ tick }) {
      for (let x = 0; x <= F.length; x += 24) for (const dz of [-14, 14]) { view.follow(x, 0, F.roadZ(x) + dz); view.render(); await tick(); }
      view.follow(st.x, walk.y(st.x, st.z), st.z);
    },
    dispose() {
      camp?.dispose(); mouth?.removeFromParent();
      built.dispose(); biome.userData.dispose?.(); wood.userData.dispose?.(); crops.dispose(); water?.dispose?.(); root.removeFromParent();
      fog.near = keepFog.near; fog.far = keepFog.far;
      fog.color.copy(keepAir.fog); view.hemi.color.copy(keepAir.hemi); view.hemi.groundColor.copy(keepAir.hemiG); view.afterWeather = null;
      SEE.uCanR.value = 0; SEE.uCutZone.value.set(0, 0, 0);
      view.sun.intensity = keepAir.sun; view.hemi.intensity = keepAir.hemiK; view.renderer.toneMappingExposure = keepAir.exp;
      if (keepAir.bg && view.scene.background?.isColor) view.scene.background.copy(keepAir.bg);
    },
  };
}

export async function startFields(app, { char, arrive = 'town', zone = 'mill-fields', progress = () => {} }) {
  const place = await fieldsPlace(app, { char, arrive, zone, progress });
  return startPlace(app, { char, place, progress });
}
