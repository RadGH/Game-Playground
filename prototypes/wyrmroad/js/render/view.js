// Wyrmroad's 3D view (the render contract in docs/ARCH.md):
//
//   const view = await createView({ canvas, data, quality: 'high' | 'low', T });   // bodies: js/render/hd.js (Tabard, fal, giants)
//   await view.setChapter('millbrook');     // builds the street + backdrop and every body the chapter needs
//   view.update(G, alpha, dtReal);          // every animation frame: actors, props, shots, zones, camera, draw
//   view.handle(events);                    // fx, one-shot clips, damage numbers for this frame's events
//   view.project(x, y, z) → { x, y, visible }   // world → CSS px in the canvas
//   view.scenic(true);                      // story scenes: slow pan over the chapter, no actors
//   view.setLocalPids(session.localPids);   // xp/gold labels only for this device's heroes
//   view.resize(); view.dispose();
//   const p = await createPreview(canvas, { data });  p.setHero({ cls, gear, preset }); p.setAnim('cheer'); p.spin(true); p.setFocus('face')
//   const url = await renderPortrait({ hero: { cls, gear, preset } } | { who: speakerId | foeId | bossId }, { size: 128, data });
//   portraitSpec(data, speakerId | foeId)   → { who } for renderPortrait (story speakers, bosses, foes), null if unknown
//
// Side camera, ~12° above the road, fitting `T.viewWidth` metres of road to the canvas width (≥ 10 m on a narrow phone,
// where it follows the drawn heroes inside the locked screen). It follows the DRAWN camX (rule 51) and shakes on heavy
// hits and while `G.quakeT > 0`. Lights are made once and only re-coloured (rule 29).
import * as THREE from 'three';
import { createActors, HERO_COLORS } from './actors.js';
import { buildTheme } from './themes.js';
import { createFx } from './fx.js';
import { createProps } from './props.js';
import { createSpellLook } from './spell-look.js';
import { skyTex } from './kit.js';
import { portraitWho } from './hd-map.js';
import { trackTextureFilter } from '../../../../shared/texfilter.js';

export { HERO_COLORS };

/**
 * R6.5: the scene's per-frame matrix pass skips a pool's hidden members. fx, props and the Spell Kit keep hundreds of
 * pooled meshes / sprites under their roots (~970 in a fight), almost all hidden; three.js would still walk and multiply
 * every one of them every frame. Shown again, a member's own matrix is rebuilt that frame (its matrixAutoUpdate sets
 * matrixWorldNeedsUpdate), and the roots never move, so nothing is ever drawn with a stale matrix.
 */
export function skipHidden(root) {
  if (!root || root.userData.wySkipHidden) return root;
  root.userData.wySkipHidden = true;
  root.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    for (const c of this.children) if (c.visible && (c.matrixWorldAutoUpdate === true || force === true)) c.updateMatrixWorld(force);
  };
  return root;
}
const DEFAULT_T = { viewWidth: 17, camHeight: 3.2, camDistance: 15, reviveTime: 2, downTime: 6 };

// R7: the person standing at a choice in the street (a spot's `who`: Hobb's toll-man, Grell at his boat) — a story person
// drawn by the actors like the stage's cast, facing the road; gone once the choice is answered. Stable objects per spot.
const spotMen = new Map();
function spotPeople(G) {
  const out = [];
  for (const p of G?.props || []) {
    if (p.type !== 'spot' || !p.who || p.used) continue;
    let e = spotMen.get(p.id);
    if (!e || e.who !== p.who || e.ch !== G.ch?.id) {
      const sp = G.data?.story?.speakers?.[p.who] || spotData?.story?.speakers?.[p.who];
      const kind = sp?.boss || p.who;
      e = { id: 'spot-' + p.id, who: p.who, ch: G.ch?.id, ...(sp?.look ? { side: 'npc', speaker: p.who } : { side: 'foe', kind }), team: 0, x: p.x, y: 0, z: p.z, px: p.x, py: 0, pz: p.z,
        dir: -1, state: 'idle', anim: 'idle', hp: 1, max: 1, invT: 0, freezeT: 0, burnT: 0, slowT: 0, npc: true };
      spotMen.set(p.id, e);
    }
    e.x = e.px = p.x; e.z = e.pz = p.z;
    const h = G.heroes?.find(x => x.state !== 'gone'); if (h) e.dir = h.x < p.x ? -1 : 1;
    out.push(e);
  }
  return out;
}
let spotData = null;
// Graphics tiers (R9.2): High — full bodies and streets, 2048 shadows, up to 1.75 pixels per screen pixel; Medium — the
// same bodies and streets, 1024 shadows, one pixel per screen pixel (a sharp desktop screen draws up to 3× fewer); Low —
// the light bodies and streets, no shadows, no smoothing of edges. Parts take 'high' for Medium (only Low thins them).
const partsQ = q => (q === 'low' ? 'low' : 'high');
const PIXELS = { high: 1.75, medium: 1, low: 1 };
const SHADOW = { high: 2048, medium: 1024, low: 1024 };
export async function createView({ canvas, data, quality = 'high', T = null }) {
  if (!PIXELS[quality]) quality = 'high';
  const low = quality === 'low';
  spotData = data;   // R7: spot people read the story speakers (the online mirror has no G.data)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = skyTex([[0, '#3a4a6a'], [1, '#c8a888']]);
  scene.fog = new THREE.Fog(0xc8a888, 30, 260);
  const texKeep = trackTextureFilter(scene);   // Settings → Textures (O9): painted pictures crisp or smooth, live
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 900);

  // the light rig: made once, re-coloured per chapter, never added/removed/hidden mid-game
  const hemi = new THREE.HemisphereLight(0xbfd0ff, 0x6a5040, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd8a8, 2.4);
  sun.castShadow = !low; sun.shadow.mapSize.set(SHADOW[quality], SHADOW[quality]); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 10, bottom: -10, near: 1, far: 70 });
  scene.add(sun, sun.target);
  const lamps = [new THREE.PointLight(0xffb060, 0, 16, 1.6), new THREE.PointLight(0xffb060, 0, 16, 1.6)];
  for (const l of lamps) scene.add(l);

  // the parts that depend on quality (body detail, outlines, effect counts) are rebuilt when quality changes
  let actors, fx, props, partsQuality = null;
  let look = null;   // R5: the Spell Kit look (made below, once)
  function makeParts(q) {
    if (actors) { actors.clear(); scene.remove(actors.root); fx.dispose(); props.clear(); scene.remove(props.root); }
    actors = createActors({ scene, data, quality: partsQ(q), camera });
    fx = createFx({ scene, data, quality: partsQ(q), camera, size: () => ({ w: cam.w, h: cam.h }) });
    props = createProps({ scene, data, quality: partsQ(q), fx });
    skipHidden(fx.root); skipHidden(props.root);
    if (look) fx.useSpellKit(look);
    partsQuality = partsQ(q);
  }
  makeParts(quality);
  // R5: spells, shots and boss areas on the Spell Kit (js/render/spell-look.js); until it loads (or if it cannot) fx.js
  // draws them the old way
  createSpellLook({ THREE, scene, camera, renderer, data, quality, onShake: k => { cam.shake = Math.max(cam.shake, Math.min(0.4, k)); } })
    .then(l => { look = l; if (l) { fx.useSpellKit(l); scene.traverse(o => { if (o.name === 'spellkit') skipHidden(o); }); } }).catch(e => console.warn('[wyrmroad] spell look', e?.message));
  /** Quality from the settings: shadows and sharpness change at once; bodies, outlines and street detail on the next chapter load. */
  function applyQuality(q) {
    if (!PIXELS[q]) return;
    quality = q; const lowNow = q === 'low';
    renderer.shadowMap.enabled = !lowNow; sun.castShadow = !lowNow;
    if (!lowNow && sun.shadow.mapSize.x !== SHADOW[q]) { sun.shadow.mapSize.set(SHADOW[q], SHADOW[q]); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });   // a settings change, not mid-fight
    cam.w = 0; resize();
  }
  let theme = null, themeId = null, chapterId = null, loading = null, lastG = null, flyer = null;
  const cam = { x: 8, shake: 0, t: 0, scenic: false, scenicT: 0, w: 1, h: 1, width: 17, shot: null };
  let tun = T || DEFAULT_T;
  const timing = { actors: 0, world: 0, render: 0 };   // smoothed ms per frame: sync, world update, renderer.render

  function resize() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    if (w === cam.w && h === cam.h) return;
    cam.w = w; cam.h = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXELS[quality] || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    fitCamera();
  }
  /** Fit the road: viewWidth metres across at the middle of the street (z = 0); narrower (≥ 10 m) on a portrait phone. */
  function fitCamera() {
    const V = tun.viewWidth || 17, aspect = cam.w / cam.h, dist = tun.camDistance || 15;
    // Heroes at least ~70 px tall: a hero's height on screen is 1.75 m × canvas width ÷ road width, so the road width
    // is at most width/40 px-metres (≥ 8 m). A wide desktop keeps the whole locked screen (viewWidth) and the tuning's
    // own camera; a portrait or short canvas ("narrow") follows the heroes and frames the depth strip to its height.
    cam.width = Math.max(aspect < 0.7 ? 7.5 : 8, Math.min(V, cam.w / 48));   // R6.6: a portrait phone 7.5 m (heroes ~90 px tall)     // /48 not /40: the narrow camera sits higher, so the road is a little farther than the fit point
    cam.narrow = cam.width < V - 0.01 || aspect < 1.2;
    if (!cam.narrow) { cam.pitch = null; cam.lookY = 1.4; }
    // R6.6: a portrait phone looks down steeper (31°) so the street and the houses / trees behind it fill the picture
    // and the sky is only a strip at the top (R0: the street was the bottom fifth); a squarer narrow canvas 24°
    else cam.pitch = THREE.MathUtils.degToRad(aspect < 0.7 ? 31 : aspect < 1 ? 27 : 22);
    const ch0 = cam.pitch == null ? (tun.camHeight || 3.2) : dist * Math.tan(cam.pitch);
    const D = Math.hypot(dist, ch0), hf = Math.atan((cam.width / 2) / D), vh = Math.atan(Math.tan(hf) / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * vh);
    camera.updateProjectionMatrix();
    if (cam.narrow) {
      // the bottom edge of the picture meets the ground a little past the road's front lip (z ≈ 5), so the street fills
      // the canvas from the bottom up and the backdrop takes the rest — no empty foreground
      const camY = (dist - (aspect < 0.7 ? 7 : 5)) * Math.tan(cam.pitch + vh);   // R6.6: on a portrait phone the verge in front shows too, so the road sits higher
      cam.lookY = Math.max(1.0, Math.min(6.5, camY - ch0));
    }
  }

  function placeCamera(G, dt) {
    if (cam.shot) {
      // a directed shot (story stage, review pages): the director owns the camera; the light rig follows its target
      const s = cam.shot;
      if (s.fov && Math.abs(camera.fov - s.fov) > 1e-3) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
      camera.position.set(s.pos[0], s.pos[1], s.pos[2]); camera.lookAt(s.target[0], s.target[1], s.target[2]);
      cam.x = s.target[0];
      const sd = theme?.env.sunDir || [-0.5, 0.8, 0.6];
      sun.position.set(cam.x + sd[0] * 30, sd[1] * 30, sd[2] * 30); sun.target.position.set(cam.x, 0, -1); sun.target.updateMatrixWorld();
      lamps[0].position.set(cam.x - 5, 2.6, -3.2); lamps[1].position.set(cam.x + 5.5, 2.6, -3.2);
      return;
    }
    const V = tun.viewWidth || 17, dist = tun.camDistance || 15, lookY = cam.lookY ?? 1.4;
    const ch = cam.pitch == null ? (tun.camHeight || 3.2) : dist * Math.tan(cam.pitch);   // portrait: steeper, so the street has depth
    let want;
    if (cam.scenic) {
      cam.scenicT += dt;
      const len = G?.ch?.length || theme?.length || 150, span = Math.max(20, len - 10);
      const u = (cam.scenicT * 1.1) % (span * 2);
      want = 5 + (u < span ? u : span * 2 - u);
      cam.x += (want - cam.x) * Math.min(1, dt * 2);
    } else if (G) {
      want = G.camX;
      if (cam.width < V - 0.01) {   // narrow screen: follow the drawn heroes inside the locked screen
        const up = G.heroes.filter(h => h.state !== 'gone');
        if (up.length) {
          let s = 0; for (const h of up) { const a = actors.get(h.id); s += a ? a.group.position.x : h.x; }
          const slack = (V - cam.width) / 2;
          want = Math.max(G.camX - slack, Math.min(G.camX + slack, s / up.length));
        }
      }
      cam.x += (want - cam.x) * (1 - Math.exp(-dt * 7));
    }
    if (G && G.quakeT > 0) cam.shake = Math.max(cam.shake, 0.12);
    if (view.options?.shake === false) cam.shake = 0;          // the player turned screen shake off
    const sx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0, sy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 0.7 : 0;
    cam.shake = Math.max(0, cam.shake - dt * 1.6);
    camera.position.set(cam.x + sx, lookY + ch + sy, dist);
    camera.lookAt(cam.x + sx * 0.5, lookY, 0);
    // light rig follows the screen
    const sd = theme?.env.sunDir || [-0.5, 0.8, 0.6];
    sun.position.set(cam.x + sd[0] * 30, sd[1] * 30, sd[2] * 30);
    sun.target.position.set(cam.x, 0, -1); sun.target.updateMatrixWorld();
    lamps[0].position.set(cam.x - 5, 2.6, -3.2); lamps[1].position.set(cam.x + 5.5, 2.6, -3.2);
  }

  /** A chapter id, or `stage:<theme>` — a theme's street on its own (story scenes set in a place that is not a chapter). */
  function chapterFor(id) {
    const ch = data.chapters.chapters.find(c => c.id === id);
    if (ch) return ch;
    if (typeof id === 'string' && id.startsWith('stage:')) {
      const th = id.slice(6), like = data.chapters.chapters.find(c => c.theme === th);
      return { id, name: like?.name || th, theme: th, length: like?.length || 160, sections: [], seedOf: like || null };
    }
    return data.chapters.chapters[0];
  }
  async function setChapter(id) {
    const ch = chapterFor(id);
    if (chapterId === ch.id && theme) return;
    chapterId = ch.id;
    const job = (async () => {
      const chIndex = Math.max(0, data.chapters.chapters.indexOf(ch.seedOf || ch));
      const next = await buildTheme(ch.theme, { length: ch.length, chIndex, quality, chapter: ch });   // quality read now: a change applies here
      if (chapterId !== ch.id) { next.dispose(); return; }
      if (theme) { scene.remove(theme.group); theme.dispose(); }
      if (partsQuality !== partsQ(quality)) makeParts(quality);
      theme = next; themeId = ch.theme; scene.add(theme.group);
      const env = theme.env;
      scene.background = env.sky; scene.fog.color.set(env.fog[0]); scene.fog.near = env.fog[1]; scene.fog.far = env.fog[2];
      hemi.color.set(env.hemi[0]); hemi.groundColor.set(env.hemi[1]); hemi.intensity = env.hemi[2];
      sun.color.set(env.sun[0]); sun.intensity = env.sun[1];
      sun.shadow.intensity = env.shadow ?? 1; scene.backgroundIntensity = env.skyK ?? 1;   // R6b.3: overcast → soft shadows, a darker sky
      for (const l of lamps) { l.color.set(env.lamp[0]); l.intensity = env.lamp[1]; }
      renderer.toneMappingExposure = env.exposure || 1.08;
      fx.clear(); props.clear(); actors.clear(); look?.clear();
      cam.x = 8; cam.scenicT = 0;
      const warm = await actors.preload(ch, lastG?.heroes || []);
      try { await props.preload(); } catch (err) { console.error('wyrmroad: road props', err); }   // R5: the kit's crate, loot sack, food, road weapons
      // a chapter with Ossmara's fire: her stone back, which surges through the ground behind the street as the road cracks
      // and burns (fx-acts.js) — built now so its first pass compiles nothing
      if (ch.sky && !flyer) {
        try { const hd = await import('./hd.js'); const b = await hd.buildHd({ type: 'giant', giant: 'serpent', mood: 'ally' }, { low: quality === 'low' }); b.obj.scale.setScalar(7 / b.h); b.loop('idle'); flyer = b; } catch (err) { console.error('wyrmroad: Ossmara (sky fire)', err); }
      }
      fx.acts.setFlyer(ch.sky && flyer ? { obj: flyer.obj, update: dt => flyer.update(dt) } : null);
      if (ch.sky && flyer) { flyer.obj.visible = true; flyer.obj.position.set(cam.x, 8, -12); }
      // shader warm-up: every pooled effect and one body per foe kind are compiled now, not on their first hit
      fx.warm(true); props.warm(true); look?.warm();
      try { await renderer.compileAsync(scene, camera); } catch { /* older drivers: compiled on first draw */ }
      fx.warm(false); props.warm(false); warm?.done(); if (flyer) flyer.obj.visible = false;
    })();
    loading = job;
    await job;
    if (loading === job) loading = null;
  }

  function draw() { texKeep.tick(); renderer.render(scene, camera); }

  const view = {
    renderer, scene, camera,
    get actors() { return actors; }, get fx() { return fx; }, get props() { return props; },
    /** the Spell Kit look (spell-look.js) once loaded — tests and shot scripts read it */
    get look() { return look; },
    /** Set by the UI: { shake, damageNumbers, quality }. Read every frame. */
    options: { shake: true, damageNumbers: true, quality },
    get chapter() { return chapterId; },
    /** The street being drawn (its id, kit stats: R6 checks). */
    get theme() { return theme; },
    get loading() { return !!loading; },
    setChapter,
    /** The pids this device plays (session.localPids): only their xp/gold pops up. */
    setLocalPids(pids) { fx.setLocalPids(pids); },
    setTuning(t) { tun = t || DEFAULT_T; fitCamera(); },
    /** Every animation frame. Builds the chapter on its own if G is on a different one. */
    update(G, alpha = 1, dt = 1 / 60) {
      dt = Math.min(0.1, Math.max(0, dt));
      const op = view.options || {};
      fx.showDamage = op.damageNumbers !== false;
      if (op.quality && op.quality !== quality) applyQuality(op.quality);
      cam.t += dt;
      if (G) { lastG = G; if (G.T && G.T !== tun) { tun = G.T; fitCamera(); } }
      if (G && G.ch && G.ch.id !== chapterId) setChapter(G.ch.id);
      resize();
      const t0 = performance.now();
      if (G && !cam.scenic && !loading) {
        actors.sync(G, alpha, dt, spotPeople(G));
        props.sync(G, dt);
        fx.sync(G, alpha, dt, actors);
        look?.sync(G, dt);
      }
      const t1 = performance.now();
      placeCamera(G, dt);
      if (theme) theme.update(dt, cam.t, cam.x, G?.quakeT || 0, camera);
      fx.update(dt, camera);
      if (look) { look.setShake(op.shake); look.update(cam.scenic ? 0 : dt); }
      const t2 = performance.now();
      draw();
      const t3 = performance.now(), k = 0.05;
      timing.actors += (t1 - t0 - timing.actors) * k; timing.world += (t2 - t1 - timing.world) * k; timing.render += (t3 - t2 - timing.render) * k;
    },
    handle(events) {
      if (!events || !events.length || cam.scenic) return;
      actors.handle(events, lastG);
      if (lastG?.cinematic) return;            // a story stage: gestures only (no swing trails, no shake)
      fx.handle(events, lastG, actors);
      look?.handle(events, lastG, actors);
      for (const ev of events) {
        if (ev.type === 'hit' && (ev.heavy || ev.crit)) cam.shake = Math.max(cam.shake, ev.heavy ? 0.16 : 0.08);
        else if (ev.type === 'perfect' && ev.dodge) cam.shake = Math.max(cam.shake, 0.1);
        else if (ev.type === 'land' && ev.hard) cam.shake = Math.max(cam.shake, 0.06);
        else if (ev.type === 'kill' && ev.boss) cam.shake = Math.max(cam.shake, 0.35);
        else if (ev.type === 'zoneHit' && ev.r >= 3) cam.shake = Math.max(cam.shake, 0.14);
        else if (ev.type === 'quake' || ev.type === 'bossPhase') cam.shake = Math.max(cam.shake, 0.3);
        else if (ev.type === 'zoneHit' && /^skyfire/.test(ev.look || '')) cam.shake = Math.max(cam.shake, 0.32);
        else if (ev.type === 'zoneHit' && ['handslam', 'quake', 'claw', 'sweep', 'toll'].includes(ev.look)) cam.shake = Math.max(cam.shake, 0.2);
        else if (ev.type === 'expose' && ev.on) cam.shake = Math.max(cam.shake, 0.3);
        else if (ev.type === 'gust') cam.shake = Math.max(cam.shake, 0.08);
      }
    },
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * cam.w, y: (-v.y * 0.5 + 0.5) * cam.h, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    resize() { cam.w = 0; resize(); },
    /**
     * A directed camera: `{ pos: [x, y, z], target: [x, y, z], fov? }` (degrees, vertical), or null to give the camera
     * back to the game. While set, actors are drawn from whatever G is passed to update (the story stage passes its own).
     */
    setShot(shot) {
      const was = !!cam.shot;
      cam.shot = shot || null;
      if (cam.shot) { if (cam.scenic) view.scenic(false); }
      else if (was) { cam.w = 0; resize(); }      // the game's own fov and framing come back
    },
    get shot() { return cam.shot; },
    /** The canvas size in CSS px (the story director frames its shots to it). */
    get size() { return { w: cam.w, h: cam.h }; },
    /** Shake the camera now (story moments: a bell, a roar). */
    shake(k = 0.2) { cam.shake = Math.max(cam.shake, k); },
    /** Named spots the street marks for story moments (the Great Bell…): { name: [x, y, z] }. */
    get marks() { return theme?.marks || {}; },
    scenic(on) {
      cam.scenic = !!on; cam.scenicT = 0;
      actors.setVisible(!on); fx.setVisible(!on); props.setVisible(!on);
      if (!on && lastG) cam.x = lastG.camX;
    },
    /** Render one frame without a game (title backdrops, story scenes before a fight starts). */
    frame(dt = 1 / 60) { view.update(null, 1, dt); },
    stats() { return { timing: { ...timing }, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length || 0, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
    dispose() {
      actors.clear(); fx.dispose(); props.clear();
      if (theme) { scene.remove(theme.group); theme.dispose(); theme = null; }
      renderer.dispose();
    },
  };
  resize();
  return view;
}

// ------------------------------------------------------------------------------------------------ preview
/**
 * One character on a small stage (creator, bag paper-doll, review pages).
 *   const p = await createPreview(canvas, { data });
 *   p.setHero({ cls, gear, preset })   a hero: looks from the Tabard preset, gear drawn on top (hd-map.js heroTabard)
 *   p.setWho(id)                       a story person / foe / boss by id
 *   p.setAnim('cheer'); p.spin(true); p.setYaw(r); p.setFocus('face' | 'body'); p.dispose()
 * A change of face or hair only (same body and gear) restyles the body in place — no rebuild (the creator's rows).
 * setFocus('face'): the camera glides in to the head and shoulders (the creator's Face and Hair tabs); 'body': whole.
 */
export async function createPreview(canvas, { data = null, quality = 'high', background = null } = {}) {
  const low = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !background });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = !low;
  const scene = new THREE.Scene();
  if (background) scene.background = new THREE.Color(background);
  const texKeep = trackTextureFilter(scene);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x6a5040, 1.3));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-2.5, 4, 4); key.castShadow = !low; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 12 });
  const rim = new THREE.DirectionalLight(0x9fc0ff, 1.2); rim.position.set(3, 2.5, -3);
  scene.add(key, rim);
  // the stage: a round plinth of warm stone with a brass rim
  const stage = new THREE.Group(); scene.add(stage);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.14, 40), new THREE.MeshStandardMaterial({ color: 0x8a7462, roughness: 0.85 })); top.position.y = -0.07; top.receiveShadow = true; stage.add(top);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.028, 6, 48), new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.4, metalness: 0.6 })); band.rotation.x = Math.PI / 2; band.position.y = -0.005; stage.add(band);
  const holder = new THREE.Group(); stage.add(holder);
  let body = null, wantKey = '', spinning = false, yaw = 0.35, anim = 'idle', raf = 0, disposed = false, last = performance.now();
  let focus = 'body', camK = 0;                          // 0 = whole body, 1 = head and shoulders (eased between)
  const _head = new THREE.Vector3();
  function resize() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function frameCamera() {
    const H = 1.8, aspect = camera.aspect || 1;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const need = Math.max(H * 1.32, (H * 0.95) / aspect), d = (need / 2) / Math.tan(vfov / 2);
    // the head: the Tabard head bone when there is one (its height and how far forward it leans), else ~1.6 m
    let hy = H * 0.88, hz = 0;
    const hb = body?.tabard?.bones?.Head || body?.tabard?.bones?.head;
    if (hb) { hb.getWorldPosition(_head); hy = _head.y; hz = _head.z * 0.5; }
    // head and shoulders with room above the hair: the stage's own buttons sit over its top edge (a short, wide phone stage)
    const span = 0.8, dh = Math.max(span / 2 / Math.tan(vfov / 2), (span * 0.62) / aspect / Math.tan(vfov / 2));
    const k = camK * camK * (3 - 2 * camK);
    camera.position.set(0, H * 0.6 + (hy + 0.12 - H * 0.6) * k, d + (dh + hz - d) * k);
    camera.lookAt(0, H * 0.5 + (hy + 0.08 - H * 0.5) * k, hz * k);   // (the Head bone sits at the skull's base: aim above it)
  }
  function loop() {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (canvas.clientWidth && (canvas.width !== Math.round(canvas.clientWidth * renderer.getPixelRatio()))) resize();
    if (spinning) yaw += dt * 0.6;
    holder.rotation.y = yaw;
    camK += ((focus === 'face' ? 1 : 0) - camK) * Math.min(1, dt * 5);
    if (body) body.update(dt);
    frameCamera();
    texKeep.tick(now);
    renderer.render(scene, camera);
  }
  resize(); frameCamera(); loop();
  async function show(entity) {
    const hd = await import('./hd.js'), kit = await hd.loadHdKit();
    if (!kit || disposed) return;
    const s = kit.specFor(data, entity);
    if (!s || s.key === wantKey) return;
    // same body and gear, another face or hair (the creator's rows): restyle in place, no rebuild
    if (body?.setLook && body.baseKey === s.baseKey) { wantKey = s.key; await body.setLook(s.look); return; }
    wantKey = s.key;
    const b = await hd.buildHd(s, { clothDetail: 'high', low });
    if (disposed || wantKey !== s.key) { b.dispose(); return; }
    if (body) { holder.remove(body.obj); body.dispose(); }
    body = b; body.obj.scale.setScalar(1.75 / body.h); holder.add(body.obj);
    body.obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    body.loop(anim === 'idle' || anim === 'ready' || anim === 'walk' ? anim : 'idle');
    if (anim !== 'idle' && anim !== 'ready' && anim !== 'walk') body.play(anim);
  }
  return {
    /** A hero: { cls, gear, preset } (preset: the Tabard look; gear drawn on top). */
    setHero(h) { return show({ side: 'hero', cls: h.cls, gear: h.gear || {}, preset: h.preset || null, pickup: h.pickup || null }); },
    /** A story person, foe or boss by id (as portraits name them). */
    setWho(id) { const e = data && portraitWho(data, { who: id }); return e ? show(e) : Promise.resolve(); },
    setAnim(name = 'idle') {
      anim = name;
      if (!body) return;
      if (name === 'idle' || name === 'ready' || name === 'walk' || name === 'run' || name === 'block' || name === 'guard') body.loop(name);
      else body.play(name);
    },
    spin(on = true) { spinning = !!on; },
    setYaw(r) { yaw = r; },
    /** 'face': the camera glides in to the head and shoulders; 'body': the whole hero. */
    setFocus(f) { focus = f === 'face' ? 'face' : 'body'; },
    get body() { return body; },
    resize() { resize(); frameCamera(); },
    dispose() { disposed = true; cancelAnimationFrame(raf); if (body) body.dispose(); renderer.dispose(); },
  };
}

// ------------------------------------------------------------------------------------------------ portraits
const portraitCache = new Map();
let pr = null;
function portraitRig() {
  if (pr) return pr;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe8ecff, 0x6a5848, 1.4));
  const key = new THREE.DirectionalLight(0xffe6c8, 2.3); key.position.set(-2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xa8c4ff, 1.1); rim.position.set(3, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 40);
  pr = { canvas, renderer, scene, camera, queue: Promise.resolve() };
  return pr;
}

/**
 * A head-and-shoulders portrait from the real 3D model (Tabard or fal; a giant from its head end), as a PNG data URL,
 * cached by its spec. spec: { hero: { cls, gear, preset } } | { who: speaker / foe / boss id }. null when nothing maps.
 */
export function renderPortrait(spec, { size = 128, yaw = 0.42, data = null } = {}) {
  const key = JSON.stringify(spec) + '|' + size + '|' + yaw;
  if (portraitCache.has(key)) return portraitCache.get(key);
  const R = portraitRig();
  const job = R.queue.then(async () => {
    const hd = await import('./hd.js'), kit = await hd.loadHdKit();
    const who = kit && data ? portraitWho(data, spec) : null, s = who && kit.specFor(data, who);
    if (!s) return null;
    const body = await hd.buildHd(s, {});
    const g = new THREE.Group(); g.add(body.obj); R.scene.add(g);
    try {
      body.loop('idle'); body.update(0.01);
      g.rotation.y = s.type === 'giant' ? 0.4 : yaw;
      g.updateMatrixWorld(true);
      R.renderer.setSize(size, size, false); R.camera.aspect = 1; R.camera.updateProjectionMatrix();
      body.obj.updateMatrixWorld(true);
      // the head bone (Tabard / UAL skeleton 'Head'), else the top of the bounding box (a giant: its front, up high)
      let head = null; body.obj.traverse(o => { if (!head && o.isBone && /^head$/i.test(o.name)) head = o; });
      const box = new THREE.Box3().setFromObject(body.obj), H = body.h || (box.max.y - box.min.y);
      const span = s.type === 'giant' ? Math.max(2.6, H * 0.42) : Math.max(0.3, H * 0.3);
      const hp = head ? head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3((box.max.x + box.min.x) / 2, box.max.y - span * 0.45, box.max.z - span * 0.4);
      const cx = hp.x, cy = hp.y - span * 0.08, cz = hp.z;
      const d = (span / 2) / Math.tan(THREE.MathUtils.degToRad(R.camera.fov) / 2) * 1.08;
      R.camera.position.set(cx, cy + span * 0.06, cz + d); R.camera.lookAt(cx, cy, cz);
      R.renderer.render(R.scene, R.camera);
      const c2 = document.createElement('canvas'); c2.width = c2.height = size;
      c2.getContext('2d').drawImage(R.canvas, 0, 0, size, size, 0, 0, size, size);
      return c2.toDataURL('image/png');
    } finally { R.scene.remove(g); body.dispose(); }
  });
  R.queue = job.catch(() => {});
  portraitCache.set(key, job);
  return job;
}
/** Who a story speaker / foe / boss is, as a renderPortrait spec (null: nobody, or a voice with no body). */
export function portraitSpec(data, id) {
  return portraitWho(data, { who: id }) ? { who: id } : null;
}
export { renderItemIcon, itemIconUrl, itemIconHtml, paintItemIcons } from './item-icons.js';
export { createStage } from './stage.js';
