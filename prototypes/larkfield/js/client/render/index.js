// Larkfield — the renderer's ONE door (Lead; PLAN §5.3). app.js (L6) makes one, loads a world into it, and calls frame()
// once per animation frame AFTER it has moved everything (rule 51: the camera follows the DRAWN farmer).
//
//   import { createRenderer } from './render/index.js';
//   const R = await createRenderer({ canvas, data: { palettes, sky, tuning }, quality: 'medium' | 'low' | 'high' });
//   await R.loadWorld(source)          testArea() today (render/test-area.js); helper A's baked world when A3 lands
//   R.resize()                          on window resize / orientation (also done automatically on 'resize')
//   R.frame(dt, view) → stats           view = {
//       focus: { pos: [x, y, z], vel: [x, y, z] },                 the farmer's DRAWN position (or the vehicle's)
//       clock: { minute, season, day },  sky?: sim sky { sunDir, moonDir } (js/sim/sky.js, when B lands)
//       driving?: bool, act?: { centre: [x, z], ok, row?: [[x, z]…] } | null (the tile marker),
//       people?: [{ id, look, pos, yaw, clip?, speed?, me? }] (the farmer with me: true; townsfolk at their drawn spots) }
//   R.drawPortrait(personId, rect, frame?)  while talking, right after frame(): the 3D portrait into talkLayout().portrait
//   R.copyPortrait(personId, el)        the shop keeper's / TV presenter's square: drawn, then copied into a small canvas
//                                       inside el (the window's own box covers the main canvas there); people.pin(id, look) first
//   R.people.gesture(id, name)          a line's {g:…} gesture (people.js GESTURE_MAP)
//   R.setWeather(kind, { seconds })     clear | cloudy | rain | storm | fog | snow | heatwave | drought | windy
//   R.applyTiles(msg)                   a `tiles` DOWN message (farm + patch): ground texels + crops + debris (debris.js)
//   R.fx.soil / water / pop             small effects at a tile (on `ev` messages)
//   R.life                              round 2 (farm-life.js): woodpile stack, fishing line + bobber, forage glints, the
//                                       campfire, lightning (R.life.strike), animals + their buildings; view.snap feeds it
//   R.forest(view, [x, z]) → promise    the sim's forest snapshot: felled trees go, stumps / saplings drawn (chunks rebuilt)
//   R.fell(key, species, fall)          a felled tree topples (fall = radians, away from the farmer) while its chunk rebuilds
//   R.setZoom('near' | 'normal' | 'far') · R.zoomStep(±1)
//   R.screenOf([x, y, z]) → [cssX, cssY]     HTML overlays (name tags, the "E Water" label), through the slide
//   R.groundAt(cssX, cssY) → [x, y, z]       tap / click to walk there (picking through the same slide)
//   R.stats() → { calls, triangles, ms, programs, low: [w, h], pix, cell }
//   R.scene · R.camera · R.three (the WebGLRenderer) · R.people (Tabard people, people.js) · R.portrait (portrait.js)
import * as THREE from 'three';
import { createWind } from '../../../../../treekit/js/kit.js';
import { createPixelPass } from './pixel.js';
import { createCamera } from './camera.js';
import { createSkyLight } from './sky-light.js';
import { installAtmos, ATMOS } from './atmos.js';
import { createWeather } from './weather.js';
import { createWater } from './water.js';
import { createLamps } from './lamps.js';
import { groundMaterial, groundChunk } from './ground.js';
import { createChunks } from './chunks.js';
import { createFarmTiles } from './farm-tiles.js';
import { createCrops } from './crops.js';
import { createDebris } from './debris.js';
import { furnitureProps } from './interiors.js';
import { createMarker } from './marker.js';
import { createFx } from './fx.js';
import { buildTown, buildTrees, buildWater } from './world-build.js';
import { createPeople } from './people.js';
import { createPortrait } from './portrait.js';
import { createFarmLife } from './farm-life.js';
import { createVehicles } from './vehicles.js';
import { createProjects } from './projects.js';
import { createBirds } from './birds.js';
import { makeForest } from '../../../../../treekit/js/kit.js';
import { keyPos } from './forest-view.js';

export async function createRenderer({ canvas, data, quality = 'medium', tune = null, game = {} } = {}) {
  installAtmos();                                              // before ANY material compiles
  const T = k => (tune ? tune(k) : data.tuning?.[k]?.value);
  const three = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  three.autoClear = false; three.info.autoReset = false;
  three.shadowMap.enabled = quality !== 'low'; three.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.name = 'valley';
  const cam = createCamera({ tune: T });
  const px = createPixelPass(three, { palettes: data.palettes, cellsShort: T('pixel.cellsShort') ?? 216, dither: T('pixel.dither') ?? 0.6 });
  const sky = createSkyLight(scene, data.sky, { shadows: quality !== 'low', mapSize: quality === 'high' ? 2048 : 1024 });
  const wind = createWind({ seed: 3, strength: 0.25 });
  let heightAt = () => 0;
  const weather = createWeather(scene, { wind, quality: quality === 'high' ? 'medium' : 'low', heightAt: (x, z) => heightAt(x, z) });
  const water = createWater();
  const marker = createMarker(scene);
  const fx = createFx(scene);
  const people = createPeople(scene, { tune: T, quality, style: root => px.style(root) });
  const portrait = createPortrait(three, { px, tune: T, scene });
  // every world light (sun / moon, sky, the nearest lamps' lights) also lights the people's own picture (pixel.js)
  let lit = null, litFor = undefined;
  const worldLights = () => {
    if (litFor !== lamps) { litFor = lamps; lit = [sky.sun, sky.hemi]; lamps?.group?.traverse(o => { if (o.isLight) lit.push(o); }); }
    return lit;
  };
  let life = null, felling = [], vehicles = null, projects = null, birds = null, furnished = null, furnitureBuilt = null, worldRoot = null;
  let world = null, farm = null, crops = null, debris = null, furniture = [], lamps = null, chunks = null, ground = null, hk = null, houses = [];
  let layout = null, t = 0, warmFrames = 0, programsAfterWarm = -1;
  const cost = { calls: 0, triangles: 0 }, timing = { ms: 0 };

  function resize() {
    const w = canvas.parentElement?.clientWidth || innerWidth, h = canvas.parentElement?.clientHeight || innerHeight;
    layout = px.resize(w, h, Math.min(devicePixelRatio || 1, 3));
    return layout;
  }
  addEventListener('resize', resize);
  resize();

  /** The fog the pixel pass draws round the focus: the weather's amount, thinning from 08:00 as the morning fog lifts
   *  (the Biome Kit's fog day turns cloudy at 11:00, which the sim's weather view brings in), drifting with the wind. */
  function fogNow(W, view, pos) {
    const a = W.fogAmount || 0; if (a <= 0.001) return null;
    const h = (view.clock?.minute ?? 720) / 60;
    const lift = h < 8 ? 1 : h < 10.5 ? 1 - 0.55 * (h - 8) / 2.5 : 0.45;
    return { amount: a * lift, focus: pos, drift: [t * 0.012, t * 0.008] };
  }
  /** furniture in every room (rebuilt when an interior look changes: the Crier press, the library's east shelf) */
  function buildFurniture(looks) {
    if (!furnished || !hk || !worldRoot) return;
    if (furnitureBuilt) { worldRoot.remove(furnitureBuilt.group); furnitureBuilt.dispose?.(); furnitureBuilt = null; }
    const props = furnitureProps(furnished, houses, looks);
    if (!props.length) return;
    const f = hk.build({ props }, { chunk: 64 }); f.group.name = 'furniture'; px.style(f.group); worldRoot.add(f.group); furnitureBuilt = f; furniture = props;
  }
  const R = {
    three, scene, get camera() { return cam.camera; }, cam, px, sky, weather, water, fx, marker, wind, people, portrait,
    get layout() { return layout; }, get world() { return world; }, get farm() { return farm; },
    resize,
    /** Load a world source (test-area.js today; A's bake later — same shape). */
    async loadWorld(src) {
      world = src; heightAt = src.heightAt;
      farm = createFarmTiles(src.farm);
      farm.apply(src.patch || []);
      ground = groundMaterial({ farm });
      const root = new THREE.Group(); root.name = 'world'; scene.add(root); worldRoot = root;
      // a chunk = its ground + (a baked world) its trees, shrubs, rocks and water; one built per frame round the camera
      chunks = createChunks(root, { size: 64, bounds: src.bounds, build: async (cx, cz) => {
        if (src.chunk) await src.prepare(cx * 64 + 32, cz * 64 + 32, 40);
        const g = new THREE.Group(); g.name = `chunk ${cx},${cz}`;
        const m = groundChunk({ x0: cx * 64, z0: cz * 64, size: 64, res: 1, heightAt: src.heightAt, surfaceAt: src.surfaceAt }, ground);
        g.add(m);
        const extra = src.chunk ? await src.chunk(cx, cz, { quality, wind, water }) : null;
        if (extra) g.add(extra);
        px.style(g);
        g.userData.dispose = () => { g.traverse(o => { if (o.geometry && o.material !== undefined && !o.isInstancedMesh) o.geometry.dispose?.(); }); extra?.userData.trees?.dispose?.(); };
        return g;
      } });
      if (src.prepare) await src.prepare(src.spawn[0], src.spawn[1], 260);
      const at = src.spawn ? [src.spawn[0], heightAt(...src.spawn), src.spawn[1]] : [0, 0, 0];
      await chunks.fill(at);
      let parts, kit = null, townBuilt = [];
      if (src.settlements) {
        const towns = await src.settlements({ quality });
        for (const t of towns) root.add(t.group);
        townBuilt = towns;
        kit = towns[0]?.kit || null; houses = towns.flatMap(t => t.houses);
        parts = [];
      } else {
        parts = await Promise.all([buildTown(src, { quality }), buildTrees(src, { quality, wind })]);
        for (const p of parts) if (p) root.add(p.group);
        root.add(buildWater(src, water));
        kit = parts[0]?.kit || null; houses = parts[0]?.houses || [];
        if (parts[0]?.group) townBuilt = [{ group: parts[0].group, houses }];
      }
      hk = kit;
      // furniture in the rooms you walk into (data/interiors → House Kit pieces on the house floors; seen by cutaway)
      if (src.furnishings && hk) {
        try { furnished = await src.furnishings(); buildFurniture({}); }
        catch (e) { console.warn('[larkfield] furniture', e?.message); }
      }
      // the town projects' looks (state layer pieces: barriers, ruins, scaffolds, after pieces) — the save's state comes in
      // through R.setStateLayer (welcome / snapshot); until then every site shows its "before"
      projects = createProjects(root, { layer: game.stateLayer || null, hk, heightAt: src.heightAt, style: o => px.style(o), onInteriors: looks => buildFurniture(looks) });
      projects.set({ open: [], looks: {} });
      // lit windows: the House Kit lifts glass to window warm; brighter than the pixel pass's threshold so they land on
      // the reserved colour (a uniform: the kit stays as it is)
      if (hk?.material?.userData?.hk) hk.material.userData.hk.uHkWindow.value.set('#ffd890').multiplyScalar(4.2);
      crops = createCrops(scene, { farm, heightAt, style: o => px.style(o), hk });
      debris = createDebris(root, { farm, heightAt, quality, wind, style: o => px.style(o) });
      debris.update(); await debris.ready;
      lamps = createLamps(scene, { spots: src.lamps || [], quality });
      life = createFarmLife(scene, { heightAt, waterAt: (x, z) => src.terrain?.().waterAt(x, z) || null, style: o => px.style(o), hk, pieces: game.pieces || null });
      vehicles = createVehicles(scene, { data: game.data || {}, heightAt, style: o => px.style(o), mask: lamps.mask });
      vehicles.warm();
      birds = createBirds(scene, { heightAt, towns: townBuilt, quality, ponds: game.ponds || [], areas: game.birdAreas || [], style: o => px.style(o) });
      if (src.map?.farm) life.setPlaces({ farm: { origin: src.map.farm.origin, plots: src.map.farm.plots } });
      px.style(scene);
      weather.warm();
      cam.jump(at);
      // build every program now, seen or not (trees out of view, the night mask): none at the first dusk (rule 29)
      px.compile(scene, cam.camera); if (lamps.mask) px.compile(lamps.mask, cam.camera);
      warmFrames = 0; programsAfterWarm = -1;
      return { town: parts[0]?.stats, trees: parts[1]?.stats, houses: houses.length, chunks: chunks.stats };
    },
    applyTiles(msg) {
      if (!farm) return;
      if (msg.farm && (msg.farm.x0 !== farm.farm.x0 || msg.farm.w !== farm.farm.w)) { farm = createFarmTiles(msg.farm); ground.userData.setFarm(farm); crops?.dispose?.(); crops = createCrops(scene, { farm, heightAt, style: o => px.style(o), hk }); debris?.setFarm(farm); }
      farm.apply(msg.patch || []);
    },
    setWeather(kind, o) { weather.set(kind, o); },
    /** Buildings (House Kit): their cut tags, doors and footprints; cutaway(tag) opens one in place (0 = none). */
    get houses() { return houses; },
    get life() { return life; },
    get vehicles() { return vehicles; },
    get projects() { return projects; },
    get birds() { return birds; },
    /** The save's / snapshot's state layer { open, looks }: project pieces + the interior looks follow it. */
    setStateLayer(state) { return projects?.set(state) || false; },
    /** Merge the sim's forest view (snapshot `forest`) and rebuild the chunks whose trees changed. */
    async forest(view, at) {
      if (!world?.forest || !chunks) return;
      const changed = world.forest.merge(view, at);
      await Promise.all([...changed].map(k => { const [cx, cz] = k.split(',').map(Number); return chunks.rebuild(cx, cz); }));
      return changed.size;
    },
    /** A tree falling: a copy of it topples over ~1.4 s away from the farmer, then sinks away (its chunk drew the stump). */
    async fell(key, species, fall = 0) {
      const p = keyPos(key); if (!p) return;
      try {
        const f = await makeForest([{ id: species || 'oak', x: 0, z: 0, rot: 0 }], { quality: 'low', wind, shadows: quality !== 'low', cell: 0 });
        const g = new THREE.Group(); g.name = 'falling tree'; g.position.set(p[0], heightAt(p[0], p[1]), p[1]); g.rotation.y = fall; g.add(f.group);
        px.style(g); scene.add(g); felling.push({ g, f, t: 0 });
      } catch (e) { console.warn('[larkfield] falling tree', e?.message); }
    },
    /** The furniture drawn inside (interiors.js rows: { kind, at, facing, size, h, y, place, id }). */
    get furniture() { return furniture; },
    cutaway(tag = 0) { hk?.cutaway(tag); },
    /** The farmhouse's windows lit whenever it is night (someone is home); 0 = none. */
    litHouse(tag = 0) { hk?.lit(tag); },
    setZoom: id => cam.setZoom(id), zoomStep: d => cam.zoomStep(d),
    screenOf: p => cam.screenOf(p),
    groundAt: (x, y) => cam.groundAt(x, y, heightAt),
    frame(dt, view = {}) {
      const t0 = performance.now();
      t += dt;
      three.info.reset();
      cost.calls = 0; cost.triangles = 0;
      const pos = view.focus?.pos || [0, 0, 0], vel = view.focus?.vel || [0, 0, 0];
      cam.driveSpeed = view.driving ? Math.hypot(vel[0], vel[2]) : 0;
      cam.driving = !!view.driving;
      const snap = cam.update(dt, pos, vel, layout);
      const viewR = Math.max(layout.lowW, layout.lowH / Math.sin(cam.basis.pitch * Math.PI / 180)) * snap.cell * 0.6;
      chunks?.update(snap.pos, vel);
      wind.update(dt);
      const W = weather.update(dt, { camera: cam.camera, snap, layout });
      const boltFlash = life ? life.flashNow : 0;
      const S = sky.update(view.clock || { minute: 720, season: 'spring', day: 1 }, { weather: W.targets.light, flash: Math.max(W.flash, boltFlash), snap, viewRadius: viewR, sim: view.sky });
      ATMOS.set({ fogLight: 0.95 * Math.min(1.2, S.sunI / 2.7 * 0.9 + S.hemiI * 0.35) });   // fog scatters light: pale by day, dim at night
      // overcast: a gloomy day is darker, but the picture keeps its range (bright snow stays white, not grey)
      const exposure = S.exposure * (1 + 0.55 * Math.max(0, 1 - W.targets.light.sun) * (1 - S.night));
      water.update(t, S, { view: cam.basis.VIEW, weather: W.targets, fogColour: scene.fog.color, target: snap.pos });
      if (ground) ground.userData.lf.uLfFocus.value.set(pos[0], pos[1], pos[2]);
      crops?.update(dt);
      if (view.snap?.giants) crops?.setGiants(view.snap.giants);
      debris?.update();
      hk?.night(S.night, (view.clock?.minute ?? 720) / 60 % 24);
      lamps?.update(dt, { x: pos[0], z: pos[2] }, Math.max(S.lamps, W.targets.sky.gloom * 0.7, W.cond.fog * 0.6 || 0), S.windows);
      marker.set(view.act ? { ...view.act, y: heightAt(view.act.centre[0], view.act.centre[1]) } : null);
      marker.update(t);
      const L = life ? life.update(dt, { snap: view.snap, me: view.people?.find(p => p.me)?.pos || null, yaw: view.people?.find(p => p.me)?.yaw || 0, minute: view.clock?.minute ?? 720, t, weather: view.snap?.weather?.kind || 'clear', others: (view.people || []).filter(p => !p.me && p.pos).map(p => [p.pos[0], p.pos[2]]) }) : { flash: 0, glints: [] };
      for (const fl of felling) {
        fl.t += dt;
        const k = Math.min(1, fl.t / 1.4);
        fl.g.children[0].rotation.x = (Math.PI / 2 - 0.08) * k * k;      // falls faster as it goes
        if (fl.t > 2.6) fl.g.position.y -= dt * 1.5;
      }
      for (const fl of felling.filter(x => x.t > 4)) { scene.remove(fl.g); fl.f.dispose?.(); felling.splice(felling.indexOf(fl), 1); }
      fx.update(dt, { ripe: [...(crops?.ripeSpots || []), ...L.glints] });
      if (vehicles) { vehicles.sync(view.snap, view.drawnVehicles || {}); vehicles.update(dt, { lights: Math.max(S.lamps, W.targets.sky.gloom * 0.8, W.cond.fog || 0, (W.cond.rain || 0) > 0.3 ? 0.6 : 0), dark: Math.max(S.night, S.lamps * 0.8), t }); }
      birds?.update(dt, { camera: cam.camera, clock: view.clock, focus: pos });
      if (view.people) people.sync(view.people, pos);
      people.update(dt);
      px.render(scene, cam.camera, snap, { mask: lamps?.mask, tint: S.tint, night: S.night, flash: Math.max(W.flash, boltFlash), litRef: S.litRef, exposure, cost, lights: worldLights(), fog: fogNow(W, view, pos) });
      // shader builds: after ~30 warm frames the program count must not grow (rule 29; reported in stats)
      if (++warmFrames === 30) programsAfterWarm = three.info.programs.length;
      timing.ms = timing.ms * 0.9 + (performance.now() - t0) * 0.1;
      return R.stats();
    },
    /** Loading: wait for these people's bodies, then build every program they need (world + portrait) — no shader
     *  is built in play when someone walks into view or the first dialog opens (rule 29). */
    async settle(ids = []) {
      await Promise.all(ids.map(id => people.ready(id)));
      debris?.update(); await debris?.ready;         // the farm's scrub from the sim's first tiles, built before play
      px.compile(scene, cam.camera);
      const p = ids.map(id => people.get(id)).find(Boolean);
      if (p) portrait.warm(p);
      warmFrames = 0; programsAfterWarm = -1;
    },
    /** The talk portrait: after frame(), while a dialog is open. rect = talkLayout(w, h).portrait (CSS px). */
    drawPortrait(id, rect, frame) {
      const p = people.get(id); if (!p) return false;
      // only the speaker in the picture: the farmer standing in front of them would block the portrait camera
      const hidden = people.group.children.filter(c => c !== p.group && c.visible), shown = p.group.visible;
      for (const c of hidden) c.visible = false;
      p.group.visible = true;                          // a portrait-only body (people.pin) is never drawn in the world
      portrait.draw(p, rect, frame);
      for (const c of hidden) c.visible = true;
      p.group.visible = shown;
      return true;
    },
    /** A portrait for a box the DOM covers (shop keeper, TV presenter): draw it at the box, then copy those pixels into
     *  a canvas inside el (made once). The person needs a body: people.pin(id, look) when they are not near. */
    copyPortrait(id, el, draw = rect => R.drawPortrait(id, rect)) {
      if (!el?.isConnected || (!id && !draw) || (id && !people.get(id))) return false;
      const b = el.getBoundingClientRect(), rect = { x: b.left + el.clientLeft, y: b.top + el.clientTop, w: el.clientWidth, h: el.clientHeight };
      if (rect.w < 8 || rect.h < 8 || b.bottom < 0 || b.top > innerHeight) return false;
      if (!draw(rect)) return false;
      let cv = el.querySelector(':scope > canvas.lf-portrait-copy');
      if (!cv) {
        // over whatever the box shows until then (a silhouette glyph, an item icon)
        cv = document.createElement('canvas'); cv.className = 'lf-portrait-copy'; cv.setAttribute('aria-hidden', 'true');
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        cv.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;border-radius:inherit;image-rendering:pixelated';
        el.append(cv);
      }
      const dpr = layout.dpr, w = Math.round(rect.w * dpr), h = Math.round(rect.h * dpr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cv.getContext('2d').drawImage(three.domElement, Math.round(rect.x * dpr), Math.round(rect.y * dpr), w, h, 0, 0, w, h);
      return true;
    },
    /** A farm animal's portrait (the Animals screen): its drawn body alone, framed by its size, copied into el. */
    copyAnimal(id, el) {
      const a = life?.animalAt(id); if (!a?.group) return false;
      const k = a.group.children[0]?.name || '', small = /hen|duck|rabbit|chicken/.test(a.group.name + k) || (life.kindOf?.(id) && ['chicken', 'duck', 'rabbit'].includes(life.kindOf(id)));
      const F = small ? { height: 0.22, dist: 1.5, side: 0.7 } : { height: 0.95, dist: 4.4, side: 1.6 };
      return R.copyPortrait(null, el, rect => {
        const hide = [...people.group.children, ...life.root.children].filter(c => c !== a.group && c.visible);
        for (const c of hide) c.visible = false;
        const was = a.group.visible; a.group.visible = true;          // shut in its building: still in the picture
        // the portrait frames a person from the way they face; an animal's body faces its group's +z
        portrait.draw({ group: a.group }, rect, F);
        a.group.visible = was;
        for (const c of hide) c.visible = true;
        return true;
      });
    },
    /** testers: what the main view draws now, by the scene's top groups (visible meshes in the frustum × their materials) */
    drawsBy() {
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.camera.projectionMatrix, cam.camera.matrixWorldInverse));
      const out = {};
      const walk = (o, key, depth) => {
        if (!o.visible) return;
        if ((o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine) && o.layers.test(cam.camera.layers) && (!o.frustumCulled || fr.intersectsObject(o))) {
          const n = Array.isArray(o.material) ? Math.max(1, o.geometry?.groups?.length || o.material.length) : 1;
          out[key] = (out[key] || 0) + n;
        }
        for (const c of o.children) walk(c, depth < 3 || (key.includes('farm debris') && depth < 5) ? key + '/' + (c.name || c.type) : key, depth + 1);
      };
      for (const c of scene.children) walk(c, c.name || c.type, 1);
      return Object.fromEntries(Object.entries(out).sort((x, y) => y[1] - x[1]));
    },
    stats() {
      const p = three.info.programs?.length ?? 0;
      return { calls: cost.calls, triangles: cost.triangles, frameCalls: three.info.render.calls, ms: +timing.ms.toFixed(2), programs: p, newPrograms: programsAfterWarm < 0 ? null : p - programsAfterWarm, low: layout ? [layout.lowW, layout.lowH] : null, pix: layout?.pix, cell: cam.snap?.cell, zoom: cam.zoomId, zoomM: +cam.zoomMetres.toFixed(1), chunks: chunks?.stats, crops: crops?.stats, debris: debris?.stats, lamps: lamps?.stats, life: life?.stats, vehicles: vehicles?.stats, projects: projects ? { pieces: projects.stats.pieces, version: projects.stats.version } : null, birds: birds?.stats, falling: felling.length, people: people.stats, weather: weather.kind, night: sky.state?.night };
    },
  };
  return R;
}
