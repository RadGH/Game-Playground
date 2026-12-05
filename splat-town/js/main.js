// Splat Town — a small town you walk around in, drawn entirely in Pixel Splats (see README.md).
//
// The frame:
//   1. villagers: Tabard animates each skeleton; its splats follow the bones (actor.js)
//   2. the sun's depth map: every splat drawn from the sun as a small square (so splats cast shadows on each other)
//   3. the town into a SMALL target (screen ÷ pixel size): every splat is one point = one pixel cell; the ground is
//      drawn there too, so it gets the same hard pixels
//   4. that target blown up to the screen with hard edges
// The camera never turns and only ever moves by whole pixel cells, so a still house keeps exactly its pixels while
// you walk past it (no crawling edges); only things that really move — villagers, leaves, grass tips — change pixels.
import * as THREE from 'three';
import { createTabard } from '../../avatar-3d/tabard/js/tabard.js';
import { buildTown, BOUNDS, SQUARE, TOWN } from './world.js';
import { splatActor } from './actor.js';
import { uniforms, groundMat } from './shade.js';
import { densityFor } from './splats.js';
import { buildModels } from './models.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createWhatsNew } from '../../shared/whats-new.js';
import { createTown, townFromSettlement, makeRoster, createTownLife, dayName } from '../../shared/schedule.js';
import SCHEDULE from '../../shared/schedule-data.js';
import { settlementFromBuild } from '../../housekit/js/settlement.js';
import { addAnims } from '../../avatar-3d/tabard/js/anims-extra.js';
import { loadTrades, dressFor } from '../../avatar-3d/tabard/js/trades.js';

stopPageZoom();
const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'splat-town', title: "What's new" });
document.getElementById('news-slot').append(news.button({ label: "What's new" }));

const q = new URLSearchParams(location.search);
const PITCH = 30 * Math.PI / 180, YAW = Math.PI / 4;            // the classic 2:1 isometric look
const VIEW = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
const ZOOMS = [{ id: 'near', label: 'Near', h: 11 }, { id: 'mid', label: 'Middle', h: 15 }, { id: 'far', label: 'Far', h: 21 }];
const DRAWS = [{ id: 'splats', label: 'Splats' }, { id: 'pixel', label: '3D models, pixelated' }, { id: 'smooth', label: '3D models, smooth' }];
const PIXELS = [3, 4, 5, 6];   // 2 px close up would be ~60 million splats
const store = {
  get(k, d) { try { const v = localStorage.getItem('splat-town:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('splat-town:' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const S = {
  pix: PIXELS.includes(Number(q.get('pix'))) ? Number(q.get('pix')) : [store.get('pix', 0)].filter(p => PIXELS.includes(p))[0] || (innerWidth < 600 ? 3 : 4),
  zoom: ZOOMS.some(z => z.id === q.get('zoom')) ? q.get('zoom') : store.get('zoom', 'mid'),
  hour: q.has('hour') ? Number(q.get('hour')) : store.get('hour', 15),
  clock: q.get('clock') === '1' || store.get('clock', false),
  shadows: q.get('shadows') !== '0' && store.get('shadows', true),
  poster: q.get('poster') === '1' || store.get('poster', false),
  wind: store.get('wind', true),
  grass: q.get('grass') !== '0' && store.get('grass', true),
  // what draws the town: splats (the experiment), or the same town as ordinary 3D models, pixelated or smooth
  draw: DRAWS.some(d => d.id === q.get('draw')) ? q.get('draw') : store.get('draw', 'splats'),
};
const zoomH = () => (ZOOMS.find(z => z.id === S.zoom) || ZOOMS[1]).h;

// ---------------------------------------------------------------- renderer, targets, cameras
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.autoClear = true;
const scene = new THREE.Scene();
const low = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
const SHADOW_SIZE = 2048, SHADOW_BOX = 64;
const shadowRT = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthBuffer: true });
shadowRT.depthTexture = new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType);
uniforms.uShadowMap.value = shadowRT.depthTexture;
const shadowCam = new THREE.OrthographicCamera(-SHADOW_BOX / 2, SHADOW_BOX / 2, SHADOW_BOX / 2, -SHADOW_BOX / 2, 1, 160);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 300);
camera.up.set(0, 1, 0);
uniforms.uViewDir.value.copy(VIEW);

// "3D models, smooth": a full-size target with edge smoothing (4 samples)
const full = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true });
// the screen pass: splats arrive finished (lit, filmic, gamma); models arrive in linear light and get the same filmic
// curve, gamma and small palette here (uGrade), so both modes look alike
const blitScene = new THREE.Scene(), blitCam = new THREE.Camera();
const blitMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: low.texture }, uGrade: { value: 0 }, uPoster: uniforms.uPoster, uSub: { value: new THREE.Vector4(0, 0, 0, 0) }, uLow: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D t; uniform float uGrade; uniform float uPoster; uniform vec4 uSub; uniform vec2 uLow; varying vec2 u;
    void main(){
      // the small picture has a one-cell margin; the screen shows its middle, slid by the camera's leftover fraction of a
      // cell (uSub.xy, in cells) — the world scrolls smoothly while every still thing keeps its own pixels (uSub.z = on)
      vec2 uv = uSub.z > 0.5 ? (1.0 + u * uLow + uSub.xy) / (uLow + 2.0) : u;
      vec3 c = texture2D(t, uv).rgb;
      if (uGrade > 0.5) {
        c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
        c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
        if (uPoster > 0.5) { float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-3); c *= (floor(l * 7.0 + 0.5) / 7.0 + 0.03) / l; c = clamp(c, 0.0, 1.0); }
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
});
blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat));
renderer.shadowMap.enabled = true;
renderer.info.autoReset = false;   // counted over the whole frame (reset at its start), not just the last pass
renderer.shadowMap.type = THREE.PCFShadowMap;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0 + 80, BOUNDS.z1 - BOUNDS.z0 + 80).rotateX(-Math.PI / 2), groundMat);
ground.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2);
ground.userData.noShadow = true;
scene.add(ground);
// the square's cobbles and the edge of the world: drawn on the ground (a splat floor would be millions of splats)
groundMat.fragmentShader = groundMat.fragmentShader
  .replace('void main() {', `uniform vec4 uSquare; uniform vec4 uBounds;\n    void main() {`)
  .replace('grass *= 0.86 + fine * 0.22;', `grass *= 0.86 + fine * 0.22;
      if (p.x > uSquare.x && p.x < uSquare.y && p.y > uSquare.z && p.y < uSquare.w) {
        vec2 st = p / 0.55; vec2 f = fract(st + vec2(0.5 * mod(floor(st.y), 2.0), 0.0));
        float edge = step(0.12, f.x) * step(0.12, f.y);
        grass = mix(vec3(0.30, 0.27, 0.23), vec3(0.55, 0.51, 0.45) * (0.82 + hash(floor(st)) * 0.3), edge);
      }
      float out_ = max(max(uBounds.x - p.x, p.x - uBounds.y), max(uBounds.z - p.y, p.y - uBounds.w));
      grass *= 1.0 - smoothstep(-6.0, 10.0, out_) * 0.75;`);
groundMat.uniforms.uSquare = { value: new THREE.Vector4(SQUARE.x0, SQUARE.x1, SQUARE.z0, SQUARE.z1) };
groundMat.uniforms.uBounds = { value: new THREE.Vector4(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0, BOUNDS.z1) };

// ---------------------------------------------------------------- size: the low target is screen ÷ pixel size, exactly
let lowW = 1, lowH = 1, cell = 0.06;
function layout() {
  const w = innerWidth, h = innerHeight;
  lowW = Math.ceil(w / S.pix); lowH = Math.ceil(h / S.pix);
  // the canvas is exactly lowW·pix wide (it may hang a few pixels past the edge) so every cell is the same size
  canvas.style.width = lowW * S.pix + 'px'; canvas.style.height = lowH * S.pix + 'px';
  renderer.setSize(lowW * S.pix, lowH * S.pix, false);
  low.setSize(lowW + 2, lowH + 2);                 // one cell of margin each side: the screen pass slides inside it
  full.setSize(lowW * S.pix, lowH * S.pix);
  blitMat.uniforms.uLow.value.set(lowW, lowH);
  // at least 1.2 × the zoom height across, so a tall phone screen sees as much town as a wide one
  cell = Math.max(zoomH() / lowH, zoomH() * 1.2 / lowW);
  uniforms.uCell.value = cell;
  frustum(1);
}
/** The camera's view: `margin` cells wider each side for the small picture (0 for the full-size "smooth" picture). */
let frustumMargin = -1;
function frustum(margin) {
  if (margin === frustumMargin && camera.right === (lowW / 2 + margin) * cell) return;
  frustumMargin = margin;
  camera.left = -(lowW / 2 + margin) * cell; camera.right = (lowW / 2 + margin) * cell;
  camera.top = (lowH / 2 + margin) * cell; camera.bottom = -(lowH / 2 + margin) * cell;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- the town and its people
const statusEl = document.getElementById('status'), barEl = document.getElementById('bar');
let W = null, builtCell = 0, building = null;
const actors = [];   // { tab, splat, x, z, yaw, path, speed, state, wait, clip, npc }
let player = null;

async function buildWorld() {
  if (building) return building;
  building = (async () => {
    document.body.classList.add('loading');
    for (const o of W?.objects || []) { scene.remove(o); o.geometry.dispose(); }
    builtCell = cell;
    W = await buildTown({ cell, viewDir: VIEW, grass: S.grass, onProgress: (f, msg) => { statusEl.textContent = msg + '…'; barEl.style.width = Math.round(f * 100) + '%'; } });
    for (const o of W.objects) scene.add(o);
    // villagers keep their skeleton; only their splats are sampled again for the new cell size
    for (const a of actors) resplat(a);
    if (player) document.body.classList.remove('loading');
    building = null;
    applyDraw();
  })();
  return building;
}

// ---------------------------------------------------------------- "Draw with": splats or the same town as 3D models
let models = null, modelsLoading = null;
const modelMode = () => S.draw !== 'splats' && !!models;
function ensureModels() {
  if (models || modelsLoading || !W) return modelsLoading;
  modelsLoading = (async () => {
    document.body.classList.add('loading');
    models = await buildModels({ trees: W.trees, onProgress: (f, msg) => { statusEl.textContent = msg + '…'; barEl.style.width = Math.round(f * 100) + '%'; } });
    scene.add(models.group);
    if (player) document.body.classList.remove('loading');
    modelsLoading = null;
    applyDraw();
  })();
  return modelsLoading;
}
/** show one set or the other: the splat clouds + splat ground, or the models + Tabard meshes */
function applyDraw() {
  if (S.draw !== 'splats' && !models) ensureModels();
  const m = modelMode();
  for (const o of W?.objects || []) o.visible = !m;
  ground.visible = !m;
  if (models) models.group.visible = m;
  for (const a of actors) {
    if (a.splat) { a.splat.points.visible = !m; if (a.splat.xray) a.splat.xray.visible = !m; }
    a.tab.group.visible = m;
  }
  hideInside();
}
/** sample a villager's splats again (pixel size or zoom changed) */
function resplat(a) {
  if (a.splat) { scene.remove(a.splat.points); if (a.splat.xray) scene.remove(a.splat.xray); a.splat.dispose(); }
  a.tab.group.position.set(a.x, 0, a.z); a.tab.group.rotation.y = a.yaw; a.tab.update(0);
  a.splat = splatActor(a.tab, densityFor(cell) * 1.6, { seed: a.seed, xray: !a.npc });
  scene.add(a.splat.points); if (a.splat.xray) scene.add(a.splat.xray);
}

const PEOPLE = [
  { body: 'male', set: 'knight', hero: true },
  { body: 'female', set: 'ranger' }, { body: 'male', set: 'pilgrim' }, { body: 'female', set: 'cloth' }, { body: 'male', set: 'leather' },
  { body: 'female', set: 'sage' }, { body: 'male', set: 'mail' }, { body: 'female', set: 'wizard' }, { body: 'male', set: 'raider' },
];
// capes and tabards are real cloth (they bend every frame) — splats taken once would freeze them stiff: left off here
const STIFF_ONLY = id => !/^cape_|^tabard_/.test(id);

// the townsfolk's looks: dressed by their job from Tabard's town & trades wardrobe (js/trades.js: the smith in a leather
// apron, the baker in white, the priest in vestments, villagers in town clothes, each in one of the outfit's colours)
async function makePerson(p, i, life = null) {
  const D = await (await import('../../avatar-3d/tabard/js/tabard.js')).loadTabardData();
  const items = (p.items || D.items.sets[p.set]?.items || []).filter(STIFF_ONLY);
  const tab = await createTabard({ body: p.body, items, clip: 'idle', calm: 0.6 });
  if (!p.hero) await addAnims(tab).catch(e => console.warn('splat-town: extra clips', e.message));   // work, eat, read, sit, pray…
  const spot = p.hero ? [37, -2.5] : [life.x, life.z];
  const a = { tab, x: spot[0], z: spot[1], yaw: p.hero ? 0.8 : life.heading, path: null, speed: 0, state: 'idle', clip: 'idle', npc: !p.hero, seed: 11 + i * 17, life };
  if (p.hero) [a.x, a.z] = W.walk.push(a.x, a.z);
  resplat(a);
  // the meshes underneath, shown when drawing with 3D models
  tab.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(tab.group);
  actors.push(a);
  applyDraw();
  return a;
}

// ---------------------------------------------------------------- input: hold to walk (mouse, touch), keys, a pad
const keys = new Set();
addEventListener('keydown', e => { if (e.target.closest?.('input, select, button')) return; keys.add(e.key.toLowerCase()); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
let held = null, repath = 0;
const ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  let ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  if (frustumMargin > 0) {                         // the screen shows the middle of a wider, slid view (frame())
    const s = blitMat.uniforms.uSub.value;
    ndc = new THREE.Vector2(((ndc.x * 0.5 + 0.5) * lowW + 1 + s.x) / (lowW + 2) * 2 - 1, ((ndc.y * 0.5 + 0.5) * lowH + 1 + s.y) / (lowH + 2) * 2 - 1);
  }
  ray.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return ray.ray.intersectPlane(groundPlane, hit) ? [hit.x, hit.z] : null;
}
canvas.addEventListener('pointerdown', e => {
  held = { x: e.clientX, y: e.clientY, id: e.pointerId }; repath = 0.22; canvas.setPointerCapture?.(e.pointerId); marker(e.clientX, e.clientY);
  // a quick click still walks all the way there: the path is worked out now, not only while the button stays down
  const g = groundAt(e.clientX, e.clientY);
  if (g && player && W) player.path = W.walk.path([player.x, player.z], g);
});
canvas.addEventListener('pointermove', e => { if (held && held.id === e.pointerId) { held.x = e.clientX; held.y = e.clientY; } });
const release = e => { if (held && held.id === e.pointerId) held = null; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());
const mark = document.getElementById('mark');
function marker(x, y) { mark.style.left = x + 'px'; mark.style.top = y + 'px'; mark.classList.remove('on'); void mark.offsetWidth; mark.classList.add('on'); }

// screen directions on the ground (the camera never turns): right and "up the screen"
const RIGHT = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), UPSCR = new THREE.Vector3(-Math.sin(YAW), 0, -Math.cos(YAW));
function stickInput() {
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1; if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y += 1; if (keys.has('s') || keys.has('arrowdown')) y -= 1;
  for (const pad of navigator.getGamepads?.() || []) {
    if (!pad) continue;
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (Math.hypot(ax, ay) > 0.2) { x += ax; y -= ay; }
  }
  const l = Math.hypot(x, y);
  if (l < 0.01) return null;
  const k = Math.min(1, l) / l;
  return [(RIGHT.x * x + UPSCR.x * y) * k, (RIGHT.z * x + UPSCR.z * y) * k];
}

// ---------------------------------------------------------------- moving people
const RUN = 4.6, WALK = 1.45;
function setClip(a, clip) { if (a.clip !== clip) { a.clip = clip; if (!a.tab.play(clip, 0.25)) a.tab.play(CLIP_FALLBACK[clip] || 'idle', 0.25); } }
function stepActor(a, dt) {
  let mx = 0, mz = 0, speed = 0;
  if (!a.npc) {
    const st = stickInput();
    if (st) { mx = st[0]; mz = st[1]; a.path = null; speed = RUN * Math.hypot(mx, mz); const l = Math.hypot(mx, mz); mx /= l; mz /= l; }
    else if (held) {
      repath -= dt;
      if (repath <= 0) { const g = groundAt(held.x, held.y); if (g) a.path = W.walk.path([a.x, a.z], g); repath = 0.22; }
    }
  } else return;          // townsfolk: townStep() places them (the Schedule Kit)
  if (!speed && a.path?.length) {
    const [tx, tz] = a.path[0], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { a.path.shift(); if (!a.path.length) a.path = null; }
    else { mx = dx / d; mz = dz / d; speed = a.npc ? WALK : RUN; }
  }
  if (speed > 0) {
    const s = Math.min(speed * dt, a.path?.length === 1 ? Math.hypot(a.path[0][0] - a.x, a.path[0][1] - a.z) : 99);
    [a.x, a.z] = W.walk.push(a.x + mx * s, a.z + mz * s);
    const want = Math.atan2(mx, mz);
    let dy = want - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    a.yaw += dy * Math.min(1, dt * 12);
    setClip(a, speed > 2.5 ? 'run' : 'walk');
  } else if (a.state !== 'talk') setClip(a, 'idle');
  a.speed = speed;
}
// ---------------------------------------------------------------- the townsfolk's day (Schedule Kit, K5 2026-12-04)
// Every villager lives a day from shared/schedule.js: a job at the inn, the smithy, the stable, the chapel, a market
// stall (market days) or the baker's, meals, errands, chats round the fountain, home and bed. Their own clock runs at
// RATE game minutes a real second (a 24-minute day) so they walk at a walking pace; "Let the day pass" moves the sun
// with it. Near the hero they are Crowd Kit walkers (step round each other and round you); inside a building they hide.
const RATE = 1;
const TF = { day: q.has('day') ? Math.max(0, Number(q.get('day')) | 0) : 4, min: S.hour * 60 };   // day 4 = a Friday (market day)
let town = null, life = null, roster = [];
const CLIP_FALLBACK = { sitEat: 'sit', sitRead: 'sit', sleep: 'idle', stretch: 'idle', crossArms: 'idle', lookAround: 'idle', nod: 'talk', laugh: 'talk', drink: 'idle', point: 'talk', profHammer: 'interact', profChop: 'interact', profStir: 'interact', profGather: 'interact', forage: 'crouch', hoe: 'interact', water: 'interact', pray: 'idle', wave: 'talk', cheer: 'dance' };
async function setupTown() {
  const presets = await fetch(new URL('../../housekit/data/settlements.json', import.meta.url)).then(r => r.json());
  const P = settlementFromBuild(TOWN, W.built, presets, { id: 'splat', label: 'Splat Town', bounds: [BOUNDS.x0, BOUNDS.z0, BOUNDS.x1, BOUNDS.z1] });
  // the town's own walk map routes them (A* round houses and trunks); the kit keeps them apart near the hero
  town = createTown({ ...townFromSettlement(P), circles: W.trunks, route: (a, b) => { const p = W.walk.path(a, b); return p ? [a, ...p] : null; } });
  roster = makeRoster(town, SCHEDULE, { seed: TOWN.seed, count: 12 });
  life = createTownLife({ town, data: SCHEDULE, roster, rate: RATE, near: 70, seed: TOWN.seed });
  life.update(0, { day: TF.day, minute: TF.min });
  return life;
}
function townStep(dt) {
  if (!life) return;
  TF.min += dt * RATE;
  if (S.clock) { S.hour = (TF.min / 60) % 24; setTime(S.hour); if (Math.random() < 0.02) syncHour(); }
  else { const d = ((TF.min - S.hour * 60) % 1440 + 2160) % 1440 - 720; if (Math.abs(d) > 60) TF.min = S.hour * 60 + (TF.min >= 1440 ? 1440 : 0); }   // the hour held: they keep within an hour of it
  if (TF.min >= 1440) { TF.min -= 1440; TF.day++; }
  life.update(dt, { day: TF.day, minute: TF.min, focus: player ? [player.x, player.z] : null, hero: player ? { x: player.x, z: player.z, r: 0.4 } : null });
  for (const a of actors) {
    if (!a.npc) continue;
    const p = a.life;
    a.x = p.x; a.z = p.z;
    let dy = p.heading - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    a.yaw += dy * Math.min(1, dt * 8);
    const shown = !p.inside;
    if (a.shown !== shown) { a.shown = shown; const m = modelMode(); a.tab.group.visible = shown && m; if (a.splat) { a.splat.points.visible = shown && !m; if (a.splat.xray) a.splat.xray.visible = shown && !m; } }
    setClip(a, p.moving ? 'walk' : p.clip);
  }
}
function hideInside() { for (const a of actors) if (a.npc && a.shown === false) { a.tab.group.visible = false; if (a.splat) { a.splat.points.visible = false; if (a.splat.xray) a.splat.xray.visible = false; } } }

// ---------------------------------------------------------------- time of day: sun, sky, the hero's light
const skyColour = new THREE.Color('#556070');
const lerpC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function setTime(hour) {
  const day = Math.sin((hour - 6) / 12 * Math.PI);                 // 1 at noon, 0 at 6 and 18, negative at night
  const sunUp = Math.max(0, day), dusk = Math.max(0, 1 - Math.abs(day) * 3.2), night = Math.max(0, -day);
  // the sun crosses from behind-left of the camera's view in the morning to the right at evening (always on the lit side)
  const a = (hour - 6) / 12 * Math.PI;
  const sun = new THREE.Vector3(Math.cos(a) * 0.75 + 0.2, Math.max(0.12, Math.sin(a)), 0.55 - Math.cos(a) * 0.35).normalize();
  const moon = new THREE.Vector3(0.4, 0.75, 0.55).normalize();
  const light = day > 0.02 ? sun : moon;
  uniforms.uSunDir.value.copy(light);
  const sunCol = lerpC([3.0, 2.8, 2.45], [3.2, 1.7, 0.9], dusk * (day > 0 ? 1 : 0));
  const col = day > 0.02 ? sunCol.map(v => v * Math.min(1, sunUp * 2.5 + 0.15)) : [0.22, 0.3, 0.5].map(v => v * Math.min(1, night * 3));
  uniforms.uSunCol.value.setRGB(...col);
  const sky = lerpC(lerpC([0.34, 0.4, 0.55], [0.42, 0.3, 0.32], dusk), [0.04, 0.05, 0.1], Math.min(1, night * 2.5));
  uniforms.uSky.value.setRGB(...sky);
  skyColour.setRGB(...sky.map(v => Math.pow(v, 0.8)));
  uniforms.uGround.value.setRGB(...lerpC([0.14, 0.12, 0.09], [0.015, 0.015, 0.02], Math.min(1, night * 2.5)));
  const torch = Math.min(1, dusk * 0.6 + night * 3);
  uniforms.uTorchCol.value.setRGB(2.6 * torch, 1.6 * torch, 0.7 * torch);
  document.documentElement.style.setProperty('--sky', `rgb(${sky.map(v => Math.round(Math.min(1, Math.pow(v, 0.6)) * 255)).join(',')})`);
}

// ---------------------------------------------------------------- the frame
let last = performance.now(), fpsT = 0, frames = 0, fps = 0;
const focus = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; drawStats(); }
  renderer.info.reset();
  uniforms.uTime.value = now / 1000;
  uniforms.uWind.value = S.wind ? 1 : 0;
  uniforms.uPoster.value = S.poster ? 1 : 0;
  uniforms.uShadowOn.value = S.shadows ? 1 : 0;
  if (W && !building) {
    for (const a of actors) { a.px = a.x; a.pz = a.z; stepActor(a, dt); }
    townStep(dt);
    for (const a of actors) {
      const g = a.tab.group; g.position.set(a.x, 0, a.z); g.rotation.y = a.yaw;
      a.tab.update(dt); g.updateMatrixWorld(true); a.splat.update();
    }
  }
  // the camera, AFTER everyone moved this frame. Owner 2026-11-30: "The camera is somewhat jittery when moving". It used
  // to move only by whole pixel cells: at a run the hero crosses ~1.3 cells a frame, so the world jumped 1, 1, 2, 1, 2
  // cells — uneven steps = jitter. Now the small picture is still drawn from a whole-cell camera (still things keep
  // their pixels), and the screen pass slides it by the leftover fraction (uSub), so the scroll is smooth.
  // docs/lessons-from-games.md "camera jitter" has the rule for every game.
  if (player) focus.set(player.x, 0.9, player.z);
  const m = modelMode(), smooth = m && S.draw === 'smooth';
  const R = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), up = new THREE.Vector3().crossVectors(VIEW, R).normalize();   // the screen's right and up, in the world
  const er = focus.dot(R) / cell, eu = focus.dot(up) / cell, ff = focus.dot(VIEW);
  const sr = smooth ? er : Math.round(er), su = smooth ? eu : Math.round(eu);
  const snapped = new THREE.Vector3().addScaledVector(R, sr * cell).addScaledVector(up, su * cell).addScaledVector(VIEW, ff);
  frustum(smooth ? 0 : 1);
  blitMat.uniforms.uSub.value.set(er - sr, eu - su, smooth ? 0 : 1, 0);
  camera.position.copy(snapped).addScaledVector(VIEW, 120);
  camera.lookAt(snapped);
  camera.updateMatrixWorld();
  uniforms.uTorch.value.set(focus.x, 1.4, focus.z, 10);

  if (models) {
    models.lights.sync(uniforms, focus, S.shadows);
    models.wind.set({ strength: S.wind ? 0.3 : 0 }); models.wind.update(dt);
  }
  // the sun's depth map for the splats, around the hero, moved by whole texels (the models use three.js's own)
  if (S.shadows && !m) {
    const L = uniforms.uSunDir.value, texel = SHADOW_BOX / SHADOW_SIZE;
    shadowCam.position.copy(focus).addScaledVector(L, 80); shadowCam.lookAt(focus);
    const sx = new THREE.Vector3(1, 0, 0).applyQuaternion(shadowCam.quaternion), sy = new THREE.Vector3(0, 1, 0).applyQuaternion(shadowCam.quaternion);
    const px = shadowCam.position.dot(sx), py = shadowCam.position.dot(sy);
    shadowCam.position.addScaledVector(sx, Math.round(px / texel) * texel - px).addScaledVector(sy, Math.round(py / texel) * texel - py);
    shadowCam.updateMatrixWorld();
    uniforms.uShadowMat.value.multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse);
    uniforms.uPt.value = Math.max(2, Math.ceil(cell / texel * 1.6));
    swap(true);
    renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(scene, shadowCam);
    swap(false);
  }
  uniforms.uPt.value = 1;
  // splats and "pixelated" models: the small picture, one pixel per cell; "smooth" models: the full-size picture
  const target = m && S.draw === 'smooth' ? full : low;
  blitMat.uniforms.t.value = target.texture; blitMat.uniforms.uGrade.value = m ? 1 : 0;
  renderer.setRenderTarget(target);
  renderer.setClearColor(skyColour, 1);
  renderer.clear(); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(blitScene, blitCam);
}
const swapped = [];
function swap(on) {
  if (on) scene.traverse(o => {
    if (o === scene) return;
    if (o.userData.noShadow) { if (o.visible) { o.visible = false; swapped.push([o, null]); } return; }
    if (o.userData.shadowMat) { swapped.push([o, o.material]); o.material = o.userData.shadowMat; }
  });
  else { for (const [o, m] of swapped) { if (m) o.material = m; else o.visible = true; } swapped.length = 0; }
}

// ---------------------------------------------------------------- the menu
const menu = document.getElementById('menu'), menuBtn = document.getElementById('menu-btn'), statsEl = document.getElementById('stats');
menuBtn.onclick = () => { const open = menu.hidden; menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
document.getElementById('menu-close').onclick = () => { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); };
function drawMenu() {
  const body = document.getElementById('menu-body');
  const chips = (name, list, cur) => list.map(([v, l]) => `<button type="button" class="chip" data-set="${name}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('');
  body.innerHTML = `
    <section><h3>Draw with</h3><p class="help">The same town, people and light three ways: square splats (the experiment), the ordinary 3D models drawn small and blown up into pixels, or the 3D models at full sharpness. The models load the first time you pick them.</p>
      <div class="chips">${chips('draw', DRAWS.map(d => [d.id, d.label]), S.draw)}</div></section>
    <section><h3>Pixel size</h3><p class="help">How many screen pixels one splat covers. Bigger = chunkier art. Changing it samples the town again (a few seconds).</p>
      <div class="chips">${chips('pix', PIXELS.map(p => [p, p + ' px']), S.pix)}</div></section>
    <section><h3>Camera distance</h3><div class="chips">${chips('zoom', ZOOMS.map(z => [z.id, z.label]), S.zoom)}</div></section>
    <section><h3>Time of day</h3>
      <div class="row"><input id="hour" type="range" min="0" max="24" step="0.1" value="${S.hour}" aria-label="Time of day"><output id="hour-out">${clockText(S.hour)}</output></div>
      <div class="chips">${chips('clock', [[false, 'Hold the time'], [true, 'Let the day pass']], S.clock)}</div>
      <p class="help">The day passes at the townsfolk's pace: 24 minutes a day, so people walk where they're going.</p></section>
    <section><h3>Townsfolk</h3><p class="help">Who is doing what right now — each one lives a whole day (work, meals, errands, chats, home and bed).</p>
      <ul class="folk" id="folk"></ul></section>
    <section><h3>Look</h3><div class="chips">
      ${chips('shadows', [[true, 'Shadows on'], [false, 'Shadows off']], S.shadows)}</div><div class="chips">
      ${chips('wind', [[true, 'Wind on'], [false, 'Still air']], S.wind)}</div><div class="chips">
      ${chips('poster', [[false, 'Full colour'], [true, 'Small palette']], S.poster)}</div><div class="chips">
      ${chips('grass', [[true, 'Grass blades'], [false, 'No grass']], S.grass)}</div></section>
    <section><h3>Controls</h3><p class="help">Click or tap the ground (hold to keep walking) · WASD or arrow keys · a gamepad's left stick.</p></section>`;
  body.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const k = b.dataset.set, raw = b.dataset.v, v = raw === 'true' ? true : raw === 'false' ? false : isNaN(Number(raw)) ? raw : Number(raw);
    const old = S[k]; S[k] = v; store.set(k, v); drawMenu();
    // the splats are sampled for one cell size: sample again only when they are what's on screen (or on the way back)
    const resample = () => { if (S.draw === 'splats' && Math.abs(cell - builtCell) / builtCell > 0.05) buildWorld(); };
    if ((k === 'pix' || k === 'zoom') && old !== v) { layout(); resample(); }
    if (k === 'grass' && old !== v) buildWorld();
    if (k === 'draw' && old !== v) { applyDraw(); resample(); }
  });
  const hr = body.querySelector('#hour');
  hr.oninput = () => { S.hour = Number(hr.value); TF.min = S.hour * 60; setTime(S.hour); body.querySelector('#hour-out').textContent = clockText(S.hour); store.set('hour', S.hour); };
}
function syncHour() { const hr = document.getElementById('hour'); if (hr) { hr.value = S.hour; document.getElementById('hour-out').textContent = clockText(S.hour); } }
const clockText = h => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
function drawFolk() {
  const ul = document.getElementById('folk'); if (!ul || menu.hidden || !life) return;
  const day = dayName(TF.day), DAYW = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  ul.innerHTML = `<li class="folk-day">${DAYW[day]}, ${clockText(TF.min / 60)}</li>` + life.people.map(p => `<li><b>${p.npc.label}</b><span>${p.label}${p.inside ? ' (inside)' : ''}</span></li>`).join('');
}
function drawStats() {
  if (!W) return;
  drawFolk();
  const people = actors.reduce((n, a) => n + a.splat.count, 0);
  if (modelMode()) {
    statsEl.innerHTML = `<b>${fps}</b> frames a second · drawing the 3D models${S.draw === 'pixel' ? `, picture ${lowW}×${lowH}` : ', full size'} · ${renderer.info.render.triangles.toLocaleString()} triangles · ${renderer.info.render.calls} draw calls`;
    return;
  }
  statsEl.innerHTML = `<b>${fps}</b> frames a second · <b>${(W.stats.splats / 1e6).toFixed(2)}M</b> town splats (${W.stats.houses} houses, ${W.stats.trees} trees) · <b>${Math.round(people / 1000)}k</b> on ${actors.length} people · picture ${lowW}×${lowH}`;
}

// ---------------------------------------------------------------- start
window.splatTown = { ready: false, state: S, actors, get life() { return life; }, get clock() { return { ...TF, weekday: dayName(TF.day) }; }, get sub() { return blitMat.uniforms.uSub.value.toArray(); }, get cam() { return camera.position.toArray(); }, get world() { return W; }, get models() { return models; }, get drawing() { return modelMode() ? S.draw : 'splats'; } };
let resizeT = 0;
addEventListener('resize', () => {
  layout();
  // a much smaller pixel cell (a phone turned sideways) would show holes: sample again once the size settles
  clearTimeout(resizeT); resizeT = setTimeout(() => { if (W && builtCell && (cell < builtCell * 0.9 || cell > builtCell * 1.6)) buildWorld(); }, 600);
});
layout(); setTime(S.hour); drawMenu();
renderer.setAnimationLoop(frame);
try {
  await buildWorld();
  statusEl.textContent = 'Dressing the villagers…';
  player = await makePerson(PEOPLE[0], 0);
  await setupTown();
  const [W, D] = await Promise.all([loadTrades(), import('../../avatar-3d/tabard/js/tabard.js').then(m => m.loadTabardData())]);
  await Promise.all(life.people.map((p, i) => { const body = i % 2 ? 'male' : 'female'; return makePerson({ body, items: dressFor(p.npc, W, D.items, { sex: body }).items }, i + 1, p); }));
  document.body.classList.remove('loading');
  document.body.classList.add('ready');
  window.splatTown.ready = true;
} catch (e) {
  console.error(e);
  statusEl.textContent = 'Could not build the town: ' + e.message;
}
