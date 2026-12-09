// Deepmark — a fresh Dungeon Kit brief from a template (owner 2026-12-06: "lean heavily into generated maps for
// dungeons and environments"). Pure. The ONE reader of data/dungeon-themes.json. The Dungeon Kit lays the brief out,
// dresses it and checks it (dungeonkit/js/dungeon.js + validate.js); this file only decides WHAT the dungeon holds:
// how many floors and rooms, which purposes, its name, its boss and his name, the monster level of every floor.
// The same call makes the endless depths later (PLAN §5): a depth is a template + seed + a level range with no ceiling.
//
//   generateBrief(D, templateId, { seed, levels: [lo, hi], floors, rooms, bossStep, actBoss, mix }) → brief   (mix: a template per floor, D8)
//   makeDungeon(D, kit, templateId, opts) → { brief, plan, seed, tries }   (kit = { buildDungeon, validateDungeon, purposes })
import { floorLevels } from './zones.js';

function rngOf(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickOf = rng => list => list[Math.floor(rng() * list.length)];
const take = (rng, list, n) => { const a = [...list], out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]); return out; };

export function generateBrief(D, templateId, { seed = 1, levels = [1, 3], floors = 2, rooms = 4, bossStep = 1, actBoss = false, mix = null } = {}) {
  const T = D.themes.templates[templateId];
  if (!T) throw new Error(`deepmark: no dungeon template ${templateId}`);
  const rng = rngOf(seed * 7919 + floors * 31 + rooms);
  const pick = pickOf(rng);
  const lv = floorLevels(levels, floors);
  const bossName = `${pick(T.bossNames[0])} ${pick(T.bossNames[1])}`;
  const out = {
    id: `${templateId}-${seed}`, name: pick(T.name), theme: T.theme, environment: T.environment,
    summary: `A ${T.theme} for levels ${levels[0]}-${levels[1]}.`,
    style: { ...T.style }, ...(T.air ? { air: { ...T.air } } : {}), loops: floors > 1 ? 1 : 0, shortcut: floors > 1, roster: structuredClone(T.roster),
    levels: [], named: [], patrols: [],
  };
  for (let f = 0; f < floors; f++) {
    const last = f === floors - 1, id = `floor-${f + 1}`;
    // (round D8, the endless depths) a floor may borrow another template's monsters, and its rooms when both are dug the
    // same way (a keep's rooms in a keep, a cavern's in a cavern); the first floor keeps the dungeon's own look
    const B = mix?.[f] && mix[f] !== templateId ? D.themes.templates[mix[f]] : null;
    const pool = B && B.environment === T.environment ? [...new Set([...T.pool, ...B.pool])] : T.pool;
    const main = take(rng, pool, Math.max(1, rooms - (f === 0 ? 1 : 0) - (last ? 1 : 0)));
    const roomsOut = [];
    if (f === 0) roomsOut.push({ id: 'entry', purpose: T.entrance, entrance: 'main' });
    main.forEach((p, i) => roomsOut.push({ id: `${id}-r${i + 1}`, purpose: p }));
    const branches = [{ id: `${id}-side`, purpose: pick(T.branches), after: roomsOut[Math.min(1, roomsOut.length - 1)].id }];
    if (last) {
      const boss = { id: 'boss-room', purpose: T.bossRoom, boss: { id: T.boss, name: bossName, level: lv[f] + bossStep + (actBoss ? 1 : 0) }, exit: 'out', events: ['entry-seal', 'reinforcements', 'phase-two'] };
      if (T.bossSize) boss.size = [...T.bossSize];
      else if (T.bossRoom === 'cavern') boss.size = [40, 36];
      if (floors > 1) { boss.gate = { lever: 'lever-room' }; branches.push({ id: 'lever-room', purpose: pick(T.branches), after: roomsOut[roomsOut.length - 1].id }); }
      roomsOut.push(boss);
      if (rooms >= 4) branches.push({ id: `${id}-hidden`, purpose: pick(T.branches), secret: true, hoard: true });
    }
    out.levels.push({ id, name: f === 0 ? 'The upper level' : last ? 'The deepest level' : `Level ${f + 1}`, monsterLevel: lv[f], y: -8 * f, rooms: roomsOut, branches, ...(B ? { roster: structuredClone(B.roster) } : {}) });
  }
  // the named elite: on the deepest floor, never in the first rooms (report #279: 'a level 3 elite right at the start')
  const deepest = out.levels[out.levels.length - 1];
  const namedRoom = floors > 1 ? deepest.rooms.find(r => !r.boss && !r.entrance) : null;
  if (namedRoom) out.named.push({ room: namedRoom.id, name: `${pick(T.namedNames[0])} ${pick(T.namedNames[1])}`, lead: T.named });
  out.patrols.push({ level: out.levels[0].id, roles: ['melee', 'ranged'], count: 1 });
  return out;
}

/** Generate + lay out + check; a seed whose layout fails a check is passed over for the next (same input = same result). */
export function makeDungeon(D, kit, templateId, opts = {}) {
  const seed0 = opts.seed ?? 1;
  let lastErr = null;
  for (let k = 0; k < 8; k++) {
    const seed = seed0 + k * 101;
    try {
      const brief = generateBrief(D, templateId, { ...opts, seed });
      const plan = kit.buildDungeon(brief, kit.purposes, seed);
      const v = kit.validateDungeon(plan);
      if (v.ok) return { brief, plan, seed, tries: k + 1 };
      lastErr = new Error(v.checks.filter(c => !c.ok).map(c => `${c.id}: ${c.problems[0] || ''}`).join('; '));
    } catch (e) { lastErr = e; }
  }
  throw new Error(`deepmark: no good layout for ${templateId} from seed ${seed0}: ${lastErr?.message}`);
}
