// Far Wilds — the land on screen: Realm Kit's createRealmView (the world to the horizon: ground, water, sky, clouds and
// weather, Tree Kit trees, Biome Kit grass and rocks, the start village, the corner map and the full map) with the
// game's choices — the brief made from our rings (js/rules/bands.js), no traveller of its own (the hero is Oathwild's
// body, drawn by Oathwild's actors), no travel from the map. Also the small "view" Oathwild's render modules expect
// (scene, camera, renderer, warm) on top of the realm's renderer.
//
//   const W = await createWorld({ canvas, seed, D, quality, onStage, onMapGo, onMapClose })
//   W.realm · W.view (Realm Kit's) · W.ov (for Oathwild's modules) · W.start [x, z] · W.ground(x, z) · W.water(x, z)
//   W.settle(prev, next, { r, monster }) → { x, z, swim }   a body's move checked against the drawn world
//   W.frame(dt)   draw (the camera is the game's)       W.placeAt(x, z)  the realm's walker (streaming centre) there
import * as THREE from 'three';
import { createRealmView } from '../../../../realmkit/js/view.js';
import { createDeckSides } from '../../../../realmkit/js/decks.js';
import { warmShaders } from '../../../../shared/shader-warm.js';
import { realmBrief, START } from '../rules/bands.js';
import { installLogDepth } from './logdepth.js';

installLogDepth();
const IDLE = { move: [0, 0], lift: 0, look: [0, 0], zoom: 0, jump: false, walk: false, boost: false, dragPan: false };
const STEP_UP = 0.6;
const KIT_LIGHTS = { low: 2, high: 6 };     // the Spell Kit's pooled lights (spellkit.js QUALITY): in the scene from the first shader on (#350)

export async function createWorld({ canvas, seed, D, quality = null, shadows = null, treeEdits = null, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  // C1: the felled trees come from the hero's save (Tree Kit edits.toJSON(); Realm Kit draws their stumps and logs)
  const view = await createRealmView({ canvas, seed, brief: realmBrief(D), quality, shadows, treeEdits, standLights: (quality ? quality === 'low' : matchMedia('(pointer: coarse)').matches) ? KIT_LIGHTS.low : KIT_LIGHTS.high, hero: false, travel: false, nearAir: true, snowMatch: true, onStage, onMapGo, onMapClose });
  const { realm, scene, camera, renderer } = view;
  const town = realm.startTown?.();
  const start = town ? [town.x, town.z] : [START[0], START[1]];
  // R1 (reports 365, 366): a bridge is walked on its drawn boards (Realm Kit js/decks.js: the House Kit's own deck line,
  // its hump, the ramps at its ends). A body that swims or wades in under the boards stays under them (createDeckSides).
  const sides = createDeckSides({ decks: realm.decks, land: (x, z) => realm.groundAt(x, z), water: (x, z) => water(x, z), step: STEP_UP });
  const ground = sides.ground;
  // F5 (phone fight frame): realm.waterAt works the water out from the land's shape on every call (a quarter of a phone
  // fight's frame went into it: every body's height, every move check, every mark); it is asked on a 0.5 m grid and kept
  // (the shore moves by at most 0.35 m; the ground itself is already kept on its 2 m lattice by the Realm Kit)
  const WQ = 2, wkept = new Map();
  const water = (x, z) => {
    const i = Math.round(x * WQ), j = Math.round(z * WQ), k = i * 65536 + j;
    let v = wkept.get(k);
    if (v === undefined) { if (wkept.size > 250000) wkept.clear(); v = realm.waterAt(i / WQ, j / WQ); v = v === null ? NaN : v; wkept.set(k, v); }
    return v !== v ? null : v;
  };
  realm.edits?.onChange?.(() => wkept.clear());

  /** Oathwild's render modules ask the view for these (render/actors.js, fx.js, spell-look.js). */
  const ov = {
    // (C2: the sun casts real shadows — Oathwild's actors put the bodies near you into its map: render/actors.js)
    scene, camera, renderer, sun: view.shadows?.on ? view.sky.sun : null,
    warm(obj = scene, opts = {}) { return warmShaders(renderer, obj, { camera, scene, into: ['screen'], ...opts }); },
    shakeOffset: new THREE.Vector3(),
  };

  /**
   * One body's move against the world as it is drawn (Realm Kit's own walker rules): trunks and rocks push it out, the
   * village's buildings too, a cliff stops it (more than 0.6 m up at a slope over 1.6; F2: `maxSlope` for the hero), deep water: a hero swims, a
   * monster stays out. Returns where it may stand.
   */
  // C5: more solid boxes from the game (the merchant's wagon): fns (x, z) → [{ x, z, w, d, yaw, y0, y1 }]
  const extraBoxes = [];
  function settle(prev, next, { r = 0.4, monster = false, maxSlope = null } = {}) {
    let nx = next.x, nz = next.z;
    const S = realm.size;
    nx = Math.max(4, Math.min(S - 4, nx)); nz = Math.max(4, Math.min(S - 4, nz));
    for (const [tx, tz, tr] of view.trees.colliders(nx, nz, 2)) {
      const dx = nx - tx, dz = nz - tz, d = Math.hypot(dx, dz), need = tr + r;
      if (d < need && d > 1e-4) { nx = tx + dx / d * need; nz = tz + dz / d * need; }
    }
    for (const [tx, tz, tr] of view.detail.colliders(nx, nz, 2)) {
      const dx = nx - tx, dz = nz - tz, d = Math.hypot(dx, dz), need = tr + r;
      if (d < need && d > 1e-4) { nx = tx + dx / d * need; nz = tz + dz / d * need; }
    }
    const gy0 = sides.step(prev, prev, { hero: !monster }).feet;
    for (const b of extraBoxes.length ? [...view.towns.colliders(nx, nz, 2), ...extraBoxes.flatMap(fn => fn(nx, nz))] : view.towns.colliders(nx, nz, 2)) {
      if (b.under || b.y1 < gy0 + STEP_UP || b.y0 > gy0 + 1.7) continue;
      if (b.r) { const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz), need = b.r + r; if (d < need && d > 1e-4) { nx = b.x + dx / d * need; nz = b.z + dz / d * need; } continue; }
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = nx - b.x, dz = nz - b.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c, hx = b.w / 2 + r, hz = b.d / 2 + r;
      if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
      let ox = lx, oz = lz;
      if (hx - Math.abs(lx) < hz - Math.abs(lz)) ox = Math.sign(lx || 1) * hx; else oz = Math.sign(lz || 1) * hz;
      nx = b.x + ox * c + oz * s; nz = b.z - ox * s + oz * c;
    }
    const stay = () => ({ x: prev.x, z: prev.z, swim: false, blocked: true });
    const st = sides.step(prev, { x: nx, z: nz }, { hero: !monster });
    if (st.stop) return stay();                       // no room between the bed and the boards (the bank end of a low bridge)
    const gy = st.y, run = Math.hypot(nx - prev.x, nz - prev.z), rise = gy - gy0;
    if (rise > STEP_UP && run > 0 && rise / run > 1.6) return stay();
    // F2: the hero on foot stops at a steeper face than this (a wall to climb); on a dune runner, much steeper
    // (R1: the lip of a bridge's boards is a step, not a wall)
    if (maxSlope != null && run > 0 && rise > (st.onDeck ? 0.35 : 0.08) && rise / run > maxSlope) return stay();
    const wy = water(nx, nz), depth = wy !== null ? wy - gy : 0;
    if (monster && depth > 0.9) return stay();
    st.commit();
    return { x: nx, z: nz, swim: depth > 1.3, depth: Math.max(0, depth) };
  }

  /** Where a body is drawn: on the ground, or swimming at the surface. */
  function standY(x, z) {
    const g = ground(x, z), w = water(x, z);
    return w !== null && w - g > 1.3 ? w - 1.25 : g;
  }

  function placeAt(x, z) { view.placeWalker([x, ground(x, z), z]); }
  // every draw of a frame counted (the realm draws its clouds and sky in passes of their own after the scene)
  renderer.info.autoReset = false;
  function frame(dt) {
    renderer.info.reset();
    view.frame(dt, IDLE, { riding: true });
  }
  /** The walker stands where the hero is (the corner map's "you" and the ground's streaming follow it). */
  function follow(x, z, yaw) { sides.follow(x, z); const W = view.ctl.walker; W.x = x; W.z = z; W.y = ground(x, z); W.yaw = yaw; }

  return { view, realm, ov, start, town, ground, water, standY, settle, placeAt, frame, follow, IDLE, coarse: view.coarse, quality: view.quality, addBoxes: fn => extraBoxes.push(fn) };
}
