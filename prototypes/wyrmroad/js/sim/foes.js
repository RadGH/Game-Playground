// Enemy brains (R4, owner 2026-12-16: "they had specific attack patterns and behaviors, we need more of that and less
// of generic ai movement. More video game feeling, predictable"). Pure.
//
// PATTERNS. Every foe kind runs a fixed loop of steps (enemies.json `pattern`; bosses `patterns`, one loop per phase):
//   'punch'          a move (melee: walk into reach first; ranged: stand at range, lined up). 'mend|flare' = the first
//                    that fits (a mend only when someone of its side is hurt)
//   'wait s' / 'reload s'   hold your place in the ring round the hero (ranged: at range), in a ready pose — no strafing
//   'back m'         step back m metres, facing the hero      'walk m'  walk m metres toward the hero
//   'guard s'        shield up, edging in                     'circle s'  circle the hero (the wolves' tell)
//   'dart'           run in fast to striking reach
// The steps between two rests (wait / reload / back) are one STRING: a thug's punch, punch, kick; a knifer's dart, stab,
// stab. A melee string starts only when the hero's TURN comes to that foe (T.turnHolders foes per hero at once, first
// come first served — the rest hold their ring places); inside it, ONE melee wind-up may start on a hero every T.beat
// seconds, whoever swings. A ranged string (only shots) starts on the VOLLEY beat (every T.volleyBeats beats): every
// ranged foe that is ready aims together — the volley is seen coming. A string broken by a hit ends: the foe goes to
// its rest step. Bosses don't queue (but their wind-ups take the beat too); the story ally keeps the old free brain.
import { foesOf, startMove, hittable, viewHalf, DEPTH, alive, summonFoes } from './brawl.js';
import { skyPass } from './big.js';
// the Crowd Kit (playground shared/, shipped with the server release): the ally's catch-up follow (owner 2026-11-30),
// the ring's slot count (formationOffsets 'circle')
import { followVelocity, formationOffsets } from '../../../../shared/crowd.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => (v < 0 ? -1 : 1);
export const RANGED = m => !!(m.shot || m.fan || m.aoe || m.rain || m.beam || m.pull || m.summon || m.healFoes || m.cols || m.gust || m.expose);
/** Support moves fire on their own (no volley): a mend, a call for help, a self-burst. */
const SUPPORT = m => !!(m.healFoes || m.summon || m.selfDestruct || (m.aoe && m.aoe.at === 'self' && !m.shot));
const REST = new Set(['wait', 'reload', 'back']);

// ---------------------------------------------------------------------------------------------- the pattern
const parsed = new WeakMap();
/** A pattern as steps: { kind: 'move' | 'wait' | 'reload' | 'back' | 'guard' | 'circle' | 'dart' | 'walk', ids, n }. */
export function patternOf(def, phase = 0) {
  let P = parsed.get(def);
  if (!P) {
    const lists = def.patterns || [def.pattern || def.moves.map(m => m.id)];
    P = lists.map(list => list.map(s => {
      const [w, n] = String(s).trim().split(/\s+/);
      if (['wait', 'reload', 'back', 'guard', 'circle', 'dart', 'walk'].includes(w)) return { kind: w, n: n != null ? +n : (w === 'dart' ? 0 : 1) };
      return { kind: 'move', ids: w.split('|') };
    }));
    parsed.set(def, P);
  }
  return P[Math.min(phase, P.length - 1)];
}
const moveById = (D, id) => D.moves.find(m => m.id === id);

/** Release the hero's turn and end the string (a hit, a death, a lost target): the next step is the string's rest. */
export function breakString(f, toRest = true) {
  const ai = f.ai; if (!ai) return;
  ai.turn = false; ai.askT = null;
  if (ai.inString && toRest && f.def && f.team === 1) {
    const pat = patternOf(f.def, ai.phase);
    for (let k = 0; k < pat.length; k++) { const i = (ai.pi + k) % pat.length; if (REST.has(pat[i].kind)) { ai.pi = i; break; } }
    ai.stepT = 0;
  }
  ai.inString = false;
}

// ---------------------------------------------------------------------------------------------- the beat and the turns
/** May a melee wind-up start on hero t now? (one per hero per T.beat) */
export const beatOpen = (G, t) => G.t >= ((G.beatAt || {})[t.id] || 0);
export function takeBeat(G, t) { (G.beatAt || (G.beatAt = {}))[t.id] = G.t + (G.T.beat || 0.9); }
/** First come, first served: a foe asks; it gets the turn when fewer than T.turnHolders hold one on that hero and nobody
 *  asked before it. Waiting foes hold their ring place meanwhile. */
function askTurn(G, f, t) {
  const ai = f.ai; if (ai.turn) return true;
  if (ai.askT == null) ai.askT = G.t;
  let holders = 0;
  for (const o of G.foes) {
    if (o === f || o.team !== 1 || !o.ai || o.boss || o.ai.target !== t.id || !alive(o)) continue;
    if (o.ai.turn) { holders++; continue; }
    if (o.ai.askT != null && o.state === 'idle' && (o.ai.askT < ai.askT || (o.ai.askT === ai.askT && o.id < f.id))) return false;
  }
  if (holders >= (G.T.turnHolders || 2)) return false;
  ai.turn = true; ai.askT = null;
  return true;
}

// ---------------------------------------------------------------------------------------------- the ring
/**
 * Every hero's ring: the foes waiting on it (no turn, not ranged) share out spots round it — formationOffsets('circle',
 * n, 2.6) of the Crowd Kit gives the radius, the street's depth squeezes it to an oval; each keeps its order round the
 * hero (sorted by angle, so nobody crosses anybody). Worked out once a step.
 */
function ringSpot(G, f, t) {
  if (G._ringT !== G.t) { G._ringT = G.t; G._ring = new Map(); for (const h of G.heroes) if (alive(h)) makeRing(G, h); }
  return G._ring.get(f.id) || null;
}
function makeRing(G, t) {
  const mem = G.foes.filter(o => o.team === 1 && !o.boss && o.ai && o.ai.target === t.id && !o.ai.turn && alive(o) && (o.state === 'idle' || o.state === 'hurt') && !o.def.backEdge && !rangedKind(o.def));
  const n = mem.length; if (!n) return;
  const o0 = formationOffsets('circle', n, 2.6)[0], R = Math.hypot(o0.s, o0.f) + 0.3, Rz = Math.min(2.1, R * 0.62);
  const ang = o => Math.atan2((o.z - t.z) / 0.62, o.x - t.x);
  mem.sort((a, b) => ang(a) - ang(b) || a.id - b.id);
  let sx = 0, sy = 0;
  mem.forEach((o, i) => { const d = ang(o) - (i / n) * Math.PI * 2; sx += Math.cos(d); sy += Math.sin(d); });
  const base = n > 1 ? Math.atan2(sy, sx) : ang(mem[0]);
  mem.forEach((o, i) => {
    const a = base + (i / n) * Math.PI * 2;
    G._ring.set(o.id, { x: clamp(t.x + Math.cos(a) * R, G.camX - viewHalf(G) + 0.8, G.camX + viewHalf(G) - 0.8), z: clamp(t.z + Math.sin(a) * Rz, -DEPTH + 0.3, DEPTH - 0.3) });
  });
}
/** A ranged kind: its pattern's moves are all shots / areas (it keeps its distance instead of taking a ring place). */
const rangedCache = new WeakMap();
function rangedKind(D) {
  if (!rangedCache.has(D)) { const ms = patternOf(D, 0).filter(s => s.kind === 'move').flatMap(s => s.ids.map(id => moveById(D, id)).filter(Boolean)); rangedCache.set(D, ms.length > 0 && ms.every(RANGED)); }
  return rangedCache.get(D);
}

// ---------------------------------------------------------------------------------------------- the brain
export function thinkFoe(G, f, dt) {
  const ai = f.ai, D = f.def;
  for (const k in ai.cd) if (ai.cd[k] > 0) ai.cd[k] -= dt;
  if (f.team === 0) return thinkFree(G, f, dt);
  // held still (tests and story beats set ai.wait): stands in its ready pose, does nothing
  if (ai.wait > 0) { ai.wait -= dt; f.vx = 0; f.vz = 0; f.anim = 'idle'; return; }
  const t = pickTarget(G, f);
  if (!t) { f.vx = 0; f.vz = 0; f.anim = 'idle'; return; }
  bossPhaseCheck(G, f);
  const pat = patternOf(D, ai.phase);
  if (ai.pi == null || ai.pi >= pat.length) { ai.pi = 0; ai.stepT = 0; }
  ai.stepT = (ai.stepT || 0) + dt;
  const st = pat[ai.pi];
  const next = () => { ai.pi = (ai.pi + 1) % pat.length; ai.stepT = 0; ai.walked = 0; ai.circA = null; f.guardUp = false; };
  const speed = D.speed * (f.slowT > 0 ? 1 - f.slowK : 1) * (f.freezeT > 0 ? 0 : 1);
  const dx = t.x - f.x, dz = t.z - f.z, adx = Math.abs(dx), adz = Math.abs(dz);
  f.anim = 'idle';

  // ---- rests: hold the ring place (ranged: their spot at range), or step back
  if (REST.has(st.kind)) {
    if (ai.inString) breakString(f, false);
    if (st.kind === 'back') {
      ai.walked = (ai.walked || 0) + speed * 1.5 * dt;
      const room = Math.abs(f.x - (G.camX - sgn(dx) * (viewHalf(G) - 0.8)));
      if (ai.walked >= st.n || ai.stepT > st.n / (speed * 1.5) + 0.4 || room < 0.3) { f.vx = 0; f.vz = 0; next(); }
      else { f.vx = -sgn(dx) * speed * 1.5; f.vz = 0; f.dir = sgn(dx); f.anim = 'walk'; }
      return;
    }
    holdPlace(G, f, t, speed);
    if (ai.stepT >= st.n) next();
    return;
  }

  // ---- a new string: queue for the hero's turn (melee) or the volley (shots only); bosses and support go at once
  if (!ai.inString) {
    const kind = stringKind(G, f, pat, ai.pi);
    if (kind === 'free') ai.inString = true;
    else if (kind === 'volley') {
      const m = fitMove(G, f, st, t);
      const ready = m && inRange(G, f, m, t);
      if (ready && G.volleyNow && f.state === 'idle') { ai.inString = true; (G.volleyIds || (G.volleyIds = [])).push(f.id); }
      else { rangedSpot(G, f, t, m, speed); if (ai.stepT > (G.T.beat || 0.9) * (G.T.volleyBeats || 3) * 2.2) next(); return; }   // (never stuck: a volley missed twice moves on)
    } else {
      if (!askTurn(G, f, t)) { holdPlace(G, f, t, speed); ai.stepT = 0; return; }
      ai.inString = true;
    }
  }

  // ---- inside a string
  const free = f.boss;
  const giveUp = f.boss ? 4 : 3.2;   // can't do this step in that long (the hero ran off): the string ends
  if (st.kind === 'guard') {
    f.guardUp = true; f.anim = 'block'; f.dir = sgn(dx);
    const reach = nextReach(D, pat, ai.pi);
    f.vx = adx > reach + 0.2 ? sgn(dx) * Math.min(speed, 0.9) : 0; f.vz = adz > 0.15 ? sgn(dz) * Math.min(speed, 0.9) * 0.7 : 0;
    if (ai.stepT >= st.n) next();
    return;
  }
  if (st.kind === 'circle') {
    // round the hero at a pounce's distance: a quarter turn a second, then the next step (the pounce) — the tell
    if (ai.circA == null) ai.circA = Math.atan2((f.z - t.z) / 0.7, f.x - t.x);
    ai.circA += (f.id % 2 ? 1 : -1) * 1.4 * dt;
    const R = 4.2, wx = clamp(t.x + Math.cos(ai.circA) * R, G.camX - viewHalf(G) + 0.8, G.camX + viewHalf(G) - 0.8), wz = clamp(t.z + Math.sin(ai.circA) * 1.9, -DEPTH + 0.3, DEPTH - 0.3);
    walkToward(f, wx, wz, speed * 0.9); f.dir = sgn(dx);
    if (ai.stepT >= st.n) next();
    return;
  }
  if (st.kind === 'walk') {
    ai.walked = (ai.walked || 0) + speed * dt;
    walkToward(f, t.x - sgn(dx) * 1.2, t.z, speed);
    f.dir = sgn(dx);
    if (ai.walked >= st.n || ai.stepT > 2) next();
    return;
  }
  if (st.kind === 'dart') {
    const reach = nextReach(D, pat, ai.pi);
    walkToward(f, t.x - sgn(dx) * reach * 0.8, t.z, speed * 1.7); f.dir = sgn(dx);
    if ((adx <= reach + 0.1 && adz < 0.4) || ai.stepT > 1.6) next();
    return;
  }

  // a move
  const m = fitMove(G, f, st, t);
  if (!m) { next(); return; }
  if (m.summon && (ai.cd[m.id] || 0) > 0) { next(); return; }   // a call for help keeps its cooldown
  const canHit = t.state !== 'out' && hittable(t);
  if (!canHit) ai.stepT = Math.max(0, ai.stepT - dt);   // (waiting for the hero to get up is not giving up)
  if (RANGED(m)) {
    if (canHit && f.state === 'idle' && inRange(G, f, m, t)) { strike(G, f, m, t, false); next(); return; }
    rangedSpot(G, f, t, m, speed);
  } else {
    const ready = canHit && inReach(f, m, t) && (free || beatOpen(G, t));
    if (ready) { strike(G, f, m, t, true); next(); return; }
    approach(G, f, m, t, speed);
  }
  if (ai.stepT > giveUp) { breakString(f); }
}

/** What gates the string starting at step i: 'free' (bosses, support moves), 'volley' (only shots) or 'turn' (melee). */
function stringKind(G, f, pat, i) {
  if (f.boss) return 'free';
  const ms = [];
  for (let k = 0; k < pat.length; k++) {
    const s = pat[(i + k) % pat.length]; if (REST.has(s.kind)) break;
    if (s.kind !== 'move') return 'turn';
    const m = fitMove(G, f, s, null); if (m) ms.push(m);
  }
  if (ms.length && ms.every(SUPPORT)) return 'free';
  return ms.length && ms.every(RANGED) ? 'volley' : 'turn';
}
/** The move a step names (the first of 'a|b' that fits now: a mend needs someone hurt nearby). */
function fitMove(G, f, st, t) {
  const D = f.def;
  for (const id of st.ids) {
    const m = moveById(D, id); if (!m) continue;
    if (m.healFoes && !G.foes.some(o => o.team === f.team && o !== f && alive(o) && o.hp < o.max * 0.7 && Math.hypot(o.x - f.x, o.z - f.z) < m.healFoes.r)) continue;
    if (m.healFoes && (f.ai.cd[m.id] || 0) > 0) continue;
    return m;
  }
  return null;
}
const nextReach = (D, pat, i) => { for (let k = 1; k <= pat.length; k++) { const s = pat[(i + k) % pat.length]; if (s.kind === 'move') { const m = moveById(D, s.ids[0]); if (m && !RANGED(m)) return m.range ? m.range[0] + 0.5 : (m.reach || 1.2); } } return 1.2; };

function inRange(G, f, m, t) {
  const adx = Math.abs(t.x - f.x), adz = Math.abs(t.z - f.z), [lo, hi] = m.range || [0, 99];
  if (m.healFoes || m.summon || (m.aoe && m.aoe.at === 'self' && !m.selfDestruct)) return true;
  if (adx < lo || adx > hi) return false;
  if (m.selfDestruct) return adz < 0.8;
  if (m.shot && !m.shot.seek) return adz < 0.45;
  if (m.beam) return adz < 0.5 && adx < m.beam.len;
  return true;
}
function inReach(f, m, t) {
  const adx = Math.abs(t.x - f.x), adz = Math.abs(t.z - f.z);
  if (m.range) return adx >= m.range[0] && adx <= m.range[1] && adz < 0.5;
  return adx <= (m.reach || 1.2) + 0.15 && adz < 0.45;
}
function strike(G, f, m, t, melee) {
  f.dir = sgn(t.x - f.x);
  f.ai.cd[m.id] = m.cd || 1.5;
  startMove(G, f, m, 'foe', { name: m.id });
  if (melee) takeBeat(G, t);
}

// ---------------------------------------------------------------------------------------------- where to stand
function walkToward(f, x, z, speed) {
  const mx = x - f.x, mz = z - f.z;
  f.vx = Math.abs(mx) > 0.15 ? sgn(mx) * speed : 0;
  f.vz = Math.abs(mz) > 0.12 ? sgn(mz) * speed * 0.7 : 0;
  f.anim = Math.abs(f.vx) + Math.abs(f.vz) > 0.01 ? 'walk' : 'idle';
}
/** Waiting: a melee foe walks to its ring spot and stands there; a ranged one keeps its distance on its own side. */
function holdPlace(G, f, t, speed) {
  if (rangedKind(f.def)) { rangedSpot(G, f, t, null, speed); return; }
  const spot = ringSpot(G, f, t);
  if (spot) walkToward(f, spot.x, spot.z, speed * 0.75);
  else { f.vx = 0; f.vz = 0; }
  f.dir = sgn(t.x - f.x);
}
/** A melee move's spot: in reach on this side of the hero, on its lane (or the leap's distance for a lunge / pounce). */
function approach(G, f, m, t, speed) {
  const dx = t.x - f.x, side = sgn(dx);
  let want;
  if (m.range) { const [lo, hi] = m.range, adx = Math.abs(dx); want = adx < lo ? t.x - side * (lo + 0.6) : adx > hi ? t.x - side * (hi - 0.6) : f.x; }
  else want = t.x - side * (m.reach || 1.2) * 0.85;
  walkToward(f, want, t.z, speed);
  f.dir = side;
}
/** A ranged foe's spot: its range's distance from the hero on its own side (round the hero when the edge pins it), lined up. */
function rangedSpot(G, f, t, m, speed) {
  const D = f.def, side = f.x < t.x ? -1 : 1;
  const r = m?.range || (D.moves.find(x => x.range && RANGED(x))?.range) || [3, 8];
  const keep = D.keepAway || clamp((r[0] + r[1]) / 2, r[0] + 0.8, 6.5);
  let wantX = clamp(t.x + side * keep, G.camX - viewHalf(G) + 1, G.camX + viewHalf(G) - 1);
  if (Math.abs(wantX - t.x) < Math.max(2.5, r[0])) wantX = t.x - side * keep;
  walkToward(f, wantX, t.z, speed * 0.8);
  f.dir = sgn(t.x - f.x);
}
/** The hero this foe fights: kept until it can't be fought; every 3 s it may switch to one clearly nearer. */
function pickTarget(G, f) {
  const ai = f.ai, list = G.heroes.filter(h => alive(h) && h.state !== 'gone');
  let t = list.find(h => h.id === ai.target);
  ai.think -= 1 / 60;
  if (!t || ai.think <= 0) {
    ai.think = 3;
    const best = list.reduce((b, o) => (!b || score(f, o) < score(f, b) ? o : b), null);
    if (best && (!t || score(f, best) < score(f, t) - 2)) { if (t && best !== t) breakString(f); t = best; }
  }
  if (t && ai.target !== t.id) { breakString(f, false); ai.target = t.id; }
  return t || null;
}

// ---------------------------------------------------------------------------------------------- the story ally
/** The story ally (team 0): the old free brain — the nearest foe, the moves that fit, weighted, no queue. */
function thinkFree(G, f, dt) {
  const ai = f.ai, D = f.def;
  ai.think -= dt; if (ai.wait > 0) ai.wait -= dt;
  const targets = foesOf(G, f).filter(o => o.state !== 'gone');
  if (!targets.length) { allyFollow(G, f); return; }
  let t = targets.find(o => o.id === ai.target);
  if (!t || ai.think <= 0) { ai.think = 0.4 + G.rand() * 0.4; t = targets.reduce((b, o) => (score(f, o) < score(f, b) ? o : b), targets[0]); ai.target = t.id; }
  const dx = t.x - f.x, adx = Math.abs(dx), adz = Math.abs(t.z - f.z);
  const moves = D.moves.filter(m => (m.phase || 0) <= ai.phase && (ai.cd[m.id] || 0) <= 0 && !m.summon);
  if (t.state !== 'out' && hittable(t) && ai.wait <= 0) {
    const ok = moves.filter(m => (RANGED(m) ? inRange(G, f, m, t) : m.range ? adx >= m.range[0] && adx <= m.range[1] && adz < 0.5 : adx <= (m.reach || 1.2) + 0.15 && adz < 0.45));
    if (ok.length) { const m = weighted(G, ok); f.dir = sgn(dx); ai.cd[m.id] = m.cd || 1.5; startMove(G, f, m, 'foe', { name: m.id }); return; }
  }
  const slot = (D.moves.find(m => !RANGED(m) && !m.range)?.reach || 1.2) * 0.85;
  walkToward(f, t.x - sgn(dx) * slot, t.z, D.speed);
  f.dir = Math.abs(f.vx) < 0.01 ? sgn(dx) : sgn(f.vx);
}

/**
 * The story ally with nobody to fight: keeps up with the hero PROACTIVELY (owner 2026-11-30: "companions try to stay
 * in front in a formation") — a spot a little ahead of where the hero is going (its facing + its pace), on the other
 * depth lane so it never stands in the hero's path; it runs to catch up when left behind, faces the way the hero goes.
 */
function allyFollow(G, f) {
  const h = G.heroes.find(alive) || G.heroes[0];
  if (!h) { f.vx = 0; f.vz = 0; f.anim = 'idle'; return; }
  const dir = h.dir || 1, lead = 0.45;
  f.slotX = h.x + dir * 1.5 + (h.vx || 0) * lead;
  f.slotZ = clamp(h.z + (h.z > 0.2 ? -1.3 : 1.3), -DEPTH + 0.3, DEPTH - 0.3);
  f.slotVX = h.vx || 0; f.slotVZ = 0;
  const far = Math.hypot(f.slotX - f.x, f.slotZ - f.z);
  f.slotBoost = 1 + clamp((far - 1.5) / 4, 0, 1) * 0.7;
  const v = followVelocity(f, Math.max(f.def.speed, Math.hypot(h.vx || 0, h.vz || 0) + 0.3));   // it keeps the hero's pace, then the catch-up on top
  f.vx = Math.abs(v.x) > 0.05 ? v.x : 0; f.vz = Math.abs(v.z) > 0.05 ? v.z * 0.8 : 0;
  f.dir = Math.abs(f.vx) > 0.3 ? sgn(f.vx) : dir;
  f.anim = Math.abs(f.vx) + Math.abs(f.vz) > 0.05 ? 'walk' : 'idle';
}

/**
 * Boss phases: def.phases = health shares where a new phase starts ([0.66, 0.33] = three phases). Emits
 * { type: 'bossPhase', id, phase } (1, 2…) and the line lines.phase (phase 1) / lines.phase2 (phase 2) once. A pair
 * (def.partner / def.pairOf) shares one health pool for this, and one set of lines (the lead's). A new phase starts
 * its own loop from the top (R4).
 */
export function bossPhaseCheck(G, f) {
  const D = f.def, ai = f.ai;
  if (!f.boss || !D.phases || f.team !== 1) return;
  const pairId = D.partner || D.pairOf;
  const pair = pairId ? G.foes.filter(o => o.boss && o.team === 1 && (o === f || o.kind === pairId)) : [f];
  const frac = pair.reduce((a, o) => a + Math.max(0, o.hp), 0) / pair.reduce((a, o) => a + o.max, 0);
  const p = D.phases.filter(th => frac <= th).length;
  if (p <= ai.phase) return;
  ai.phase = p; ai.pi = 0; ai.stepT = 0; ai.inString = false;
  G.events.push({ type: 'bossPhase', id: f.id, phase: p });
  const lines = D.lines || G.data.enemies.bosses[D.pairOf]?.lines || {};
  const line = lines[p === 1 ? 'phase' : `phase${p}`];
  if (line && !G.said.has(line)) { G.said.add(line); G.events.push({ type: 'line', line }); }
  if (D.skyOnPhase?.includes(p) && G.ch.sky && G.T.skyAlly) { const t = G.heroes.find(alive); skyPass(G, t ? t.z : 0); }
  if (D.summonOnPhase?.[p - 1]) summonFoes(G, D.summonOnPhase[p - 1]);
}

function score(f, o) { return Math.abs(o.x - f.x) + Math.abs(o.z - f.z) * 0.6 + (o.state === 'out' ? 100 : 0) + (o.id === f.ai.target ? -1.5 : 0); }
export function weighted(G, list) { const tot = list.reduce((a, m) => a + (m.w || 1), 0); let x = G.rand() * tot; for (const m of list) { x -= (m.w || 1); if (x <= 0) return m; } return list[0]; }
