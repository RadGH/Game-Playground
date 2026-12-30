// Far Wilds F2 — getting around, in play (the rules are js/rules/travel.js). Movement skills are progression (owner,
// the Cube World idea): every one levels by use and the artifacts add to them.
//   * Jump (#360: its own button): a hop anywhere, out over a drop when you run at one; run off a ledge and you fall;
//   * Glide: Jump in the air opens a painted glider: a slow fall steered by the stick, rising in the updrafts that
//     stand at the foot of cliffs (drawn as drifting motes); Jump again folds it;
//   * Climb: Jump against a cliff or a wall climbs it while the stamina lasts (the bar over your head); stick into the
//     wall to go up, away from it to let go; out of stamina you fall (and can glide);
//   * Swim: deep water takes your breath (the bar); faster and longer with the skill; out of breath you start to drown;
//   * Boats: the Vehicle Kit rowboat waits on lake and sea shores; Use gets in, the stick steers, Use goes ashore where dry;
//   * Wild animals in the rings (the horse, the grey wolf, the brown bear, the dune runner, the mountain cat, the snow
//     elk), each with a favourite food that grows near them or drops from monsters: Use with it feeds one and it is
//     yours — a companion that follows and fights (Oathwild's pets); a mount (horse, elk, cat, dune runner) is ridden
//     with Use on Fauna Kit gaits, the rider on its saddle (attachRider), each with its own skill;
//   * Artifacts: one on high ground in every ring, under a beam you can see from afar: Use takes it, for good.
// The Jump button says what it will do (Climb, Jump, Glide, Fold, Let go, Leap); Mount calls your mount (#361); Use says what is in reach.
//
//   const TR = createTravel(ctx)   — made by play.js (ctx = its pieces); TR.jump(mv) · TR.callMount() · TR.step(dt) · TR.pose(a, u, k)
//   TR.reach(x, z) · TR.onKill(unit) · TR.reset() · TR.state() · TR.mode · TR.riding
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCritter } from '../../../oathwild/js/client/render/critters.js';
import { createFalCharacter } from '../../../../avatar-3d/fal/js/fal.js';
import { bodyFor } from '../../../oathwild/js/client/render/actors.js';
import { makeGlow } from '../../../oathwild/js/client/render/loot-bags.js';
import { spawnScaled } from '../rules/scale.js';
import { ringAt, distanceOf } from '../rules/bands.js';
import {
  travelState, travelStats, practise, airStep, climbStep, fallHurt, createUpdrafts, liftAt, boatSpots, shoreNear, sailable,
  artifactSpots, takeArtifact, animalSpots, foodNodes, feedRefusal, tame, foodDrop, addFood, animalOf, mountOf, mountSpeed, mountSlope, mountPet,
} from '../rules/travel.js';

const lerp = (a, b, k) => a + (b - a) * k;
const AIR = new Set(['air', 'glide', 'climb', 'sail']);
const SKILL_SAY = {
  glide: 'you fall more slowly and fly faster', climb: 'more stamina on a wall', swim: 'faster, and more breath',
  sail: 'your boat is faster', ride: 'every mount is faster',
};

// ------------------------------------------------------------------ painted pieces, built in code (one draw a piece)
/** A canvas painted once: the glider's wing cloth and the boat's sail. */
function clothTexture(a, b, mark) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = a; x.fillRect(0, 0, 256, 256);
  // painted stripes with soft brush edges and a little weave
  for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? b : a; x.globalAlpha = 0.92; x.fillRect(0, i * 44, 256, 40); }
  x.globalAlpha = 0.12; x.strokeStyle = '#000';
  for (let i = 0; i < 256; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 30, 256); x.stroke(); }
  x.globalAlpha = 0.9; x.fillStyle = mark;
  x.beginPath(); x.arc(128, 128, 38, 0, Math.PI * 2); x.fill();
  x.fillStyle = a; x.beginPath(); x.arc(128, 128, 20, 0, Math.PI * 2); x.fill();
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const coloured = (geo, colour, m = null) => {
  const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m);
  const c = new THREE.Color(colour), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 0.88 + 0.12 * ((i * 7) % 5) / 4; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
};
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
/** A round rod from a to b (painted). */
function rod(a, b, r, colour) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return coloured(new THREE.CylinderGeometry(r, r, len, 5), colour, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
const woodM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });

/** The glider: a painted delta wing (4.6 m), its keel and the bar the hero hangs from. Origin = the hands. */
function makeGlider(colour) {
  const g = new THREE.Group(); g.name = 'glider';
  const wing = new THREE.BufferGeometry();
  // nose, left tip, tail notch, right tip — two cambered halves (the cloth sags a little between the spars)
  const P = [[0, 0.15, 1.7], [-2.3, -0.1, -0.9], [0, 0.32, -0.55], [0, 0.15, 1.7], [0, 0.32, -0.55], [2.3, -0.1, -0.9]];
  const UV = [[0.5, 1], [0, 0], [0.5, 0.2], [0.5, 1], [0.5, 0.2], [1, 0]];
  wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3));
  wing.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV.flat()), 2));
  wing.computeVertexNormals();
  const cloth = new THREE.MeshStandardMaterial({ map: clothTexture('#f1e6c8', colour, '#b8432e'), side: THREE.DoubleSide, roughness: 0.8 });
  const w = new THREE.Mesh(wing, cloth); w.position.y = 1.35; w.castShadow = true; g.add(w);
  const frame = mergeGeometries([
    rod([0, 1.52, 1.72], [0, 1.68, -0.6], 0.035, '#5b3a22'),               // the keel
    rod([0, 1.5, 1.7], [-2.3, 1.25, -0.9], 0.03, '#5b3a22'),               // the leading edges
    rod([0, 1.5, 1.7], [2.3, 1.25, -0.9], 0.03, '#5b3a22'),
    rod([-0.6, 0.12, 0.15], [0.6, 0.12, 0.15], 0.025, '#3a2a1c'),          // the bar you hang from
    rod([-0.6, 0.12, 0.15], [0, 1.55, 0.3], 0.015, '#3a2a1c'),
    rod([0.6, 0.12, 0.15], [0, 1.55, 0.3], 0.015, '#3a2a1c'),
  ]);
  g.add(new THREE.Mesh(frame, woodM));
  g.visible = false;
  return g;
}

/** The boat: the Vehicle Kit's wooden rowboat (the one Drive Kit rows on its test lake: painted atlas, oars that row),
 *  loaded the first time a boat is near (its kit reads its data then). One per shore, in a paint of its own. */
let VK = null;
const vehicleKit = () => (VK ||= import('../../../../vehiclekit/js/kit.js'));
const BOAT_PAINTS = ['white', 'sky', 'green', 'red', 'sage', 'navy'];
async function makeBoat(i) {
  const K = await vehicleKit();
  const m = K.buildModel('rowboat', { paint: BOAT_PAINTS[i % BOAT_PAINTS.length] });
  m.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: m, row: (phase) => K.animateModel(m, { row: phase }) };
}

/** Food growing on the ground, one merged painted mesh per kind (bigger than life, so a thumb's view finds it). */
function foodKit() {
  const out = {};
  const leafy = (c, x, z) => coloured(new THREE.ConeGeometry(0.16, 0.32, 4), c, M4(x, 0.16, z, 0, 0.6));
  out.apple = mergeGeometries([
    coloured(new THREE.DodecahedronGeometry(0.42, 0), '#3f6a2a', M4(0, 0.3, 0, 0, 0, 0, 1, 0.7, 1)),
    ...[[0.2, 0.55, 0.15], [-0.22, 0.5, 0.05], [0.05, 0.62, -0.22], [0.3, 0.2, -0.2]].map(([x, y, z]) => coloured(new THREE.IcosahedronGeometry(0.13, 1), '#d8392e', M4(x, y, z))),
  ]);
  out.honey = mergeGeometries([
    coloured(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 6), '#d9a13a', M4(0, 0.35, 0)),
    coloured(new THREE.CylinderGeometry(0.2, 0.3, 0.25, 6), '#f2c255', M4(0, 0.82, 0)),
    coloured(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 6), '#3a2410', M4(0, 0.35, 0.33, Math.PI / 2)),
    coloured(new THREE.CylinderGeometry(0.5, 0.55, 0.16, 7), '#6a4a2a', M4(0, 0.06, 0)),
  ]);
  out.cactus = mergeGeometries([
    coloured(new THREE.CylinderGeometry(0.16, 0.2, 1.1, 6), '#4f8a4a', M4(0, 0.55, 0)),
    coloured(new THREE.CylinderGeometry(0.1, 0.12, 0.45, 6), '#4f8a4a', M4(0.24, 0.62, 0, 0, 0, -0.9)),
    coloured(new THREE.CylinderGeometry(0.1, 0.12, 0.4, 6), '#4f8a4a', M4(-0.22, 0.48, 0, 0, 0, 0.9)),
    ...[[0, 1.14, 0], [0.4, 0.78, 0], [-0.36, 0.6, 0]].map(([x, y, z]) => coloured(new THREE.IcosahedronGeometry(0.1, 0), '#e0558a', M4(x, y, z))),
  ]);
  out.lichen = mergeGeometries([
    coloured(new THREE.DodecahedronGeometry(0.5, 0), '#7d7f86', M4(0, 0.25, 0, 0.3, 0.4, 0, 1, 0.6, 1)),
    ...[[0.18, 0.5, 0.1], [-0.2, 0.46, -0.05], [0.02, 0.55, -0.22], [0.3, 0.32, 0.25]].map(([x, y, z]) => coloured(new THREE.DodecahedronGeometry(0.16, 0), '#bfe8d6', M4(x, y, z, 0, 0, 0, 1, 0.5, 1))),
    leafy('#9fd6c0', -0.32, 0.25),
  ]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.06 });
  return { geo: out, mat };
}

/** An artifact on its plinth: a relic shape in its colour, floating and turning. */
function relicGeo(shape) {
  if (shape === 'feather') return mergeGeometries([coloured(new THREE.ConeGeometry(0.22, 1.1, 4), '#ffffff', M4(0, 0, 0, 0, 0, 0.35, 1, 1, 0.25)), coloured(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 4), '#ffffff', M4(0.05, -0.1, 0, 0, 0, 0.35))]);
  if (shape === 'charm') return mergeGeometries([coloured(new THREE.TorusGeometry(0.32, 0.08, 6, 12), '#ffffff'), coloured(new THREE.OctahedronGeometry(0.16, 0), '#ffffff', M4(0, -0.32, 0))]);
  if (shape === 'saddle') return mergeGeometries([coloured(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 10, 1, true, 0, Math.PI), '#ffffff', M4(0, 0, 0, 0, 0, Math.PI / 2)), coloured(new THREE.BoxGeometry(0.12, 0.3, 0.12), '#ffffff', M4(0, 0.4, 0.15))]);
  if (shape === 'spikes') return mergeGeometries([0, 1, 2, 3].map(k => coloured(new THREE.ConeGeometry(0.08, 0.5, 4), '#ffffff', M4(Math.cos(k * 1.57) * 0.22, 0, Math.sin(k * 1.57) * 0.22, Math.PI, 0, 0))).concat([coloured(new THREE.TorusGeometry(0.26, 0.05, 5, 10), '#ffffff', M4(0, 0.22, 0, Math.PI / 2))]));
  // C1: the outer rings' wards — a visor of salt glass, a pair of boots, a little lantern
  if (shape === 'visor') return mergeGeometries([coloured(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 14, 1, true, -1.2, 2.4), '#ffffff'), coloured(new THREE.TorusGeometry(0.42, 0.035, 4, 16, Math.PI), '#ffffff', M4(0, 0.13, 0, Math.PI / 2))]);
  if (shape === 'boots') return mergeGeometries([-0.17, 0.17].flatMap(x => [coloured(new THREE.BoxGeometry(0.2, 0.5, 0.22), '#ffffff', M4(x, 0.1, 0)), coloured(new THREE.BoxGeometry(0.22, 0.14, 0.42), '#ffffff', M4(x, -0.15, 0.1))]));
  if (shape === 'lantern') return mergeGeometries([coloured(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 6), '#ffffff'), coloured(new THREE.ConeGeometry(0.28, 0.22, 6), '#ffffff', M4(0, 0.36, 0)), coloured(new THREE.TorusGeometry(0.12, 0.025, 4, 10), '#ffffff', M4(0, 0.55, 0))]);
  return mergeGeometries([coloured(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 14), '#ffffff', M4(0, 0, 0, Math.PI / 2)), coloured(new THREE.ConeGeometry(0.07, 0.55, 4), '#ffffff', M4(0, 0.08, 0.06, 0, 0, 0.6))]);
}

/** Rising air: drifting motes in a column (one Points draw a column, moved in the shader: nothing per frame but time). */
function updraftKit() {
  const n = 70, seeds = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { seeds[i * 3] = Math.random(); seeds[i * 3 + 1] = Math.random(); seeds[i * 3 + 2] = Math.random(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uH: { value: 40 }, uR: { value: 7 } },
    vertexShader: `uniform float uT; uniform float uH; uniform float uR; varying float vA;
      void main() { vec3 s = position; float y = fract(s.y + uT * (0.06 + 0.05 * s.z)); float a = s.x * 6.2832 + uT * 0.6 + y * 3.0;
        float r = uR * sqrt(s.z) * (0.7 + 0.3 * y);
        vec3 p = vec3(cos(a) * r, y * uH, sin(a) * r);
        vA = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.75, 1.0, y));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(260.0 / -mv.z, 2.0, 14.0); }`,
    fragmentShader: `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(0.85, 0.95, 1.0, (1.0 - d * 2.0) * vA * 0.75); }`,
  });
  return { make() { const p = new THREE.Points(geo, mat.clone()); p.frustumCulled = false; return p; } };
}

// ------------------------------------------------------------------ the system
export function createTravel(ctx) {
  const { app, W, world, hero, actors, cam, S, HERO, heightAt, moveDir } = ctx;
  const { D, T } = app, M = D.travel.move;
  const char = app.char, fw = char.fw, t = travelState(fw);
  const ground = (x, z) => W.ground(x, z), water = (x, z) => W.water(x, z);
  const start = W.start, scene = W.ov.scene;
  const root = new THREE.Group(); root.name = 'far wilds travel'; scene.add(root);
  let stats = travelStats(D, fw);
  const refreshStats = () => { stats = travelStats(D, fw); };

  const st = { mode: 'ground', y0: 0, y1: 0, air: null, climb: null, sail: null, ride: null, breath: stats.breath, wallT: -9, airT: 0, said: {}, landT: -9 };
  const now = () => world.t;

  // ---------------------------------------------------------------- practice → levels
  const acc = { glide: 0, climb: 0, swim: 0, sail: 0, ride: 0 };
  function train(id, amount) {
    acc[id] += amount; if (acc[id] < 1) return;
    const n = Math.floor(acc[id]); acc[id] -= n;
    if (id === 'glide') app.bumpStat?.('glided', n); else if (id === 'ride') app.bumpStat?.('rode', n);
    const ups = practise(D, fw, id, n);
    if (ups.length) { refreshStats(); const S0 = D.travel.skills[id]; app.toast(`${S0.name} is level ${ups[ups.length - 1]}: ${SKILL_SAY[id]}.`, 'good', 3200); app.cue('levelup'); }
  }

  // ---------------------------------------------------------------- the glider and the hero's body
  const glider = makeGlider(DODGE_TINT(ctx));
  root.add(glider);
  function heroActor() { return actors.get(HERO); }

  // ---------------------------------------------------------------- modes
  function setMode(m) {
    if (st.mode === m) return;
    const was = st.mode; st.mode = m;
    glider.visible = m === 'glide';
    if (m === 'ground') { st.air = null; st.climb = null; }
    ctx.onMode?.(m, was);
  }
  function groundY() { return heightAt(hero.x, hero.z); }
  function jump(dir, up, ahead) {
    st.air = { y: groundY() + 0.05, vx: dir.x * ahead, vz: dir.z * ahead, vy: up, glide: false, yaw: dir.x || dir.z ? Math.atan2(dir.x, dir.z) : hero.facing, peak: groundY(), soft: st.ride === 'cat' };
    st.y0 = st.y1 = st.air.y;
    hero.dash = null;
    setMode('air'); app.sfx('melee.swing');
  }
  /** A drop ahead (the ground 4.5 m on is lower than you by dropNeed, or water lies there): Dodge jumps. */
  function dropAhead(mv) {
    if (!mv) return false;
    const y = groundY(), ax = hero.x + mv.x * M.dropAhead, az = hero.z + mv.z * M.dropAhead;
    return y - ground(ax, az) > M.dropNeed;
  }
  /** A wall in front (the ground 0.8 m on rises half a metre or more above your feet). */
  function wallAhead(mv, y = groundY()) {
    if (!mv) return false;
    const ax = hero.x + mv.x * 0.8, az = hero.z + mv.z * 0.8;
    // (steeper than you can walk: the hero's own limit, heroMaxSlope, over those 0.8 m)
    return ground(ax, az) - y > M.heroMaxSlope * 0.8 || (now() - (S.wallAt ?? -9) < 0.4 && ground(ax, az) - y > 0.4);
  }
  function startClimb(mv, y) {
    if (st.ride) dismount(true);
    st.climb = { dir: { x: mv.x, z: mv.z }, stamina: stats.climbStamina, max: stats.climbStamina, y };
    st.y0 = st.y1 = y;
    hero.dash = null;
    setMode('climb');
    if (!st.said.climb) { st.said.climb = true; app.toast('Climbing: push the stick into the wall to go up, away from it to let go. Watch your stamina.', '', 4200); }
  }

  /** Jump (#360, its own button): a hop on open ground, off a ledge out over the drop, the glider in the air, a climb at a
   *  wall, a mount's leap; on a wall it lets go. */
  function jumpBtn(mv) {
    const m = st.mode;
    if (hero.rush || hero.dash) return false;
    if (m === 'sail') return true;
    if (m === 'glide') { st.air.glide = false; setMode('air'); app.sfx('melee.swing'); return true; }
    if (m === 'climb') { const d = st.climb.dir; st.air = { y: st.y1, vx: -d.x * 3, vz: -d.z * 3, vy: 2.5, glide: false, yaw: Math.atan2(-d.x, -d.z), peak: st.y1 }; setMode('air'); return true; }
    if (m === 'air') {
      if (mv && st.air.hitT && now() - st.air.hitT < 0.5) { startClimb(mv, st.air.y); return true; }
      if (st.air.y - ground(hero.x, hero.z) < M.glideMinHeight) return true;
      st.air.glide = true; st.air.vy = Math.max(st.air.vy, -3); if (mv) st.air.yaw = Math.atan2(mv.x, mv.z);
      setMode('glide'); app.sfx('cast.start');
      if (!st.said.glide) { st.said.glide = true; app.toast('Gliding: steer with the stick. Rising air at the foot of cliffs lifts you. Jump folds the glider.', '', 4600); }
      return true;
    }
    // on the ground
    if (hero.swimming) return false;
    if (st.ride) {
      const mt = mountOf(D, st.ride), dir = mv || faceDir();
      if (mt?.skill === 'leap') jump(dir, 7.5, 15); else jump(dir, 5, 8);
      return true;
    }
    if (mv && wallAhead(mv)) { startClimb(mv, groundY()); return true; }
    if (mv && dropAhead(mv)) { jump(mv, M.jumpUp, M.jumpAhead); return true; }
    jump(mv || { x: 0, z: 0 }, M.jumpUp, mv ? M.hopAhead * (mv.k ?? 1) : 0);
    return true;
  }
  const faceDir = () => ({ x: Math.sin(hero.facing), z: Math.cos(hero.facing) });
  /** What Jump would do now (its button's word). */
  function jumpWord() {
    const m = st.mode, mv = moveDir();
    if (m === 'glide') return 'Fold';
    if (m === 'climb') return 'Let go';
    if (m === 'air') return st.air.y - ground(hero.x, hero.z) >= M.glideMinHeight ? 'Glide' : 'Jump';
    if (m === 'sail') return 'Jump';
    if (st.ride) return mountOf(D, st.ride)?.skill === 'leap' ? 'Leap' : 'Jump';
    if (mv && !hero.swimming && wallAhead(mv)) return 'Climb';
    return 'Jump';
  }

  /** The fight buttons: off the mount first; nothing while in the air, on a wall or in a boat. → may it go on? */
  function fightPressed() {
    if (st.ride) dismount(false);
    return !AIR.has(st.mode);
  }
  const holdsMove = () => AIR.has(st.mode);
  /** × the sim's step for the hero (on a mount; swimming). */
  function speedK() {
    if (hero.dash || hero.rush) return 1;
    if (st.ride) return mountSpeed(D, fw, st.ride, ringAt(D, distanceOf(hero.x, hero.z, start)).id);
    if (hero.swimming) return stats.swimSpeed;
    return 1;
  }
  const maxSlope = () => mountSlope(D, st.ride, M.heroMaxSlope);

  /** After the hero walked a step on the ground (settled): ledges, practice, breath. */
  function afterGround(prev, s) {
    const run = Math.hypot(hero.x - prev.x, hero.z - prev.z);
    if (st.mode !== 'ground') return;
    const g0 = ground(prev.x, prev.z), g1 = ground(hero.x, hero.z), wet = s?.swim;
    if (!wet && g0 - g1 > M.ledgeDrop && run > 0.05) {
      // off a ledge: a fall from where you were, carried on by your run
      st.air = { y: g0, vx: (hero.x - prev.x) / ctx.STEP, vz: (hero.z - prev.z) / ctx.STEP, vy: 1, glide: false, yaw: Math.atan2(hero.x - prev.x, hero.z - prev.z), peak: g0, soft: st.ride === 'cat' };
      st.y0 = st.y1 = g0; setMode('air');
      return;
    }
    if (st.ride) train('ride', run);
    if (wet) train('swim', run);
  }

  // ---------------------------------------------------------------- one sim step
  let drafts = [];
  const air = createUpdrafts(D, app.seed, ground);
  function step(dt) {
    st.y0 = st.y1;
    // breath: deep water takes it, land and shallows give it back
    if (hero.swimming && st.mode === 'ground') {
      st.breath -= dt;
      if (st.breath <= 0) {
        st.breath = 0;
        const dmg = hero.maxHp * M.drownShare * dt; hero.hp = Math.max(0, hero.hp - dmg);
        if (hero.hp <= 0) hero.hp = 1;
        if (!st.drownSaid || performance.now() - st.drownSaid > 5000) { st.drownSaid = performance.now(); app.toast('Out of breath: get to the shore.', 'bad', 2600); }
      }
    } else st.breath = Math.min(stats.breath, st.breath + M.breathRefill * dt);
    drafts = air.near(hero.x, hero.z, 260);

    const m = st.mode;
    if (m === 'air' && hero.rush) { setMode('ground'); st.y1 = groundY(); return; }       // (a leap or a charge spell takes over)
    if (m === 'air' || m === 'glide') {
      const A = st.air, mv = moveDir();
      const lift = A.glide ? liftAt(D, drafts, hero.x, A.y, hero.z) : 0;
      const px = hero.x, pz = hero.z;
      const r = airStep(M, A, dt, { ground, water, steer: mv, stats, lift, x: hero.x, z: hero.z });
      hero.x = r.x; hero.z = r.z; hero.facing = A.yaw = A.glide ? A.yaw : Math.atan2(A.vx || Math.sin(A.yaw), A.vz || Math.cos(A.yaw));
      A.peak = Math.max(A.peak, A.y);
      if (A.glide) { train('glide', Math.hypot(hero.x - px, hero.z - pz)); if (lift && !st.said.lift) { st.said.lift = true; app.toast('Rising air: it carries you up.', 'good', 2200); } }
      if (r.hitWall) A.hitT = now();
      st.y1 = A.y;
      if (r.landed) {
        const share = A.glide || A.soft || r.wet ? 0 : fallHurt(M, r.speed);
        if (share > 0) {
          const dmg = Math.round(hero.maxHp * share);
          hero.hp = Math.max(1, hero.hp - dmg);
          app.hud.number(hero.x, A.y + 1.8, hero.z, `${dmg}`, 'hurt'); app.hud.hurt(); app.sfx('melee.hit');
        }
        st.landT = now();
        setMode('ground');
      }
    } else if (m === 'climb') {
      const C = st.climb, mv = moveDir();
      const into = mv ? mv.x * C.dir.x + mv.z * C.dir.z : 0;
      if (into < -0.5) { jumpBtn(null); return; }
      const cs = { y: C.y, dir: C.dir, stamina: C.stamina, rose: C.rose || 0 };
      const r = climbStep(M, cs, dt, { ground, up: Math.max(0, into) * Math.min(1, mv ? mv.k ?? 1 : 0), stats, x: hero.x, z: hero.z });
      C.stamina = cs.stamina; C.rose = cs.rose; train('climb', Math.max(0, cs.y - C.y)); C.y = cs.y;
      hero.x = r.x; hero.z = r.z; hero.facing = Math.atan2(C.dir.x, C.dir.z);
      st.y1 = C.y;
      if (r.top) setMode('ground');
      else if (r.fell) { st.air = { y: C.y, vx: -C.dir.x * 1, vz: -C.dir.z * 1, vy: 0, glide: false, yaw: Math.atan2(-C.dir.x, -C.dir.z), peak: C.y }; setMode('air'); app.toast('Out of stamina!', 'bad', 1600); }
    } else if (m === 'sail') stepSail(dt);
    else st.y1 = groundY();
  }

  // ---------------------------------------------------------------- boats
  // C1: the realm's water grid as a quick first look (water with dry ground within ~44 m), so the scan stays quick on 20 km
  let wet = null;
  try { const WL = W.realm.waterLevel?.(); if (WL?.length) { const N = Math.round(Math.sqrt(WL.length)), cell = W.realm.size / N; const R = Math.max(1, Math.ceil(44 / cell)); wet = (x, z) => { const i = Math.floor(x / cell), j = Math.floor(z / cell); let w = false, d = false; for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const v = WL[b * N + a]; if (v === v) w = true; else d = true; if (w && d) return true; } return false; }; } } catch { wet = null; }
  // (kept on the device per world: same world, same boats, so a later visit skips the scan)
  const BK = `farwilds.boats.c1.${app.seed}.${W.realm.size}`;
  let spots = null;
  try { spots = JSON.parse(localStorage.getItem(BK) || 'null'); } catch { spots = null; }
  if (!Array.isArray(spots)) { spots = boatSpots(D, app.seed, { size: W.realm.size, ground, water, wet }); try { localStorage.setItem(BK, JSON.stringify(spots)); } catch { /* storage full or blocked */ } }
  const boats = spots.map(s => { const left = t.boats[s.id]; return { ...s, x: left ? left[0] : s.x, z: left ? left[1] : s.z, yaw: left ? left[2] : s.yaw, mesh: null }; });
  const boatY = (x, z) => (water(x, z) ?? ground(x, z)) - 0.2;          // the rowboat's keel 0.2 m under the surface
  function enterBoat(b) {
    if (st.ride) dismount(true);
    st.sail = { boat: b, speed: 0 };
    hero.x = b.x; hero.z = b.z; hero.facing = b.yaw;
    st.y0 = st.y1 = boatY(b.x, b.z);
    t.sailing = b.id;
    hidePet(true);
    setMode('sail'); app.sfx('ui.click');
    if (!st.said.sail) { st.said.sail = true; app.toast('In the boat: steer with the stick. Use goes ashore where the land is dry.', '', 4200); }
  }
  function leaveBoat() {
    const b = st.sail?.boat; if (!b) return false;
    const to = shoreNear(D, b.x, b.z, { ground, water }); if (!to) { app.toast('No dry shore here: sail closer to land.', 'bad', 2200); return false; }
    t.boats[b.id] = [Math.round(b.x * 10) / 10, Math.round(b.z * 10) / 10, Math.round(b.yaw * 100) / 100];
    hero.x = to[0]; hero.z = to[1]; st.sail = null; t.sailing = null;
    setMode('ground'); hidePet(false);
    ctx.teleported?.();
    return true;
  }
  function stepSail(dt) {
    const Sl = st.sail, b = Sl.boat, mv = moveDir();
    let want = 0;
    if (mv) {
      const yawW = Math.atan2(mv.x, mv.z); let d = yawW - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      b.yaw += Math.max(-1.3 * dt, Math.min(1.3 * dt, d));
      want = stats.sailSpeed * (mv.k ?? 1) * Math.max(0.25, Math.cos(d));
    }
    Sl.speed += (want - Sl.speed) * Math.min(1, dt * 1.2);
    const nx = b.x + Math.sin(b.yaw) * Sl.speed * dt, nz = b.z + Math.cos(b.yaw) * Sl.speed * dt;
    if (sailable(D, ground, water, nx + Math.sin(b.yaw) * 2, nz + Math.cos(b.yaw) * 2)) { train('sail', Math.hypot(nx - b.x, nz - b.z)); b.x = nx; b.z = nz; }
    else Sl.speed *= 0.2;
    hero.x = b.x; hero.z = b.z; hero.facing = b.yaw;
    st.y1 = boatY(b.x, b.z);
  }
  function drawBoats(x, z, k) {
    for (const b of boats) {
      const d = Math.hypot(b.x - x, b.z - z), on = d < 420;
      if (on && !b.mesh && !b.loading) { b.loading = true; makeBoat(boats.indexOf(b)).then(M => { b.loading = false; b.boat = M; b.mesh = M.group; root.add(b.mesh); }).catch(e => { b.loading = false; console.warn('[farwilds] boat', e?.message || e); }); }
      if (!on && b.mesh) { b.mesh.removeFromParent(); b.mesh = null; b.boat = null; }
      if (b.mesh) {
        if (st.sail?.boat === b) { b.phase = (b.phase || 0) + Math.min(1, Math.abs(st.sail.speed) / 4) * 0.12; b.boat.row(b.phase); }
        const tt = performance.now() / 1000, bx = st.sail?.boat === b ? lerp(ctx.prevX(), hero.x, k) : b.x, bz = st.sail?.boat === b ? lerp(ctx.prevZ(), hero.z, k) : b.z;
        b.mesh.position.set(bx, boatY(bx, bz) + Math.sin(tt * 1.3 + b.x) * 0.06, bz);
        b.mesh.rotation.set(Math.sin(tt * 1.1 + b.z) * 0.04, b.yaw, Math.sin(tt * 0.9) * 0.05 - (st.sail?.boat === b ? Math.min(0.12, st.sail.speed * 0.012) : 0));
      }
    }
  }

  // ---------------------------------------------------------------- artifacts
  const arts = artifactSpots(D, app.seed, { start, ground, water });
  const plinthGeo = mergeGeometries([
    coloured(new THREE.CylinderGeometry(1.2, 1.45, 0.5, 8), '#6f6a60', M4(0, 0.25, 0)),
    coloured(new THREE.CylinderGeometry(0.75, 0.95, 0.9, 8), '#9a9284', M4(0, 0.95, 0)),
    coloured(new THREE.CylinderGeometry(0.85, 0.75, 0.18, 8), '#b9b0a0', M4(0, 1.45, 0)),
  ]);
  // a beam of light over every artifact not yet taken, seen from far off (no fog on it: you see it across a ring)
  const beamTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const beamGeo = new THREE.CylinderGeometry(0.55, 0.9, 90, 10, 1, true); beamGeo.translate(0, 45, 0);
  for (const a of arts) {
    const g = new THREE.Group(); g.position.set(a.x, ground(a.x, a.z) - 0.1, a.z);
    const p = new THREE.Mesh(plinthGeo, woodM); p.castShadow = true; g.add(p);
    const mat = new THREE.MeshStandardMaterial({ color: a.colour, emissive: new THREE.Color(a.colour), emissiveIntensity: 1.6, roughness: 0.35, flatShading: true });
    const relic = new THREE.Mesh(relicGeo(a.shape), mat); relic.position.y = 2.4; relic.scale.setScalar(1.5); g.add(relic);
    const glow = makeGlow('legendary', 1.6); glow.position.y = 1.55; g.add(glow);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: beamTex, color: a.colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
    beam.position.y = 1.5; beam.renderOrder = 3; g.add(beam);
    g.userData = { relic, glow, beam };
    g.visible = false;
    root.add(g); a.mesh = g;
  }
  const artTaken = id => t.artifacts.includes(id);
  function updateArtifacts(x, z, dt) {
    for (const a of arts) {
      const d = Math.hypot(a.x - x, a.z - z);
      a.mesh.visible = d < 1800;
      if (!a.mesh.visible) continue;
      const taken = artTaken(a.id);
      a.mesh.userData.relic.visible = !taken; a.mesh.userData.glow.visible = !taken; a.mesh.userData.beam.visible = !taken;
      if (!taken) { a.mesh.userData.relic.rotation.y += dt * 0.9; a.mesh.userData.relic.position.y = 2.4 + Math.sin(performance.now() / 700) * 0.15; }
      if (d < 320 && !t.seen.includes(a.id)) { t.seen.push(a.id); refreshMap(); if (!taken) app.toast(`Something glows on the high ground nearby: an artifact. Climb or glide to it.`, '', 3600); }
    }
  }
  function take(a) {
    const r = takeArtifact(D, fw, a.id); if (!r.ok) { app.toast(r.why, 'bad', 2000); return; }
    refreshStats();
    if (!t.seen.includes(a.id)) t.seen.push(a.id);
    app.hud.artifact?.(a);
    app.toast(`${a.name}: ${a.about}`, 'good', 4600); app.cue('levelup');
    app.onArtifact?.(t.artifacts.length);
    refreshMap(); app.save?.();
  }

  // ---------------------------------------------------------------- wild animals, their food, companions
  const wild = new Map();           // spot id → { spot, a, x, z, tx, tz, wait, speed, run }
  const nodes = new Map();          // food node id → { node, mesh }
  const FK = foodKit();
  let wildT = 0;
  function updateWild(dt, x, z) {
    if ((wildT -= dt) <= 0) {
      wildT = 0.6;
      const near = animalSpots(D, app.seed, x, z, 140, { start, ground, water });
      const keep = new Set();
      for (const s of near) {
        if (t.tamed[s.id]) continue;
        if (ctx.nearTown?.(s.x, s.z)) continue;
        const d = Math.hypot(s.x - x, s.z - z); if (d > 130) continue;
        keep.add(s.id);
        if (!wild.has(s.id)) {
          const id = `wild:${s.id}`;
          const a = actors.unit(id, { id, k: 'monster', n: s.name, lv: 1, side: 'wild', mh: 1, def: s.monster, art: s.art, rank: 'normal' });
          wild.set(s.id, { spot: s, id, a, x: s.x, z: s.z, tx: s.x, tz: s.z, wait: 1 + Math.random() * 3, speed: 0, run: 0, face: Math.random() * 6.28 });
        }
        for (const n of foodNodes(D, app.seed, s, { ground, water })) if (!nodes.has(n.id)) {
          const mesh = new THREE.Mesh(FK.geo[n.food], FK.mat); mesh.position.set(n.x, ground(n.x, n.z), n.z); mesh.rotation.y = n.x; mesh.castShadow = true; root.add(mesh);
          nodes.set(n.id, { node: n, mesh, spot: s.id });
        }
      }
      for (const [k, w] of wild) if (!keep.has(k)) { actors.drop(w.id); wild.delete(k); }
      for (const [k, n] of nodes) if (!keep.has(n.spot)) { n.mesh.removeFromParent(); nodes.delete(k); }
    }
    const hx = hero.x, hz = hero.z;
    for (const w of wild.values()) {
      const A = animalOf(D, w.spot.kind), dh = Math.hypot(hx - w.x, hz - w.z), hasFood = (t.food[A.food] || 0) > 0;
      let speed = 0;
      if (dh < D.travel.animalShy && !hasFood && !st.ride) w.run = 1.6;
      if (w.run > 0) {
        w.run -= dt; const l = dh || 1; w.tx = w.x + (w.x - hx) / l * 6; w.tz = w.z + (w.z - hz) / l * 6;
      } else if (hasFood && dh < 14) { w.face = Math.atan2(hx - w.x, hz - w.z); w.tx = w.x; w.tz = w.z; }
      else if ((w.wait -= dt) <= 0 && Math.hypot(w.tx - w.x, w.tz - w.z) < 0.5) {
        const a = Math.random() * 6.28, r = Math.random() * D.travel.animalWander;
        w.tx = w.spot.x + Math.cos(a) * r; w.tz = w.spot.z + Math.sin(a) * r; w.wait = 2 + Math.random() * 4;
      }
      const dx = w.tx - w.x, dz = w.tz - w.z, dl = Math.hypot(dx, dz);
      if (dl > 0.3) {
        const v = w.run > 0 ? 5.5 : 1.3, s = Math.min(dl, v * dt);
        const nx = w.x + dx / dl * s, nz = w.z + dz / dl * s;
        const wy = water(nx, nz);
        if ((wy === null || wy < ground(nx, nz) + 0.4) && Math.abs(ground(nx, nz) - ground(w.x, w.z)) < s * 1.6 + 0.05) { w.x = nx; w.z = nz; speed = v; w.face = Math.atan2(dx, dz); }
        else { w.tx = w.x; w.tz = w.z; }
      }
      w.speed += (speed - w.speed) * Math.min(1, dt * 8);
      w.a.place(w.x, ground(w.x, w.z), w.z, w.face);
      actors.moveClip(w.a, w.speed);
    }
    // food underfoot
    for (const [k, n] of nodes) {
      const ago = (Date.now() - (t.gathered[k] || 0)) / 1000, up = ago > D.travel.foodRegrow;
      n.mesh.visible = up;
      if (up) { n.mesh.rotation.y += dt * 0.3; if (Math.hypot(n.node.x - hx, n.node.z - hz) < 1.7 && st.mode === 'ground') gather(n); }
    }
  }
  function gather(n) {
    const F = D.travel.foods[n.node.food];
    if (addFood(D, fw, n.node.food, 1) < 1) { if (!st.fullSaid || performance.now() - st.fullSaid > 8000) { st.fullSaid = performance.now(); app.toast(`You carry all the ${F.plural} you can.`, '', 2000); } return; }
    t.gathered[n.node.id] = Date.now();
    app.hud.number(n.node.x, ground(n.node.x, n.node.z) + 1.3, n.node.z, `+1 ${F.name}`, 'heal'); app.sfx('pickup.normal');
    if (!st.said['food-' + n.node.food]) { st.said['food-' + n.node.food] = true; const A = D.travel.animals.find(a => a.food === n.node.food); if (A) app.toast(`${F.name}: the ${A.name.toLowerCase()}'s favourite food. Walk up to one and Use to feed it.`, '', 4200); }
  }
  /** A monster beaten: its food, sometimes (meat from beasts, marrowbones from the Red Breaks on). */
  function onKill(unit, at) {
    const def = unit?.defId || '', fam = unit?.family || (/wolf|bear|boar|lion|hound|hyena|rat|stag|deer|drake|beast|bristle/.test(def) ? 'beast' : '');
    const ringIndex = ringAt(D, distanceOf(at?.x ?? hero.x, at?.z ?? hero.z, start)).index ?? 0;
    const f = foodDrop(D, world.rng, { family: fam, ringIndex });
    if (!f) return;
    if (addFood(D, fw, f, 1) > 0) { const F = D.travel.foods[f]; app.hud.number(at?.x ?? hero.x, heightAt(at?.x ?? hero.x, at?.z ?? hero.z) + 2, at?.z ?? hero.z, `+1 ${F.name}`, 'heal'); }
  }
  function feed(w) {
    const r = tame(D, fw, w.spot); if (!r.ok) { app.toast(r.why, 'bad', 2200); return; }
    actors.get(w.id)?.act?.('idle2');
    actors.drop(w.id); wild.delete(w.spot.id);
    for (const [k, n] of nodes) if (n.spot === w.spot.id) { n.mesh.removeFromParent(); nodes.delete(k); }
    ctx.fx?.impact?.([w.x, ground(w.x, w.z) + 1, w.z], null, 'nature', 1.4);
    despawnPet();
    spawnPet(r.pet, [w.x, w.z]);
    app.toast(`${r.animal.name} eats from your hand. It is yours now${r.animal.mount ? ': Use beside it to ride.' : ': it follows you and fights beside you.'}`, 'good', 4600);
    app.cue('levelup'); app.onTamed?.();
    app.save?.();
  }

  // companions: the active one in the sim (Oathwild's pets follow and fight), resting a while after it falls
  let petUnit = null, petRestUntil = 0, petHidden = false, petT = 0;
  const activePet = () => t.pets.find(p => p.id === t.active) || null;
  function spawnPet(pet, at = null) {
    const A = animalOf(D, pet.kind); if (!A) return null;
    const p = at || [hero.x + 2, hero.z + 1.5];
    const u = spawnScaled(world, T, A.monster, char.level, p, { side: hero.side, owner: HERO, power: A.pet?.dmg ?? 0.5 });
    if (!u) return null;
    u.kind = 'pet'; u.name = pet.name; u.fwPet = pet.id;
    u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * (A.pet?.hp ?? 1)));
    if (A.mount) { u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * 0.4))); }
    u.temper = 'hostile';
    petUnit = u.id;
    return u;
  }
  function despawnPet() { if (petUnit && world.units.has(petUnit)) world.units.delete(petUnit); petUnit = null; }
  function hidePet(on) { petHidden = on; if (on) despawnPet(); }
  function updatePet(dt) {
    if ((petT -= dt) > 0) return; petT = 0.5;
    const pet = activePet();
    if (!pet || petHidden || st.ride || st.mode === 'sail') { if (petUnit && (!pet || petHidden || st.ride)) despawnPet(); return; }
    if (petUnit && !world.units.has(petUnit)) { petUnit = null; petRestUntil = Date.now() + D.travel.petRest * 1000; app.toast(`${pet.name} is hurt and goes to rest. It comes back in a minute.`, '', 3000); return; }
    if (petUnit && world.units.get(petUnit)?.fwPet !== pet.id) despawnPet();
    if (!petUnit && Date.now() > petRestUntil && st.mode === 'ground') spawnPet(pet);
  }
  function setActive(id) { t.active = id; despawnPet(); petRestUntil = 0; petT = 0; app.save?.(); }

  // mounts: the mount's own body under the rider (Oathwild's actors draw the rider on its saddle: attachRider)
  const bodyCache = new Map();
  async function mountBody(kind) {
    const A = animalOf(D, kind), m = A.mount;
    const spec = kind === 'horse' ? { body: 'riding-horse' } : bodyFor(app.art, A.art);
    const c = spec.critter ? await createCritter(spec.critter) : await createFalCharacter(spec.body);
    c.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c.group), h = Math.max(0.2, box.max.y - box.min.y);
    c.group.scale.setScalar(m.height / h);
    if (spec.tint) { const tint = new THREE.Color(spec.tint); c.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.color.lerp(tint, 0.55); } }); }
    return c;
  }
  async function mount(pet) {
    const a = heroActor(); if (!a) return;
    if (st.mode !== 'ground' || hero.swimming) return;
    const kind = pet.kind;
    st.ride = kind; despawnPet();
    if (a.fwMountKind !== kind) {
      if (a.mountBody) { a.seat?.detach?.(); a.seat = null; a.mountBody.group.removeFromParent(); a.mountBody = null; }
      a.mountLoading = true; a.fwMountKind = kind;
      try {
        const c = bodyCache.get(kind) || await mountBody(kind); bodyCache.set(kind, c);
        if (st.ride !== kind) { a.mountLoading = false; return; }
        a.mountBody = c; a.mountSeat = [0, mountOf(D, kind).height * 0.62, 0.1]; a.mountBone = 'spine_2'; a.mountRider = null;
        a.root.add(c.group);
      } catch (e) { console.warn('[farwilds] mount body', kind, e); }
      a.mountLoading = false;
    }
    actors.setMounted(a, true);
    app.sfx('ui.click');
    const mt = mountOf(D, kind);
    if (!st.said['ride-' + kind]) { st.said['ride-' + kind] = true; app.toast(`Riding: ${pet.name}. ${mt.skillText} Attacking gets you off.`, '', 4600); }
  }
  /** #361: the mount you own comes when you call it, wherever you are (js/rules/travel.js mountPet: the one with you, else
   *  the last you rode); called again, you get off. */
  function callMount() {
    if (st.ride) { dismount(false); return true; }
    const pet = mountPet(D, fw);
    if (!pet) { const S1 = D.travel.stable; app.toast(`You have no mount yet. The stable master in any town sells one from level ${S1.level}, or feed a wild horse an apple.`, '', 4200); return false; }
    if (st.mode !== 'ground' || hero.swimming) return false;
    if (now() - (S.hurtAt ?? -99) < D.travel.stable.calm) { app.toast('Not in the middle of a fight.', 'bad', 1600); return false; }
    t.rode = pet.id; mount(pet); return true;
  }
  /** The Mount button's word, or null (no mount yet, or no place for one). */
  function mountWord() { return st.ride ? 'Get off' : st.mode === 'ground' && !hero.swimming && mountPet(D, fw) ? 'Mount' : null; }
  /** The mount's body loaded and its shaders built ahead (behind the loading screen, or as you buy it). */
  async function warmMount() {
    const pet = mountPet(D, fw); if (!pet || bodyCache.has(pet.kind)) return;
    try { const c = await mountBody(pet.kind); bodyCache.set(pet.kind, c); await W.ov.warm(c.group, { hidden: true }); } catch (e) { console.warn('[farwilds] mount', e?.message || e); }
  }
  function dismount(quiet) {
    if (!st.ride) return;
    st.ride = null;
    const a = heroActor(); if (a) actors.setMounted(a, false);
    petT = 0;
    if (!quiet) app.sfx('ui.click');
  }

  // ---------------------------------------------------------------- Use: what is in reach (town.js asks)
  function reach(x, z, within) {
    if (st.mode === 'sail') { const can = !!shoreNear(D, hero.x, hero.z, { ground, water }); return can ? { kind: 'travel', label: 'Go ashore', d: 0, run: leaveBoat } : null; }
    if (AIR.has(st.mode)) return null;
    if (st.ride) return { kind: 'travel', label: 'Get off', d: 0, run: () => dismount(false) };
    let best = null;
    const offer = (d, label, run) => { if (d < within && (!best || d < best.d)) best = { kind: 'travel', label, d, run }; };
    for (const w of wild.values()) {
      const d = Math.hypot(w.x - x, w.z - z), A = animalOf(D, w.spot.kind), F = D.travel.foods[A.food];
      if (d > D.travel.feedMetres) continue;
      const why = feedRefusal(D, fw, w.spot);
      offer(d, why ? `${A.name}: wants ${F.plural}` : `Feed: ${F.name.toLowerCase()}`, why ? () => app.toast(`${A.name}s like ${F.plural}. ${F.node ? 'They grow near where it lives.' : 'Beaten monsters drop them.'}`, '', 3200) : () => feed(w));
    }
    const pet = activePet(), pu = petUnit && world.units.get(petUnit);
    if (pet && pu && mountOf(D, pet.kind) && !hero.swimming) offer(Math.hypot(pu.x - x, pu.z - z) - 0.5, `Ride: ${pet.name}`, () => { t.rode = pet.id; mount(pet); });
    for (const b of boats) offer(Math.hypot(b.x - x, b.z - z) - 2.5, 'Take the boat', () => enterBoat(b));
    for (const a of arts) if (!artTaken(a.id)) offer(Math.hypot(a.x - x, a.z - z) - 3, `Take: ${a.name}`, () => take(a));
    return best;
  }

  // ---------------------------------------------------------------- drawing: the hero's pose, the glider, the bars
  /** Where the hero is drawn this frame (null = on the ground, as always). */
  function drawY(k) { return AIR.has(st.mode) ? lerp(st.y0, st.y1, k) : null; }
  function pose(a, dt) {
    if (!a?.body) return;
    const b = a.body, m = st.mode;
    let want = null;
    if (m === 'air') want = st.ride ? null : 'Jump_Loop';        // (a rider keeps the saddle pose through a jump)
    else if (m === 'glide') want = 'Jump_Loop';
    else if (m === 'climb') want = 'Swim_Fwd_Loop';
    else if (m === 'sail') want = 'Sitting_Idle_Loop';
    if (want && b.isTabard && a.clip !== want) { b.play(want, 0.2); a.clip = want; }
    if (b.group && (m === 'climb' || m === 'sail')) {
      // on a wall: the crawl stood up against it (arms reaching up in turn); in the boat: sat on the thwart
      b.group.rotation.x = m === 'climb' ? -1.45 : 0;
      b.group.position.set(0, m === 'climb' ? 0.9 : 0.02, m === 'climb' ? -0.25 : 0);
      if (m === 'sail') a.root.rotation.y += Math.PI;       // the rower sits facing the stern (the Vehicle Kit's rowing seat)
      a.fwPosed = true;
    } else if (b.group && a.fwPosed) { a.fwPosed = false; b.group.rotation.x = 0; b.group.position.set(0, 0, 0); }
    if (m === 'glide') {
      const p = a.root.position;
      glider.position.set(p.x, p.y + 1.75, p.z);
      const turn = st.air ? (st.air.yaw - (st.prevYaw ?? st.air.yaw)) / Math.max(1e-3, dt) : 0; st.prevYaw = st.air?.yaw;
      glider.rotation.set(-0.08, a.root.rotation.y, THREE.MathUtils.clamp(-turn * 0.35, -0.45, 0.45), 'YXZ');
    }
  }
  const bar = document.createElement('div'); bar.className = 'fw-tbar'; bar.hidden = true; bar.innerHTML = '<span data-l></span><i><b data-f></b></i>';
  document.getElementById('hud')?.append(bar);
  function hudBar(project) {
    let lab = null, f = 0, low = false;
    if (st.mode === 'climb') { lab = 'Stamina'; f = st.climb.stamina / st.climb.max; }
    else if (hero.swimming && st.breath < stats.breath - 0.05) { lab = 'Breath'; f = st.breath / stats.breath; }
    if (!lab) { if (!bar.hidden) bar.hidden = true; return; }
    low = f < 0.3;
    const p = project(hero.x, (drawY(1) ?? heightAt(hero.x, hero.z)) + 2.6, hero.z);
    bar.hidden = !p.on;
    bar.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
    bar.querySelector('[data-l]').textContent = lab;
    bar.querySelector('[data-f]').style.width = `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`;
    bar.classList.toggle('fw-low', low);
  }
  // updraft columns
  const UK = updraftKit(), columns = new Map();
  function drawDrafts(x, z) {
    const keep = new Set();
    for (const u of drafts) {
      if (Math.hypot(u.x - x, u.z - z) > 240) continue;
      keep.add(u.id);
      if (!columns.has(u.id)) { const p = UK.make(); p.position.set(u.x, u.low, u.z); p.material.uniforms.uH.value = Math.max(20, u.top - u.low); p.material.uniforms.uR.value = u.r; root.add(p); columns.set(u.id, p); }
    }
    for (const [k, p] of columns) if (!keep.has(k)) { p.removeFromParent(); p.geometry = null; columns.delete(k); }
    const tt = performance.now() / 1000; for (const p of columns.values()) p.material.uniforms.uT.value = tt;
  }

  let dodgeT = 0;
  /** Every frame (after the sim's steps): the world round you, the pieces, the Dodge button's word. */
  function frame(dt, k, project) {
    const x = hero.x, z = hero.z;
    updateWild(dt, x, z);
    updatePet(dt);
    updateArtifacts(x, z, dt);
    drawBoats(x, z, k);
    drawDrafts(x, z);
    hudBar(project);
    if ((dodgeT -= dt) <= 0) { dodgeT = 0.15; app.controls.setJump?.(jumpWord()); app.controls.setMount?.(mountWord()); }
  }

  // ---------------------------------------------------------------- the map: artifacts found or seen, the boats
  const maps = W.view.maps;
  function refreshMap() { try { maps?.layers?.refresh?.(); } catch { /* optional */ } }
  if (maps?.layers?.add) {
    try {
      maps.layers.add({ id: 'fw-artifacts', label: 'Artifacts', colour: '#ffd76a', shape: 'star', group: 'Far Wilds', order: 5, always: true, mini: true,
        items: () => arts.filter(a => t.seen.includes(a.id) || artTaken(a.id)).map(a => ({ id: a.id, x: a.x, z: a.z, label: a.name, sub: artTaken(a.id) ? 'Found' : 'Not taken yet', card: { title: a.name, lines: [a.about, artTaken(a.id) ? 'You carry it.' : 'On the high ground here: climb or glide to it.'] } })) });
      maps.layers.add({ id: 'fw-boats', label: 'Boats', colour: '#8ad0ff', shape: 'circle', group: 'Far Wilds', order: 6, labelMpp: 6,
        items: () => boats.map(b => ({ id: b.id, x: b.x, z: b.z, label: 'Boat', card: { title: 'A rowing boat', lines: ['Walk up to it and Use to take it out. The more you do, the faster you go.'] } })) });
    } catch (e) { console.warn('[farwilds] travel map layers', e?.message || e); }
  }

  // a hero saved in a boat wakes in it
  if (t.sailing) { const b = boats.find(o => o.id === t.sailing); if (b) setTimeout(() => enterBoat(b), 0); else t.sailing = null; }

  function reset() {
    if (st.ride) dismount(true);
    if (st.sail) { const b = st.sail.boat; t.boats[b.id] = [b.x, b.z, b.yaw]; st.sail = null; t.sailing = null; hidePet(false); }
    setMode('ground'); st.breath = stats.breath;
  }

  return {
    get mode() { return st.mode; }, get riding() { return st.ride; }, get stats() { return stats; },
    /** Names over the wild animals near you (and what they like). */
    tags(hx, hz) { const out = []; for (const w of wild.values()) { const d = Math.hypot(w.x - hx, w.z - hz); if (d < 26) { const A = animalOf(D, w.spot.kind); out.push({ id: w.id, x: w.x, y: ground(w.x, w.z) + (A.mount?.height || 1.6) * (w.spot.size || 1) + 0.5, z: w.z, name: `${A.name} · likes ${D.travel.foods[A.food].plural}`, near: d < D.travel.feedMetres }); } } return out; },
    jump: jumpBtn, jumpWord, callMount, mountWord, warmMount, fightPressed,
    /** a plain hop or a fall (the hands are free: the fight goes on) */
    get hopping() { return st.mode === 'air'; }, holdsMove, speedK, maxSlope, afterGround, step, frame, drawY, pose, reach, onKill, reset,
    refreshStats, setActive, mount: id => { const p = t.pets.find(q => q.id === id); if (p) mount(p); }, dismount,
    boats, arts, wild, nodes, petId: () => petUnit,
    /** Tests and the game eye. */
    state: () => ({ mode: st.mode, ride: st.ride, y: Math.round((drawY(1) ?? groundY()) * 10) / 10, ground: Math.round(groundY() * 10) / 10, breath: Math.round(st.breath * 10) / 10, stamina: st.climb ? Math.round(st.climb.stamina * 10) / 10 : null,
      skills: { ...t.xp }, artifacts: [...t.artifacts], food: { ...t.food }, pets: t.pets.map(p => p.kind), active: t.active, pet: petUnit, wild: [...wild.values()].map(w => ({ kind: w.spot.kind, x: Math.round(w.x), z: Math.round(w.z) })), boats: boats.length, drafts: drafts.length, jump: jumpWord() }),
    /** Tests: jump / glide from where you stand, at a height. */
    testJump(h = 30, glide = true) { st.air = { y: groundY() + h, vx: 0, vz: 0, vy: 0, glide, yaw: hero.facing, peak: groundY() + h }; st.y0 = st.y1 = st.air.y; setMode(glide ? 'glide' : 'air'); },
    enterBoat, leaveBoat, feed: w => feed(w), take,
  };
}
const DODGE_TINT = ctx => ({ physical: '#5a7a96', fire: '#c0502a', lightning: '#5a52b0', arcane: '#7a48b0', shadow: '#4a2f66', holy: '#c09a32', nature: '#3f7a3a', poison: '#5c7a22', ice: '#3c7aa6' }[ctx.loadout()?.dodge?.element || 'physical'] || '#5a7a96');
