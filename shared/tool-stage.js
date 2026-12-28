// tool-stage — one good-looking 3D stage for the Tools pages (tools overhaul T3, 2026-12-15). Docs: shared/tool-stage.md.
//
// A page keeps its own renderer, scene, camera, orbit controls and render loop; adoptStage() dresses them:
//   - colour space sRGB, ACES tone mapping (unless the page set its own), PCFShadowMap (lessons rule 95: never PCFSoft)
//   - environment light: a soft studio room made in code through PMREM, at a low strength (a soft fill and real reflections on
//     standard materials; the page's own sun and sky light stay)
//   - a sky dome: a gradient from the page's own sky colour (scene.background) at the top to its fog colour at the
//     horizon, so the ground fades into the sky instead of meeting a hard flat colour
//   - optional ground: a soft-edged painted disc (studio pages) — or the page keeps its own
//   - a contact shadow (a soft dark blot under a subject: grounds it even where the sun's shadow falls away)
//   - Reset view (header button + ☰ row; the camera eases back to its home) and fit-to-screen framing by aspect
//   - the page's stats box folded into one small collapsed pill ("60 fps · 26 draws")
//   - Quality Low / Medium / High in ☰ (pixel ratio + shadows; kept per device) and Full screen in ☰
//
//   import { adoptStage } from '../shared/tool-stage.js';
//   const stage = adoptStage({ THREE, renderer, scene, camera, controls, el: stageEl, id: 'treekit', stats: '#stats' });
//   stage.setHome(position, target)   // the view Reset returns to (or stage.fit(object) frames it and makes it home)
//
// Pure helpers (unit tested): fitDistance, fitView, qualityOf, pixelRatioFor, statLine, readQuality.
// Scale figure: createScaleFigure({ THREE, renderer, camera, scene }) -> { make(), ready } — a Tabard traveller standing
// 1.8 m tall, baked into a still pose (no skinning per copy: cheap to repeat), a capsule until it has loaded.
import { currentHeader } from './tool-header.js';

export const QUALITY = {
  low: { label: 'Low', ratio: 1, shadows: false },
  medium: { label: 'Medium', ratio: 1.5, shadows: true },
  high: { label: 'High', ratio: 2, shadows: true },
};
export const QUALITY_KEY = 'tools.quality';

/** The quality level by name (unknown -> medium). */
export const qualityOf = level => QUALITY[level] || QUALITY.medium;
/** The pixel ratio for a level on a screen with this device pixel ratio (never above the screen's own). */
export const pixelRatioFor = (level, dpr = 1) => Math.max(1, Math.min(qualityOf(level).ratio, dpr || 1));
/** The default level: High on a desktop, Medium on a phone / touch screen. */
export function defaultQuality(win = globalThis) {
  try { return win.matchMedia?.('(pointer: coarse), (max-width: 700px)').matches ? 'medium' : 'high'; } catch { return 'high'; }
}
/** The saved level (localStorage may throw or be empty: the default then). */
export function readQuality(storage = globalThis.localStorage, fallback = 'high') {
  try { const v = storage?.getItem(QUALITY_KEY); return QUALITY[v] ? v : fallback; } catch { return fallback; }
}
export function saveQuality(level, storage = globalThis.localStorage) { try { storage?.setItem(QUALITY_KEY, level); } catch { /* private window */ } }

/**
 * How far a camera must stand from a sphere's middle so the whole sphere fits: the tighter of the vertical field of
 * view and the horizontal one (a phone held upright is narrow, so its horizontal view decides). pad > 1 leaves a margin.
 */
export function fitDistance(radius, fovDeg, aspect, pad = 1.15) {
  const v = (fovDeg * Math.PI) / 360;                 // half the vertical field of view
  const hz = Math.atan(Math.tan(v) * aspect);          // half the horizontal one
  const half = Math.min(v, hz);
  return (radius * pad) / Math.sin(half);
}

/**
 * A camera spot that frames a sphere: { position: [x,y,z], target: [x,y,z] }. dir = where the camera looks FROM,
 * relative to the middle (normalised here), e.g. [0.6, 0.35, 1] for a 3/4 view from a little above.
 */
export function fitView({ center = [0, 0, 0], radius = 1, dir = [0.6, 0.35, 1], fov = 45, aspect = 1, pad = 1.15 } = {}) {
  const d = fitDistance(radius, fov, aspect, pad);
  const len = Math.hypot(...dir) || 1;
  return { position: center.map((c, i) => +(c + (dir[i] / len) * d).toFixed(4)), target: [...center], distance: d };
}

/** The pill's one line: "60 fps · 26 draws · 16 k triangles". */
export function statLine({ fps = 0, calls = 0, triangles = 0 } = {}) {
  const tri = triangles >= 1e6 ? `${(triangles / 1e6).toFixed(1)} M` : triangles >= 1e3 ? `${Math.round(triangles / 1e3)} k` : `${triangles}`;
  return `${Math.round(fps)} fps · ${calls} draws · ${tri} triangles`;
}

// ---------------------------------------------------------------------------------------------------- the stage
function linkCss() {
  if (typeof document === 'undefined' || document.querySelector('link[data-tool-stage]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./tool-stage.css', import.meta.url).href; l.dataset.toolStage = '1';
  document.head.append(l);
}
/**
 * A soft studio room for image-based light (made here: three's RoomEnvironment addon is not vendored): a grey room,
 * a big warm panel overhead, a cool one to the side and two small bright ones, so shiny parts catch real highlights.
 */
function studioRoom(THREE) {
  const room = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const walls = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x5a5d62, side: THREE.BackSide }));
  walls.scale.set(20, 12, 20); walls.position.y = 4; room.add(walls);
  const floor = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x3a3a38 }));
  floor.scale.set(20, 0.2, 20); floor.position.y = -1.9; room.add(floor);
  const panel = (color, strength, sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) }));
    m.scale.set(sx, sy, sz); m.position.set(x, y, z); room.add(m);
  };
  panel(0xfff2e0, 6, 8, 0.1, 6, 0, 9.8, 0);       // overhead, warm
  panel(0xdfe8ff, 3, 0.1, 5, 7, -9.8, 4, 0);      // left wall, cool
  panel(0xffffff, 5, 3, 3, 0.1, 3, 5, 9.8);       // a small bright one in front
  panel(0xffe6c8, 4, 0.1, 2, 3, 9.8, 2, -3);      // a small warm one behind right
  return room;
}

export function adoptStage(o = {}) {
  const { THREE, renderer, scene, camera } = o;
  // ?stage=0: the page as it was before T3 (before / after pictures and frame times); only rule 95 still applies
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('stage') === '0') {
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const none = () => {};
    return { off: true, renderer, scene, camera, controls: o.controls || null, setHome: none, homeHere: none, reset: none, fit: none, quality: 'off', setQuality: none, onQuality: none, contactShadow: none, stats: () => ({}), dispose: none };
  }
  const controls = o.controls || null;
  const el = typeof o.el === 'string' ? document.querySelector(o.el) : (o.el || renderer.domElement.parentElement);
  const head = o.head || currentHeader();
  linkCss();
  const opt = { env: 0.35, sky: true, tone: true, quality: true, fullscreen: true, reset: true, ...o };

  // colour + shadows (rule 95)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (opt.tone && renderer.toneMapping === THREE.NoToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = opt.exposure ?? 1.0; }
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // environment light (a studio room made in code, through PMREM), made once, at a low strength
  if (opt.env) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const tex = pmrem.fromScene(studioRoom(THREE), 0.04).texture;
      pmrem.dispose();
      if (!scene.environment) scene.environment = tex;
      scene.environmentIntensity = opt.env;
    } catch (e) { console.warn('tool-stage: environment', e.message); }
  }

  // the sky dome: top = the page's sky colour a little deeper, horizon = its fog colour (follows the page's moods)
  let dome = null;
  if (opt.sky) {
    const u = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; varying vec3 vDir;
        void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizon, uBottom, clamp(-h * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    dome.name = 'tool-stage sky'; dome.renderOrder = -1000; dome.frustumCulled = false;
    const top = new THREE.Color(), hsl = {}, skyColor = new THREE.Color(opt.skyColor || 0);
    dome.onBeforeRender = (r, s, cam) => {
      dome.position.copy(cam.position);
      dome.scale.setScalar((cam.near + cam.far) * 0.5);
      const bg = s.background?.isColor ? s.background : (opt.skyColor ? skyColor : s.fog?.color || null);   // a page that clears to its own colour: its fog colour
      if (!bg) return;
      const fog = s.fog?.color || bg;
      top.copy(bg).getHSL(hsl); top.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), hsl.l * 0.82);
      u.uTop.value.copy(top); u.uHorizon.value.copy(fog).lerp(bg, 0.15); u.uBottom.value.copy(fog);
      // a page on the shared lighting (shared/lighting.js): the dome is tone mapped like everything else, so its horizon
      // is exactly the fog the far ground fades into (the page sets its fog / background through lit.unTone to keep the
      // colours it painted), and it looks the same with or without the AO pass
      const L = r.sharedLighting;
      if (L && !mat.toneMapped) { Object.assign(u, L.uniforms()); mat.toneMapped = true; mat.needsUpdate = true; }
    };
    dome.userData.toolStage = true;
    scene.add(dome);
  }

  // a soft-edged ground disc (studio pages)
  let ground = null;
  if (opt.ground) {
    const g = { radius: 4, color: '#3a3f4a', y: 0, ...(opt.ground === true ? {} : opt.ground) };
    const mat = new THREE.MeshStandardMaterial({ color: g.color, roughness: 0.95, metalness: 0, transparent: true, alphaMap: radialTexture(THREE, [[0, 1], [0.62, 1], [1, 0]]), depthWrite: false });
    if (g.map) mat.map = g.map;
    ground = new THREE.Mesh(new THREE.CircleGeometry(g.radius, 72).rotateX(-Math.PI / 2), mat);
    ground.position.y = g.y; ground.receiveShadow = true; ground.renderOrder = -10; ground.name = 'tool-stage ground';
    ground.userData.toolStage = true;
    scene.add(ground);
  }

  // ---------------------------------------------------------------- home + Reset view + fit
  const home = { position: camera.position.clone(), target: controls ? controls.target.clone() : new THREE.Vector3() };
  let ease = null;
  function setHome(position, target) {
    if (position) home.position.copy(position.isVector3 ? position : new THREE.Vector3(...position));
    if (target) home.target.copy(target.isVector3 ? target : new THREE.Vector3(...target));
  }
  /** Home = where the camera is now (pages call this after placing their camera for a view). */
  const homeHere = () => setHome(camera.position, controls ? controls.target : null);
  function reset(instant = false) {
    if (instant || !controls) { camera.position.copy(home.position); controls?.target.copy(home.target); controls?.update(); return; }
    ease = { t: 0, p0: camera.position.clone(), t0: controls.target.clone() };
  }
  /** Frame an object (or a THREE.Box3 / { center, radius }) for this view's shape, and make that the home view. */
  function fit(subject, { dir = null, pad = 1.15, instant = true } = {}) {
    let center, radius;
    if (subject?.isObject3D) { const box = new THREE.Box3().setFromObject(subject); const s = box.getBoundingSphere(new THREE.Sphere()); center = s.center; radius = s.radius; }
    else if (subject?.isBox3) { const s = subject.getBoundingSphere(new THREE.Sphere()); center = s.center; radius = s.radius; }
    else { center = new THREE.Vector3(...(subject?.center || [0, 0, 0])); radius = subject?.radius || 1; }
    const look = dir || camera.position.clone().sub(controls ? controls.target : center).toArray();
    const v = fitView({ center: center.toArray(), radius, dir: look, fov: camera.fov, aspect: camera.aspect || 1, pad });
    setHome(v.position, v.target);
    reset(instant);
    return v;
  }

  // ---------------------------------------------------------------- the stats pill
  let pill = null, pillLine = null;
  if (opt.stats !== false && el) {
    const box = typeof opt.stats === 'string' ? document.querySelector(opt.stats) : (opt.stats?.nodeType ? opt.stats : null);
    pill = document.createElement('details'); pill.className = 'ts-pill' + (opt.pillAt === 'left' ? ' ts-pill-left' : '');
    const sum = document.createElement('summary'); pillLine = document.createElement('span'); pillLine.textContent = '…';
    sum.append(pillLine); pill.append(sum);
    if (box) { box.classList.add('ts-folded'); pill.append(box); }
    else pill.classList.add('ts-pill-only');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.append(pill);
  }
  // frame time and the renderer's counts, read straight after each draw the page makes
  let frames = 0, since = performance.now(), fps = 0, calls = 0, triangles = 0;
  const draw = renderer.render.bind(renderer);
  renderer.render = (s, c) => {
    draw(s, c);
    if (s === scene || s?.isScene) { calls = Math.max(calls, renderer.info.render.calls); triangles = Math.max(triangles, renderer.info.render.triangles); }
  };
  let tickRaf = 0;
  const tick = now => {
    tickRaf = requestAnimationFrame(tick);
    stepEase();
    watchHome(now);
    frames++;
    if (now - since > 500) {
      fps = (frames * 1000) / (now - since); frames = 0; since = now;
      if (pillLine) pillLine.replaceChildren(...statLine({ fps, calls, triangles }).split(' · ').map((t, i) => { const e = document.createElement('span'); e.textContent = (i ? ' · ' : '') + t; if (i === 2) e.className = 'ts-tri'; return e; }));
      api.fps = fps; calls = 0; triangles = 0;
    }
  };
  tickRaf = requestAnimationFrame(tick);
  function stepEase() {
    if (!ease || !controls) return;
    ease.t = Math.min(1, ease.t + 1 / 24);
    const k = 1 - Math.pow(1 - ease.t, 3);
    camera.position.lerpVectors(ease.p0, home.position, k);
    controls.target.lerpVectors(ease.t0, home.target, k);
    controls.update();
    if (ease.t >= 1) ease = null;
  }
  // auto home: a jump of the camera the person did not make (the page placing it for a new view) becomes the new home
  let touchedAt = -1e9, dragging = false;
  const lastPos = camera.position.clone(), lastTarget = controls ? controls.target.clone() : new THREE.Vector3();
  if (controls) {
    controls.addEventListener?.('start', () => { ease = null; dragging = true; touchedAt = performance.now(); });
    controls.addEventListener?.('end', () => { dragging = false; touchedAt = performance.now(); });
  }
  function watchHome(now) {
    if (!controls || opt.autoHome === false) return;
    const moved = camera.position.distanceTo(lastPos) + controls.target.distanceTo(lastTarget);
    const span = Math.max(0.01, camera.position.distanceTo(controls.target));
    if (!ease && !dragging && now - touchedAt > 900 && moved > span * 0.08) homeHere();
    lastPos.copy(camera.position); lastTarget.copy(controls.target);
  }

  // ---------------------------------------------------------------- quality
  let level = readQuality(globalThis.localStorage, defaultQuality());
  const onQ = new Set(o.onQuality ? [o.onQuality] : []);
  function applyQuality(first = false) {
    const q = qualityOf(level);
    renderer.setPixelRatio(pixelRatioFor(level, globalThis.devicePixelRatio || 1));
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x && size.y) renderer.setSize(size.x, size.y, false);
    if (renderer.shadowMap.enabled !== q.shadows && opt.shadows !== false) {
      renderer.shadowMap.enabled = q.shadows;
      // shaders built with the other setting must be built again (or the GPU drops the draw — rule 95's cousin)
      if (!first) scene.traverse(x => { for (const m of [].concat(x.material || [])) m.needsUpdate = true; });
    }
    for (const f of onQ) f(level, q);
  }
  function setQuality(l) { if (!QUALITY[l]) return; level = l; saveQuality(l); applyQuality(); }
  if (opt.quality) applyQuality(true);

  // ---------------------------------------------------------------- header: Reset view, Quality, Full screen
  if (head && opt.reset && head.addAction) head.addAction({ id: 'reset', label: 'Reset view', icon: ICON_RESET, run: () => reset() });
  stageMenu({ head, fullscreen: opt.fullscreen, quality: opt.quality ? { value: () => level, pick: setQuality } : null });

  const api = {
    renderer, scene, camera, controls, dome, ground, pill, home, fps: 0,
    setHome, homeHere, reset, fit,
    get quality() { return level; }, setQuality, onQuality: f => (onQ.add(f), f(level, qualityOf(level))),
    contactShadow: (subject, opts) => contactShadow(THREE, scene, subject, opts),
    stats: () => ({ fps: Math.round(fps), calls, triangles, quality: level }),
    dispose() { cancelAnimationFrame(tickRaf); renderer.render = draw; dome?.removeFromParent(); ground?.removeFromParent(); pill?.remove(); },
  };
  if (typeof window !== 'undefined') window.__toolStage = api;
  return api;
}

/**
 * The ☰ rows alone, for full-screen pages that keep their own renderer and quality (Planet, Realm, Drive):
 * quality = { levels: [[id, label]] (default Low / Medium / High), value: () => id, pick: id => …, note } | null.
 */
export function stageMenu({ head = currentHeader(), quality = null, fullscreen = true } = {}) {
  if (!head) return;
  const rows = [];
  if (quality) rows.push({ seg: true, label: 'Picture quality', options: quality.levels || Object.entries(QUALITY).map(([id, q]) => [id, q.label]), value: quality.value, pick: quality.pick, note: quality.note || 'Sharper picture and shadows, or a faster one. Kept on this device.' });
  const canFull = typeof document !== 'undefined' && document.fullscreenEnabled && document.documentElement.requestFullscreen;
  if (fullscreen && canFull) rows.push({ label: 'Full screen', icon: ICON_FULL, run: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch?.(() => {}), badge: () => (document.fullscreenElement ? 'On' : '') });
  if (rows.length) head.addMenu(...rows);
}

const ICON_RESET = '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>';
const ICON_FULL = '<svg class="th-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';

/** A radial gradient picture (for alpha maps): stops = [[0..1 from the middle, value 0..1], …]. Cached by stops. */
const radialCache = new Map();
export function radialTexture(THREE, stops, size = 128) {
  const key = JSON.stringify(stops);
  if (radialCache.has(key)) return radialCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, v] of stops) { const n = Math.round(v * 255); g.addColorStop(at, `rgb(${n},${n},${n})`); }
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); radialCache.set(key, t); return t;
}

/**
 * A contact shadow: a soft dark blot on the ground under a subject (its footprint, a little wider), drawn before the
 * subject and never writing depth. subject = an Object3D (measured now) or { x, z, w, d, y }. Returns the blot mesh.
 */
export function contactShadow(THREE, parent, subject, { opacity = 0.45, spread = 1.25, y = null } = {}) {
  let x = 0, z = 0, w = 1, d = 1, gy = 0;
  if (subject?.isObject3D) {
    const b = new THREE.Box3().setFromObject(subject);
    x = (b.min.x + b.max.x) / 2; z = (b.min.z + b.max.z) / 2; w = b.max.x - b.min.x; d = b.max.z - b.min.z; gy = b.min.y;
  } else { x = subject?.x ?? 0; z = subject?.z ?? 0; w = subject?.w ?? 1; d = subject?.d ?? 1; gy = subject?.y ?? 0; }
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity, depthWrite: false, alphaMap: radialTexture(THREE, [[0, 1], [0.45, 0.7], [1, 0]]), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
  m.scale.set(Math.max(0.3, w * spread), 1, Math.max(0.3, d * spread));
  m.position.set(x, (y ?? gy) + 0.004, z); m.renderOrder = -5; m.name = 'contact shadow';
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------------------------------- scale figure
/**
 * A Tabard traveller as the 1.8 m scale figure (Planet Kit's createHero: the look made in the Tabard dressing room, else
 * a Trailwarden explorer). The body is posed once (idle) and baked into still meshes, one per material. With `scene`
 * given, every copy is drawn by ONE instanced mesh per material (a gallery of 40 trees with a person each costs the
 * same draws as one person); the group make() returns is a marker the page places, turns and removes as before.
 * make() returns a group at once: a painted capsule until the traveller is in, then the traveller.
 *   const fig = createScaleFigure({ THREE, renderer, camera, scene });
 *   group.add(Object.assign(fig.make(), { … }))   // feet at y = 0, facing +z
 */
export function createScaleFigure({ THREE, renderer = null, camera = null, scene = null, height = 1.8, quality = 'low', color = '#c9b48f' } = {}) {
  const markers = new Set();
  let template = null, parts = null;
  const capGeo = new THREE.CapsuleGeometry(0.24, height - 0.48, 4, 12).translate(0, height / 2, 0);
  const capMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const ready = import('../planetkit/js/hero.js').then(async m => {
    const h = m.createHero({ THREE, quality });
    await h.ready;
    if (renderer && camera) await h.warm(renderer, camera, null).catch(() => {});
    h.group.parent?.remove(h.group);
    h.update(0);
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');   // (in the browser's import map)
    const baked = mergeByMaterial(THREE, bakePose(THREE, h.group), mergeGeometries);
    // scale to exactly the figure height (the look's headwear can make it a little taller)
    const box = new THREE.Box3().setFromObject(baked); const hh = box.max.y - box.min.y;
    if (hh > 0.5) { baked.scale.setScalar(height / hh); baked.position.y = -box.min.y * height / hh; }
    template = new THREE.Group(); template.add(baked); template.name = 'traveller';
    template.updateMatrixWorld(true);
    if (scene) {
      parts = [];
      template.traverse(o => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, local: o.matrixWorld.clone(), mesh: null, cap: 0 }); });
      requestAnimationFrame(update);
    }
    for (const g of markers) dress(g);
    return template;
  }).catch(e => { console.warn('tool-stage: scale figure', e.message); return null; });

  function dress(g) {
    const cap = g.getObjectByName('scale capsule'); if (cap) g.remove(cap);
    if (!parts) g.add(template.clone());
  }
  function make() {
    const g = new THREE.Group(); g.name = 'scale figure';
    if (template) dress(g);
    else { const c = new THREE.Mesh(capGeo, capMat); c.name = 'scale capsule'; c.castShadow = true; g.add(c); }
    if (scene) markers.add(g);
    return g;
  }
  // instancing: each frame, every marker that is in the scene and shown puts one copy at its place
  const live = g => { for (let p = g; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };
  const _m = new THREE.Matrix4();
  function grow(part, need) {
    if (part.mesh && part.cap >= need) return;
    part.cap = Math.max(8, need * 2);
    if (part.mesh) { scene.remove(part.mesh); part.mesh.dispose(); }
    const im = new THREE.InstancedMesh(part.geo, part.mat, part.cap);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    im.name = 'scale figures'; im.userData.toolStage = true;   // (pages that clear their scene keep it)
    part.mesh = im; scene.add(im);
  }
  function update() {
    requestAnimationFrame(update);
    const shown = [];
    for (const g of markers) {
      if (live(g)) { g.userData.away = 0; shown.push(g); }
      else if ((g.userData.away = (g.userData.away || 0) + 1) > 240) markers.delete(g);   // gone with its view
    }
    for (const part of parts) {
      grow(part, shown.length);
      if (!part.mesh.parent) scene.add(part.mesh);
      shown.forEach((g, i) => { g.updateWorldMatrix(true, false); part.mesh.setMatrixAt(i, _m.multiplyMatrices(g.matrixWorld, part.local)); });
      part.mesh.count = shown.length;
      part.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { make, ready, get loaded() { return !!template; }, get count() { return [...markers].filter(live).length; } };
}

/**
 * How far each subject reaches from its middle along the ground: for every point [x, z] in centers, the largest
 * horizontal distance of any vertex (meshes and instanced meshes under root) between minY and maxY that lies nearest
 * that point. Used to stand the scale traveller CLEAR of a vehicle, a buttressed trunk or a root flare (and of a vehicle
 * turning on its turntable: the reach is measured round the turning point). Centers in a row are matched by x.
 */
export function footprints(THREE, root, centers, { minY = 0.05, maxY = 2.2 } = {}) {
  root.updateMatrixWorld(true);
  const out = centers.map(() => 0), v = new THREE.Vector3(), im = new THREE.Matrix4(), w = new THREE.Matrix4();
  const order = centers.map((c, i) => i).sort((a, b) => centers[a][0] - centers[b][0]);
  const nearest = (x, z) => {
    if (centers.length < 6) { let best = 0, bd = Infinity; centers.forEach((c, i) => { const d = (c[0] - x) ** 2 + (c[1] - z) ** 2; if (d < bd) { bd = d; best = i; } }); return best; }
    let lo = 0, hi = order.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (centers[order[mid]][0] < x) lo = mid; else hi = mid; }
    return Math.abs(centers[order[lo]][0] - x) <= Math.abs(centers[order[hi]][0] - x) ? order[lo] : order[hi];
  };
  root.traverse(o => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position || o.name === 'scale figures' || o.parent?.name === 'scale figure') return;
    const p = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      if (o.isInstancedMesh) { o.getMatrixAt(i, im); w.multiplyMatrices(o.matrixWorld, im); } else w.copy(o.matrixWorld);
      for (let j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j).applyMatrix4(w);
        if (v.y < minY || v.y > maxY) continue;
        const k = nearest(v.x, v.z), d = Math.hypot(v.x - centers[k][0], v.z - centers[k][1]);
        if (d > out[k]) out[k] = d;
      }
    }
  });
  return out;
}

/**
 * Fewer draws: every part that shares one material becomes one mesh (a traveller is ~25 parts but far fewer
 * materials). Parts keep position / normal / uv; a part with a list of materials stays on its own.
 */
export function mergeByMaterial(THREE, group, mergeGeometries) {
  const byMat = new Map(), out = new THREE.Group(); out.name = group.name;
  group.updateMatrixWorld(true);
  for (const m of [...group.children]) {
    if (!m.isMesh || Array.isArray(m.material) || !m.geometry.attributes.position) { out.add(m); continue; }
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {}; g.clearGroups();
    g.applyMatrix4(m.matrix);
    const key = materialKey(m.material);
    if (!byMat.has(key)) byMat.set(key, { mat: m.material, list: [] });
    byMat.get(key).list.push(g);
  }
  for (const { mat, list } of byMat.values()) {
    const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!geo) { for (const g of list) out.add(Object.assign(new THREE.Mesh(g, mat), { castShadow: true, receiveShadow: true })); continue; }
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

/** Two materials that would draw alike (type, colour, textures, blending, any shader patch) get the same key. */
function materialKey(m) {
  const id = t => t?.source?.uuid || t?.uuid || '';
  return [m.type, m.color?.getHexString(), m.emissive?.getHexString(), id(m.map), id(m.normalMap), id(m.alphaMap), id(m.emissiveMap),
    m.transparent, m.opacity, m.alphaTest, m.side, m.vertexColors, m.depthWrite, m.shininess, m.flatShading,
    m.onBeforeCompile ? String(m.onBeforeCompile) : '', m.customProgramCacheKey ? m.customProgramCacheKey() : '', (() => { try { return JSON.stringify(m.userData || {}); } catch { return String(Math.random()); } })()].join('|');
}

/** A skinned character in its current pose -> plain meshes (positions and normals baked; geometry per part). */
export function bakePose(THREE, root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const out = new THREE.Group(); out.name = 'baked pose';
  const shown = o => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  const v = new THREE.Vector3(), w = new THREE.Vector3(), nrm = new THREE.Vector3(), rel = new THREE.Matrix4(), nm = new THREE.Matrix3();
  root.traverse(o => {
    if (!o.isMesh || !shown(o)) return;
    rel.multiplyMatrices(inv, o.matrixWorld);
    let geo;
    if (o.isSkinnedMesh) {
      o.skeleton.update();
      const src = o.geometry; geo = new THREE.BufferGeometry();
      for (const k of Object.keys(src.attributes)) if (!['skinIndex', 'skinWeight'].includes(k)) geo.setAttribute(k, src.attributes[k]);
      if (src.index) geo.setIndex(src.index);
      for (const gr of src.groups) geo.addGroup(gr.start, gr.count, gr.materialIndex);
      const p = src.attributes.position, n = src.attributes.normal;
      const P = new Float32Array(p.count * 3), N = n ? new Float32Array(n.count * 3) : null;
      nm.getNormalMatrix(rel);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); o.applyBoneTransform(i, v);
        if (N) {
          w.fromBufferAttribute(p, i); nrm.fromBufferAttribute(n, i); w.addScaledVector(nrm, 0.01); o.applyBoneTransform(i, w);
          nrm.subVectors(w, v).applyMatrix3(nm).normalize(); N[i * 3] = nrm.x; N[i * 3 + 1] = nrm.y; N[i * 3 + 2] = nrm.z;
        }
        v.applyMatrix4(rel); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      if (N) geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      geo.morphAttributes = {};
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, o.material); m.castShadow = true; m.receiveShadow = true;
      out.add(m);
    } else {
      const m = new THREE.Mesh(o.geometry, o.material);
      rel.decompose(m.position, m.quaternion, m.scale); m.castShadow = true; m.receiveShadow = true;
      out.add(m);
    }
  });
  return out;
}
