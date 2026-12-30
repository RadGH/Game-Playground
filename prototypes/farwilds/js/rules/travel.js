// Far Wilds F2 — getting around, the rules (pure; the ground and water come in as functions, so the page and the tests
// agree). The ONE reader of data/travel.json.
//
//   travelState(fw)                         the hero's travel block (fw.travel), filled in: skills, artifacts, food, pets
//   skillLevel(fw, id) / skillRows(D, fw)   a skill's level, and the Skills screen's rows (level, bar, what it gives, artifacts)
//   practise(D, fw, id, amount)             → [levels gained]   practice adds points (metres glided, climbed …)
//   travelStats(D, fw)                      → { glideSink, glideSpeed, climbStamina, climbSpeed, swimSpeed, breath, sailSpeed, rideSpeed }
//   glideRange(stats, height)               → metres a glide carries from that height (still air)
//   artifactSpots(D, seed, { start, ground, water }) → one per ring: [{ id, ring, x, z, y, … }] (on the highest ground near a seeded spot)
//   takeArtifact(D, fw, id)                 → { ok, why?, artifact }
//   animalSpots(D, seed, cx, cz, r, { start, ground, water })  → the wild animals (groups of one) round a point, by ring
//   foodNodes(D, seed, spot, { ground, water }) → the food that grows round an animal's spot: [{ id, food, x, z }]
//   feedRefusal(D, fw, animal) / tame(D, fw, animal, now) → { ok, pet }   taming by favourite food
//   foodDrop(D, rng, { family, ring })      → a food id dropped by a monster (or null)
//   mountOf(D, kind) / mountSpeed(D, fw, kind, ringId) / mountSlope(D, kind, base)
//   airStep(M, st, dt, { ground, water, steer, stats, lift })  one step of a jump, a fall or a glide (→ { landed, hitWall })
//   climbStep(M, st, dt, { ground, up, stats })                 one step up a wall (→ { top, fell })
//   updraftAt(D, seed, cell, ground) / updraftsNear(D, seed, x, z, r, ground)   rising air over cliffs
//   boatSpots(D, seed, { size, ground, water })                 where small boats wait (shores of lakes and the sea)
//   shoreNear(D, x, z, { ground, water })                       dry gentle ground within reach of a boat → [x, z] | null
import { ringAt, distanceOf } from './bands.js';
import { travelGearAdds } from './craft.js';
import { hash01 } from './packs.js';
import { drySpot } from './waystones.js';

export const SKILLS = ['glide', 'climb', 'swim', 'sail', 'ride'];

export function travelState(fw) {
  const t = (fw.travel ||= {});
  t.xp ||= {}; for (const k of SKILLS) t.xp[k] ||= 0;
  t.artifacts ||= [];
  t.food ||= {};
  t.pets ||= [];                       // [{ id, kind, name, at }]
  if (t.active === undefined) t.active = null;
  t.tamed ||= {};                      // wild spot id → when it was tamed (it does not come back)
  t.gathered ||= {};                   // food node id → when it was picked (it grows back)
  t.boats ||= {};                      // boat id → [x, z, yaw] where it was left
  t.seen ||= [];                       // artifacts seen (the map marks them)
  return t;
}

// ------------------------------------------------------------------ skills
const skillDef = (D, id) => D.travel.skills[id];
/** Points needed to go from level L to L + 1. */
export const stepNeed = (S, L) => Math.round(S.first * Math.pow(S.grow, L - 1));
export function levelOfXp(S, xp) {
  let L = 1, left = xp;
  while (L < S.max && left >= stepNeed(S, L)) { left -= stepNeed(S, L); L++; }
  return { level: L, into: left, need: L >= S.max ? 0 : stepNeed(S, L) };
}
export function skillLevel(D, fw, id) { return levelOfXp(skillDef(D, id), travelState(fw).xp[id] || 0).level; }

export function practise(D, fw, id, amount) {
  if (!(amount > 0)) return [];
  const t = travelState(fw), S = skillDef(D, id);
  const before = levelOfXp(S, t.xp[id]).level;
  t.xp[id] += amount;
  const after = levelOfXp(S, t.xp[id]).level;
  const out = []; for (let L = before + 1; L <= after; L++) out.push(L);
  return out;
}

/** One number a skill gives at a level (before artifacts). */
function giveAt(g, L) {
  const v = g.at1 + g.per * (L - 1);
  return g.limit === undefined ? v : g.per < 0 ? Math.max(g.limit, v) : Math.min(g.limit, v);
}
/** What the artifacts the hero holds add, number by number. */
export function artifactAdds(D, fw) {
  const out = {};
  for (const id of travelState(fw).artifacts) { const a = D.travel.artifacts.find(x => x.id === id); if (a) for (const [k, v] of Object.entries(a.adds)) out[k] = (out[k] || 0) + v; }
  // F5: crafted travel gear (glider silk, climbing claws, fins, riding tack) adds on top, like the artifacts
  if (D.crafting) for (const [k, v] of Object.entries(travelGearAdds(D, fw))) out[k] = (out[k] || 0) + v;
  return out;
}
export function travelStats(D, fw) {
  const out = {}, add = artifactAdds(D, fw);
  for (const id of SKILLS) {
    const S = skillDef(D, id), L = skillLevel(D, fw, id);
    for (const [k, g] of Object.entries(S.gives)) out[k] = giveAt(g, L) + (add[k] || 0);
  }
  out.glideSink = Math.max(0.6, out.glideSink);
  return out;
}
/** Metres a glide carries you from `height` metres up in still air. */
export const glideRange = (stats, height) => height / stats.glideSink * stats.glideSpeed;

export function skillRows(D, fw) {
  const t = travelState(fw), add = artifactAdds(D, fw);
  return SKILLS.map(id => {
    const S = skillDef(D, id), lv = levelOfXp(S, t.xp[id]);
    const gives = Object.entries(S.gives).map(([k, g]) => {
      const now = giveAt(g, lv.level), next = lv.level < S.max ? giveAt(g, lv.level + 1) : null;
      const arts = t.artifacts.map(aid => D.travel.artifacts.find(a => a.id === aid)).filter(a => a && a.adds[k]).map(a => ({ id: a.id, name: a.name, add: a.adds[k] }));
      for (const [gid, tier] of Object.entries(fw.craft?.travel || {})) { const g = D.crafting?.travel?.[gid]; if (g?.adds[k]) arts.push({ id: gid, name: `${D.crafting.tierWords[tier]} ${g.name.toLowerCase()}`, add: g.adds[k] * (tier + 1) }); }
      return { key: k, label: g.label, unit: g.unit, lower: !!g.lower, now, next, art: add[k] || 0, total: now + (add[k] || 0), arts };
    });
    return { id, name: S.name, about: S.about, per: S.per, icon: S.icon, level: lv.level, max: S.max, into: lv.into, need: lv.need, xp: t.xp[id], gives };
  });
}

// ------------------------------------------------------------------ artifacts
export function artifactSpots(D, seed, { start, ground, water }) {
  const rings = D.bands.rings, A = D.travel.artifactSearch;
  return D.travel.artifacts.map((a, k) => {
    const i = Math.max(0, rings.findIndex(r => r.id === a.ring));
    const from = i ? rings[i - 1].to : (D.T?.safeRadius ?? 220) + 250, to = rings[i].to ?? from + 1200;
    const ang0 = hash01(seed, 301, k, 1) * Math.PI * 2, r = from + (to - from) * (0.3 + 0.4 * hash01(seed, 301, k, 2));
    let cx = 0, cz = 0;
    // the highest dry ground near there: you climb (or glide) to it
    // (wider each time it finds only water: a lake or the sea there)
    let best = null;
    // (and round the ring when all of that is water too)
    for (let turn = 0; turn < 8 && !best; turn++) for (let wide = 1; wide <= 4 && !best; wide *= 2) for (let s = 0; s < A.samples; s++) {
      if (s === 0) { cx = start[0] + Math.cos(ang0 + turn * Math.PI / 4) * r; cz = start[1] + Math.sin(ang0 + turn * Math.PI / 4) * r; }
      const aa = s * 2.399, rr = Math.sqrt(s / A.samples) * A.radius * wide, x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr;
      const w = water(x, z), g = ground(x, z);
      if (w !== null && w !== undefined && w > g - 0.3) continue;
      if (ringAt(D, distanceOf(x, z, start)).id !== a.ring) continue;
      if (!best || g > best.y) best = { x, z, y: g };
    }
    const [x, z] = best ? drySpot(best.x, best.z, { ground, water, step: 2, tries: 12 }) : drySpot(cx, cz, { ground, water });
    return { ...a, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, y: Math.round(ground(x, z) * 10) / 10 };
  });
}
export function takeArtifact(D, fw, id) {
  const t = travelState(fw), a = D.travel.artifacts.find(x => x.id === id);
  if (!a) return { ok: false, why: 'No such thing.' };
  if (t.artifacts.includes(id)) return { ok: false, why: 'You already carry it.' };
  t.artifacts.push(id);
  return { ok: true, artifact: a };
}

// ------------------------------------------------------------------ animals and their food
const animalOf = (D, kind) => D.travel.animals.find(a => a.id === kind) || null;
export { animalOf };
/** The wild animals whose spots lie within r of (cx, cz): one possible spot per `animalCell` square, its kind by ring. */
export function animalSpots(D, seed, cx, cz, r, { start, ground, water }) {
  const C = D.travel.animalCell, out = [];
  const byRing = new Map();
  for (const a of D.travel.animals) { if (!byRing.has(a.ring)) byRing.set(a.ring, []); byRing.get(a.ring).push(a); }
  const i0 = Math.floor((cx - r) / C), i1 = Math.floor((cx + r) / C), j0 = Math.floor((cz - r) / C), j1 = Math.floor((cz + r) / C);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const ring = ringAt(D, distanceOf((i + 0.5) * C, (j + 0.5) * C, start));
    const kinds = byRing.get(ring.id); if (!kinds?.length) continue;
    const share = kinds.reduce((s, a) => s + a.groups, 0) / 40;             // groups = spots per 40 squares of this ring
    if (hash01(seed, i, j, 401) > share) continue;
    let pick = hash01(seed, i, j, 402) * kinds.reduce((s, a) => s + a.groups, 0), kind = kinds[0];
    for (const a of kinds) { pick -= a.groups; if (pick <= 0) { kind = a; break; } }
    const x0 = (i + 0.2 + 0.6 * hash01(seed, i, j, 403)) * C, z0 = (j + 0.2 + 0.6 * hash01(seed, i, j, 404)) * C;
    if (Math.hypot(x0 - cx, z0 - cz) > r + 30) continue;
    if (distanceOf(x0, z0, start) < (D.T?.safeRadius ?? 220) * 0.8) continue;
    const [x, z] = drySpot(x0, z0, { ground, water, tries: 16, step: 5 });
    const w = water(x, z); if (w !== null && w !== undefined && w > ground(x, z) - 0.2) continue;
    if (ringAt(D, distanceOf(x, z, start)).id !== ring.id) continue;            // its own ring only (a square across a border)
    out.push({ id: `wild-${i}-${j}`, kind: kind.id, name: kind.name, food: kind.food, monster: kind.monster, art: kind.art, size: kind.size || 1, x, z, ring: ring.id });
  }
  return out;
}
export function foodNodes(D, seed, spot, { ground, water }) {
  const a = animalOf(D, spot.kind), F = D.travel.foods[a?.food]; if (!F?.node) return [];
  const out = [], [n0, n1] = F.node.near;
  for (let k = 0; k < F.node.per; k++) {
    const ang = hash01(seed, spot.x | 0, spot.z | 0, 410 + k) * Math.PI * 2, r = n0 + (n1 - n0) * hash01(seed, spot.x | 0, spot.z | 0, 420 + k);
    const [x, z] = drySpot(spot.x + Math.cos(ang) * r, spot.z + Math.sin(ang) * r, { ground, water, tries: 10, step: 3 });
    out.push({ id: `${spot.id}-f${k}`, food: a.food, x, z });
  }
  return out;
}
export function feedRefusal(D, fw, animal) {
  const t = travelState(fw), a = animalOf(D, animal.kind); if (!a) return 'It will not eat from your hand.';
  if (t.tamed[animal.id]) return 'It is yours already.';
  if (!(t.food[a.food] > 0)) return `It wants ${D.travel.foods[a.food].plural}.`;
  return null;
}
export function tame(D, fw, animal, now = Date.now()) {
  const why = feedRefusal(D, fw, animal); if (why) return { ok: false, why };
  const t = travelState(fw), a = animalOf(D, animal.kind);
  t.food[a.food] -= 1;
  t.tamed[animal.id] = now;
  const n = t.pets.filter(p => p.kind === a.id).length;
  const base = a.name.replace(/^Wild /, '').replace(/^./, c => c.toUpperCase());       // tame now: "Horse", not "Wild horse"
  const pet = { id: `pet-${animal.id}`, kind: a.id, name: n ? `${base} ${n + 1}` : base, at: now };
  t.pets.push(pet);
  t.active = pet.id;
  return { ok: true, pet, animal: a };
}
// ------------------------------------------------------------------ the stable (#361: a horse early, but earned)
/** The mount that comes when you call: the animal with you if it can be ridden, else the last one ridden, else any. */
export function mountPet(D, fw) {
  const t = travelState(fw), can = t.pets.filter(p => mountOf(D, p.kind));
  return can.find(p => p.id === t.active) || can.find(p => p.id === t.rode) || can[0] || null;
}
/** Why the stable master will not teach you yet, or null. */
export function stableRefusal(D, fw, char) {
  const S = D.travel.stable, t = travelState(fw);
  if (t.pets.some(p => p.id === 'pet-stable')) return 'You have your horse already.';
  if ((char.level || 1) < S.level) return `Come back at level ${S.level}.`;
  if ((char.gold || 0) < S.gold) return `You need ${S.gold} gold.`;
  return null;
}
export function buyHorse(D, fw, char, now = Date.now()) {
  const why = stableRefusal(D, fw, char); if (why) return { ok: false, why };
  const S = D.travel.stable, t = travelState(fw), pet = { id: 'pet-stable', kind: S.kind, name: S.name, at: now };
  char.gold -= S.gold; t.pets.push(pet); t.rode = pet.id; if (!t.active) t.active = pet.id;
  return { ok: true, pet };
}
/** Food a beaten monster drops, or null: meat from beasts, marrowbones from anything past the second ring. */
export function foodDrop(D, rng, { family = '', ringIndex = 0 } = {}) {
  for (const [id, F] of Object.entries(D.travel.foods)) {
    const d = F.drop; if (!d) continue;
    const fits = (d.family && d.family.includes(family)) || (d.fromRing !== undefined && ringIndex >= d.fromRing);
    if (fits && rng() < d.chance) return id;
  }
  return null;
}
export function addFood(D, fw, id, n = 1) {
  const t = travelState(fw), have = t.food[id] || 0, room = Math.max(0, D.travel.foodMax - have), got = Math.min(room, n);
  t.food[id] = have + got;
  return got;
}

// ------------------------------------------------------------------ mounts
export const mountOf = (D, kind) => animalOf(D, kind)?.mount || null;
/** How fast a mount carries you here (× walking): the Riding skill, artifacts, the mount's own pace and its skill. */
export function mountSpeed(D, fw, kind, ringId = null) {
  const m = mountOf(D, kind); if (!m) return 1;
  let v = travelStats(D, fw).rideSpeed * (m.speed || 1);
  if (m.skill === 'snow' && m.snowRings?.includes(ringId)) v *= m.snowSpeed || 1.5;
  return v;
}
/** The steepest ground (rise / run) a body may walk: the hero on foot, or on a mount (the dune runner climbs). */
export function mountSlope(D, kind, base) { return mountOf(D, kind)?.skill === 'climb' ? 4 : base; }

// ------------------------------------------------------------------ moving through the air and up walls
/**
 * One step of a body in the air. st = { y, vx, vz, vy, glide, yaw }. A fall: gravity, a little steering by the stick
 * (`steer` {x, z} unit or null); a glide: `glideSpeed` forward along yaw (turned toward the stick), falling `glideSink`
 * (rising instead inside an updraft: `lift` m/s). Lands when it meets the ground (or the water: swim); a wall in front
 * stops the way forward (hitWall: Dodge then climbs).
 */
export function airStep(M, st, dt, { ground, water = () => null, steer = null, stats, lift = 0, x, z }) {
  if (st.glide) {
    if (steer) {
      const want = Math.atan2(steer.x, steer.z);
      let d = want - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      st.yaw += Math.max(-M.glideTurn * dt, Math.min(M.glideTurn * dt, d));
    }
    st.vx = Math.sin(st.yaw) * stats.glideSpeed; st.vz = Math.cos(st.yaw) * stats.glideSpeed;
    const target = lift > 0 ? lift : -stats.glideSink;
    st.vy += (target - st.vy) * Math.min(1, dt * 3);
  } else {
    st.vy -= M.gravity * dt;
    if (steer) { st.vx += steer.x * M.airControl * dt; st.vz += steer.z * M.airControl * dt; }
  }
  let nx = x + st.vx * dt, nz = z + st.vz * dt, ny = st.y + st.vy * dt;
  let hitWall = false;
  if (ground(nx, nz) > ny + 0.25 && ground(nx, nz) > st.y + 0.25) { nx = x; nz = z; hitWall = true; if (!st.glide) { st.vx *= 0.2; st.vz *= 0.2; } }
  const g = ground(nx, nz), w = water(nx, nz);
  const floor = w !== null && w !== undefined && w > g ? w - 1.25 : g;
  let landed = false, speed = 0, wet = false;
  if (ny <= floor) { speed = -st.vy; ny = floor; landed = true; wet = w !== null && w !== undefined && w - g > 1.3; }
  st.y = ny;
  return { x: nx, z: nz, landed, hitWall, speed, wet };
}
/** Fall damage share for a landing at `speed` m/s (none when soft: a cat, the water, a glider). */
export const fallHurt = (M, speed) => (speed > M.fallHurtSpeed ? Math.min(0.9, (speed - M.fallHurtSpeed) * M.fallHurtShare) : 0);

/**
 * One step up a wall. st = { y, dir: {x, z}, stamina, rose }. `up` (0..1): how hard the stick pushes into the wall. Goes
 * forward when the ground ahead is below the climber, up otherwise; at the top it stands on it. Out of stamina: falls.
 */
export function climbStep(M, st, dt, { ground, up, stats, x, z }) {
  st.stamina -= dt * (up > 0.2 ? M.climbDrain : M.hangDrain);
  if (st.stamina <= 0) return { x, z, fell: true, climbed: 0 };
  let climbed = 0;
  const ax = x + st.dir.x * 0.45, az = z + st.dir.z * 0.45;
  if (up > 0.2) {
    if (ground(ax, az) <= st.y + 0.05) {
      // over the lip: step onto it (and stand there when the ground under is close)
      // (at the foot, before any climbing, this is only stepping up to the face)
      const g = ground(ax, az);
      // (and on a long steep face that goes on, it goes on: the top is where the ground ahead is walkable again)
      const still = ground(ax + st.dir.x * 0.8, az + st.dir.z * 0.8) - g > M.heroMaxSlope * 0.8;
      if ((st.rose || 0) > 0.5 && !still && st.y - g < 0.8) { st.y = g; return { x: ax, z: az, top: true, climbed }; }
      if (st.y < g) st.y = g;
      return { x: ax, z: az, climbed };
    }
    const dy = stats.climbSpeed * up * dt; st.y += dy; climbed = dy; st.rose = (st.rose || 0) + dy;
  }
  // never inside the slope under you
  const g0 = ground(x, z); if (st.y < g0) st.y = g0;
  return { x, z, climbed };
}

// ------------------------------------------------------------------ updrafts over cliffs
/** The rising air of one square, or null: at the foot of a cliff `cliffDrop` m high (seeded, same world same air). */
export function updraftAt(D, seed, i, j, ground) { const g = updraftScan(D, seed, i, j, ground); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same look in slices (a generator: 9 ground heights a step, 2-3 ms), so a page never does a whole square in one frame. */
export function* updraftScan(D, seed, i, j, ground) {
  const M = D.travel.move, C = M.updraftCell;
  if (hash01(seed, i, j, 501) > M.updraftChance) return null;
  const x = (i + 0.5) * C, z = (j + 0.5) * C;
  // the steepest drop over 14 m found on a 5 × 5 grid across the square, among 8 directions: the air rises along that face
  let best = null;
  for (let gi = 0; gi < 5; gi++) { for (let gj = 0; gj < 5; gj++) { if (gi || gj) yield;
    const px = x + (gi - 2) * C / 5, pz = z + (gj - 2) * C / 5, top = ground(px, pz);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, ox = Math.cos(a), oz = Math.sin(a);
      const drop = top - ground(px + ox * 14, pz + oz * 14);
      if (drop >= M.cliffDrop && (!best || drop > best.drop)) best = { x: px + ox * 10, z: pz + oz * 10, drop, top };
    }
  } }
  if (!best) return null;
  return { id: `air-${i}-${j}`, x: best.x, z: best.z, r: M.updraftRadius, top: best.top + M.updraftTop, low: ground(best.x, best.z) };
}
export function updraftsNear(D, seed, x, z, r, ground, cache = null) {
  const C = D.travel.move.updraftCell, out = [];
  for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
    const k = `${i},${j}`;
    let u = cache?.get(k);
    if (u === undefined) { u = updraftAt(D, seed, i, j, ground); if (cache?.size > 4000) cache.clear(); cache?.set(k, u); }   // (C4: capped on a long journey)
    if (u) out.push(u);
  }
  return out;
}
/**
 * Rising air round a moving hero, a slice at a time (reports #350 / #351: every new square looked at in one step took
 * 350-860 ms). near(x, z, r) → the columns known so far, the closest squares looked at first; one slice of work a call.
 */
export function createUpdrafts(D, seed, ground) {
  const C = D.travel.move.updraftCell, known = new Map(); let job = null, jobKey = '', list = [], at = null, fresh = true;
  return {
    get pending() { return !!job; },
    near(x, z, r) {
      const here = `${Math.floor(x / C)},${Math.floor(z / C)},${r}`;
      if (job) { const s = job.next(); if (s.done) { known.set(jobKey, s.value); job = null; fresh = true; } }
      if (here === at && !fresh) return list;
      at = here; fresh = false; list = [];
      if (known.size > 4000) known.clear();
      let next = null, nd = Infinity;
      for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
        const u = known.get(`${i},${j}`);
        if (u) list.push(u);
        else if (u === undefined) { const d = Math.hypot((i + 0.5) * C - x, (j + 0.5) * C - z); if (d < nd) { nd = d; next = [i, j]; } }
      }
      if (next && !job) { jobKey = `${next[0]},${next[1]}`; job = updraftScan(D, seed, next[0], next[1], ground); }
      return list;
    },
  };
}
/** The lift (m/s) at a point: inside a column of rising air below its top. */
export function liftAt(D, drafts, x, y, z) {
  for (const u of drafts) if (Math.hypot(x - u.x, z - u.z) < u.r && y < u.top) return D.travel.move.updraftLift;
  return 0;
}

// ------------------------------------------------------------------ boats
const deepAt = (ground, water, x, z, need) => { const w = water(x, z); return w !== null && w !== undefined && w - ground(x, z) >= need; };
/** Where small boats wait: on the shore of open water (deep for 14 m out), one a square at most, `boatGap` apart. */
// C1: `wet(x, z)` (optional) — a quick look at the realm's own water grid: is this water with dry ground within ~40 m (a
// shore a boat could wait by)? A candidate it turns down is passed over before the exact (slow) tests: on the 20 km realm
// the full scan took ~27 s in Node without it (open water walked 40 m in 8 directions for every sample).
export function boatSpots(D, seed, { size, ground, water, wet = null }) {
  const M = D.travel.move, C = M.boatCell, out = [];
  const n = Math.ceil(size / C);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    for (let s = 0; s < 10; s++) {
      const x = (i + hash01(seed, i, j, 600 + s)) * C, z = (j + hash01(seed, i, j, 620 + s)) * C;
      if (x < 40 || z < 40 || x > size - 40 || z > size - 40) continue;
      if (wet && !wet(x, z)) continue;
      if (!deepAt(ground, water, x, z, M.boatDepth + 0.4)) continue;
      // walk toward land in 8 directions: the first dry gentle ground within 40 m is the shore
      let found = null;
      for (let k = 0; k < 8 && !found; k++) {
        const a = k * Math.PI / 4 + hash01(seed, i, j, 640) , ox = Math.cos(a), oz = Math.sin(a);
        for (let d = 4; d <= 40; d += 3) {
          const px = x + ox * d, pz = z + oz * d;
          if (deepAt(ground, water, px, pz, 0.01)) continue;
          // dry here: the boat sits just off it, in water deep enough, and the water opens out behind it
          const bx = px - ox * 3.5, bz = pz - oz * 3.5;
          if (deepAt(ground, water, bx, bz, M.boatDepth) && deepAt(ground, water, bx - ox * 12, bz - oz * 12, M.boatDepth)) {
            const g = ground(px, pz), w = water(px, pz);
            if ((w === null || w === undefined || w < g - 0.1) && Math.abs(ground(px + 2, pz) - g) < 1.2 && Math.abs(ground(px, pz + 2) - g) < 1.2)
              found = { x: bx, z: bz, yaw: Math.atan2(-ox, -oz), shore: [px + ox * 1.5, pz + oz * 1.5] };
          }
          break;
        }
      }
      if (!found) continue;
      if (out.some(o => Math.hypot(o.x - found.x, o.z - found.z) < M.boatGap)) break;
      out.push({ id: `boat-${i}-${j}`, ...found, x: Math.round(found.x * 10) / 10, z: Math.round(found.z * 10) / 10 });
      break;
    }
  }
  return out;
}
/** Dry, gentle ground a sailor can step onto from (x, z), or null. */
export function shoreNear(D, x, z, { ground, water }) {
  const R = D.travel.move.shoreReach;
  let best = null;
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8;
    for (let d = 1.5; d <= R; d += 1) {
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, g = ground(px, pz), w = water(px, pz);
      if (w !== null && w !== undefined && w > g - 0.05) continue;
      if (Math.abs(ground(px + 1, pz) - g) > 0.9 || Math.abs(ground(px, pz + 1) - g) > 0.9) continue;
      if (!best || d < best.d) best = { x: px, z: pz, d };
      break;
    }
  }
  return best ? [best.x, best.z] : null;
}
/** Water a boat may move onto. */
export const sailable = (D, ground, water, x, z) => deepAt(ground, water, x, z, Math.min(0.9, D.travel.move.boatDepth * 0.6));
