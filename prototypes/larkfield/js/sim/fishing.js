// Larkfield — fishing (PLAN §2.10). PURE: every rule is a function of its inputs and a seeded random; the world runs one
// session per player at the sim rate with the ONE action button (hold to cast, tap on the bite, hold to reel). The
// fishing meter (helper C) only draws what sessionView() gives. Numbers: data/fish.json, data/tools.json (rod tiers),
// data/tuning.json fish.*.
//
//   waterAt(data, x, z, { open })             the water a bobber lands in → { kind, kinds: [fish `where` kinds], id } | null
//   castRange(data, tier) / castDistance(power, range, wind)   fish.range.<tier>; ± 20 % with the wind
//   zoneOf(dist, range)                        near | mid | far
//   candidates(data, ctx)                      fish rows that can bite here and now (season, hours, weather, water, zone…)
//   pickCatch(rng, data, ctx)                  → a fish id or a junk id (fish.junkChance)
//   waitSeconds(rng, data, ctx)                fish.waitMin..waitMax (bait −30 %, Patient −25 %)
//   hooked(biteAt, tapAt, data)                a tap within fish.hookWindow
//   fightOf(data, fishId, ctx)                 { strength, runEvery, line, bar, reel }
//   reelStep(fight, st, dt, hold, rng, data)   one step of the tension bar → st (+ st.result 'caught' | 'slipped')
//   catchQuality(st, data, ctx) / rollSize(rng, data, fishId) / fishXp(data, fishId)
//   newSession(ctx) / stepSession(s, dt, act, rng, data) / sessionView(s)   the phone-first state machine
import { tune } from './clock.js';
import { itemOf } from './items.js';

const rows = data => Object.entries(data?.fish || {}).filter(([k, r]) => !k.startsWith('_') && r && typeof r === 'object' && !Array.isArray(r));
export const POWER_SECONDS = 1.2;          // the power arc fills 0 → 1 in 1.2 s and bounces back

// ------------------------------------------------------------------ where
const inEllipse = (l, x, z, grow = 0) => ((x - l.at[0]) / (l.radius[0] + grow)) ** 2 + ((z - l.at[1]) / (l.radius[1] + grow)) ** 2 <= 1;
function riverDist(r, x, z) {
  let best = Infinity, at = null;
  for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; at = [px, pz]; }
  }
  return { d: best, at };
}
/** The water at a point (the bobber's landing spot). open = the save's open sites / projects (the ferry opens the deep lake). */
export function waterAt(data, x, z, { open = [] } = {}) {
  const b = data.world?.brief;
  if (!b) return null;
  for (const l of b.lakes || []) {
    if (!inEllipse(l, x, z)) continue;
    if (l.id === 'farm_pond') return { id: l.id, kind: 'pond', kinds: ['pond'] };
    if (l.id === 'mill_pond') return { id: l.id, kind: 'mill_pond', kinds: ['mill_pond'] };
    if (l.id === 'tarn') return { id: l.id, kind: 'tarn', kinds: ['tarn'] };
    const river = (b.rivers || [])[0];
    if (river && Math.hypot(x - river.pts.at(-1)[0], z - river.pts.at(-1)[1]) < 60) return { id: l.id, kind: 'confluence', kinds: ['confluence', 'river', 'lake'] };
    const island = (b.islands || []).find(i => i.in === l.id);
    if (island && inEllipse(island, x, z, -2)) return null;                       // the island itself is dry land
    // out by Heron Isle: the deep lake (and its shallows round the island), reached by the ferry
    if (island && inEllipse(island, x, z, 160)) return open.includes('lake_ferry') ? { id: l.id, kind: 'deep_lake', kinds: inEllipse(island, x, z, 25) ? ['isle', 'deep_lake'] : ['deep_lake'] } : { id: l.id, kind: 'lake', kinds: ['lake'] };
    return { id: l.id, kind: 'lake', kinds: ['lake'] };
  }
  for (const r of b.rivers || []) {
    if (riverDist(r, x, z).d > r.width / 2) continue;
    if (z < -760) return { id: r.id, kind: 'stream', kinds: ['stream'] };      // the Brannock through Haskett Wood
    return { id: r.id, kind: 'river', kinds: ['river'] };
  }
  return null;
}

export function castRange(data, tier = 'basic') {
  if (tier === 'master') return tune(data, 'fish.range.master', 18);
  if (tier === 'sturdy') return tune(data, 'fish.range.sturdy', 14);
  return tune(data, 'fish.range.basic', 12);
}
/** power 0..1 → metres; wind (−1 headwind … +1 tailwind) moves it ±20 % */
export const castDistance = (power, range, wind = 0) => Math.max(1, Math.round(power * range * (1 + 0.2 * Math.max(-1, Math.min(1, wind))) * 10) / 10);
export const zoneOf = (dist, range) => (dist < range * 0.4 ? 'near' : dist < range * 0.75 ? 'mid' : 'far');

/** Does the hour (decimal, 6..26) fall in [from, to) (to past 24 wraps after midnight)? */
export function inHours(h, [from, to]) {
  const hh = h < 6 ? h + 24 : h;
  if (to <= 24) return (hh >= from && hh < to) || (from === 0 && to === 24);
  return hh >= from && hh < to;
}

/** ctx = { water: { kinds }, season, hour, weather, zone?, lure?, moon?, ice? } */
export function candidates(data, ctx) {
  const out = [];
  for (const [id, f] of rows(data)) {
    if (!f.where.some(k => ctx.water?.kinds?.includes(k))) continue;
    if (!f.seasons.includes(ctx.season)) continue;
    if (!inHours(ctx.hour, f.hours)) continue;
    if (f.weather && !f.weather.includes(ctx.weather)) continue;
    if (f.needs?.lure && ctx.lure !== f.needs.lure) continue;
    if (f.needs?.moon && ctx.moon !== f.needs.moon) continue;
    if (f.needs?.ice && !ctx.ice) continue;
    if (ctx.water.kinds.includes('tarn') && ctx.season === 'winter' && !ctx.ice) continue;   // the tarn in winter: only through the ice
    out.push(id);
  }
  return out;
}

const ZONES = ['near', 'mid', 'far'];
/**
 * What bites: candidates weighted by zone (the cast's own zone ×3, one zone off ×1, two off ×0.25), easy fish more often
 * (100 / (diff + 30)), rare fish × the bait's rareMul × Angler's luck × a fish pie's buff; fish.junkChance junk first.
 */
export function pickCatch(rng, data, ctx) {
  if (rng.chance(tune(data, 'fish.junkChance', 0.05))) return pickJunk(rng, data);
  const ids = candidates(data, ctx);
  if (!ids.length) return pickJunk(rng, data);
  const rareMul = (ctx.rareMul || 1);
  const w = ids.map(id => {
    const f = data.fish[id], dz = ctx.zone ? Math.abs(ZONES.indexOf(f.zone) - ZONES.indexOf(ctx.zone)) : 0;
    return [id, (dz === 0 ? 3 : dz === 1 ? 1 : 0.25) * (100 / (f.diff + 30)) * (f.rare ? rareMul : 1)];
  });
  let t = rng.next() * w.reduce((a, [, v]) => a + v, 0);
  for (const [id, v] of w) { t -= v; if (t <= 0) return id; }
  return w.at(-1)[0];
}
function pickJunk(rng, data) {
  const j = (data.fish?.junk_ids || ['junk']).filter(id => itemOf(data, id));
  return j.length ? j[Math.floor(rng.next() * j.length)] : 'junk';
}
export const isJunk = (data, id) => !data.fish?.[id] || Array.isArray(data.fish[id]);

export function waitSeconds(rng, data, { bait = null, perks = [], weather = null } = {}) {
  const a = tune(data, 'fish.waitMin', 3), b = tune(data, 'fish.waitMax', 15);
  let s = a + (b - a) * rng.next();
  if (bait?.waitMul) s *= bait.waitMul;
  if (perks.includes('patient')) s *= 0.75;
  if (weather === 'rain' || weather === 'cloudy') s *= 0.9;
  return Math.round(s * 100) / 100;
}

export const hooked = (biteAt, tapAt, data) => tapAt >= biteAt && tapAt - biteAt <= tune(data, 'fish.hookWindow', 0.7);

/** strength = difficulty / 100 × 0.6; a run every 3.5 − 2.5 × difficulty / 100 s; line 10 + difficulty / 5 m; the bar's
 *  width from the rod (tools.json tension: 1 / 1.25 / 1.5) × (1 + Steady hands 0.15 + a fish stew's 0.10). */
export function fightOf(data, id, { tier = 'basic', perks = [], level = 1, bait = null, buff = null } = {}) {
  const f = data.fish?.[id];
  const diff = Math.max(1, (isJunk(data, id) ? 1 : f.diff) + (bait?.diff || 0));
  const rod = data.tools?.fishing_rod?.tiers?.find(t => t.id === tier)?.tension ?? 1;
  const bar = rod * (1 + (perks.includes('steady_hands') ? 0.15 : 0) + (buff === 'steady_hands' ? 0.10 : 0));
  return { diff, strength: diff / 100 * 0.6, runEvery: 3.5 - 2.5 * diff / 100, line: 10 + diff / 5, bar, reel: 2.4 * (1 + 0.02 * (level - 1)) };
}

/**
 * One step of the reel. st = { tension 0..1+, line, red, yellow, t, nextRun }. Hold: reel in (line falls at `reel` m/s)
 * and tension rises (faster on a narrow bar); let go: tension falls and the fish takes line back. Runs spike the tension
 * by `strength` (÷ bar). Red (tension ≥ 1) for fish.redSlipSeconds → slipped (only the bait is lost). Line 0 → caught.
 */
export function reelStep(fight, st, dt, hold, rng, data) {
  const s = { ...st, t: st.t + dt };
  if (hold) { s.line = Math.max(0, s.line - fight.reel * dt); s.tension += (0.35 + fight.strength * 0.6) * dt / fight.bar; }
  else { s.tension -= 0.55 * dt; s.line = Math.min(fight.line, s.line + (0.4 + fight.strength) * dt); }
  if (s.t >= s.nextRun) { s.tension += fight.strength / fight.bar * (0.6 + 0.4 * rng.next()); s.nextRun = s.t + fight.runEvery * (0.6 + 0.8 * rng.next()); s.run = s.t; }
  s.tension = Math.max(0, s.tension);
  if (s.tension >= 0.7 && s.tension < 1) s.yellow += dt;
  if (s.tension >= 1) { s.red += dt; s.yellow += dt; } else s.red = 0;
  if (s.red >= tune(data, 'fish.redSlipSeconds', 1)) s.result = 'slipped';
  else if (s.line <= 0) s.result = 'caught';
  return s;
}
export const newFight = (fight, rng) => ({ tension: 0.2, line: fight.line, red: 0, yellow: 0, t: 0, nextRun: fight.runEvery * (0.5 + 0.5 * rng.next()) });

/** Quality: little time in the yellow + Fishing level (Master caster: a tier better). */
export function catchQuality(st, { level = 1, perks = [] } = {}) {
  const share = st.t > 0 ? st.yellow / st.t : 0;
  const score = 70 - share * 120 + level * 3;
  let q = score >= 85 ? 3 : score >= 65 ? 2 : score >= 45 ? 1 : 0;
  if (perks.includes('master_caster')) q = Math.min(3, q + 1);
  return q;
}
export function rollSize(rng, data, id) {
  const f = data.fish?.[id]; if (!f || isJunk(data, id)) return null;
  const cm = Math.round((f.size[0] + (f.size[1] - f.size[0]) * rng.next() ** 1.6) * 10) / 10;
  return { cm, kg: Math.round(cm ** 3 * 0.000012 * 100) / 100 };
}
export const fishXp = (data, id) => (isJunk(data, id) ? 1 : Math.round(3 + data.fish[id].diff / 5));

// ------------------------------------------------------------------ the session (one button)
/**
 * ctx = { from: [x, z], yaw, tier, perks, level, bait (item id | null), buff, season, hour, weather, moon, ice, wind,
 *         open (sites), at (absolute time s) }. Phases: aim (button held: power bounces) → flying → wait (nibbles) →
 * bite (fish.hookWindow to tap) → reel (hold = reel) → done { result: caught | slipped | missed | no_water, fish?, q?, size? }.
 */
export function newSession(ctx) { return { phase: 'aim', power: 0, held: 0, ctx: { ...ctx }, t: 0 }; }

export function stepSession(s, dt, act, rng, data) {
  const out = { ...s, t: s.t + dt };
  const c = out.ctx;
  switch (out.phase) {
    case 'aim': {
      if (act) { out.held += dt; const k = (out.held / POWER_SECONDS) % 2; out.power = Math.round((k <= 1 ? k : 2 - k) * 1000) / 1000; return out; }
      const range = castRange(data, c.tier) * (data.tools?.fishing_rod?.tiers?.find(t => t.id === c.tier)?.cast || 1);
      const dist = castDistance(Math.max(0.08, out.power), range, c.wind || 0);
      const at = [c.from[0] + Math.sin(c.yaw) * dist, c.from[1] + Math.cos(c.yaw) * dist];
      const water = waterAt(data, at[0], at[1], { open: c.open || [] });
      out.bobber = at; out.dist = dist; out.zone = zoneOf(dist, range);
      if (!water) return { ...out, phase: 'done', result: 'no_water' };
      const bait = c.bait ? itemOf(data, c.bait)?.bait || null : null;
      if (bait?.waters && !bait.waters.some(k => water.kinds.includes(k))) out.baitIdle = true;
      const useBait = out.baitIdle ? null : bait;
      out.water = water;
      out.fish = pickCatch(rng, data, { water, season: c.season, hour: c.hour, weather: c.weather, zone: out.zone, lure: useBait?.lure || null, moon: c.moon, ice: c.ice, rareMul: (useBait?.rareMul || 1) * (c.perks?.includes('anglers_luck') ? 1.5 : 1) * (c.buff === 'angler' ? 1.2 : 1) });
      out.wait = waitSeconds(rng, data, { bait: useBait, perks: c.perks || [], weather: c.weather });
      out.phase = 'wait'; out.since = 0; out.wasDown = act;
      return out;
    }
    case 'wait': {
      out.since += dt;
      if (act && !out.wasDown) return { ...out, phase: 'done', result: 'reeled_in' };   // a tap before the bite reels in empty
      out.wasDown = act;
      out.nibble = out.since < out.wait && (Math.floor(out.since * 1.7) % 3 === 1);
      if (out.since >= out.wait) { out.phase = 'bite'; out.since = 0; }
      return out;
    }
    case 'bite': {
      out.since += dt;
      if (act && !out.wasDown) {
        if (!hooked(0, out.since, data)) return { ...out, phase: 'done', result: 'missed' };
        const fight = fightOf(data, out.fish, { tier: c.tier, perks: c.perks || [], level: c.level || 1, bait: out.baitIdle ? null : (c.bait ? itemOf(data, c.bait)?.bait : null), buff: c.buff });
        return { ...out, phase: 'reel', fight, reel: newFight(fight, rng), wasDown: true };
      }
      out.wasDown = act;
      if (out.since > tune(data, 'fish.hookWindow', 0.7)) return { ...out, phase: 'done', result: 'missed' };
      return out;
    }
    case 'reel': {
      const r = reelStep(out.fight, out.reel, dt, act, rng, data);
      out.reel = r;
      if (r.result === 'slipped') return { ...out, phase: 'done', result: 'slipped' };
      if (r.result === 'caught') {
        const q = isJunk(data, out.fish) ? 0 : catchQuality(r, { level: c.level || 1, perks: c.perks || [] });
        const two = !isJunk(data, out.fish) && c.perks?.includes('double_hook') && rng.chance(0.1);
        return { ...out, phase: 'done', result: 'caught', q, n: two ? 2 : 1, size: rollSize(rng, data, out.fish), xp: fishXp(data, out.fish) };
      }
      return out;
    }
    default: return out;
  }
}

/** What the fishing meter draws (no fish id until it is caught: the bite is a surprise). */
export function sessionView(s) {
  if (!s) return null;
  const v = { phase: s.phase, power: s.power ?? 0, bobber: s.bobber || null, dist: s.dist ?? null, zone: s.zone || null, nibble: !!s.nibble, bite: s.phase === 'bite' };
  if (s.phase === 'reel') Object.assign(v, { tension: Math.round(s.reel.tension * 1000) / 1000, line: Math.round(s.reel.line * 10) / 10, lineMax: s.fight.line, bar: s.fight.bar, red: s.reel.red > 0, run: s.reel.run != null && s.reel.t - s.reel.run < 0.3 });
  if (s.phase === 'done') Object.assign(v, { result: s.result, ...(s.result === 'caught' ? { fish: s.fish, q: s.q, n: s.n, size: s.size } : {}) });
  return v;
}
