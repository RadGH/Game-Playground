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
//   R.drawPortrait(personId, rect)      while talking, right after frame(): the 3D portrait into talkLayout().portrait
//   R.people.gesture(id, name)          a line's {g:…} gesture (people.js GESTURE_MAP)
//   R.setWeather(kind, { seconds })     clear | cloudy | rain | storm | fog | snow | heatwave | drought | windy
//   R.applyTiles(msg)                   a `tiles` DOWN message (farm + patch): ground texels + crops
//   R.fx.soil / water / pop             small effects at a tile (on `ev` messages)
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
import { createMarker } from './marker.js';
import { createFx } from './fx.js';
import { buildTown, buildTrees, buildWater } from './world-build.js';
import { createPeople } from './people.js';
import { createPortrait } from './portrait.js';

export async function createRenderer({ canvas, data, quality = 'medium', tune = null } = {}) {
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
  let world = null, farm = null, crops = null, lamps = null, chunks = null, ground = null;
  let layout = null, t = 0, warmFrames = 0, programsAfterWarm = -1;
  const cost = { calls: 0, triangles: 0 }, timing = { ms: 0 };

  function resize() {
    const w = canvas.parentElement?.clientWidth || innerWidth, h = canvas.parentElement?.clientHeight || innerHeight;
    layout = px.resize(w, h, Math.min(devicePixelRatio || 1, 3));
    return layout;
  }
  addEventListener('resize', resize);
  resize();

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
      const root = new THREE.Group(); root.name = 'world'; scene.add(root);
      chunks = createChunks(root, { size: 64, bounds: src.bounds, build: (cx, cz) => {
        const m = groundChunk({ x0: cx * 64, z0: cz * 64, size: 64, res: 1, heightAt: src.heightAt, surfaceAt: src.surfaceAt }, ground);
        px.style(m);
        m.userData.dispose = () => m.geometry.dispose();
        return m;
      } });
      const at = src.spawn ? [src.spawn[0], heightAt(...src.spawn), src.spawn[1]] : [0, 0, 0];
      await chunks.fill(at);
      const parts = await Promise.all([buildTown(src, { quality }), buildTrees(src, { quality, wind })]);
      for (const p of parts) if (p) root.add(p.group);
      root.add(buildWater(src, water));
      crops = createCrops(scene, { farm, heightAt });
      lamps = createLamps(scene, { spots: src.lamps || [], quality, windowUniform: parts[0]?.windowUniform || null });
      px.style(scene);
      weather.warm();
      cam.jump(at);
      // build every program now, seen or not (trees out of view, the night mask): none at the first dusk (rule 29)
      px.compile(scene, cam.camera); if (lamps.mask) px.compile(lamps.mask, cam.camera);
      warmFrames = 0; programsAfterWarm = -1;
      return { town: parts[0]?.stats, trees: parts[1]?.stats };
    },
    applyTiles(msg) {
      if (!farm) return;
      if (msg.farm && (msg.farm.x0 !== farm.farm.x0 || msg.farm.w !== farm.farm.w)) { farm = createFarmTiles(msg.farm); ground.userData.setFarm(farm); crops?.dispose?.(); crops = createCrops(scene, { farm, heightAt }); }
      farm.apply(msg.patch || []);
    },
    setWeather(kind, o) { weather.set(kind, o); },
    setZoom: id => cam.setZoom(id), zoomStep: d => cam.zoomStep(d),
    screenOf: p => cam.screenOf(p),
    groundAt: (x, y) => cam.groundAt(x, y, heightAt),
    frame(dt, view = {}) {
      const t0 = performance.now();
      t += dt;
      three.info.reset();
      cost.calls = 0; cost.triangles = 0;
      const pos = view.focus?.pos || [0, 0, 0], vel = view.focus?.vel || [0, 0, 0];
      cam.driving = !!view.driving;
      const snap = cam.update(dt, pos, vel, layout);
      const viewR = Math.max(layout.lowW, layout.lowH / Math.sin(cam.basis.pitch * Math.PI / 180)) * snap.cell * 0.6;
      chunks?.update(snap.pos, vel);
      wind.update(dt);
      const W = weather.update(dt, { camera: cam.camera, snap, layout });
      const S = sky.update(view.clock || { minute: 720, season: 'spring', day: 1 }, { weather: W.targets.light, flash: W.flash, snap, viewRadius: viewR, sim: view.sky });
      ATMOS.set({ fogLight: 0.95 * Math.min(1.2, S.sunI / 2.7 * 0.9 + S.hemiI * 0.35) });   // fog scatters light: pale by day, dim at night
      // overcast: a gloomy day is darker, but the picture keeps its range (bright snow stays white, not grey)
      const exposure = S.exposure * (1 + 0.55 * Math.max(0, 1 - W.targets.light.sun) * (1 - S.night));
      water.update(t, S, { view: cam.basis.VIEW, weather: W.targets, fogColour: scene.fog.color, target: snap.pos });
      if (ground) ground.userData.lf.uLfFocus.value.set(pos[0], pos[1], pos[2]);
      crops?.update();
      lamps?.update(dt, { x: pos[0], z: pos[2] }, Math.max(S.lamps, W.targets.sky.gloom * 0.7, W.cond.fog * 0.6 || 0), S.windows);
      marker.set(view.act ? { ...view.act, y: heightAt(view.act.centre[0], view.act.centre[1]) } : null);
      marker.update(t);
      fx.update(dt, { ripe: crops?.ripeSpots || [] });
      if (view.people) people.sync(view.people, pos);
      people.update(dt);
      px.render(scene, cam.camera, snap, { mask: lamps?.mask, tint: S.tint, night: S.night, flash: W.flash, litRef: S.litRef, exposure, cost });
      // shader builds: after ~30 warm frames the program count must not grow (rule 29; reported in stats)
      if (++warmFrames === 30) programsAfterWarm = three.info.programs.length;
      timing.ms = timing.ms * 0.9 + (performance.now() - t0) * 0.1;
      return R.stats();
    },
    /** Loading: wait for these people's bodies, then build every program they need (world + portrait) — no shader
     *  is built in play when someone walks into view or the first dialog opens (rule 29). */
    async settle(ids = []) {
      await Promise.all(ids.map(id => people.ready(id)));
      px.compile(scene, cam.camera);
      const p = ids.map(id => people.get(id)).find(Boolean);
      if (p) portrait.warm(p);
      warmFrames = 0; programsAfterWarm = -1;
    },
    /** The talk portrait: after frame(), while a dialog is open. rect = talkLayout(w, h).portrait (CSS px). */
    drawPortrait(id, rect) { const p = people.get(id); if (p) portrait.draw(p, rect); return !!p; },
    stats() {
      const p = three.info.programs?.length ?? 0;
      return { calls: cost.calls, triangles: cost.triangles, frameCalls: three.info.render.calls, ms: +timing.ms.toFixed(2), programs: p, newPrograms: programsAfterWarm < 0 ? null : p - programsAfterWarm, low: layout ? [layout.lowW, layout.lowH] : null, pix: layout?.pix, cell: cam.snap?.cell, zoom: cam.zoomId, chunks: chunks?.stats, crops: crops?.stats, lamps: lamps?.stats, people: people.stats, weather: weather.kind, night: sky.state?.night };
    },
  };
  return R;
}
