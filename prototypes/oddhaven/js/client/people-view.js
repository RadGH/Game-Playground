// People on screen (PLAN §2 "People, detail levels"). The sim sends the near people; this draws the 10 nearest what the
// camera is centred on as real Chibi 2.5 bodies, the next 60 as stand-ins, and nobody else. Only people who are outdoors
// can be seen: until M3 the inside of a building is not drawn. Walkers follow the pavement (js/world/pavement.js); a driver
// sits in their car.
//
// A body is built by one queue, one at a time, in slices (`prepareChibi2`), never inside a frame: until theirs is ready a
// person is a stand-in, so nothing waits and the frame never hitches.
import { createChibi2Character, prepareChibi2 } from '../../../../avatar-3d/js/chibi2.js';
import { pathAt, parkAt } from '../world/pavement.js';
import { moodIndex } from './mood.js';
import { createStandIns } from './standin.js';
import { createMoodMarks } from './mood-marks.js';
import { hashText } from './looks.js';

export const ANIMS = ['idle', 'walk', 'talk', 'wave', 'sit', 'drink', 'laugh', 'shrug', 'nod', 'crossArms'];
const CLIPS = { chat: 'talk', phone_friend: 'talk', coffee: 'drink', browse_shops: 'idle', work: 'idle' };
const STROLL_METRES_PER_TICK = 0.45;
const FULL = 10, STAND = 60, WALK_CLIP_SPEED = 2.3, BODY_SCALE = 1.35;   // Chibi bodies are built a metre and a bit tall: next to a car and a door that reads as a toddler
const CLOSED = new Set(['sedan', 'semi_truck']);                 // nobody can see in: a body would be wasted on the driver

export function createPeopleView({ THREE, scene, world, town, looks, paths, cars, carTypes, vdefs, fullMax = FULL, standInMax = STAND }) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  const stand = createStandIns({ THREE, cap: standInMax }), marks = createMoodMarks({ THREE, cap: fullMax + standInMax });
  group.add(stand.mesh, marks.mesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23c', transparent: true, opacity: 0.95, depthWrite: false }));
  ring.visible = false; ring.renderOrder = 3; group.add(ring);
  const buildings = new Map(world.buildings.map(b => [b.id, b])), blocks = new Map(world.blocks.map(b => [b.id, b]));
  const groundAt = (x, z) => {
    const B = world.bridge;
    if (B) { const dx = x - B.cx, dz = z - B.cz, a = dx * Math.sin(B.yaw) + dz * Math.cos(B.yaw), b = dx * Math.cos(B.yaw) - dz * Math.sin(B.yaw); if (Math.abs(a) < B.len / 2 + 1 && Math.abs(b) < B.halfW + 3) return B.deck; }
    return world.heightAt(x, z) + 0.06;
  };
  /** The pavement loop nearest a place, and how far round it their door is. Worked out once a building. */
  const laps = new Map();
  function strollOf(pl) {
    let lap = laps.get(pl.building);
    if (lap === undefined) {
      let best = null, d = 1e12;
      for (const b of world.blocks) for (let k = 0; k < 24; k++) { const q = parkAt(b, k / 24, 0, {}), e = (q.x - pl.x) ** 2 + (q.z - pl.z) ** 2; if (e < d) { d = e; best = { block: b, phase: k / 24 }; } }
      laps.set(pl.building, lap = best);
    }
    return lap;
  }
  // ---- where somebody is, right now. Returns false if they cannot be seen.
  const carByDriver = new Map();
  function locate(p, r, tick, out) {
    out.walking = false; out.anim = 'idle'; out.car = null; out.seat = 0; out.k = 1;
    const trip = p.trip, roster = town.roster;
    if (trip?.mode === 'held') {
      if (self.hands?.spot(p.i, out)) return true;
      // somebody else's: where their browser last said, smoothed
      if (p.x == null) return false;
      const c = p.hold?.car >= 0 ? cars.byLive.get(p.hold.car) : null;
      if (c) { cars.pose(c, out); out.y += carTypes.get(c.type)?.lift ?? 0; out.car = c; out.seat = p.hold.seat; out.anim = 'sit'; return true; }
      const was = out.x == null || Math.hypot(p.x - out.x, p.z - out.z) > 12, dx = p.x - (out.x ?? p.x), dz = p.z - (out.z ?? p.z);
      out.x = was ? p.x : out.x + dx * 0.25; out.z = was ? p.z : out.z + dz * 0.25; out.yaw = p.h ?? 0; out.y = groundAt(out.x, out.z);
      out.walking = Math.hypot(dx, dz) > 0.2; out.anim = out.walking ? 'walk' : 'idle'; out.speed = 2.6;
      return true;
    }
    if (trip?.mode === 'walk') {
      const route = town.mirror.routes.get(trip.route);
      if (!route) return false;
      // handed back away from any door: this walk starts from exactly where they were left
      const a = trip.ox != null ? { x: trip.ox, z: trip.oz } : roster.places[trip.from], b = roster.places[trip.to];
      const path = paths.of(trip.route, route, a, b);
      pathAt(path, (tick - trip.start) / Math.max(1, trip.end - trip.start), out);
      out.walking = true; out.anim = 'walk'; out.speed = path.length / Math.max(1, trip.end - trip.start) * (roster.clock.ticksPerSecond);
      out.y = groundAt(out.x, out.z);
      return true;
    }
    if (trip?.mode === 'drive' || trip?.mode === 'ride') {
      const c = trip.mode === 'ride' ? cars.byTrip.get(trip.id) : carByDriver.get(p.i);
      if (!c) return false;
      cars.pose(c, out);
      out.y += carTypes.get(c.type)?.lift ?? 0;
      out.car = c; out.anim = 'sit'; out.seat = trip.mode === 'ride' ? 1 : 0;
      return true;
    }
    if (p.at == null || p.at < 0) return false;
    const pl = roster.places[p.at];
    if (p.a === 'stroll') {
      // out along the pavement round their own block and back to the door, so they end where they started
      const lap = strollOf(pl);
      if (lap) {
        const u = Math.max(0, Math.min(1, (tick - (p.st ?? tick)) / Math.max(1, (p.un ?? tick + 1) - (p.st ?? tick)))), reachOut = Math.min(0.45, (p.un - p.st) * STROLL_METRES_PER_TICK / 2 / lap.block.len);
        const back = u > 0.5, dir = hashText(String(p.i)) % 2 ? 1 : -1;
        parkAt(lap.block, lap.phase + dir * reachOut * (back ? 2 - 2 * u : 2 * u), ((hashText(String(p.i)) >> 3) % 7 - 3) * 0.2, out);
        if ((dir < 0) !== back) out.yaw += Math.PI;
        out.walking = true; out.anim = 'walk'; out.speed = 1.6; out.y = groundAt(out.x, out.z);
        return true;
      }
    }
    if (p.a === 'park_walk') {
      const block = blocks.get(pl.building);
      if (block) {
        const h = hashText(String(p.i));
        parkAt(block, tick / 1600 + (h % 100) / 100, (h % 7 - 3) * 0.2, out);
        out.walking = true; out.anim = 'walk'; out.speed = 1.4; out.y = groundAt(out.x, out.z);
        return true;
      }
    }
    const outside = roster.actions[p.a]?.outdoors || (p.a === 'idle' && (p.ord || pl.role !== 'home')) || (p.a === 'work' && (pl.kind === 'park' || pl.role === 'shop') && (p.i % 2 === 0));
    if (!outside) return false;
    // on the step, facing the street; a pair stands face to face
    const b = buildings.get(pl.building), yaw = b ? b.yaw : 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const pair = p.w != null && p.w >= 0, key = pair ? Math.min(p.i, p.w) : p.i, h = hashText(`spot${key}`);
    const along = ((h % 100) / 100 - 0.5) * Math.min(5, (b?.w ?? 6) * 0.7), out2 = 2.2 + ((h >> 8) % 10) * 0.07;
    const side = pair ? (p.i < p.w ? -0.62 : 0.62) : 0;
    out.x = pl.x + fx * out2 + fz * (along + side); out.z = pl.z + fz * out2 - fx * (along + side);
    out.yaw = pair ? yaw + (p.i < p.w ? Math.PI / 2 : -Math.PI / 2) : yaw;
    out.y = groundAt(out.x, out.z);
    out.anim = pair ? 'talk' : CLIPS[p.a] || 'idle';
    return true;
  }

  /** The budget test's pile: everyone in a ring round the camera, indoors or not. */
  function where(p, tick, out) {
    if (!self.pile) return locate(p, null, tick, out);
    const a = p.i * 2.399, r = 4 + (p.i % 60) * 0.5;
    out.x = pileAt.x + Math.cos(a) * r; out.z = pileAt.z + Math.sin(a) * r; out.y = groundAt(out.x, out.z); out.yaw = a; out.anim = 'walk'; out.walking = true; out.car = null; out.speed = 1.4;
    return true;
  }
  const pileAt = { x: 0, z: 0 };

  // ---- bodies
  const slots = [];       // { actor, look, pid, tick }
  let queue = [], busy = false, built = 0;
  async function build(pid, roster) {
    const person = roster.people[pid];
    const avatar = looks.avatarFor(person);
    await prepareChibi2(avatar, { anims: ANIMS, v25: true, slice: () => new Promise(r => setTimeout(r, 0)), budget: 10 });
    let s = null;
    if (slots.length < fullMax) {
      const actor = await createChibi2Character(avatar, { anims: ANIMS, v25: true });
      group.add(actor.group);
      s = { actor, look: person.look, pid: -1, tick: 0 };
      slots.push(s);
    } else {
      s = slots.find(q => q.pid === -1);
      if (s) { await s.actor.setAvatar(avatar); s.look = person.look; }
    }
    if (s) { s.pid = pid; s.actor.group.visible = true; built++; }
  }
  async function pump(roster) {
    if (busy || !queue.length) return;
    busy = true;
    const pid = queue.shift();
    try { if (wanted.has(pid) && !slots.some(s => s.pid === pid)) await build(pid, roster); } catch (e) { console.warn('[oddhaven] body', e); }
    await new Promise(r => setTimeout(r, 30));     // never two builds in one frame
    busy = false;
  }

  const stats = { bodies: 0, standIns: 0, outside: 0, visibleRows: 0 };
  const seenList = [], wanted = new Set(), spots = new Map();
  let shown = [], standList = [], clock = 1, tSeconds = 0;
  const self = {
    hands: null, group, stats, slots, pile: false, get shown() { return shown; }, spots,
    get bodiesBuilt() { return built; }, selected: -1, household: new Set(), carByDriver,
    reset() { for (const s of slots) { s.pid = -1; s.actor.group.visible = false; } queue = []; wanted.clear(); spots.clear(); shown = []; standList = []; carByDriver.clear(); },
    /** Everybody the player could tap: { id, x, y, z } this frame. */
    drawn() { return shown; },
    update(centre, camera, dt, zoom, simSpeed) {
      const roster = town.roster; if (!roster) return;
      const tick = town.tick();
      if (!self.pile) { pileAt.x = centre.x; pileAt.z = centre.z; }
      tSeconds += dt * Math.max(0.2, simSpeed);
      clock += dt;
      if (clock >= 0.25) {
        clock = 0;
        carByDriver.clear();
        for (const c of cars.cars) if (c.driver != null && !c.gone) carByDriver.set(c.driver, c);
        seenList.length = 0;
        let rows = 0;
        const reach = self.pile ? 1e9 : Math.max(70, zoom * 1.9);
        for (const p of town.mirror.people.values()) {
          rows++;
          let q = spots.get(p.i);
          if (!q) spots.set(p.i, q = {});
          if (!where(p, tick, q)) { q.hidden = true; continue; }
          q.hidden = false;
          const d = Math.hypot(q.x - centre.x, q.z - centre.z);
          const ours = self.hands?.on && self.hands.ids().includes(p.i);
          if (d > reach && p.i !== self.selected && !ours) continue;
          // the driver of a closed car is only worth a body if you are looking right at them
          const rank = ours ? -2e6 : d + (q.car && CLOSED.has(q.car.type) ? 60 : 0) - (p.i === self.selected ? 1e6 : 0) - (self.household.has(p.i) ? 25 : 0);
          seenList.push([rank, p, q]);
        }
        for (const id of spots.keys()) if (!town.mirror.people.has(id)) spots.delete(id);
        seenList.sort((a, b) => a[0] - b[0]);
        stats.outside = seenList.length; stats.visibleRows = rows;
        const top = seenList.slice(0, fullMax);
        wanted.clear();
        for (const [, p] of top) wanted.add(p.i);
        for (const s of slots) if (s.pid >= 0 && !wanted.has(s.pid)) { s.pid = -1; s.actor.group.visible = false; }
        for (const [, p] of top) {
          if (slots.some(s => s.pid === p.i)) continue;
          // a free body already wearing this look is instant; otherwise queue a build
          const free = slots.find(s => s.pid === -1 && s.look === roster.people[p.i].look);
          if (free) { free.pid = p.i; free.actor.group.visible = true; } else if (!queue.includes(p.i)) queue.push(p.i);
        }
        queue = queue.filter(i => wanted.has(i)).slice(0, fullMax);
        pump(roster);
        const held = new Set(slots.map(s => s.pid));
        standList = seenList.filter(([, p, q]) => !held.has(p.i) && !(q.car && !self.pile)).slice(0, standInMax).map(e => e[1]);
        stats.bodies = slots.filter(s => s.pid >= 0).length; stats.standIns = standList.length;
        shown = [...slots.filter(s => s.pid >= 0).map(s => s.pid), ...standList.map(p => p.i)].map(i => spots.get(i) && Object.assign(spots.get(i), { id: i })).filter(Boolean);
      }
      // ---- positions every frame, cheap: at most 70 people
      const mirror = town.mirror;
      let mn = 0, ringAt = null;
      const iconSize = Math.max(0.6, zoom * 0.036);
      const mark = (q, p, scaleY) => {
        const icon = self.household.has(p.i) && zoom > 70 ? marks.HOME : moodIndex(p.mood);
        // up close you can see their face: only a bad mood, or the person you have picked, still gets a sign
        if (zoom < 34 && icon < 3 && p.i !== self.selected) return;
        marks.set(mn++, q.x, q.y + scaleY, q.z, icon, iconSize);
      };
      for (const s of slots) {
        if (s.pid < 0) continue;
        const p = mirror.people.get(s.pid), q = spots.get(s.pid);
        if (!p || !q) { s.pid = -1; s.actor.group.visible = false; continue; }
        if (!where(p, tick, q)) { s.actor.group.visible = false; continue; }
        const g = s.actor.group; g.visible = true;
        // a closed car hides its people: a chibi head is taller than the roof
        if (q.car && CLOSED.has(q.car.type)) { g.visible = false; continue; }
        if (q.car) {
          const def = vdefs.get(q.car.type), seat = def?.seats?.[q.seat || 0]?.p || def?.seats?.[0]?.p || [0.4, 0.3, 0.2], c = Math.cos(q.yaw), sn = Math.sin(q.yaw);
          g.position.set(q.x + seat[0] * c + seat[2] * sn, q.y + seat[1], q.z - seat[0] * sn + seat[2] * c);
          g.rotation.y = q.yaw; g.scale.setScalar(1);
        } else { g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw; g.scale.setScalar(BODY_SCALE * (q.k ?? 1)); }
        s.actor.setAnim(q.anim);
        s.actor.setRate?.(q.walking ? Math.min(3.2, Math.max(0.7, (q.speed || 1.4) * simSpeed / WALK_CLIP_SPEED / BODY_SCALE)) : 1);
        const d = camera.position.distanceTo(g.position);
        s.tick += dt;
        if (simSpeed > 0 && (d < 28 || s.tick > 0.1)) { s.actor.update(s.tick); s.tick = 0; }
        if (!q.car && !(self.hands?.on && s.pid === self.hands.me)) mark(q, p, 2.35);
        if (s.pid === self.selected) ringAt = q;
      }
      let n = 0;
      for (const p of standList) {
        const q = spots.get(p.i);
        if (!q || !where(p, tick, q) || q.car) continue;
        const col = looks.colours(roster.people[p.i]);
        stand.set(n++, q, col, BODY_SCALE * (q.k ?? 1));
        mark(q, p, 2.3 * col.scale);
        if (p.i === self.selected) ringAt = q;
      }
      stand.commit(n, tSeconds); marks.commit(mn);
      if (ringAt) { ring.visible = true; ring.position.set(ringAt.x, ringAt.y + 0.04, ringAt.z); ring.scale.setScalar(Math.max(1, zoom * 0.018)); } else ring.visible = false;
      if (self.selected >= 0) { const q = spots.get(self.selected); self.selectedSpot = q && !q.hidden ? q : null; } else self.selectedSpot = null;
    },
  };
  return self;
}
