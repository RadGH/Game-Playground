// Squads (R4, owner 2026-12-16: "Dynasty Wars had fights with 12 enemies and they had specific attack patterns and
// behaviors … less generic ai movement … More video game feeling, predictable"). Pure and seeded, like the rest of
// js/sim: the online server runs it too.
//
// A fight section lists its squads (chapters.json / acts.json `squads`):
//   { officer: { kind, name, title }, troops: { footpad: 6, thug: 2 }, from: 'r' | 'l', form: 'wedge' | 'line' | 'column' | 'box' }
// A squad comes on from the screen edge in its shape (the Crowd Kit's createFormation: a wedge behind its officer, a
// shield line in front of him, a column of crossbows), marching — it can be hit, and a hit (or getting close to a hero,
// or six seconds) puts the whole squad into the fight. Ground-risers in a squad climb out of the street as before.
// The officer is a named, tougher copy of his kind (its own bar on the HUD); while he stands his squad hits 15 % harder
// (T.squadBonus); when he falls the squad breaks: its fodder run off the screen edge, its soldiers fight on without
// the bonus. Every body is kept apart by the Crowd Kit (steerMoves, heroes fixed) — crowdSeparate below.
//
// Co-op adds squads, not bigger ones (squadsFor): each hero after the first brings one more squad to every fight, a copy
// of one of the section's own from the other edge, led by a sergeant (chapter `sergeants`, names baked from the Name Forge).
import { createFormation, followVelocity, steerMoves } from '../../../../shared/crowd.js';
import { spawnFoe, riseFoe, viewHalf, edgeK, heroCount, alive, DEPTH } from './brawl.js';
import { cond } from './choices.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => (v < 0 ? -1 : 1);
const SHAPES = { wedge: ['wedge', 'behind', 1.5], line: ['line', 'front', 1.15], column: ['column', 'behind', 1.3], box: ['box', 'behind', 1.3] };

// R8: officer and sergeant names in one chapter never clash (R7 met "Brother Fenwick" and a co-op "Sergeant Fenwick" in
// one fight): the words that tell a person apart, titles dropped — tests/sim/squads.test.mjs checks every chapter.
const TITLE_WORDS = new Set(['brother', 'sister', 'sir', 'dame', 'old', 'captain', 'sergeant', 'mother', 'father', 'high', 'marshal', 'huntmaster',
  'the', 'of', 'lady', 'lord', 'master', 'granny', 'foreman', 'toller', 'glass', 'root', 'big', 'little', 'young']);
/** The words of a name that tell its bearer apart ("Brother Fenwick" → ['fenwick']). */
export const nameWords = n => String(n || '').toLowerCase().replace(/[^a-z' -]/g, '').split(/[\s-]+/).filter(w => w && !TITLE_WORDS.has(w));

/** How many bodies a squad brings (officer included). */
export const squadSize = s => (s.officer ? 1 : 0) + Object.values(s.troops || {}).reduce((a, n) => a + n, 0);

/** A section's squads for this many heroes (co-op: one more squad per extra hero, from the other edge, a sergeant leading). */
export function squadsFor(G, sec) {
  // R7: a squad with `if` comes only when the world's choices say so (Vessa spared: one fewer Lantern squad at Greyspire)
  const base = (sec.squads || (sec.waves || []).map(waveSquad)).filter(s => cond(G.flags, s.if));
  const n = heroCount(G);
  if (n <= 1 || !base.length) return base;
  const extra = [], names = G.ch.sergeants || [];
  for (let k = 0; k < n - 1; k++) {
    const src = base[k % base.length];
    const name = names.length ? names[(G.secI * 3 + k) % names.length] : null;
    extra.push({ ...src, from: src.from === 'l' ? 'r' : 'l', coop: true,
      officer: src.officer && name ? { kind: src.officer.kind, name, title: 'Sergeant' } : null });
  }
  // the extras arrive in between the section's own squads, so co-op fights are fuller, not longer
  const out = [];
  base.forEach((s, i) => { out.push(s); if (extra[i]) out.push(extra[i]); });
  for (let i = base.length; i < extra.length; i++) out.push(extra[i]);
  return out;
}
/** An old-style wave (a list of 'kind@side') as a squad with no officer (hand-made test streets still use waves). */
function waveSquad(w) {
  const troops = {}; let left = 0;
  for (const s of w) { const [k, side] = s.split('@'); troops[k] = (troops[k] || 0) + 1; if (side === 'l') left++; }
  return { troops, from: left > w.length / 2 ? 'l' : 'r', form: 'wedge' };
}

/** The officer: a named, tougher copy of his kind (T.officerHealth × health, T.officerPower × power, harder to floor). */
export function makeOfficer(G, f, o) {
  const T = G.T, d = f.def;
  f.officer = o.title || 'Officer';
  f.name = o.name || d.name;
  f.max = Math.round(f.max * (T.officerHealth || 3)); f.hp = f.max;
  f.power *= T.officerPower || 1.15;
  f.height = (d.height || 1.7) * 1.1;
  const cache = G._officerDefs || (G._officerDefs = new Map());
  if (!cache.has(f.kind)) {
    cache.set(f.kind, { ...d, poise: Math.max(d.poise || 0, 12), xp: d.xp * 3, gold: (d.gold || [0, 0]).map(g => g * 3), height: f.height,
      down: { ...(d.down || {}), resist: Math.max(1, d.down?.resist || 0), refill: d.down?.refill || 5, getUp: d.down?.getUp ?? 0.7 }, officerOf: f.kind });
  }
  f.def = cache.get(f.kind);
  return f;
}

/** A squad comes on: officer + troops in its shape just past the screen edge, marching in. */
export function spawnSquad(G, sec, spec) {
  const T = G.T, side = spec.from === 'l' ? -1 : 1, id = (G.nextSquad = (G.nextSquad || 0) + 1);
  const [shape, mode, spacing] = SHAPES[spec.form] || SHAPES.wedge;
  const S = { id, side, members: [], officerId: null, marching: true, t: 0, broke: false, form: createFormation({ shape, mode, spacing, gap: 1.6, turn: 8, heading: -side * Math.PI / 2 }),
    lead: { x: sec.at + side * (viewHalf(G) * edgeK(G, 0) + 1.2), z: 0, vx: -side * 2.4, vz: 0 } };
  (G.squads || (G.squads = [])).push(S);
  const marchers = [];
  const place = (kind, k) => {
    const f = spawnFoe(G, kind, S.lead.x + side * (0.6 + k * 0.9), clamp(((k % 5) - 2) * 0.9, -DEPTH + 0.3, DEPTH - 0.3));
    f.squad = id; f.state = 'march'; f.dir = -side; f.anim = 'walk'; f.r = 0.32;
    S.members.push(f.id); return f;
  };
  if (spec.officer && (G.data.enemies.foes[spec.officer.kind] || G.data.enemies.bosses[spec.officer.kind])) {
    const o = place(spec.officer.kind, 0); makeOfficer(G, o, spec.officer); o.x = S.lead.x; o.z = 0; S.officerId = o.id;
    G.events.push({ type: 'officer', id: o.id, kind: o.kind, name: o.name, title: o.officer, squad: id, from: spec.from || 'r' });
  }
  let k = 0;
  for (const [kind, count] of Object.entries(spec.troops || {})) {
    const def = G.data.enemies.foes[kind]; if (!def) continue;
    for (let i = 0; i < count; i++) {
      // ground-risers climb out of the street near the heroes (warned), as before
      if (def.rise) { const f = riseFoe(G, kind, G.camX + (G.rand() - 0.5) * (T.viewWidth - 4), clamp((G.rand() - 0.5) * 4.4, -2.3, 2.3)); f.squad = id; S.members.push(f.id); continue; }
      marchers.push(place(kind, ++k));
    }
  }
  S.marchers = marchers.map(f => f.id);
  if (S.officerId != null) setBonus(G, S, true);
  // the shape at once (no shuffle as they come on): one formation step from where the lead stands
  stepFormation(G, S, 0.016, true);
  crowdSeparate(G, 1 / 60);   // (two slots squeezed onto the same spot by the street's edge come apart at once)
  G.events.push({ type: 'squad', squad: id, officer: S.officerId, count: S.members.length, from: spec.from || 'r', form: spec.form || 'wedge', coop: !!spec.coop });
  return S;
}

/** The squads still marching in: the lead walks toward the heroes, everyone else holds its formation slot. */
export function stepSquads(G, dt) {
  if (!G.squads?.length) return;
  for (const S of G.squads) {
    if (!S.marching) continue;
    S.t += dt;
    const marchers = S.marchers.map(id => G.foes.find(f => f.id === id)).filter(f => f && f.state === 'march');
    const officer = S.officerId != null ? G.foes.find(f => f.id === S.officerId) : null;
    const heroes = G.heroes.filter(alive);
    const nearest = heroes.length ? Math.min(...heroes.map(h => Math.abs(h.x - S.lead.x))) : 99;
    // into the fight: close to a hero, hit (someone left the march), or six seconds on
    const broken = S.members.some(id => { const f = G.foes.find(x => x.id === id); return f && f.state !== 'march' && f.state !== 'rise' && f.state !== 'idle'; });
    if (nearest < (G.T.engageDist || 5) || S.t > 6 || broken || !marchers.length) { engage(G, S); continue; }
    stepFormation(G, S, dt, false);
    if (officer && officer.state === 'march') { officer.vx = S.lead.vx; officer.vz = (S.lead.z - officer.z) * 2; officer.dir = -S.side; officer.anim = 'walk'; }
  }
}
function stepFormation(G, S, dt, snap) {
  const speed = 2.4;
  S.lead.vx = -S.side * speed; S.lead.x += S.lead.vx * dt;
  const officer = S.officerId != null ? G.foes.find(f => f.id === S.officerId && f.state === 'march') : null;
  const leader = officer ? { x: officer.x, z: officer.z, vx: S.lead.vx, vz: 0 } : S.lead;
  const ms = S.marchers.map(id => G.foes.find(f => f.id === id)).filter(f => f && f.state === 'march' && f.id !== S.officerId);
  if (!ms.length) return;
  S.form.update(leader, dt, ms, null);
  for (const m of ms) {
    m.slotZ = clamp(m.slotZ, -DEPTH + 0.35, DEPTH - 0.35);
    if (snap) { m.x = m.slotX; m.z = m.slotZ; }
    const v = followVelocity(m, speed * 1.35);
    m.vx = v.x; m.vz = v.z; m.dir = -S.side; m.anim = 'walk';
  }
}
function engage(G, S) {
  S.marching = false;
  for (const id of S.members) { const f = G.foes.find(x => x.id === id); if (f && f.state === 'march') { f.state = 'idle'; f.st = 0; f.vx = 0; f.vz = 0; } }
  G.events.push({ type: 'engage', squad: S.id });
}

/** While a squad's officer stands, the rest of it hits harder (e.squadK: read by brawl.js powerOf). */
function setBonus(G, S, on) {
  for (const id of S.members) { const f = G.foes.find(x => x.id === id); if (f && !f.officer) f.squadK = on ? 1 + (G.T.squadBonus || 0) : 1; }
}

/** The officer fell: the squad breaks — its fodder run off the edge, the soldiers fight on without the bonus. */
export function officerDown(G, o) {
  const S = G.squads?.find(s => s.id === o.squad); if (!S || S.broke) return;
  S.broke = true; setBonus(G, S, false);
  let fled = 0;
  for (const id of S.members) {
    const f = G.foes.find(x => x.id === id);
    if (!f || f === o || !alive(f) || f.def?.rank !== 'fodder' || f.state === 'flee') continue;
    f.state = 'flee'; f.st = 0; f.mv = null; f.ai && (f.ai.turn = false, f.ai.inString = false); fled++;
  }
  G.events.push({ type: 'squadBreak', squad: S.id, officer: o.id, name: o.name, title: o.officer, fled, x: o.x, z: o.z });
}

/** A fleeing body runs for the nearest screen edge and is gone once past it. */
export function stepFlee(G, f, dt) {
  const dir = f.fleeDir || (f.fleeDir = sgn(f.x - G.camX));
  f.dir = dir; f.vx = dir * f.def.speed * 1.5; f.vz = 0; f.anim = 'walk';
  f.x += f.vx * dt;
  if (Math.abs(f.x - G.camX) > viewHalf(G) * edgeK(G, f.z) + 1.2) { f.state = 'gone'; G.events.push({ type: 'fled', id: f.id }); }
}

// ---------------------------------------------------------------------------------------------- no two in one spot
// The Crowd Kit keeps everyone apart (owner 2026-11-30: "boars move through each other … a system we can reuse"):
// steerMoves bends each walker round its neighbours, then resolveOverlaps pushes any overlap out; heroes are fixed (never
// pushed), a rolling hero passes through. Depth (z) counts 1.6× (the street is seen from the side: two bodies 0.35 m
// apart in depth already stand in each other's picture).
const ZK = 1.6, R = 0.28;
export function crowdSeparate(G, dt) {
  const list = G._crowd || (G._crowd = []); list.length = 0;
  const add = (e, fixed) => {
    const p = e._cp || (e._cp = { x: 0, z: 0, px: 0, pz: 0, r: R, fixed: false, e: null });
    p.e = e; p.fixed = fixed; p.r = R; p.x = e.x; p.z = e.z * ZK; p.px = e.sx ?? e.x; p.pz = (e.sz ?? e.z) * ZK;
    list.push(p);
  };
  for (const h of G.heroes) if (alive(h) && h.state !== 'held' && h.state !== 'roll') add(h, true);
  for (const f of G.foes) if (alive(f) && f.state !== 'held' && f.state !== 'enter' && f.state !== 'rise' && f.state !== 'flee' && !f.def?.backEdge) add(f, false);
  if (list.length < 2) return;
  steerMoves(list, dt, { iterations: 4, gap: 0.02, bounds: G._crowdBounds || (G._crowdBounds = { minX: -1e9, maxX: 1e9, minZ: -DEPTH * ZK, maxZ: DEPTH * ZK }) });
  for (const p of list) { if (p.fixed) continue; p.e.x = p.x; p.e.z = clamp(p.z / ZK, -DEPTH, DEPTH); }
}
