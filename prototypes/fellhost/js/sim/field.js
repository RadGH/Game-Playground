// Fellhost — lay out a field battle: your company against a band, at real numbers (up to the side cap), formed up the
// way a captain would: foot in the middle, bows behind, riders on the wings, the hero at the front of the line.
// Pure: returns the createBattle() options plus what the renderer and the results screen need.
//
//   const F = fieldBattle({ company, band, troops, T, cap, seed, hero })
//   → { opts (for createBattle), field: { troopId: n } (yours), foes: { troopId: n }, kinds: [{ key, troop, side, livery }] }
import { SIDE_PLAYER, SIDE_FOE } from './battle.js';
import { pickField, pickBand } from './company.js';

const BLOCK = 90;                         // the biggest block a group holds; bigger stacks stand as several blocks

function roleOf(t) { return t.range ? 'bows' : t.mount || (t.speed > 6.5) ? 'riders' : 'foot'; }

function form(side, counts, troops, z, facing, livery, ai, out) {
  const byRole = { foot: [], bows: [], riders: [] };
  for (const [id, n] of Object.entries(counts)) if (n > 0) byRole[roleOf(troops[id])].push([id, n]);
  const sgn = side === SIDE_PLAYER ? 1 : -1;            // "forward" for this side is +z (player) or -z (foe)
  const blocksOf = list => list.flatMap(([id, n]) => { const k = Math.ceil(n / BLOCK), out2 = []; for (let b = 0; b < k; b++) out2.push([id, Math.round(n / k) + (b === 0 ? n - Math.round(n / k) * k : 0)]); return out2; });
  const widthOf = (id, n, ranks) => Math.ceil(n / ranks) * (troops[id].spacing || (troops[id].mount ? 2.4 : 1.25));
  const row = (blocks, zz, ranks) => {
    const ws = blocks.map(([id, n]) => widthOf(id, n, ranks) + 4);
    let x = -ws.reduce((a, b) => a + b, 0) / 2;
    blocks.forEach(([id, n], k) => { out.push({ side, troop: id, count: n, x: x + ws[k] / 2, z: zz, facing, order: ai ? 'advance' : 'hold', livery, ai }); x += ws[k]; });
    return ws.reduce((a, b) => a + b, 0);
  };
  const foot = blocksOf(byRole.foot), bows = blocksOf(byRole.bows), riders = blocksOf(byRole.riders);
  const footW = foot.length ? row(foot, z, 4) : 0;
  if (bows.length) row(bows, z - sgn * (foot.length ? 12 : 0), 3);
  // riders split onto the two wings
  const left = riders.filter((_, k) => k % 2 === 0), right = riders.filter((_, k) => k % 2 === 1);
  const wing = Math.max(18, footW / 2 + 14);
  let xL = -wing, xR = wing;
  for (const [id, n] of left) { const w = widthOf(id, n, 3) + 4; out.push({ side, troop: id, count: n, x: xL - w / 2, z: z - sgn * 4, facing, order: ai ? 'advance' : 'hold', livery, ai }); xL -= w; }
  for (const [id, n] of right) { const w = widthOf(id, n, 3) + 4; out.push({ side, troop: id, count: n, x: xR + w / 2, z: z - sgn * 4, facing, order: ai ? 'advance' : 'hold', livery, ai }); xR += w; }
}

export function fieldBattle({ company, band, troops, T, cap, seed = 1, hero }) {
  const field = pickField(company, cap), foes = pickBand(band, cap);
  const gap = T.fieldGap, groups = [];
  form(SIDE_PLAYER, field, troops, -gap / 2, 0, 'player', false, groups);
  form(SIDE_FOE, foes, troops, gap / 2, Math.PI, 'foe', true, groups);
  const nAll = Object.values(field).reduce((a, b) => a + b, 0) + Object.values(foes).reduce((a, b) => a + b, 0);
  const span = Math.max(240, ...groups.map(g => Math.abs(g.x) * 2 + 80));
  const opts = {
    seed, troops, groups, field: { w: span, h: span },
    hero: { x: 0, z: -gap / 2 + 4, yaw: 0, hp: hero.hp, atk: hero.power * 0.4, def: hero.armor, speed: hero.mount ? T.heroRideSpeed : T.heroRunSpeed, mount: !!hero.mount, name: company.name },
  };
  const kinds = [];
  const seen = new Set();
  for (const g of groups) { const key = `${g.troop}|${g.livery}`; if (seen.has(key)) continue; seen.add(key); kinds.push({ key, troop: g.troop, side: g.side, livery: g.livery, count: groups.filter(q => q.troop === g.troop && q.livery === g.livery).reduce((a, q) => a + q.count, 0) }); }
  return { opts, field, foes, kinds, soldiers: nAll };
}

/** After the fight: who fell on each side, who ran, how many foes were beaten. */
export function tally(battle, field) {
  const fallen = {}, fled = {}, foesFallen = {};
  let foesBeaten = 0, foesFled = 0;
  for (const s of battle.soldiers) {
    if (s.hero) continue;
    if (s.side === SIDE_PLAYER) { if (!s.alive) fallen[s.troop] = (fallen[s.troop] || 0) + 1; else if (s.fled) fled[s.troop] = (fled[s.troop] || 0) + 1; }
    else if (!s.alive) { foesBeaten++; foesFallen[s.troop] = (foesFallen[s.troop] || 0) + 1; }
    else if (s.fled) { foesFled++; foesBeaten += 0; }
  }
  return { fallen, fled, foesBeaten, foesFled, foesFallen, field };
}
