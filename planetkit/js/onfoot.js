// Planet Kit — on foot (M4): step out of the landed ship as a Tabard character and walk anywhere on Tellmor or Ossel.
// Ties together the walker (js/walk.js: pure movement on the DRAWN ground, js/drawnground.js), the hero's body
// (js/hero.js: Tabard, clips by speed), the things to walk round (near trees and rocks, houses and castle walls, bridge
// parapets), the water (sea with its waves, rivers, lakes: wade / swim), a third-person camera, and the controls
// (keys, the touch stick + buttons from the UI Kit, a controller).
//
//   const foot = createOnFoot({ THREE, scene, camera, fly, gen, moonGen, BODIES, planet, moon, near, towns, crossings,
//                               flight, quality, hero })            (towns, crossings: getters; hero: the hero module)
//   foot.canLeave() → the ship is landed (and stopped)      foot.leave(t)  the hatch opens, the gangway swings down and
//                                                           slides out, the traveller walks down it (controls after)
//   foot.canBoard() → within 7 m of the ship or 4 m of the gangway's foot
//   foot.board(onInside)  walks to the gangway, up it and in; the gangway closes, the camera eases back to the chase
//                         camera, then onInside() (the page switches to the ship)
//   foot.busy → a step-out / boarding walk is playing (no controls)      foot.finish()  end it at once
//   foot.gangway → { u (0 shut … 1 open), fit (js/gangway.js fitRamp) }  shipView: its model's setGangway is driven here
//   foot.update(dt, t, input)   input: { fwd, right, run, jump, look: [dx, dy] radians, zoom }   every frame while on foot
//   foot.state → the walker's state + { body, alt }; foot.camPos → planet-centred camera point
import { createWalker, localAxes } from './walk.js';
import { createDrawnGround } from './drawnground.js';
import { seaAt } from './seawave.js';
import { GANGWAY, fitRamp, rampY, stepOutPath, rampFoot, pathLength, pathAt, toWorld, toModel } from './gangway.js';

export function createOnFoot({ THREE, scene, camera, fly, gen, moonGen, BODIES, planet, moon, near, towns = () => null, crossings = () => null, flight, quality = 'medium', tier, hero = null, shipView = null }) {
  const bodies = {
    planet: { gen, R: BODIES.planet.radius, g: BODIES.planet.gravity ?? 9.81, terrain: planet },
    moon: { gen: moonGen, R: BODIES.moon.radius, g: BODIES.moon.gravity ?? 1.63, terrain: moon },
  };
  for (const b of Object.values(bodies)) {
    b.ground = createDrawnGround(b.gen, { N: tier.N, maxLevel: tier.maxLevel, levelAt: d => b.terrain.levelAt(d) });                    // as drawn (the sea flat at 0)
    b.floor = createDrawnGround(b.gen, { N: tier.N, maxLevel: tier.maxLevel, levelAt: d => b.terrain.levelAt(d), clampSea: false });  // under the sea: its floor
  }
  let body = 'planet', walker = null, active = false, t0 = 0;
  const self = { hero };                // the hero arrives later (loaded on its own): foot.hero = h
  const cam = { yaw: 0, pitch: -0.28, dist: 4.6 };
  const st = { camPos: [0, 0, 0], centre: [0, 0, 0] };

  function makeWalker(b) {
    const B = bodies[b];
    return createWalker({
      R: B.R, g: B.g,
      ground: d => B.floor.heightAt(d),
      deck: d => {
        const g = rampDeck(b, d);
        if (b !== 'planet') return g;
        const c = crossings(); const k = c ? (c.deckLevel?.(d) ?? c.roadLevel?.(d) ?? null) : null;
        return g == null ? k : k == null ? g : Math.max(g, k);
      },
      water: b === 'planet' ? (d, t) => waterAt(d, t) : () => null,
      colliders: (p, r) => {
        const ship = shipColliders(b, p, r);
        if (b !== 'planet') return ship;
        const out = near.colliders(p, r).concat(ship);
        // houses, walls, wells, stalls, castle pieces (the House Kit's own colliders, js/towns.js) in the walker's shapes
        const tw = towns();
        if (tw?.colliders) for (const c of tw.colliders(p, r)) {
          if (c.kind === 'box') out.push({ kind: 'box', c: c.frame.O, E: c.frame.E, U: c.frame.U, S: c.frame.S, half: c.half });
          else if (c.kind === 'circle') { const fl = Math.hypot(...c.centre); out.push({ kind: 'circle', c: c.centre, r: c.r, top: fl - B.R + c.top }); }
        }
        const cr = crossings(); if (cr?.colliders) out.push(...cr.colliders(p, r));
        return out;
      },
    });
  }
  /** The water's top here (m above sea): a river at its carved level, a lake, the sea with its waves. */
  function waterAt(d, t) {
    const F = gen.features;
    if (F) {
      const rv = F.riverNear(d); if (rv && rv.d < rv.width / 2 + 1.5) return { level: rv.surface, kind: 'river' };
      const lk = F.lakeNear?.(d); if (lk && lk.d < 0) return { level: lk.level, kind: 'lake' };
    }
    if (gen.heightAt(d, 4) < 0.5) return { level: seaAt(gen, d, t).level, kind: 'sea' };
    return null;
  }

  const shipNow = () => { const sh = flight.ship, c = flight.bodyCentre(sh.body); return { body: sh.body, centre: c, rel: sh.p.slice(), q: sh.q.slice() }; };

  // ---------------------------------------------------------------- the hatch and gangway (js/gangway.js)
  const gw = { u: 0, fit: null };
  const drawGangway = () => shipView?.model?.group.userData.setGangway?.(gw.u, gw.fit);
  /** model y of what the gangway's tip would rest on at model (x, z): the drawn ground, or the water's top */
  function restY(sh, x, z, t) {
    const B = bodies[sh.body], w = toWorld(sh.q, sh.rel, [x, 0, z]), r = Math.hypot(...w), d = w.map(v => v / r);
    let y = B.ground.heightAt(d);
    if (sh.body === 'planet') { const wa = waterAt(d, t); if (wa && wa.level > y) y = wa.level; }
    return y - (r - B.R);
  }
  /** model y where the feet stand off the gangway at model (x, z): the walker's own rule (ground, wading, or swimming) */
  function feetY(sh, x, z, t) {
    const B = bodies[sh.body], w = toWorld(sh.q, sh.rel, [x, 0, z]), r = Math.hypot(...w), d = w.map(v => v / r);
    const sp = walker.support(d, t, null);
    let y = sp.y;
    if (sp.water && sp.water.level - sp.y > walker.cfg.swimFrom) y = sp.water.level - walker.cfg.float;
    return y - (r - B.R);
  }
  /** the gangway as a walkable deck (m above sea at a walker direction), while it is open */
  function rampDeck(b, d) {
    if (!gw.fit || gw.u < 0.999) return null;
    const sh = shipNow(); if (sh.body !== b) return null;
    const B = bodies[b], m = toModel(sh.q, sh.rel, d.map(v => v * (B.R + B.floor.heightAt(d))));
    if (Math.abs(m[2] - GANGWAY.pivot[2]) > 0.6 || m[0] < 1.3 || m[0] > 8) return null;
    const y = rampY(gw.fit, m[0], m[2]); if (y == null) return null;
    return Math.hypot(...toWorld(sh.q, sh.rel, [m[0], y, m[2]])) - B.R;
  }
  /** the ship as things to walk round: the hull (no walking under it), the four feet, the two wing pods */
  const FEET = [[1.95, 3.15], [2.55, -4.35], [-1.95, 3.15], [-2.55, -4.35]], PODS = [[3.05, -2.55], [-3.05, -2.55]];
  function shipColliders(b, p, r) {
    const sh = shipNow(); if (sh.body !== b) return [];
    if (Math.hypot(p[0] - sh.rel[0], p[1] - sh.rel[1], p[2] - sh.rel[2]) > 15 + r) return [];
    const H = GANGWAY.hull, top = Math.hypot(...sh.rel) - bodies[b].R + 3;
    const ax = v => { const w = toWorld(sh.q, [0, 0, 0], v); return w; };
    const out = [{ kind: 'box', c: toWorld(sh.q, sh.rel, H.c), E: ax([1, 0, 0]), U: ax([0, 1, 0]), S: ax([0, 0, 1]), half: H.half }];
    for (const [x, z] of FEET) out.push({ kind: 'circle', c: toWorld(sh.q, sh.rel, [x, 0, z]), r: 0.42, top });
    for (const [x, z] of PODS) out.push({ kind: 'circle', c: toWorld(sh.q, sh.rel, [x, 0, z]), r: 0.5, top });
    return out;
  }

  // ---------------------------------------------------------------- stepping out and boarding (scripted walks)
  const OPEN = 1.3, WALK_START = 1.2, PACE = 2.1, SWIM_PACE = 1.3;
  let seq = null;
  const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const chaseCam = centre => { const c = flight.camera(); return { pos: c.pos.map((v, k) => v - centre[k]), target: c.target.map((v, k) => v - centre[k]) }; };
  /** a model-frame direction (x, z) as a heading at a body-relative point */
  function headingOf(sh, at, mx, mz) {
    const w = toWorld(sh.q, [0, 0, 0], [mx, 0, mz]), A = localAxes(at);
    return Math.atan2(w[0] * A.east[0] + w[1] * A.east[1] + w[2] * A.east[2], w[0] * A.north[0] + w[1] * A.north[1] + w[2] * A.north[2]);
  }

  const canLeave = () => !active && flight.ship.landed;
  function leave(t = 0) {
    const sh = shipNow();
    body = sh.body; walker = makeWalker(body);
    gw.fit = fitRamp((x, z) => restY(sh, x, z, t)); gw.u = 0;
    const path = stepOutPath(gw.fit, (x, z) => feetY(sh, x, z, t));
    // stand inside the door (hidden by the hull) facing out; the walker's own state follows the script
    walker.place(toWorld(sh.q, sh.rel, path[0]).map((v, k, a) => v / Math.hypot(...a)), headingOf(sh, sh.rel, 1, 0), t);
    seq = { kind: 'out', t: 0, path, L: pathLength(path), d: 0, from: chaseCam(sh.centre) };
    cam.pitch = -0.28; cam.dist = 4.6;
    active = true; t0 = t;
    if (self.hero) self.hero.group.visible = true;
    drawGangway();
  }
  const canBoard = () => {
    if (!active || seq) return false;
    const sh = shipNow(); if (sh.body !== body) return false;
    const p = walker.state.pos;
    if (Math.hypot(p[0] - sh.rel[0], p[1] - sh.rel[1], p[2] - sh.rel[2]) < 7) return true;
    if (!gw.fit) return false;
    const f = toWorld(sh.q, sh.rel, rampFoot(gw.fit));
    return Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2]) < 4;
  };
  function board(onInside = null) {
    if (!canBoard()) return false;
    const sh = shipNow(), t = seq?.tNow ?? 0;
    if (!gw.fit) gw.fit = fitRamp((x, z) => restY(sh, x, z, t));
    gw.u = 1; drawGangway();
    // the way in: round the nose or the tail when on the far side, to the gangway's foot, up it, in through the door
    const m = toModel(sh.q, sh.rel, walker.state.pos), foot = rampFoot(gw.fit), pts = [[m[0], 0, m[2]]];
    if (m[0] < 2.4) {
      const nose = m[2] > -1.5;
      if (m[0] < -2.4) pts.push(nose ? [-3.0, 0, 7.4] : [-4.6, 0, -7.8]);
      pts.push(nose ? [3.0, 0, 7.4] : [4.6, 0, -7.8]);
    }
    const ramp = stepOutPath(gw.fit, (x, z) => feetY(sh, x, z, t)).reverse();   // foot → tip → planks → step → sill → inside
    for (const q of pts) q[1] = feetY(sh, q[0], q[2], t);
    const ground = pts.length;                                          // segments up to the foot (index ≤ ground): on the ground / water
    const path = pts.concat(ramp);
    seq = { kind: 'in', t: 0, path, L: pathLength(path), d: 0, ground, onInside, closeT: null };
    return true;
  }
  /** end a step-out / boarding at once (the page left walking another way) */
  function finish() {
    if (!seq) return;
    if (seq.kind === 'out') { seq.d = seq.L; seq.t = Math.max(seq.t, WALK_START + 99); }
    else { const cb = seq.onInside; seq = null; active = false; gw.u = 0; drawGangway(); if (self.hero) self.hero.group.visible = false; cb?.(); }
  }

  /** one frame of the scripted walk: moves the walker's state; returns the camera wanted (or null: the usual one) */
  function runSeq(dt, t) {
    const sh = shipNow(), s = walker.state, B = bodies[body];
    seq.t += dt; seq.tNow = t;
    let camWant = null, moving = false, speed = 0, swim = 0;
    if (seq.kind === 'out') {
      gw.u = Math.min(1, seq.t / OPEN);
      if (seq.t > WALK_START) { seq.d = Math.min(seq.L, seq.d + PACE * dt); moving = seq.d < seq.L; speed = moving ? PACE : 0; }
    } else if (seq.closeT == null) {
      // the speed through water is the swimmer's
      const here = pathAt(seq.path, seq.d), inWater = here.i <= seq.ground && s.swim >= 1;
      swim = here.i <= seq.ground ? s.swim : 0;
      const pace = inWater ? SWIM_PACE : PACE;
      seq.d = Math.min(seq.L, seq.d + pace * dt); moving = true; speed = pace;
      if (seq.d >= seq.L) { seq.closeT = 0; seq.camFrom = { pos: st.camPos.map((v, k) => v - sh.centre[k]), target: st.target || s.pos }; }
    } else {
      seq.closeT += dt; gw.u = Math.max(0, 1 - seq.closeT / OPEN);
    }
    drawGangway();
    // the feet: along the path (the planks exactly); on the ground part, on the ground / water as the walker stands
    const at = pathAt(seq.path, seq.d), p = at.p.slice();
    let depth = 0;
    if (seq.kind === 'in' && at.i <= seq.ground) {
      p[1] = feetY(sh, p[0], p[2], t);
      const g = toWorld(sh.q, sh.rel, [p[0], 0, p[2]]), gd = g.map(v => v / Math.hypot(...g)), sp = walker.support(gd, t, null);
      depth = sp.water ? Math.max(0, sp.water.level - sp.y) : 0;
      swim = depth > walker.cfg.swimFrom ? 1 : 0;
    }
    const w = toWorld(sh.q, sh.rel, p), r = Math.hypot(...w);
    s.pos = w; s.h = r - B.R;
    if (Math.hypot(at.dir[0], at.dir[1]) > 1e-6 && moving) s.heading = headingOf(sh, w, at.dir[0], at.dir[1]);
    s.speed = speed; s.moving = moving; s.run = false; s.air = false; s.vy = 0; s.grounded = true; s.turn = 0;
    s.swim = swim; s.depth = depth; s.wade = 0; s.on = 'ship'; s.scripted = true;
    if (seq.kind === 'out') {
      // the camera: from the chase camera, round the traveller as they come down — out in front first, then behind
      const k = seq.d / seq.L, phi = (140 + 168 * smooth(0, 1, k)) * Math.PI / 180;
      const head = [0, 1, 2].map(j => w[j] + localAxes(w).up[j] * 1.55);
      cam.yaw = headingOf(sh, w, Math.cos(phi), Math.sin(phi));
      cam.pitch = -0.16 - 0.12 * k; cam.dist = 6.5 - 1.9 * k;
      const blend = smooth(0, WALK_START + 0.3, seq.t);
      if (blend < 1) camWant = { from: seq.from, k: blend, head };
      if (seq.d >= seq.L) {
        // done: the walker takes over where the script left the feet; controls from now on
        const fh = s.heading; seq = null; s.scripted = false;
        walker.place(w.map(v => v / r), fh, t);
        cam.yaw = headingOf(sh, w, Math.cos(308 * Math.PI / 180), Math.sin(308 * Math.PI / 180)); cam.pitch = -0.28; cam.dist = 4.6;
      }
    } else {
      // boarding: the usual camera swings in behind; while the gangway closes it eases back to the chase camera
      let dy = s.heading - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * Math.min(1, dt * 2);
      if (seq.closeT != null) {
        camWant = { to: chaseCam(sh.centre), k: smooth(0, OPEN, seq.closeT), from: seq.camFrom };
        if (seq.closeT >= OPEN) { const cb = seq.onInside; seq = null; s.scripted = false; active = false; gw.u = 0; drawGangway(); if (self.hero) self.hero.group.visible = false; cb?.(); return { gone: true }; }
      }
    }
    return camWant;
  }

  const _cm = new THREE.Matrix4(), _c0 = new THREE.Vector3(), _cv = new THREE.Vector3(), _cu = new THREE.Vector3();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  const _east = new THREE.Vector3(), _up = new THREE.Vector3(), _south = new THREE.Vector3();
  const _fwd = [0, 0, 0], _cpos = [0, 0, 0], _dir = [0, 0, 0];     // per-frame scratch (never kept or handed out)
  /** The direction from the body's centre to p (into _dir; good until the next call). */
  function dirOf(p, r) { _dir[0] = p[0] / r; _dir[1] = p[1] / r; _dir[2] = p[2] / r; return _dir; }
  function update(dt, t, inp = {}) {
    if (!active) return;
    let camWant = null;
    if (seq) {
      camWant = runSeq(dt, t);
      if (camWant?.gone) return;
    } else {
      // the camera turns by the look input; the walker moves relative to where the camera faces
      if (inp.look) { cam.yaw += inp.look[0]; cam.pitch = Math.max(-1.25, Math.min(0.55, cam.pitch + inp.look[1])); }
      if (inp.zoom) cam.dist = Math.max(1.8, Math.min(14, cam.dist * inp.zoom));
      walker.step(dt, { fwd: inp.fwd || 0, right: inp.right || 0, yaw: cam.yaw, run: inp.run, jump: inp.jump }, t);
    }
    const s = walker.state, B = bodies[body];
    const centre = flight.bodyCentre(body);                   // the moon moves: the walker lives in its body's frame
    st.centre = centre;
    const A = localAxes(s.pos);
    // the hero: feet at the walker's point, facing its heading, in the local frame (x east, y up, z south)
    const hero = self.hero;
    if (hero) {
      const P = [centre[0] + s.pos[0], centre[1] + s.pos[1], centre[2] + s.pos[2]];
      _m.makeBasis(_east.fromArray(A.east), _up.fromArray(A.up), _south.set(-A.north[0], -A.north[1], -A.north[2]));
      _q.setFromRotationMatrix(_m);
      // the body faces +z in its own frame (south here): turn it to the heading (from north towards east)
      _y.setFromAxisAngle(UPV, Math.PI - s.heading);
      hero.group.quaternion.copy(_q).multiply(_y);
      hero.place = P;                                         // planet-centred feet (the page puts it relative to the camera)
      // (the hero: swim 0 dry … wading as depth ÷ its swim depth … 1 swimming; turn positive = to the left)
      hero.set?.({ speed: s.speed, moving: s.moving, run: s.run, air: s.air, vy: s.vy, swim: s.swim >= 1 ? 1 : Math.min(0.99, (s.depth || 0) / (hero.swimDepth || 1.3)), turn: -s.turn, grounded: s.grounded });
      hero.update?.(dt);
    }
    // the camera: behind and above the head, looking at it; never under the drawn ground
    const head = [0, 1, 2].map(k => s.pos[k] + A.up[k] * 1.55);
    const ch = Math.cos(cam.yaw), sh = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const fwd = _fwd, cpos = _cpos;
    for (let k = 0; k < 3; k++) fwd[k] = cp * (ch * A.north[k] + sh * A.east[k]) + sp * A.up[k];
    let dist = cam.dist;
    for (let it = 0; it < 6; it++) {
      for (let k = 0; k < 3; k++) cpos[k] = head[k] - fwd[k] * dist;
      const r = Math.hypot(cpos[0], cpos[1], cpos[2]), gy = B.ground.heightAt(dirOf(cpos, r));
      if (r - B.R > gy + 0.4) break;
      dist *= 0.7;
    }
    { const r = Math.hypot(cpos[0], cpos[1], cpos[2]), gy = B.ground.heightAt(dirOf(cpos, r)); if (r - B.R < gy + 0.4) for (let k = 0; k < 3; k++) cpos[k] = cpos[k] / r * (B.R + gy + 0.4); }
    // stepping out / boarding: blend with the chase camera (position and the point looked at)
    let look = head;
    if (camWant) {
      const a = camWant.from, b = camWant.to || { pos: cpos, target: head }, k = camWant.k;
      for (let j = 0; j < 3; j++) cpos[j] = a.pos[j] + (b.pos[j] - a.pos[j]) * k;       // (b.pos may be cpos itself: read, then written, per axis)
      look = [0, 1, 2].map(j => a.target[j] + (b.target[j] - a.target[j]) * k);
    }
    st.target = look;
    st.camPos = [centre[0] + cpos[0], centre[1] + cpos[1], centre[2] + cpos[2]];
    // look along the camera's direction (heading / pitch at the camera's own spot: the page camera's convention)
    fly.state.pos = st.camPos;
    const tx = look[0] - cpos[0], ty = look[1] - cpos[1], tz = look[2] - cpos[2], tl = Math.hypot(tx, ty, tz);
    const C = fly.frame(), u = (tx * C.up[0] + ty * C.up[1] + tz * C.up[2]) / tl;
    fly.state.heading = Math.atan2(tx * C.east[0] + ty * C.east[1] + tz * C.east[2], tx * C.north[0] + ty * C.north[1] + tz * C.north[2]);
    fly.state.pitch = Math.asin(Math.max(-1, Math.min(1, u)));
    const cr = Math.hypot(cpos[0], cpos[1], cpos[2]);
    fly.state.alt = cr - B.R - B.ground.heightAt(dirOf(cpos, cr));
    fly.state.ground = 0;
    // turn the three.js camera from the walker's OWN body: fly.apply() takes "up" from the planet's centre, which is
    // upside down on Ossel (fly.state above stays filled for the HUD and the streaming)
    _cv.set(tx, ty, tz); _cu.set(cpos[0] / cr, cpos[1] / cr, cpos[2] / cr);
    _cm.lookAt(_c0, _cv, _cu);
    camera.quaternion.setFromRotationMatrix(_cm); camera.position.set(0, 0, 0); camera.updateMatrixWorld(true);
  }
  return {
    get active() { return active; }, get body() { return body; }, get state() { return walker?.state; }, get walker() { return walker; },
    get hero() { return self.hero; }, set hero(h) { self.hero = h; },
    get busy() { return !!seq; }, get gangway() { return { u: gw.u, fit: gw.fit }; },
    cam, st, canLeave, leave, canBoard, board, finish, update, waterAt, bodies,
  };
}
