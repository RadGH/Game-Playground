// Fauna Kit — farm animals' days (pure: no three.js, no DOM; node tests and a game server can run it). The behaviour
// door for a farming game (Larkfield PLAN §2.8 "Roaming"): every animal lives in a building (coop, barn, stable…); on a
// fair day with the doors open it walks out — hens and rabbits round the yard, ducks to the pond, grazers through the
// pasture gate as one herd — and it walks back in by itself when rain / snow starts or at dusk (the herd queues through
// the gate on the Crowd Kit's trail rule, so nobody presses against the fence). Young ones follow a parent. A dog, when
// the game has one, does the dusk round: it gets behind the herd that is furthest out and the herd hurries in ahead of it.
// The kit moves nobody through anybody (Crowd Kit, shared/crowd.js); the farmer / players are fixed bodies.
//
//   import { createFarmAnimals } from '<playground>/faunakit/js/farm.js';
//   const farm = createFarmAnimals({
//     buildings: [{ id: 'b1', kind: 'barn', at: [x, z], r: 3.5, door: [x, z] }, …],       // r: the building's footprint
//     pastures:  [{ id: 'p1', building: 'b1', rect: [x0, z0, x1, z1], gate: { at: [x, z], side: 's', width: 2.4 } }],
//     ponds:     [{ x, z, r, y }],   obstacles: [...trees / rocks (Crowd Kit shapes)],   seed: 7 });
//   farm.sync([{ id, kind: 'cow', home: 'b1', adult: true, mother?: id }, …])      // the sim's animal list (any time)
//   farm.setDoors('b1', true)                                                       // the sim's "doors open" (building.out)
//   farm.update(dt, { minute, weather, people: [[x, z], …], dog: true|false })      // once a frame
//   farm.animals → [{ id, kind, x, z, y?, heading, moving, state, inside, pose, adult }]   — draw those with inside false
//   farm.dog → { x, z, heading, moving, job } | null   (with dog: true the kit walks the dog on its rounds)
//
// state: 'inside' | 'out' (in the yard / pasture / on the pond) | 'going_out' | 'going_in'
// pose (a hint for the drawing, js/poses.js clips): 'walk' | 'idle' | 'graze' | 'lie' | 'swim' | 'peck'
import { createCrowd } from '../../shared/crowd.js';
import { makeRng } from './rng.js';

/** Per kind: where it goes when let out, body radius (m), walking speed (m/s), whether it moves as a herd. */
export const FARM_KINDS = Object.freeze({
  chicken: { out: 'yard', r: 0.24, speed: 0.9, herd: false, yard: 5, pose: 'peck' },
  duck:    { out: 'pond', r: 0.26, speed: 0.8, herd: false, yard: 5, pose: 'peck' },
  goose:   { out: 'pond', r: 0.32, speed: 0.9, herd: false, yard: 6, pose: 'peck' },
  rabbit:  { out: 'yard', r: 0.2, speed: 1.4, herd: false, yard: 4, pose: 'idle' },
  cow:     { out: 'pasture', r: 0.8, speed: 1.1, herd: true, yard: 7, pose: 'graze', lies: true },
  goat:    { out: 'pasture', r: 0.45, speed: 1.3, herd: true, yard: 6, pose: 'graze', lies: true },
  sheep:   { out: 'pasture', r: 0.5, speed: 1.1, herd: true, yard: 6, pose: 'graze', lies: true },
  pig:     { out: 'pasture', r: 0.5, speed: 0.9, herd: true, yard: 6, pose: 'graze', lies: true },
  horse:   { out: 'pasture', r: 0.75, speed: 1.4, herd: true, yard: 8, pose: 'graze', lies: false },
  pony:    { out: 'pasture', r: 0.6, speed: 1.3, herd: true, yard: 7, pose: 'graze', lies: false },
  donkey:  { out: 'pasture', r: 0.6, speed: 1.1, herd: true, yard: 7, pose: 'graze', lies: true },
  llama:   { out: 'pasture', r: 0.55, speed: 1.2, herd: true, yard: 7, pose: 'graze', lies: true },
});

/** The farm day (game minutes from midnight): out from, dusk (everyone walks in), and the weather that sends them in. */
export const FARM_DAY = Object.freeze({ outFrom: 6 * 60, dusk: 19 * 60 + 30, badWeather: ['rain', 'storm', 'snow'] });
/** A young animal is drawn at this share of the adult (Larkfield's 0.6; the bone-scaled babies of js/baby.js). */
export const YOUNG_SCALE = 0.6;

/**
 * The fence boxes of a rectangular pasture with a gate gap: [{ minX, minZ, maxX, maxZ }] (Crowd Kit boxes).
 * gate: { at: [x, z] on the fence line, side: 'n' | 's' | 'e' | 'w', width (m) } — side defaults to the nearest edge.
 */
export function pastureFence(rect, gate = null, thick = 0.12) {
  const [x0, z0, x1, z1] = rect, t = thick / 2;
  const side = gate ? (gate.side || nearestSide(rect, gate.at)) : null, w = gate?.width ?? 2.4;
  const edges = {
    s: { minX: x0, minZ: z0 - t, maxX: x1, maxZ: z0 + t, along: 'x' },
    n: { minX: x0, minZ: z1 - t, maxX: x1, maxZ: z1 + t, along: 'x' },
    w: { minX: x0 - t, minZ: z0, maxX: x0 + t, maxZ: z1, along: 'z' },
    e: { minX: x1 - t, minZ: z0, maxX: x1 + t, maxZ: z1, along: 'z' },
  };
  const out = [];
  for (const [k, e] of Object.entries(edges)) {
    const { along, ...box } = e;
    if (k !== side) { out.push(box); continue; }
    const c = along === 'x' ? gate.at[0] : gate.at[1];
    if (along === 'x') { out.push({ ...box, maxX: c - w / 2 }, { ...box, minX: c + w / 2 }); }
    else { out.push({ ...box, maxZ: c - w / 2 }, { ...box, minZ: c + w / 2 }); }
  }
  return out.filter(b => b.maxX - b.minX > 0.01 && b.maxZ - b.minZ > 0.01);
}
function nearestSide([x0, z0, x1, z1], [x, z]) {
  const d = { s: Math.abs(z - z0), n: Math.abs(z - z1), w: Math.abs(x - x0), e: Math.abs(x - x1) };
  return Object.entries(d).sort((a, b) => a[1] - b[1])[0][0];
}
/** The two points either side of a gate: [outside, inside] (inside = in the pasture), `off` metres from the fence. */
export function gatePoints(rect, gate, off = 2.2) {
  const side = gate.side || nearestSide(rect, gate.at), [x, z] = gate.at;
  const n = { s: [0, -1], n: [0, 1], w: [-1, 0], e: [1, 0] }[side];   // outward normal
  return [[x + n[0] * off, z + n[1] * off], [x - n[0] * off, z - n[1] * off]];
}
const inRect = ([x0, z0, x1, z1], x, z, m = 0) => x > x0 + m && x < x1 - m && z > z0 + m && z < z1 - m;

export function createFarmAnimals(opts = {}) {
  const { buildings = [], pastures = [], ponds = [], obstacles = [], seed = 1, day = FARM_DAY } = opts;
  const rng = makeRng(seed * 7919 + 13);
  const B = new Map(buildings.map(b => [b.id, { ...b, open: b.open ?? false }]));
  const P = new Map();
  for (const p of pastures) P.set(p.building, { ...p, fence: pastureFence(p.rect, p.gate), gp: gatePoints(p.rect, p.gate) });
  const solid = [
    ...obstacles,
    ...buildings.map(b => ({ x: b.at[0], z: b.at[1], r: b.r ?? 1.5 })),
    ...[...P.values()].flatMap(p => p.fence),
  ];
  const crowd = opts.crowd || createCrowd({ seed, obstacles: solid, bounds: null });
  if (opts.crowd) crowd.setObstacles(solid);
  const people = [];                         // fixed bodies (the farmer, co-op friends)
  const A = new Map();                       // id → animal record
  const herds = new Map();                   // building id → { g, members:Set, phase: 'out'|'going_out'|'going_in' }
  let dog = null, dogJob = 'idle';
  let clock = 0;

  const K = kind => FARM_KINDS[kind] || FARM_KINDS.sheep;
  const pondFor = b => { let best = null, bd = Infinity; for (const p of ponds) { const d = Math.hypot(p.x - b.door[0], p.z - b.door[1]); if (d < bd) { bd = d; best = p; } } return best; };
  const yardOf = (b, k) => {
    // the yard: a ring in front of the door, away from the building
    const dx = b.door[0] - b.at[0], dz = b.door[1] - b.at[1], l = Math.hypot(dx, dz) || 1;
    const R = K(k).yard;
    return { home: [b.door[0] + dx / l * R * 0.7, b.door[1] + dz / l * R * 0.7], radius: R };
  };

  function spawn(rec) {
    const b = B.get(rec.home), k = K(rec.kind), s = rec.adult === false ? YOUNG_SCALE : 1;
    const j = () => (rng() - 0.5) * 0.6;
    rec.agent = crowd.add({ x: b.door[0] + j(), z: b.door[1] + j(), r: k.r * s, speed: k.speed * (rec.adult === false ? 1.15 : 1), heading: Math.atan2(b.door[0] - b.at[0], b.door[1] - b.at[1]) });
    rec.agent.data = rec.id;
  }
  function despawn(rec) { if (rec.agent) { crowd.remove(rec.agent); rec.agent = null; } rec.progD = null; rec.progT = 0; rec.solo = false; rec.lie = 0; rec.speed0 = 0; }

  /** The sim's list: [{ id, kind, home, adult, mother? }]. Animals not in the list go; new ones start inside. */
  function sync(list = []) {
    const seen = new Set();
    for (const a of list) {
      if (!B.has(a.home)) continue;
      seen.add(a.id);
      let r = A.get(a.id);
      if (!r) { r = { id: a.id, kind: a.kind, home: a.home, adult: a.adult !== false, mother: a.mother || null, state: 'inside', agent: null, still: 0, lie: 0, lieT: 4 + rng() * 20, x: 0, z: 0, heading: 0 }; A.set(a.id, r); }
      if (r.home !== a.home) { leaveHerd(r); despawn(r); r.home = a.home; r.state = 'inside'; }
      r.kind = a.kind; r.mother = a.mother || r.mother;
      if (r.adult !== (a.adult !== false)) { r.adult = a.adult !== false; if (r.agent) r.agent.r = K(r.kind).r * (r.adult ? 1 : YOUNG_SCALE); }
    }
    for (const [id, r] of A) if (!seen.has(id)) { leaveHerd(r); despawn(r); A.delete(id); }
  }
  function leaveHerd(r) { for (const h of herds.values()) h.members.delete(r); }

  const wantsOut = (b, minute, weather) => b.open && minute >= day.outFrom && minute < day.dusk && !day.badWeather.includes(weather);

  /** Release order: one animal through the door every `gap` seconds (no pile-up in the doorway). */
  const releaseT = new Map();

  function herdFor(b) {
    let h = herds.get(b.id);
    if (!h) { h = { g: null, members: new Set(), phase: 'idle' }; herds.set(b.id, h); }
    return h;
  }
  function herdRoute(h, pts, home, radius) {
    const ms = [...h.members].map(r => r.agent).filter(Boolean);
    if (!ms.length) return;
    if (h.g) { for (const m of ms) if (m.group !== h.g) h.g.add(m); }
    else h.g = crowd.herd(ms, { home, radius, scare: 0, pace: 0.55, graze: [6, 14], roam: 0.35 });
    h.g.home = home; h.g.radius = radius; h.g.pace = 0.55;
    h.g.follow(pts);
  }
  /** Take one agent out of its Crowd Kit herd (it walks on its own orders after this). */
  function dropFromGroup(a) {
    const g = a.group; if (!g) return;
    const i = g.members.indexOf(a); if (i >= 0) g.members.splice(i, 1);
    g.members.forEach((m, k) => { m.slotI = k; });
    a.group = null;
  }

  function update(dt, { minute = 720, weather = 'clear', people: ppl = [], dog: wantDog = false } = {}) {
    clock += dt;
    // the people: fixed bodies the animals step round (never pushed)
    while (people.length < ppl.length) people.push(crowd.add({ x: 0, z: 0, r: 0.45, mass: Infinity, fixed: true }));
    while (people.length > ppl.length) crowd.remove(people.pop());
    ppl.forEach((p, i) => { people[i].x = p[0]; people[i].z = p[1]; people[i].px = p[0]; people[i].pz = p[1]; });
    // the dog
    if (wantDog && !dog) { const b0 = [...B.values()][0]; dog = crowd.add({ x: (b0?.door[0] ?? 0) + 1, z: (b0?.door[1] ?? 0) + 1, r: 0.3, speed: 4.2 }); dog.wander({ home: dog ? [dog.x, dog.z] : [0, 0], radius: 6, pause: 3 }); }
    if (!wantDog && dog) { crowd.remove(dog); dog = null; }

    for (const b of B.values()) {
      const out = wantsOut(b, minute, weather), pasture = P.get(b.id), herd = herdFor(b);
      const pond = pondFor(b);
      // ---- out: release one at a time and send each on its way
      if (out) {
        let t = (releaseT.get(b.id) ?? 0) - dt;
        for (const r of A.values()) {
          if (r.home !== b.id || r.state !== 'inside' || t > 0) continue;
          // the young go out with (just after) their mother
          if (!r.adult && r.mother && A.get(r.mother)?.state === 'inside') continue;
          spawn(r); r.state = 'going_out'; t = 0.8;
          const k = K(r.kind);
          if (k.herd && pasture) {
            herd.members.add(r);
            if ((herd.phase === 'going_out' || herd.phase === 'out') && herd.g) herd.g.add(r.agent);   // late ones walk the herd's trail
            else { herdRoute(herd, [pasture.gp[0], pasture.gp[1], center(pasture.rect)], center(pasture.rect), halfMin(pasture.rect) - 2); herd.phase = 'going_out'; }
          }
          else if (!r.adult && r.mother && A.get(r.mother)?.agent) r.agent.pursue(A.get(r.mother).agent, { arrive: K(r.kind).r * 2.6 + 0.4 });
          else if (k.out === 'pond' && pond) r.agent.seek(pond.x + (rng() - 0.5) * pond.r, pond.z + (rng() - 0.5) * pond.r, { arrive: 1 });
          else { const y = yardOf(b, r.kind); r.agent.wander({ home: y.home, radius: y.radius, pause: k.herd ? 7 : 3 }); r.state = 'out'; }
        }
        releaseT.set(b.id, t);
      }
      // ---- in: everyone outside walks back to the door (the herd through the gate)
      if (!out) {
        const hm = [...herd.members].filter(r => r.agent && r.state !== 'inside');
        if (!hm.length && herd.phase !== 'idle') herd.phase = 'idle';
        if (hm.length && herd.phase !== 'going_in') {
          const inPasture = pasture && hm.some(r => inRect(pasture.rect, r.agent.x, r.agent.z));
          herdRoute(herd, inPasture ? [pasture.gp[1], pasture.gp[0], b.door] : [b.door], b.door, 2);
          herd.phase = 'going_in';
        }
        for (const r of A.values()) {
          if (r.home !== b.id || !r.agent || r.state === 'inside') continue;
          r.state = 'going_in';
          if (!herd.members.has(r) && r.agent.mode !== 'seek') r.agent.seek(b.door[0], b.door[1], { arrive: 0.6 });
        }
      } else if (herd.phase === 'going_out' && herd.g && herd.g.state === 'graze') {
        herd.phase = 'out';
      }
    }

    // the dog's dusk round: behind the herd that is still furthest out, on the far side from its door
    if (dog) {
      let job = null;
      for (const [bid, h] of herds) {
        if (h.phase !== 'going_in' || !h.g) continue;
        const ms = [...h.members].filter(r => r.agent && r.state !== 'inside'); if (!ms.length) continue;
        const b = B.get(bid), pasture = P.get(bid), cx = h.g.cx, cz = h.g.cz;
        const far = Math.hypot(cx - b.door[0], cz - b.door[1]);
        let x, z;
        if (pasture && ms.some(r => inRect(pasture.rect, r.agent.x, r.agent.z))) {
          // still in the pasture: the dog never blocks the gate — it waits outside it, off to one side of the lane,
          // and barks them along (they hurry)
          const [o, i] = pasture.gp, nx = o[0] - i[0], nz = o[1] - i[1], l = Math.hypot(nx, nz) || 1;
          x = o[0] - nz / l * 3.2 + nx / l * 0.6; z = o[1] + nx / l * 3.2 + nz / l * 0.6;
        } else {
          // through the gate: it falls in behind them, on the far side from the door, and walks them in
          const dx = cx - b.door[0], dz = cz - b.door[1], l = Math.hypot(dx, dz) || 1, back = 2 + Math.sqrt(ms.length) * 1.1;
          x = cx + dx / l * back; z = cz + dz / l * back;
        }
        if (!job || far > job.far) job = { far, x, z, h };
      }
      if (job) {
        dogJob = 'round';
        dog.seek(job.x, job.z, { arrive: 0.8, run: true });
        job.h.g.pace = 0.95;            // the dog "brings them in": the herd hurries while it is on its round
      } else if (dogJob === 'round') {
        dogJob = 'idle';
        dog.wander({ home: [dog.x, dog.z], radius: 6, pause: 3 });
      }
    }

    crowd.update(dt);

    // ---- after the step: who arrived where
    for (const r of A.values()) {
      const a = r.agent; if (!a) continue;
      const b = B.get(r.home), k = K(r.kind), pasture = P.get(b.id), pond = pondFor(b);
      r.x = a.rx ?? a.x; r.z = a.rz ?? a.z; r.heading = a.heading ?? 0;
      const dDoor = Math.hypot(a.x - b.door[0], a.z - b.door[1]);
      if (r.state === 'going_in' && dDoor < Math.max(1.2, k.r * 2.2)) { dropFromGroup(a); leaveHerd(r); despawn(r); r.state = 'inside'; continue; }
      // past the gate and near the door: each one walks in by itself (the herd's places round the door are too wide)
      if (r.state === 'going_in' && a.group && dDoor < 7 && !(pasture && inRect(pasture.rect, a.x, a.z))) { dropFromGroup(a); a.seek(b.door[0], b.door[1], { arrive: 0.5 }); }
      // a herd member that stops getting anywhere (wedged on a gate post by the others) walks the gate on its own:
      // inside point → outside point → door (or the reverse going out), queueing in the Crowd Kit's lane rule
      if ((r.state === 'going_in' || r.state === 'going_out') && pasture && k.herd) {
        const goal = r.state === 'going_in' ? b.door : center(pasture.rect), d = Math.hypot(a.x - goal[0], a.z - goal[1]);
        r.progT = (r.progT ?? 0) + dt;
        if (r.progT > 3) { if (r.progD != null && r.progD - d < 0.5 && a.group) { dropFromGroup(a); const inP = inRect(pasture.rect, a.x, a.z); a.follow(r.state === 'going_in' ? (inP ? [pasture.gp[1], pasture.gp[0], b.door] : [b.door]) : (inP ? [goal] : [pasture.gp[0], pasture.gp[1], goal]), { arrive: 1 }); r.solo = true; } r.progT = 0; r.progD = d; }
      }
      if (r.state === 'going_out') {
        if (k.herd && pasture) { if (inRect(pasture.rect, a.x, a.z, 0.5)) { r.state = 'out'; if (r.solo) { r.solo = false; const h = herds.get(b.id); if (h?.g && a.group !== h.g) h.g.add(a); } } }
        else if (k.out === 'pond' && pond && a.arrived) { a.wander({ home: [pond.x, pond.z], radius: Math.max(1, pond.r * 0.7), pause: 4 }); r.state = 'out'; }
        else if (!r.adult) r.state = 'out';
      }
      // the young: stay with the mother; inside when she is
      if (!r.adult && r.mother) {
        const m = A.get(r.mother);
        if (m && m.state === 'inside' && r.state !== 'going_in') { r.state = 'going_in'; dropFromGroup(a); leaveHerd(r); a.seek(b.door[0], b.door[1], { arrive: 0.6 }); }
      }
      // pose hints: grazers lie down after standing a while (they get up when the herd moves on)
      const moving = (a.moving || 0) > 0.12;
      if (moving) r.still = 0; else r.still += dt;
      // lying holds the body still (speed ~0) while its herd grazes; it gets up the moment the herd moves or goes in
      const calm = r.state === 'out' && (!a.group || a.group.state === 'graze');
      const getUp = () => { r.lie = 0; if (r.speed0) { a.speed = r.speed0; r.speed0 = 0; } };
      if (r.lie && !calm) getUp();
      r.lieT -= dt;
      if (k.lies && calm && r.lieT < 0 && (r.lie || r.still > 2)) {
        if (r.lie) getUp(); else { r.lie = 1; r.speed0 = a.speed; a.speed = 1e-3; }
        r.lieT = r.lie ? 20 + rng() * 25 : 15 + rng() * 40;
      }
      const onPond = pond && Math.hypot(a.x - pond.x, a.z - pond.z) < pond.r;
      r.pose = moving ? (onPond && k.out === 'pond' ? 'swim' : 'walk') : r.lie ? 'lie' : onPond && k.out === 'pond' ? 'swim' : r.still > 1.5 ? k.pose : 'idle';
      r.y = onPond && k.out === 'pond' ? pond.y : null;
    }
  }

  const center = ([x0, z0, x1, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2];
  const halfMin = ([x0, z0, x1, z1]) => Math.min(x1 - x0, z1 - z0) / 2;

  return {
    crowd, sync, update,
    setDoors(id, open) { const b = B.get(id); if (b) b.open = !!open; },
    get animals() {
      return [...A.values()].map(r => ({ id: r.id, kind: r.kind, adult: r.adult, state: r.state, inside: r.state === 'inside', x: r.agent ? r.x : B.get(r.home).at[0], z: r.agent ? r.z : B.get(r.home).at[1], y: r.y ?? null, heading: r.heading, moving: r.agent ? r.agent.moving || 0 : 0, pose: r.state === 'inside' ? 'sleep' : r.pose || 'idle' }));
    },
    animal(id) { return this.animals.find(a => a.id === id) || null; },
    get dog() { return dog ? { x: dog.rx ?? dog.x, z: dog.rz ?? dog.z, heading: dog.heading, moving: dog.moving || 0, job: dogJob } : null; },
    /** Crowd Kit boxes of every pasture fence (the drawing / a test can use them). */
    get fences() { return [...P.values()].flatMap(p => p.fence); },
    get pastures() { return [...P.values()].map(p => ({ building: p.building, rect: p.rect, gate: p.gate, gatePoints: p.gp })); },
    stats() { const all = [...A.values()]; return { animals: all.length, inside: all.filter(r => r.state === 'inside').length, out: all.filter(r => r.state === 'out').length, moving: all.filter(r => r.state.startsWith('going')).length, time: clock, crowd: crowd.stats() }; },
  };
}
