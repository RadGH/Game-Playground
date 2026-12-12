// Farhaul — the realm on screen: Realm Kit's world (ground to the horizon, water, sky and weather, towns and roads,
// Tree Kit trees with felling, Biome Kit grass and rocks), its walker and the Tabard settler, the corner map and the
// full map. Put together the way realmkit/js/page.js does it (the kit's review page), minus the review tools.
//
//   const world = await createWorld({ canvas, seed, treeEdits, onStage })
//   world.realm · .renderer · .scene · .camera · .ctl (the walker: ctl.walker) · .trees · .detail · .towns · .maps · .wind
//   world.hero                   the Tabard settler (Planet Kit's createHero) once loaded
//   world.edits                  Tree Kit's felled-tree list (save it: edits.toJSON())
//   world.landing()              → [x, y, z] the start spot (beside the town nearest the middle; H0 adds the Landing)
//   world.placeWalker([x, y, z]) stand the settler there (on the drawn ground)
//   await world.ready            the first picture built and every shader warmed (behind the loading screen)
//   world.frame(dt, inp, opts)   one frame: walker, settler, world, drawing; opts = { walking, mapOpen }
//   world.swingBody()            the settler swings what is in the hand (the chop / pick swing)
//   world.screenshot()           a JPEG of the view for bug reports
import * as THREE from 'three';
import { realmFromData, OUTER } from '../../../realmkit/js/realm.js';
import { realmCache, realmKey } from '../../../realmkit/js/cache.js';
import { createPool } from '../../../realmkit/js/pool.js';
import { createGroundLook } from '../../../realmkit/js/groundmat.js';
import { createSky } from '../../../realmkit/js/sky.js';
import { createGround } from '../../../realmkit/js/terrain3d.js';
import { createControls } from '../../../realmkit/js/controls.js';
import { nameFeatures, FEATURE_KINDS } from '../../../realmkit/js/features.js';
import { createWater } from '../../../realmkit/js/water3d.js';
import { createTrees } from '../../../realmkit/js/trees3d.js';
import { createShadows } from '../../../realmkit/js/shadows.js';
import { createDetail } from '../../../realmkit/js/detail3d.js';
import { createShaderWarm } from '../../../realmkit/js/warm.js';
import { createMaps } from '../../../realmkit/js/mapview.js';
import { createTowns } from '../../../realmkit/js/towns3d.js';
import { createClouds } from '../../../realmkit/js/clouds3d.js';
import { createWeather3D } from '../../../realmkit/js/weather3d.js';
import { createTreeEdits } from '../../../treekit/js/edits.js';
import { createWind } from '../../../treekit/js/kit.js';
import { GC_GROUND_GLSL } from '../../../biomekit/js/kit.js';

/** The realm's size in metres. 32 km for now; H0 (Realm Kit small realms) brings it to 8 km (8192). The one place it is set. */
export const REALM_SIZE = 32768;

/** The settler's look: a plain work suit (coveralls, gloves, boots) with a wood axe. No medieval gear (design §0). */
export const SETTLER_LOOK = { body: 'male', items: ['farm_coveralls', 'farm_coverall_gloves', 'farm_coverall_legs', 'farm_black_boots', 'tool_axe'] };

const IDLE = { move: [0, 0], lift: 0, look: [0, 0], zoom: 0, jump: false, walk: false, boost: false, dragPan: false };

export const STAGES = { fields: 'Plates, sea, wind and rain', layout: 'Lands from the climate', uplift: 'Mountains and tablelands', erosion: 'Rain wearing the land', water: 'Rivers, lakes, oases', carve: 'Valleys cut, hollows filled', features: 'Named places', networks: 'Towns, roads and trails', ground: 'The ground around you', settler: 'Your settler' };

export async function createWorld({ canvas, seed, treeEdits = null, quality: q = null, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = q || (coarse ? 'low' : 'medium');

  // ---------------------------------------------------------------- renderer, scene, camera
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' || coarse ? 1.5 : 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 250000);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  // ---------------------------------------------------------------- the realm (made in Realm Kit's workers, kept in its store)
  const brief = { size: REALM_SIZE, regionSize: 6500, mountains: 0.5 };
  brief.plan = brief.size >= 49152 ? 768 : 512;
  brief.grid = quality === 'low' || coarse ? Math.min(1024, 2 ** Math.round(Math.log2(brief.size / 16))) : Math.min(2048, 2 ** Math.round(Math.log2(brief.size / 16)));
  const pool = createPool(Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)));
  await pool.ready;
  const cache = realmCache(), cacheKey = realmKey(brief, seed);
  const cached = await cache.get(cacheKey);
  if (cached) for (const k of ['fields', 'layout', 'uplift', 'erosion', 'water', 'carve', 'features', 'networks']) onStage(k);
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
  for (const k of ['erosion', 'water', 'carve', 'features', 'networks']) onStage(k);

  // names from Name Forge (display only)
  await Promise.all(['languages', 'concepts', 'patterns'].map(f => fetch(new URL(`../../../namegen/data/${f}.json`, import.meta.url)).then(r => r.json())))
    .then(async ([languages, concepts, patterns]) => { const { NameGen } = await import('../../../namegen/js/namegen.js'); nameFeatures(realm.features, new NameGen({ languages, concepts, patterns }), seed); })
    .catch(() => { for (const f of realm.features) f.name ||= FEATURE_KINDS[f.kind]; });

  // ---------------------------------------------------------------- the world drawn
  const look = await createGroundLook({ THREE, quality, coverGlsl: GC_GROUND_GLSL });
  const cloudQ = quality === 'low' || coarse ? 'low' : 'medium';
  const clouds = createClouds({ THREE, scene, realm, quality: cloudQ });
  const sky = createSky({ THREE, scene, quality: cloudQ, cloudUniforms: clouds.uniforms });
  clouds.bindSky(sky.env, sky.uniforms); look.setClouds(clouds.uniforms); clouds.setQuality(cloudQ); sky.setCirrus(cloudQ === 'low' ? 0 : 0.35);
  const hours = 10.5;
  sky.setTime(hours, { haze: 1, day: 0 });
  const shadows = createShadows({ THREE, renderer, scene, sky, look, realm, quality, coarse, force: null });
  const water = createWater({ THREE, scene, realm, quality, look });
  const ground = createGround({ THREE, scene, realm, pool, look, quality, water });
  shadows.setGround?.(ground);
  look.setRivers(realm, 700);
  look.setNetwork(realm);
  const towns = createTowns({ THREE, scene, realm, pool, quality, look, shadows: shadows.on });
  const wind = createWind({ seed, strength: 0.3, gust: 0.45 });
  const weather = createWeather3D({ THREE, scene, renderer, realm, quality, sky, look, wind, water, clouds, seed });
  weather.setTime(hours); weather.setDay(0); weather.setHaze(1); weather.setMode('live');
  // the game clock runs the sky (a day = 40 real minutes is H3's; for now Realm Kit's own clock at 1 h a minute is off)
  weather.setClock(0);
  // felled trees: the save's list (Tree Kit edits), not Realm Kit's per-realm store
  const edits = createTreeEdits(treeEdits || undefined);
  const trees = await createTrees({ THREE, scene, renderer, realm, pool, quality, shadows: shadows.on, wind, ground, edits });
  const detail = await createDetail({ THREE, scene, renderer, realm, pool, quality, wind, look, shadows: shadows.on });
  const extraColliders = [];        // the game's own solid things (rock piles): [fn(x, z, r) → [[x, z, radius]]]
  const ctl = createControls({ THREE, camera, realm,
    colliders: (x, z, r) => { const out = [...trees.colliders(x, z, r), ...detail.colliders(x, z, r)]; for (const f of extraColliders) out.push(...f(x, z, r)); return out; },
    boxes: (x, z, r) => towns.colliders(x, z, r) });

  // ---------------------------------------------------------------- the start spot
  /** Beside the town nearest the middle (a placeholder for the Landing, H0), on dry, gentle ground. */
  function landing() {
    const mid = realm.size / 2;
    const towns0 = (realm.settlements?.() || []).slice().sort((a, b) => Math.hypot(a.x - mid, a.z - mid) - Math.hypot(b.x - mid, b.z - mid));
    const t = towns0[0];
    let x = mid, z = mid;
    if (t) {
      const g = t.gates?.[0];
      if (g) { const l = Math.hypot(g.ox || 0, g.oz || 0) || 1; x = g.x + (g.ox || 0) / l * 14; z = g.z + (g.oz || 0) / l * 14; }
      else { x = t.x + (t.R || 60) + 12; z = t.z; }
    }
    // spiral out to the first dry spot that isn't steep
    for (let r = 0; r < 600; r += 6) {
      for (let a = 0; a < (r ? 12 : 1); a++) {
        const px = x + Math.cos(a / 12 * Math.PI * 2) * r, pz = z + Math.sin(a / 12 * Math.PI * 2) * r;
        if (realm.waterAt(px, pz) !== null) continue;
        const h = realm.groundAt(px, pz), s = Math.abs(realm.groundAt(px + 2, pz) - h) + Math.abs(realm.groundAt(px, pz + 2) - h);
        if (s < 0.8) return [Math.round(px * 100) / 100, Math.round(h * 100) / 100, Math.round(pz * 100) / 100];
      }
    }
    return [x, realm.groundAt(x, z), z];
  }
  function placeWalker(at) {
    ctl.setMode('walk', [at[0], at[2]]);
    const W = ctl.walker; W.vx = W.vz = 0; W.vy = 0;
  }

  // ---------------------------------------------------------------- the settler (Tabard, through Planet Kit's hero)
  const { createHero } = await import('../../../planetkit/js/hero.js');
  const hero = createHero({ THREE, scene, quality: quality === 'high' ? 'medium' : 'low', look: SETTLER_LOOK });
  if (shadows.on) hero.ready.then(() => hero.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }));

  // ---------------------------------------------------------------- maps (W4): the corner map, the full map (M)
  const maps = createMaps({ realm, pool, host: document.body, coarse, quality,
    you: () => ({ x: ctl.walker.x, z: ctl.walker.z, yaw: -ctl.walker.yaw }),
    onGo: (go, x, z) => onMapGo(go, x, z), onClose: () => onMapClose() });
  towns.shapes(list => maps.setHouses(list));
  maps.mini.on = true;

  // ---------------------------------------------------------------- warm-up behind the loading screen
  const warm = createShaderWarm({ renderer, scene, camera });
  let settled = false, frameN = 0, swingT = -1, drawn = false, sheatheT = 0;
  const ready = (async () => {
    await detail.warm(camera);
    await towns.ready.catch(() => {});
    await trees.fx.warm(renderer, camera);
    weather.update(0, camera);
    await weather.warm(camera);
    await hero.ready; onStage('settler');
    await hero.warm(renderer, camera, scene);
    hero.group.visible = true;
    // the ground near the settler first, then every material in view built once
    // (at least 10 frames: before its first update the ground has nothing pending and calls itself settled)
    for (let i = 0; i < 1800 && (i < 10 || !ground.settled || !trees.settled || !detail.settled); i++) { ctl.update(1 / 60, IDLE); draw(1 / 60); await new Promise(r => requestAnimationFrame(r)); }
    onStage('ground');
    await warm.all();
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
    detail.update(camera, hero.group.visible ? hero.group.position : null);
    towns.update(camera);
    if (settled) warm.guard();
    renderer.render(scene, camera);
  }

  function frame(dt, inp, { walking = true, mapOpen = false } = {}) {
    frameN++;
    if (mapOpen) { maps.full.update(dt, inp); return; }
    if (walking) ctl.update(dt, inp);
    const W = ctl.walker;
    hero.group.position.set(W.x, W.y, W.z);
    hero.group.rotation.set(0, W.yaw + Math.PI, 0);
    hero.set({ speed: W.speed, moving: W.moving, run: W.speed > 4, air: W.air, vy: W.vy, swim: W.swim >= 1 ? 1 : Math.min(0.99, W.swim), turn: -W.turn * 0.2, grounded: W.grounded });
    hero.update(dt);
    // the swing: the tool drawn, the body plays its strike, then back to the walk (as Realm Kit's chop)
    const t = hero.tabard;
    if (swingT >= 0) { swingT += dt; if (swingT >= 0.72) { swingT = -1; t?.play(hero.stats.clip === 'attack' ? 'idle' : (hero.stats.clip || 'idle'), 0.2); } }
    if (drawn && swingT < 0 && (sheatheT -= dt) <= 0) { t?.sheathe?.(true); drawn = false; }
    draw(dt);
    if (settled) maps.mini.update('walk', camera.position.y - Math.max(0, realm.heightAt(camera.position.x, camera.position.z, 32)));
  }

  function swingBody(faceX, faceZ) {
    const W = ctl.walker;
    if (faceX != null) W.yaw = Math.atan2(-(faceX - W.x), -(faceZ - W.z));
    W.vx = W.vz = 0;
    const t = hero.tabard;
    if (t) { if (!drawn) { t.sheathe?.(false); drawn = true; } t.play('attack', 0.08); }
    sheatheT = 2.5; swingT = 0;
  }

  function screenshot() {
    try { draw(0); let s = canvas.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = canvas.toDataURL('image/jpeg', 0.3); return s.length <= 400000 ? s : null; } catch { return null; }
  }

  return {
    realm, renderer, scene, camera, ctl, trees, detail, towns, maps, wind, hero, edits, ground, weather, quality, coarse,
    ready, landing, placeWalker, frame, swingBody, screenshot, extraColliders,
    get settled() { return settled; }, get frames() { return frameN; },
  };
}
