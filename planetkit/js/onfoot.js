// Planet Kit — on foot (M4): step out of the landed ship as a Tabard character and walk anywhere on Tellmor or Ossel.
// Ties together the walker (js/walk.js: pure movement on the DRAWN ground, js/drawnground.js), the hero's body
// (js/hero.js: Tabard, clips by speed), the things to walk round (near trees and rocks, houses and castle walls, bridge
// parapets), the water (sea with its waves, rivers, lakes: wade / swim), a third-person camera, and the controls
// (keys, the touch stick + buttons from the UI Kit, a controller).
//
//   const foot = createOnFoot({ THREE, scene, camera, fly, gen, moonGen, BODIES, planet, moon, near, towns, crossings,
//                               flight, quality, hero })            (towns, crossings: getters; hero: the hero module)
//   foot.canLeave() → the ship is landed (and stopped)      foot.leave()  step out beside it
//   foot.canBoard() → the walker is within 6 m of the ship  foot.board()  back in (the page switches to the ship)
//   foot.update(dt, t, input)   input: { fwd, right, run, jump, look: [dx, dy] radians, zoom }   every frame while on foot
//   foot.state → the walker's state + { body, alt }; foot.camPos → planet-centred camera point
import { createWalker, localAxes } from './walk.js';
import { createDrawnGround } from './drawnground.js';
import { seaAt } from './seawave.js';

export function createOnFoot({ THREE, scene, camera, fly, gen, moonGen, BODIES, planet, moon, near, towns = () => null, crossings = () => null, flight, quality = 'medium', tier, hero = null }) {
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
      deck: b === 'planet' ? d => { const c = crossings(); if (!c) return null; return c.deckLevel?.(d) ?? c.roadLevel?.(d) ?? null; } : () => null,
      water: b === 'planet' ? (d, t) => waterAt(d, t) : () => null,
      colliders: (p, r) => {
        if (b !== 'planet') return [];
        const out = near.colliders(p, r);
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

  const shipNow = () => { const sh = flight.ship, c = flight.bodyCentre(sh.body); return { body: sh.body, centre: c, rel: sh.p.slice() }; };
  const canLeave = () => !active && flight.ship.landed;
  function leave(t = 0) {
    const sh = shipNow();
    body = sh.body; walker = makeWalker(body);
    const A = localAxes(sh.rel), R = bodies[body].R;
    // beside the ship, on its right as the chase camera sees it (6 m: clear of the hull and legs)
    const side = [0, 1, 2].map(k => sh.rel[k] / Math.hypot(...sh.rel) + A.east[k] * 6 / R);
    const l = Math.hypot(...side);
    walker.place(side.map(v => v / l), Math.PI / 2, t);
    cam.yaw = walker.state.heading; cam.pitch = -0.28; cam.dist = 4.6;
    active = true; t0 = t;
    if (self.hero) self.hero.group.visible = true;
  }
  const canBoard = () => {
    if (!active) return false;
    const sh = shipNow(); if (sh.body !== body) return false;
    const p = walker.state.pos; return Math.hypot(p[0] - sh.rel[0], p[1] - sh.rel[1], p[2] - sh.rel[2]) < 7;
  };
  function board() { active = false; if (self.hero) self.hero.group.visible = false; }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  function update(dt, t, inp = {}) {
    if (!active) return;
    // the camera turns by the look input; the walker moves relative to where the camera faces
    if (inp.look) { cam.yaw += inp.look[0]; cam.pitch = Math.max(-1.25, Math.min(0.55, cam.pitch + inp.look[1])); }
    if (inp.zoom) cam.dist = Math.max(1.8, Math.min(14, cam.dist * inp.zoom));
    walker.step(dt, { fwd: inp.fwd || 0, right: inp.right || 0, yaw: cam.yaw, run: inp.run, jump: inp.jump }, t);
    const s = walker.state, B = bodies[body];
    const centre = flight.bodyCentre(body);                   // the moon moves: the walker lives in its body's frame
    st.centre = centre;
    const A = localAxes(s.pos);
    // the hero: feet at the walker's point, facing its heading, in the local frame (x east, y up, z south)
    const hero = self.hero;
    if (hero) {
      const P = [centre[0] + s.pos[0], centre[1] + s.pos[1], centre[2] + s.pos[2]];
      const south = [-A.north[0], -A.north[1], -A.north[2]];
      _m.makeBasis(new THREE.Vector3(...A.east), new THREE.Vector3(...A.up), new THREE.Vector3(...south));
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
    const fwd = [0, 1, 2].map(k => cp * (ch * A.north[k] + sh * A.east[k]) + sp * A.up[k]);
    let dist = cam.dist, cpos;
    for (let it = 0; it < 6; it++) {
      cpos = [0, 1, 2].map(k => head[k] - fwd[k] * dist);
      const r = Math.hypot(...cpos), gy = B.ground.heightAt(cpos.map(v => v / r));
      if (r - B.R > gy + 0.4) break;
      dist *= 0.7;
    }
    { const r = Math.hypot(...cpos), gy = B.ground.heightAt(cpos.map(v => v / r)); if (r - B.R < gy + 0.4) cpos = cpos.map(v => v / r * (B.R + gy + 0.4)); }
    st.camPos = [centre[0] + cpos[0], centre[1] + cpos[1], centre[2] + cpos[2]];
    // look along the camera's direction (heading / pitch at the camera's own spot: the page camera's convention)
    fly.state.pos = st.camPos;
    const to = [head[0] - cpos[0], head[1] - cpos[1], head[2] - cpos[2]], tl = Math.hypot(...to);
    const C = fly.frame(), u = (to[0] * C.up[0] + to[1] * C.up[1] + to[2] * C.up[2]) / tl;
    fly.state.heading = Math.atan2(to[0] * C.east[0] + to[1] * C.east[1] + to[2] * C.east[2], to[0] * C.north[0] + to[1] * C.north[1] + to[2] * C.north[2]);
    fly.state.pitch = Math.asin(Math.max(-1, Math.min(1, u)));
    fly.state.alt = Math.hypot(...cpos) - B.R - B.ground.heightAt(cpos.map(v => v / Math.hypot(...cpos)));
    fly.state.ground = 0;
    fly.apply();
  }
  return {
    get active() { return active; }, get body() { return body; }, get state() { return walker?.state; }, get walker() { return walker; },
    get hero() { return self.hero; }, set hero(h) { self.hero = h; },
    cam, st, canLeave, leave, canBoard, board, update, waterAt, bodies,
  };
}
