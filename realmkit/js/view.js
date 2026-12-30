// Realm Kit — createRealmView (R8, 2026-12-11, for games): the realm on a game's own page, put together the way the
// review page (js/page.js) does it — made in the kit's workers and kept in its store, the ground to the horizon, water,
// sky + clouds + weather, towns and roads, Tree Kit trees with felling, Biome Kit grass and rocks, the walker, a Tabard
// traveller (Planet Kit's hero), the corner map and the full map — without the review tools (panel, god view, drive).
// First user: Farhaul (prototypes/farhaul/js/world.js).
//
//   const view = await createRealmView({
//     canvas, seed,                       the canvas to draw into; the realm's seed
//     brief: { size: 32768, … },          brief overrides (size, regionSize, mountains, …); plan / grid follow the size and quality
//     quality,                            'low' | 'medium' | 'high' (default: low on touch screens, else medium)
//     treeEdits,                          Tree Kit edits.toJSON() (the game's save keeps the felled trees, not the kit's store)
//     groundEdits,                        H4: realm.edits.toJSON() (the game's save keeps its pads and roads; trees and rocks
//                                         they cleared are in treeEdits)
//     hero: { look } | false,             the traveller's Tabard look (Planet Kit createHero look); false = none
//     speeds: { run, walk, swim, jump },  the walker's speeds (js/controls.js WALKER_SPEEDS)
//     travel: false,                      the full map without Fly here / Walk here (js/mapview.js)
//     nearAir: false,                     true: near trees, grass, houses and people wear the ground's own haze and valley
//                                         fog (js/nearair.js), so nothing changes colour where a far picture hands over
//     snowMatch: false,                   true: lying snow whitens grass, shrubs, trees and the far tree pictures as much as
//                                         the ground (the wind's uTreeSnow.w)
//     onStage(id),                        each loading stage as it finishes (STAGES below: realm stages, 'ground', 'traveller')
//     onMapGo(go, x, z), onMapClose(),    the maps' callbacks (the corner map asks onGo('map'))
//   })
//   view.realm.edits                   H4: the player edits layer (js/groundedits.js: add / remove / list / onChange /
//                                toJSON); view.editLayer (what an edit rebuilt, layer.busy); view.setDrive(createDrive or
//                                Realm Kit's realm-drive) so a vehicle's ground patch follows edits too
//   view.realm · renderer · scene · camera · ctl (walker: ctl.walker) · trees · detail · towns · maps · wind · weather ·
//        ground · hero · edits · quality · coarse
//   await view.ready             the ground round the walker built, every shader warmed — hide the loading screen now
//                                (place the walker first: view.placeWalker right after createRealmView resolves)
//   view.placeWalker([x, y, z], { face: [x, z] }?)  stand the traveller there on the drawn ground (facing a point, the
//                                camera behind it: e.g. a game's start town on a new world)
//   view.addColliders(fn)        the game's own solid things: fn(x, z, r) → [[x, z, radius]] (the walker steps round them)
//   view.addSolids(s) → remove()  things the walker stands on and is stopped by: { surfaceAt, push } (js/controls.js
//                                solids; a Build Kit base is one)
//   view.frame(dt, inp, { walking, mapOpen, riding })   one frame (inp: js/input.js shape); mapOpen: only the full map
//                                updates; riding (H8, a game's vehicle seat): the walker and the traveller are left alone
//                                (Drive Kit pins the traveller to the seat and moves the camera), the world is drawn
//   view.swing(faceX, faceZ)     the traveller turns to a point and swings what is in its hand (as js/chop.js does)
//   view.screenshot()            a JPEG of the view (≤ 400 kB) for bug reports
//   view.settled                 true once ready
import * as THREE from 'three';
import { createLighting } from '../../shared/lighting.js';
import { realmFromData, OUTER } from './realm.js';
import { realmCache, realmKey } from './cache.js';
import { SMALL_REALM } from './layout.js';
import { createPool } from './pool.js';
import { createGroundLook } from './groundmat.js';
import { createSky } from './sky.js';
import { createGround } from './terrain3d.js';
import { createControls } from './controls.js';
import { nameFeatures, FEATURE_KINDS } from './features.js';
import { createWater } from './water3d.js';
import { createTrees } from './trees3d.js';
import { createShadows } from './shadows.js';
import { createDetail } from './detail3d.js';
import { createShaderWarm } from './warm.js';
import { createMaps } from './mapview.js';
import { createTowns } from './towns3d.js';
import { createClouds } from './clouds3d.js';
import { createWeather3D } from './weather3d.js';
import { installNearAir } from './nearair.js';
import { createTreeEdits } from '../../treekit/js/edits.js';
import { attachEditLayer, sendEditsFirst } from './editlayer.js';
import { createWind } from '../../treekit/js/kit.js';
import { GC_GROUND_GLSL } from '../../biomekit/js/kit.js';

export const STAGES = { fields: 'Plates, sea, wind and rain', layout: 'Lands from the climate', uplift: 'Mountains and tablelands', erosion: 'Rain wearing the land', water: 'Rivers, lakes, oases', carve: 'Valleys cut, hollows filled', features: 'Named places', networks: 'Towns, roads and trails', ground: 'The ground around you', traveller: 'The traveller' };
const IDLE = { move: [0, 0], lift: 0, look: [0, 0], zoom: 0, jump: false, walk: false, boost: false, dragPan: false };

export async function createRealmView({ canvas, seed, brief: over = {}, quality: q = null, treeEdits = null, groundEdits = null, hero: heroOpt = {}, speeds = null, travel = true,
  nearAir: wantAir = false, snowMatch = false, shadows: shadowLevel = null, standLights = 0, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = q || (coarse ? 'low' : 'medium');

  // ---------------------------------------------------------------- renderer, scene, camera
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' || coarse ? 1.5 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const nearAir = wantAir ? installNearAir({ THREE }) : null;          // before any material is built
  // A game that adds point lights after this view is made (a spell kit's pool) says how many here: every shader is keyed by
  // the scene's light count, so without them all the ones warmed below were built AGAIN in play, one long stop each (Far
  // Wilds reports #350 / #351: 3.7 and 6.7 s). Stand-ins hold the count; dropStandLights() just before the real ones go in.
  const standins = Array.from({ length: standLights }, () => { const l = new THREE.PointLight('#ffffff', 0, 1, 2); l.name = 'stand-in light'; scene.add(l); return l; });
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 250000);
  createLighting({ THREE, renderer, scene, camera, quality, coarse }).tone({ exposure: 1.0 });     // AgX + look (shared/lighting.js)
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- the realm (the page's way: workers, the store)
  const brief = { size: 32768, regionSize: 6500, mountains: 0.5, ...over };
  // H0: a small realm (12 km and under) takes the kit's small defaults (js/layout.js SMALL_REALM) unless the game sets them
  if (brief.size <= SMALL_REALM.maxSize && over.regionSize === undefined) delete brief.regionSize;
  brief.plan ??= brief.size >= 49152 ? 768 : 512;
  brief.grid ??= quality === 'low' || coarse ? Math.min(1024, 2 ** Math.round(Math.log2(brief.size / 16))) : Math.min(2048, 2 ** Math.round(Math.log2(brief.size / 16)));
  const pool = createPool(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)));
  await pool.ready;
  const cache = realmCache(), cacheKey = realmKey(brief, seed);
  const cached = await cache.get(cacheKey);
  const REALM_STAGES = ['fields', 'layout', 'uplift', 'erosion', 'water', 'carve', 'features', 'networks'];
  if (cached) for (const k of REALM_STAGES) onStage(k);
  const gen = cached ? { data: cached } : await (async () => {
    const fd = (await pool.call({ op: 'fields', brief, seed })).fields; onStage('fields'); onStage('layout');
    const N = brief.grid, nb = pool.workers.length * 2;
    const bands = Array.from({ length: nb }, (_, b) => [Math.floor(N * b / nb), Math.floor(N * (b + 1) / nb)]);
    const ON = OUTER, ob = b => [Math.floor(ON * b / nb), Math.floor(ON * (b + 1) / nb)];
    const parts = await Promise.all(bands.map(([j0, j1], b) => pool.call({ op: 'baseRows', brief, seed, fields: fd, j0, j1, o0: ob(b)[0], o1: ob(b)[1] })));
    const base = { G: new Float32Array(N * N), E: new Float32Array(N * N), rain: new Float32Array(N * N), lakeBias: new Float32Array(N * N) };
    parts.forEach((r, b) => { const o = bands[b][0] * N; for (const k of Object.keys(base)) base[k].set(r.rows[k], o); });
    base.outer = new Float32Array(ON * ON); parts.forEach((r, b) => base.outer.set(r.rows.outer, ob(b)[0] * ON));
    onStage('uplift');
    return pool.call({ op: 'generate', brief, seed, fields: fd, base }, [base.G.buffer, base.E.buffer, base.rain.buffer, base.lakeBias.buffer, base.outer.buffer], s => { if (STAGES[s]) onStage(s); });
  })();
  if (!cached) cache.put(cacheKey, gen.data).catch(() => {});
  const realm = realmFromData(gen.data);
  await pool.all({ op: 'load', data: gen.data });
  for (const k of REALM_STAGES) onStage(k);

  // names from Name Forge (display only)
  await Promise.all(['languages', 'concepts', 'patterns'].map(f => fetch(new URL(`../../namegen/data/${f}.json`, import.meta.url)).then(r => r.json())))
    .then(async ([languages, concepts, patterns]) => { const { NameGen } = await import('../../namegen/js/namegen.js'); nameFeatures(realm.features, new NameGen({ languages, concepts, patterns }), seed); })
    .catch(() => { for (const f of realm.features) f.name ||= FEATURE_KINDS[f.kind]; });

  // ---------------------------------------------------------------- the world drawn
  const look = await createGroundLook({ THREE, quality, coverGlsl: GC_GROUND_GLSL });
  const cloudQ = quality === 'low' || coarse ? 'low' : quality === 'high' ? 'high' : 'medium';
  const clouds = createClouds({ THREE, scene, realm, quality: cloudQ });
  const sky = createSky({ THREE, scene, quality: cloudQ, cloudUniforms: clouds.uniforms });
  clouds.bindSky(sky.env, sky.uniforms); look.setClouds(clouds.uniforms); clouds.setQuality(cloudQ); sky.setCirrus(cloudQ === 'low' ? 0 : 0.35);
  const hours = 10.5;
  sky.setTime(hours, { haze: 1, day: 0 });
  const shadows = createShadows({ THREE, renderer, scene, sky, look, realm, quality, coarse, force: null, level: shadowLevel });
  const water = createWater({ THREE, scene, realm, quality, look });
  const ground = createGround({ THREE, scene, realm, pool, look, quality, water });
  shadows.setGround?.(ground);
  look.setRivers(realm, 700);
  look.setNetwork(realm);
  const towns = createTowns({ THREE, scene, realm, pool, quality, look, shadows: shadows.on, nearAir: !!nearAir });
  const wind = createWind({ seed, strength: 0.3, gust: 0.45 });
  if (snowMatch) wind.uniforms.uTreeSnow.value.w = 1;
  const weather = createWeather3D({ THREE, scene, renderer, realm, quality, sky, look, wind, water, clouds, seed });
  weather.setTime(hours); weather.setDay(0); weather.setHaze(1); weather.setMode('live'); weather.setClock(0);
  const edits = createTreeEdits(treeEdits || undefined);
  // H4: the game's ground edits (realm.edits.toJSON() from its save) into the realm and every worker before anything is built
  await sendEditsFirst(realm, pool, groundEdits, edits);
  // H5: player roads with a surface painted per pixel (js/groundmat.js setEdits), kept in step with every change
  look.setEdits(realm.edits.list());
  realm.edits.onChange(() => look.setEdits(realm.edits.list()));
  const trees = await createTrees({ THREE, scene, renderer, realm, pool, quality, shadows: shadows.on, shrubShadows: shadowLevel !== 'low', wind, ground, edits });
  const detail = await createDetail({ THREE, scene, renderer, realm, pool, quality, wind, look, shadows: shadows.on });
  const extra = [], solids = [];
  const ctl = createControls({ THREE, camera, realm, speeds,
    colliders: (x, z, r) => { const out = [...trees.colliders(x, z, r), ...detail.colliders(x, z, r)]; for (const f of extra) out.push(...f(x, z, r)); return out; },
    boxes: (x, z, r) => towns.colliders(x, z, r), solids });
  function placeWalker(at, { face = null } = {}) {
    ctl.setMode('walk', [at[0], at[2]]);
    const W = ctl.walker; W.vx = W.vz = 0; W.vy = 0;
    if (face && Math.hypot(face[0] - at[0], face[1] - at[2]) > 0.5) W.camYaw = W.yaw = Math.atan2(-(face[0] - at[0]), -(face[1] - at[2]));
  }

  // ---------------------------------------------------------------- the traveller (Planet Kit's hero, a Tabard body)
  let hero = null;
  if (heroOpt !== false) {
    const { createHero } = await import('../../planetkit/js/hero.js');
    hero = createHero({ THREE, scene, quality: quality === 'high' ? 'medium' : 'low', look: heroOpt?.look || null });
    if (shadows.on) hero.ready.then(() => hero.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }));
  }

  // ---------------------------------------------------------------- the maps (W4)
  const maps = createMaps({ realm, pool, host: document.body, coarse, quality, travel,
    you: () => ({ x: ctl.walker.x, z: ctl.walker.z, yaw: -ctl.walker.yaw }),
    onGo: (go, x, z) => onMapGo(go, x, z), onClose: () => onMapClose() });
  towns.shapes(list => maps.setHouses(list));
  maps.mini.on = true;
  // H4: every edit (realm.edits.add / remove / load) rebuilds what it changes; view.setDrive(d) adds a Drive Kit to it
  let driveRef = null;
  const editLayer = attachEditLayer({ realm, pool, ground, trees, detail, maps, treeEdits: edits, drive: () => driveRef, initial: false });

  // ---------------------------------------------------------------- warm-up behind the game's loading screen
  const warm = createShaderWarm({ renderer, scene, camera });
  let settled = false, frameN = 0, swingT = -1, drawn = false, sheatheT = 0;
  const ready = (async () => {
    await detail.warm(camera);
    await towns.ready.catch(() => {});
    await trees.fx.warm(renderer, camera);
    weather.update(0, camera);
    await weather.warm(camera);
    if (hero) { await hero.ready; onStage('traveller'); await hero.warm(renderer, camera, scene); hero.group.visible = true; }
    // the ground, trees and grass round the walker built first (at least 10 frames: before its first update the ground
    // has nothing pending and calls itself settled), then every material in view built once
    for (let i = 0; i < 1800 && (i < 10 || !ground.settled || !trees.settled || !detail.settled); i++) { ctl.update(1 / 60, IDLE); draw(1 / 60); await new Promise(r => requestAnimationFrame(r)); }
    onStage('ground');
    await warm.all();
    trees.dropWarm?.();          // #319: the tree shaders' stand-ins (built by the warm-up above)
    settled = true;
    maps.prefetch?.(2);
  })();

  function draw(dt) {
    camera.updateMatrixWorld();
    weather.update(dt, camera);
    sky.update(camera, performance.now() / 1000);
    shadows.update(camera);
    look.update(camera, sky.env);
    ground.update(camera);
    water.update(camera, performance.now() / 1000);
    wind.update(dt);
    trees.update(camera, dt, sky.env);
    detail.update(camera, hero?.group.visible ? hero.group.position : null);
    towns.update(camera);
    if (settled) warm.guard();
    nearAir?.begin(sky.env, camera);
    renderer.render(scene, camera);
    nearAir?.end();
  }

  function frame(dt, inp, { walking = true, mapOpen = false, riding = false } = {}) {
    frameN++;
    if (mapOpen) { maps.full.update(dt, inp); return; }
    if (walking && !riding) ctl.update(dt, inp);
    const W = ctl.walker;
    if (hero && !riding) {
      hero.group.position.set(W.x, W.y, W.z);
      hero.group.rotation.set(0, W.yaw + Math.PI, 0);
      hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: W.swim >= 1 ? 1 : Math.min(0.99, W.swim), turn: -W.turn * 0.2, grounded: W.grounded });
      hero.update(dt);
      const t = hero.tabard;
      if (swingT >= 0) { swingT += dt; if (swingT >= 0.72) { swingT = -1; t?.play(hero.stats.clip === 'attack' ? 'idle' : (hero.stats.clip || 'idle'), 0.2); } }
      if (drawn && swingT < 0 && (sheatheT -= dt) <= 0) { t?.sheathe?.(true); drawn = false; }
    }
    draw(dt);
    if (settled) maps.mini.update(riding ? 'drive' : 'walk', camera.position.y - Math.max(0, realm.heightAt(camera.position.x, camera.position.z, 32)));
  }

  function swing(faceX, faceZ) {
    const W = ctl.walker;
    if (faceX != null) W.yaw = Math.atan2(-(faceX - W.x), -(faceZ - W.z));
    W.vx = W.vz = 0;
    const t = hero?.tabard;
    if (t) { if (!drawn) { t.sheathe?.(false); drawn = true; } t.play('attack', 0.08); }
    sheatheT = 2.5; swingT = 0;
  }

  function screenshot() {
    try { draw(0); let s = canvas.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = canvas.toDataURL('image/jpeg', 0.3); return s.length <= 400000 ? s : null; } catch { return null; }
  }

  return {
    realm, renderer, scene, camera, ctl, trees, detail, towns, maps, wind, weather, ground, hero, edits, quality, coarse, pool, look, sky, shadows, water,
    editLayer, setDrive: d => { driveRef = d; },
    ready, placeWalker, frame, swing, screenshot, addColliders: fn => { extra.push(fn); }, addSolids: s => { solids.push(s); return () => { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); }; },
    dropStandLights() { for (const l of standins.splice(0)) l.removeFromParent(); },
    get settled() { return settled; }, get frames() { return frameN; },
  };
}
