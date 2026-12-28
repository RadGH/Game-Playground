// Far Wilds F3 — Dungeon Kit dungeons in the rings. Pure: the ground and water come in as functions (the realm's in the
// page, a stand-in in the tests) and the Dungeon Kit comes in as `kit` ({ buildDungeon, validateDungeon, purposes,
// briefs }), so every device puts the same entrances on the same spots and lays out the same dungeon behind each.
// The ONE reader of data/dungeons.json.
//
//   sitesOf(D, T, seed, { start, ground, water, towns })  → [{ id, name, ring, entrance, theme, x, z, facing, level }]
//   buildFor(D, kit, site, seed)                          → { plan, seed, tries }   (a layout that passes every kit check)
//   levelShift(plan, site)                                → n: add to every kit level (the dungeon sits at its ground's level)
//   chestOf(D, tier)                                      → { rolls, better, gold }
//   trapOf(D, kind)                                       → { share, element, status?, rearm, delay }
//   inTrap(hz, x, z, pad)                                 → is (x, z) inside a trap's footprint (turned by its facing)?
//   dungeonLevelText(site)                                → "Level 14"
//   briefOf(D, kit, theme)                                → the theme's brief: a kit theme, or (C1) one made from a kit theme
//                                                            (data/dungeons.json themes: base + style + swap + rename)
//   themeLine(D, theme)                                   → the map card's line
//   themeFight(D, theme)                                  → C2: its end boss's fight (data/bosses.json)
import { ringAt, distanceOf, levelAt } from './bands.js';
import { hash01 } from './packs.js';
import { drySpot } from './waystones.js';

const DG = D => D.dungeons;

export function sitesOf(D, T, seed, { start, ground, water, towns = [] }) {
  const G = DG(D), out = [];
  const rings = D.bands.rings;
  const avoid = (x, z) => towns.some(t => Math.hypot(x - t.x, z - t.z) < (t.R || 90) + G.fromTowns)
    || out.some(s => Math.hypot(x - s.x, z - s.z) < G.apart);
  const named = {};
  rings.forEach((ring, i) => {
    const R = G.rings[ring.id]; if (!R) return;
    const from = i === 0 ? Math.max(T.safeRadius + 300, 500) : rings[i - 1].to, to = ring.to ?? from + 700;
    // C2: `extra` entrances of other themes sit between the ring's own (the own ones keep their spots and ids)
    const slots = Array.from({ length: R.count }, (_, k) => ({ k, id: `dg-${ring.id}-${k}`, entrance: R.entrance, theme: R.theme, at: k / R.count }));
    let x0n = 0;
    for (const e of R.extra || []) for (let q = 0; q < e.count; q++, x0n++) slots.push({ k: 50 + x0n, id: `dg-${ring.id}-x${x0n}`, entrance: e.entrance, theme: e.theme, at: (x0n + 0.5) / Math.max(1, R.count) });
    for (const sl of slots) {
      const k = sl.k;
      let placed = null;
      for (let tryN = 0; tryN < 8 && !placed; tryN++) {
        const a = (sl.at + 0.2 * hash01(seed, i, k, 101 + tryN)) * Math.PI * 2 + hash01(seed, i, 7, 100) * 6.283;
        const r = from + 120 + (to - from - 240) * hash01(seed, i, k, 111 + tryN);
        const x0 = start[0] + Math.cos(a) * r, z0 = start[1] + Math.sin(a) * r;
        if (avoid(x0, z0)) continue;
        const [x, z] = drySpot(x0, z0, { ground, water, avoid, tries: 50, step: 8 });
        if (avoid(x, z)) continue;
        placed = [x, z];
      }
      if (!placed) continue;
      const [x, z] = placed, d = distanceOf(x, z, start);
      const names = G.names[sl.theme] || ['A dungeon'];
      const n = named[sl.theme] = (named[sl.theme] ?? -1) + 1;
      out.push({
        id: sl.id, name: names[n % names.length], ring: ring.id, entrance: sl.entrance, theme: sl.theme,
        x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, facing: Math.atan2(start[0] - x, start[1] - z), level: levelAt(T, d),
      });
    }
  });
  return out;
}

const siteSeed = (seed, site) => { let h = (seed * 2654435761) >>> 0; for (const c of site.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return (h % 99991) + 1; };

/** The site's dungeon: its theme laid out and dressed by the Dungeon Kit; a seed that fails a kit check is passed over. */
export function buildFor(D, kit, site, seed) {
  const brief = briefOf(D, kit, site.theme);
  if (!brief) throw new Error(`far wilds: no dungeon theme ${site.theme}`);
  const s0 = siteSeed(seed, site);
  let last = null, lastErr = null;
  for (let k = 0; k < (DG(D).buildTries || 6); k++) {
    const s = s0 + k * 101;
    try {
      const plan = kit.buildDungeon({ ...brief, name: site.name }, kit.purposes, s);
      plan.name = site.name;
      const v = kit.validateDungeon(plan);
      if (v.ok) return { plan, seed: s, tries: k + 1 };
      last = { plan, seed: s, tries: k + 1 }; lastErr = v.checks.filter(c => !c.ok).map(c => c.id).join(', ');
    } catch (e) { lastErr = e.message; }
  }
  if (last) return { ...last, warning: lastErr };
  throw new Error(`far wilds: no layout for ${site.id}: ${lastErr}`);
}

/** Every kit level + this = the level it has here (the first floor's monsters are the level of the ground above). */
export function levelShift(plan, site) {
  const lv = plan.encounters.filter(e => e.kind !== 'boss').flatMap(e => e.members.map(m => m.level));
  const base = lv.length ? Math.min(...lv) : 1;
  return site.level - base;
}

export const chestOf = (D, tier) => DG(D).chests[Math.max(0, Math.min(DG(D).chests.length - 1, tier | 0))];
export const trapOf = (D, kind) => DG(D).traps[kind] || DG(D).traps['spike-plate'];

export function inTrap(hz, x, z, pad = 0.3) {
  const [w, d] = hz.size || [2, 2];
  const dx = x - hz.at[0], dz = z - hz.at[2];
  const c = Math.cos(hz.facing || 0), s = Math.sin(hz.facing || 0);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) <= w / 2 + pad && Math.abs(lz) <= d / 2 + pad;
}

export const dungeonLevelText = site => `Level ${site.level}`;

/** C1: the brief of a theme. A Dungeon Kit theme as it is, or one made from a kit theme: its colours changed, every
 *  monster id swapped, its names changed (data/dungeons.json `themes`). Same theme, same brief (kept on the kit). */
export function briefOf(D, kit, theme) {
  if (kit.briefs[theme]) return kit.briefs[theme];
  const V = DG(D).themes?.[theme];
  if (!V || !kit.briefs[V.base]) return null;
  const sw = V.swap || {}, rn = V.rename || {};
  const fix = v => (typeof v === 'string' ? (Object.hasOwn(sw, v) ? sw[v] : Object.hasOwn(rn, v) ? rn[v] : v) : Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'style' || k === '_doc' ? x : fix(x)])) : v);
  const b = fix(structuredClone(kit.briefs[V.base]));
  b.id = theme;
  b.style = { ...(kit.briefs[V.base].style || {}), ...(V.style || {}) };
  kit.briefs[theme] = b;
  return b;
}
const LINES = { 'sunken-keep': 'A keep sunk into the ground: halls, cellars and crypts.', 'glowroot-caverns': 'Caves of glowing fungus and goblin digs.', 'ashfang-lair': 'A burnt valley and the lair of fire beasts.', 'hoarfrost-barrow': 'A chieftain\'s mound over ice caves.' };
/** C2: the boss fight a theme's end boss fights (data/bosses.json; the kit's own themes: the plain dungeon boss). */
export const themeFight = (D, theme) => DG(D).themes?.[theme]?.fight || 'dungeonBoss';
export const themeLine = (D, theme) => DG(D).themes?.[theme]?.line || LINES[theme] || '';
