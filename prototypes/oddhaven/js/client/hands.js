// Hands-on (PLAN §1): the person you are playing, their party and their cars, all run here in the browser; the sim is told
// where they are four times a second and otherwise leaves them alone (js/sim/control.js). On foot there is a walker on the
// pavements; in a car it is Roverlands' Rapier vehicle (drive.js), drawn by the same baked mesh the rail car had, so a car
// that leaves the rails is the same car on screen in the same place.
//
// W and up always mean the top of the screen (game-standards): the stick is turned by the camera's yaw (moveFromInput).
import { createFeet, createTrail, moveFromInput, pathStep, needsCatchUp, PACE } from '../world/walker.js';
import { qrot } from '../../../roverlands/js/phys/vmath.js';

const SYNC = 0.25, GET_IN = 5.5, CALL_RANGE = 30, SLOW_ENOUGH = 4, CAM = { near: 14, far: 44, pitch: 1.02 };
const round = v => Math.round(v * 100) / 100;
const yawOf = q => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));

export function createHands({ THREE, scene, camera, town, world, net, drive, cars, types, vdefs, paths, roads, project, feetIn = null, ui }) {
  const feet = feetIn || createFeet(world, net), trail = createTrail(), recs = new Map(), party = new Map(), away = new Map();
  const you = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 }, spotOut = {};
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23c', transparent: true, opacity: 0.9, depthTest: false }));
  mark.visible = false; mark.renderOrder = 4; scene.add(mark);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  let clock = 0, path = null, seats = new Map(), camX = 0, camZ = 0, camY = 0, askedAt = 0, asking = -1;

  const self = {
    on: false, me: -1, car: null, view: 'near', yaw: 0, feet, you, party, recs, stats: { catchUps: 0, tapWalks: 0, summons: 0 }, hopMs: 0, moved: 0,
    get pos() { return self.car ? self.car.veh.rb.translation() : you; },
    get speed() { return self.car ? Math.abs(self.car.veh.forwardSpeed()) : you.speed; },
    get walking() { return !!path; },
    /** Who the body drawer should put first. */
    ids: () => (self.on ? [self.me, ...party.keys()] : []),
    /** Free, unlimited, from any state (PLAN rule 2). */
    take(id, at = null) {
      if (self.on || asking >= 0) return false;
      asking = id; askedAt = performance.now();
      town.control(true);
      town.cmd({ kind: 'take', who: id, ...(at ? { x: round(at.x), z: round(at.z), h: round(at.yaw ?? 0) } : null) });
      return true;
    },
    /** Control goes back to the sim, which works out what they do from where they actually are. */
    handBack() {
      if (!self.on) return;
      sync(true);
      town.cmd({ kind: 'release' });
      town.control(false);
      const at = { x: self.pos.x, z: self.pos.z };
      for (const r of recs.values()) { r.coast = true; r.veh.coast = r === self.car; }
      drive.use(null);
      self.on = false; self.car = null; self.lastBack = self.me; away.set(self.me, town.mirror.t);
      self.me = -1; path = null; mark.visible = false; party.clear(); seats.clear(); trail.clear();
      ui.ended(at);
    },
    /** E, X on a controller, or the button: into the nearest of your cars, or out of the one you are in. */
    use() {
      if (!self.on) return;
      if (self.car) { if (self.speed > SLOW_ENOUGH) { ui.say('Slow down first.'); return; } getOut(); return; }
      const r = nearestCar();
      if (r) getIn(r);
    },
    useLabel() { return !self.on ? null : self.car ? 'GET OUT' : nearestCar() ? 'GET IN' : null; },
    nearCar: () => nearestCar(),
    /** Tap to walk: the pavement the rest of the town uses. */
    tap(sx, sy) {
      if (!self.on || self.car) return;
      const g = ground(sx, sy); if (!g) return;
      const a = nodeNear(you.x, you.z), b = nodeNear(g.x, g.z), direct = a === b || Math.hypot(g.x - you.x, g.z - you.z) < 26, r = direct ? null : roads.route(a.id, b.id);
      path = r?.steps.length ? { ...paths.of(`tap:${r.id}`, r, you, g) } : { pts: [[you.x, you.z], [g.x, g.z]] };
      you.leg = 1; self.stats.tapWalks++;
      mark.position.set(g.x, feet.ground(g.x, g.z) + 0.05, g.z); mark.visible = true;
    },
    walkTo(x, z) { const p = project(x, 0.5, z); if (p) self.tap(p.x, p.y); },
    /** rows for the Party list. */
    addToParty(id) { town.cmd({ kind: 'partyAdd', who: id }); },
    dropFromParty(id) {
      const f = party.get(id); if (!f) return;
      town.cmd({ kind: 'pos', people: [[id, round(f.x), round(f.z), round(f.yaw)]] }); town.cmd({ kind: 'release', who: id }); party.delete(id); seats.delete(id);
    },
    swapTo(id) { sync(true); town.cmd({ kind: 'swap', who: id }); },
    /** One of the household's parked cars, to a kerb nearby and out of sight if there is such a kerb. */
    summon(carId) {
      const seen = (x, z) => !!project(x, 1, z), spot = feet.kerb(self.pos.x, self.pos.z, { seen }) ?? feet.kerb(self.pos.x, self.pos.z, { max: 400, seen });
      if (!spot) { ui.say('No road near here.'); return; }
      town.cmd({ kind: 'summon', car: carId, x: round(spot.x), z: round(spot.z), yaw: round(spot.yaw) });
      self.lastKerb = spot;
    },
    /** What the people view asks: where is this person, if they are ours. Null if they are not. */
    spot(id, out) {
      if (!self.on) return null;
      if (id === self.me) { if (self.car) return seat(out, self.car, 0); out.x = you.x; out.y = feet.ground(you.x, you.z); out.z = you.z; out.yaw = you.yaw; out.walking = you.speed > 0.1; out.anim = out.walking ? 'walk' : 'idle'; out.speed = you.speed; out.k = 1; out.car = null; return out; }
      const f = party.get(id); if (!f) return null;
      if (f.car >= 0 && recs.get(f.car)) return seat(out, recs.get(f.car), f.seat);
      out.x = f.x; out.y = feet.ground(f.x, f.z); out.z = f.z; out.yaw = f.yaw; out.walking = f.speed > 0.1; out.anim = out.walking ? 'walk' : 'idle'; out.speed = f.speed; out.k = f.k; out.car = null;
      return out;
    },
    /** Sim news, in order. */
    event(e) {
      if (e.owner !== undefined && e.owner !== town.owner) return;
      if (e.kind === 'took.done') { if (e.again) return; if (e.as === 'party') addFollower(e); else started(e); }
      else if (e.kind === 'car.summoned') summoned(e);
      else if (e.kind === 'car.seat') seated(e);
      else if (e.kind === 'car.full') { const f = party.get(e.who); if (f) { f.toCar = -1; ui.say(`No seat for ${ui.nameOf(e.who)}. They will walk.`); } else ui.say('That car is full.'); }
      else if (e.kind === 'swapped') swapped(e);
      else if (e.kind === 'recap') ui.recap(e, e.who === self.lastBack);
      else if (e.kind === 'cmd.refused' && e.owner === town.owner) { if (e.cmd === 'take' && e.who === asking) { asking = -1; town.control(false); } ui.say(sorry(e.why)); }
    },
    /** A car's event that has no owner on it: back on the rails, or gone. rail-cars has already taken the picture. */
    carEvent(e) { const r = recs.get(e.live); if (r) { drive.drop(r.veh); recs.delete(e.live); seats.forEach((v, k) => { if (v === e.live) seats.delete(k); }); } },
    frame(dt, s, modal) {
      for (const r of recs.values()) carPose(r, dt);
      if (!self.on) return;
      if (s.use && !modal) self.use();
      if (self.car) { const p = self.car.veh.rb.translation(); you.x = p.x; you.z = p.z; you.speed = 0; } else if (!modal) walk(dt, s); else you.speed = 0;
      you.y = feet.ground(you.x, you.z);
      trail.push(you.x, you.z);
      let i = 0;
      for (const f of party.values()) follow(f, i++, dt);
      clock += dt;
      if (clock >= SYNC) { clock = 0; sync(); }
    },
    camera(dt, s, snap = false) {
      if (s.lookX) self.yaw += s.lookX * 1.6;
      if (s.camNear) self.view = 'near';
      if (s.camFar) self.view = 'far';
      const k = snap ? 1 : Math.min(1, dt * 7), portrait = innerHeight > innerWidth, d = CAM[self.view] * (portrait ? 1.1 : 1), P = CAM.pitch, Y = self.yaw;
      camX += (you.x - camX) * k; camZ += (you.z - camZ) * k; camY += (you.y - camY) * k;
      camera.up.set(0, 1, 0);
      camera.position.set(camX + Math.sin(Y) * Math.cos(P) * d, camY + Math.sin(P) * d, camZ + Math.cos(Y) * Math.cos(P) * d);
      camera.lookAt(camX, camY + 0.7, camZ);
    },
    snapCamera() { camX = you.x; camZ = you.z; camY = you.y; },
    toggleView() { if (self.car) drive.setView(drive.view === 'top' ? 'chase' : 'top'); else self.view = self.view === 'near' ? 'far' : 'near'; },
    /** Numbers for gameEye and the tests. */
    state: () => ({ on: self.on, me: self.me, car: self.car?.id ?? null, model: self.car?.model ?? null, x: round(you.x), z: round(you.z), speed: round(self.speed), party: [...party.values()].map(f => ({ id: f.id, x: round(f.x), z: round(f.z), car: f.car, seat: f.seat, k: f.k })), cars: [...recs.keys()], hopMs: Math.round(self.hopMs), stats: self.stats, tapping: !!path }),
    reset() { self.on = false; self.me = -1; self.car = null; asking = -1; for (const r of recs.values()) drive.drop(r.veh); recs.clear(); party.clear(); seats.clear(); trail.clear(); path = null; mark.visible = false; },
    awaySince: id => away.get(id),
    /** gameEye.fall(): leave a follower behind, for the catch-up test. */
    strand(id, x, z) { const f = party.get(id); if (f) { f.x = x; f.z = z; } },
  };

  const sorry = why => ({ 'somebody else is playing them': 'Somebody else is playing them.', 'party full': 'The party is full.', 'that car is out': 'That car is out.', 'too many cars out': 'Too many of your cars are out.' }[why] || 'That did not work.');
  const nodeNear = (x, z) => { let b = null, d = 1e12; for (const n of roads.nodes) { const e = (n.x - x) ** 2 + (n.z - z) ** 2; if (e < d) { d = e; b = n; } } return b; };
  function ground(sx, sy) {
    ndc.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); plane.constant = -you.y;
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }
  function nearestCar() {
    let best = null, d = GET_IN;
    for (const r of recs.values()) { if (r.coast) continue; const p = r.veh.rb.translation(), e = Math.hypot(p.x - you.x, p.z - you.z); if (e < d) { d = e; best = r; } }
    return best;
  }
  function seat(out, r, n) {
    const c = cars.pose(r.c, spotOut);
    out.car = r.c; out.seat = n; out.walking = false; out.anim = 'sit'; out.speed = 0; out.k = 1;
    out.x = c.x; out.z = c.z; out.y = c.y + (types.get(r.model)?.lift ?? 0); out.yaw = c.yaw;
    return out;
  }
  function makeRec(id, model, c, veh, car) { const r = { id, model, c, veh, car, coast: false }; recs.set(id, r); return r; }

  function started(e) {
    asking = -1; self.on = true; self.me = e.who; self.yaw = 0; self.view = 'near'; path = null;
    Object.assign(you, { x: e.x, z: e.z, yaw: e.h, speed: 0, leg: null }); you.y = feet.ground(you.x, you.z);
    feet.out(you); trail.clear(); self.snapCamera();
    if (e.live) {
      const c = cars.byLive.get(e.live.id), q = cars.pose(c, {}), lift = types.get(e.live.model)?.lift ?? 0.6;
      const def = vdefs.get(e.live.model), veh = drive.spawn(def, { x: q.x, y: q.y + lift, z: q.z, yaw: q.yaw, v: e.live.v });
      c.mine = true;
      self.car = makeRec(e.live.id, e.live.model, c, veh, e.live.car);
      Object.assign(you, { x: q.x, z: q.z, yaw: q.yaw });
      drive.use(veh); drive.setView('chase'); drive.cam.yaw = q.yaw; drive.cam.snap();
    } else drive.use(null);
    self.hopMs = performance.now() - askedAt;
    ui.started(e.who, !!self.car);
    const since = away.get(e.who);
    if (since !== undefined) ui.whileAway(e.who, since);
  }
  function addFollower(e) {
    const f = { id: e.who, x: e.x, z: e.z, yaw: e.h, speed: 0, k: 1, stuck: 0, car: -1, seat: 0, toCar: -1, cool: 0 };
    feet.out(f);
    party.set(e.who, f);
    if (Math.hypot(f.x - you.x, f.z - you.z) > 34) catchUp(f, party.size - 1, true);
    ui.partyChanged();
  }
  function summoned(e) {
    if (e.owner !== town.owner) return;
    const spot = self.lastKerb ?? { x: e.x, z: e.z, y: feet.ground(e.x, e.z), yaw: e.yaw }, lift = types.get(e.model)?.lift ?? 0.6, def = vdefs.get(e.model);
    const veh = drive.spawn(def, { x: spot.x, y: spot.y + lift + 0.05, z: spot.z, yaw: spot.yaw, v: 0 });
    const c = cars.addLive({ id: e.live, type: e.model, tint: e.car * 13 + 5, pose: { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw, pitch: 0, roll: 0 }, fade: 0.02, mine: true });
    makeRec(e.live, e.model, c, veh, e.car);
    self.stats.summons++;
    ui.summoned(e.model, spot);
    ui.partyChanged();
  }
  function getIn(r) {
    town.cmd({ kind: 'carIn', who: self.me, car: r.id });
    for (const f of party.values()) if (f.car < 0 && Math.hypot(f.x - you.x, f.z - you.z) < CALL_RANGE) f.toCar = r.id;
  }
  function seated(e) {
    const r = recs.get(e.car); if (!r) return;
    if (e.who === self.me) { self.car = r; drive.use(r.veh); drive.setView('chase'); drive.cam.yaw = yawOf(r.veh.rb.rotation()); drive.cam.snap(); path = null; mark.visible = false; ui.inCar(true); return; }
    const f = party.get(e.who); if (f) { f.car = e.car; f.seat = e.seat; f.toCar = -1; f.wait = 0; seats.set(e.who, e.car); }
  }
  /** Out of the door they sat by: the seat's own exit point. */
  function exitOf(r, n) {
    const ex = r.veh.def.seats?.[n]?.exit ?? [1.9, 0, 0], w = r.veh.toWorld({ x: ex[0], y: ex[1], z: ex[2] });
    return w;
  }
  function getOut() {
    const r = self.car, p = exitOf(r, 0);
    for (const f of party.values()) if (f.car === r.id) { const q = exitOf(r, f.seat); f.x = q.x; f.z = q.z; f.car = -1; f.toCar = -1; feet.out(f); town.cmd({ kind: 'carOut', who: f.id }); }
    town.cmd({ kind: 'carOut', who: self.me });
    you.x = p.x; you.z = p.z; you.speed = 0; feet.out(you); trail.clear();
    self.car = null; drive.use(null); self.snapCamera(); ui.inCar(false);
  }
  function swapped(e) {
    const f = party.get(e.who); if (!f) return;
    const old = { id: e.from, x: you.x, z: you.z, yaw: you.yaw, speed: 0, k: 1, stuck: 0, car: -1, seat: 0, toCar: -1, cool: 0 }, sameCar = self.car && f.car === self.car.id;
    if (self.car) {
      if (sameCar) { old.car = self.car.id; old.seat = f.seat; } else { const q = exitOf(self.car, 0); old.x = q.x; old.z = q.z; feet.out(old); }
    }
    party.delete(e.who); party.set(old.id, old);
    self.me = e.who; Object.assign(you, { x: f.x, z: f.z, yaw: f.yaw, speed: 0, leg: null }); path = null; trail.clear();
    if (sameCar) { /* same car, new driver */ } else if (f.car >= 0 && recs.get(f.car)) { self.car = recs.get(f.car); drive.use(self.car.veh); } else { self.car = null; drive.use(null); }
    self.snapCamera(); ui.started(e.who, !!self.car, true);
  }
  function walk(dt, s) {
    const m = Math.hypot(s.mx, s.my);
    if (m > 0.1) {
      path = null; mark.visible = false;
      const d = moveFromInput(s.mx, s.my, self.yaw);
      feet.step(you, d.x, d.z, (s.boost ? PACE.walk : PACE.run) * Math.min(1, m), dt);
      self.moved += you.speed * dt;
    } else if (path) {
      const d = pathStep(you, path);
      if (!d) { path = null; mark.visible = false; you.speed = 0; return; }
      const x0 = you.x, z0 = you.z;
      feet.step(you, d.x, d.z, PACE.run, dt);
      self.moved += you.speed * dt;
      if (Math.hypot(you.x - x0, you.z - z0) < PACE.run * dt * 0.2) { self.tapStuck = (self.tapStuck || 0) + dt; if (self.tapStuck > 2) { path = null; mark.visible = false; self.tapStuck = 0; } } else self.tapStuck = 0;
    } else you.speed = 0;
  }
  function catchUp(f, i, now = false) {
    const q = trail.behind(3 + i * 1.6) ?? { x: you.x + 1.5, z: you.z + 1.5 };
    if (!now) self.stats.catchUps++;
    f.k = 0.02; f.x = q.x; f.z = q.z; f.stuck = 0; f.speed = 0; f.cool = 4; feet.out(f);
  }
  function follow(f, i, dt) {
    if (f.car >= 0) { const r = recs.get(f.car); if (r) { const p = r.veh.rb.translation(); f.x = p.x; f.z = p.z; } return; }
    f.k = Math.min(1, f.k + dt * 3);
    f.cool = Math.max(0, f.cool - dt);
    const lead = self.car ? self.car.veh.rb.translation() : you, gapToLead = Math.hypot(f.x - lead.x, f.z - lead.z), r = f.toCar >= 0 ? recs.get(f.toCar) : null;
    if (r) {
      const p = r.veh.rb.translation();
      if (Math.hypot(f.x - p.x, f.z - p.z) < 3 || self.car?.id === r.id && gapToLead < 4) { town.cmd({ kind: 'carIn', who: f.id, car: r.id }); f.toCar = -2; f.speed = 0; return; }
      if (self.car?.id === r.id && self.speed > SLOW_ENOUGH) { f.toCar = -1; return; }   // it left without them: they walk
      const x0 = f.x, z0 = f.z; feet.step(f, p.x - f.x, p.z - f.z, PACE.catchUpRun, dt);
      if (Math.hypot(f.x - x0, f.z - z0) < 0.01) f.stuck += dt; else f.stuck = 0;
      if (f.stuck > 2) { f.stuck = 0; f.x = p.x + 1.8; f.z = p.z; }
      return;
    }
    if (f.toCar === -2) { f.wait = (f.wait || 0) + dt; if (f.wait > 2) { f.wait = 0; f.toCar = -1; } return; }   // waiting for the sim to answer about the seat
    const q = trail.behind(1.8 * (i + 1)) ?? lead, dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz);
    if (f.cool <= 0 && needsCatchUp(gapToLead, self.speed, f.stuck)) { catchUp(f, i); return; }
    if (d < 0.5) { f.speed = 0; f.stuck = 0; return; }
    const x0 = f.x, z0 = f.z;
    feet.step(f, dx, dz, Math.min(PACE.catchUpRun, d * 2.4), dt);
    if (Math.hypot(f.x - x0, f.z - z0) < 0.25 * dt && d > 2) f.stuck += dt; else f.stuck = Math.max(0, f.stuck - dt);
  }
  function carPose(r, dt) {
    const t = r.veh.rb.translation(), q = r.veh.rb.rotation(), fw = qrot(q, { x: 0, y: 0, z: 1 }), rt = qrot(q, { x: 1, y: 0, z: 0 }), f = r.c.fixed, lift = types.get(r.model)?.lift ?? 0;
    const pitch = -Math.asin(Math.max(-1, Math.min(1, fw.y))), cp = Math.cos(pitch) || 1;
    f.x = t.x; f.y = t.y - lift; f.z = t.z; f.yaw = yawOf(q); f.pitch = pitch; f.roll = Math.asin(Math.max(-1, Math.min(1, rt.y / cp)));
    r.c.moved += Math.abs(r.veh.forwardSpeed()) * dt;
    r.c.v = r.veh.forwardSpeed();
  }
  function sync(force = false) {
    const rows = [], cs = [];
    if (!self.car) { const L = feet.lane(you.x, you.z, 1.5); rows.push(L ? [self.me, round(you.x), round(you.z), round(you.yaw), L.edge, L.fwd, L.at] : [self.me, round(you.x), round(you.z), round(you.yaw)]); } else rows.push([self.me, round(you.x), round(you.z), round(you.yaw)]);
    for (const f of party.values()) rows.push([f.id, round(f.x), round(f.z), round(f.yaw)]);
    for (const r of recs.values()) {
      const p = r.veh.rb.translation(), v = r.veh.forwardSpeed(), driven = r === self.car, L = driven || Math.abs(v) > 0.6 ? feet.lane(p.x, p.z, 3.4) : null, y = yawOf(r.veh.rb.rotation());
      cs.push(L ? [r.id, round(p.x), round(p.z), round(y), round(v), L.edge, L.fwd, L.at] : [r.id, round(p.x), round(p.z), round(y), round(v)]);
    }
    town.cmd({ kind: 'pos', people: rows, cars: cs });
    void force;
  }
  return self;
}
