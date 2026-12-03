// Fauna Kit — the birds of a farm valley (pure: no three.js; Larkfield round 3, F4). Owner ruling 12 (2026-12-01):
// "include our bird behaviors although the flocking system looked more like bugs so maybe just their idle animation to
// fly around and land in ponds and stuff without the bug-like flocking system. If we can make the flock system look like
// the fauna birds then let's try it." So: every bird here uses the living-flock idle (makeFlock, style 'roam' / 'wade' /
// 'circle' — one bird at a time flies an arc to a roof, a fence, a tree or a pond and lands), never the swarm preset.
// The geese V (createFlock, preset 'v') is behind `geeseV` and OFF until the owner has looked at it.
//
//   import { planValleyBirds, perchesFromFences } from '<playground>/faunakit/js/valley.js';
//   const birds = planValleyBirds({ area: { x, z, r }, ponds: [{ x, z, r, y }], roofs, fences: perchesFromFences(fenceLines),
//                                    trees: perchesFromTrees(treeItems), season: 'summer', time: 'day', seed, geeseV: false });
//   → { flocks: [{ id, kind, style, count, area, perches, waters, looks, look?, seed }], vee: null | { kind, count, path, … } }
//   draw: makeValleyBirds(birds, { groundAt }) (js/valley-draw.js)
import { makeRng } from './rng.js';

/** Perches along fence tops: fence lines [{ a: [x, z], b: [x, z], h? (top height above the ground, default 1.05) }]
 *  → [{ x, y, z, fence: true }] every `every` metres (posts and rails), y from groundAt. */
export function perchesFromFences(lines = [], { every = 2, groundAt = () => 0, height = 1.05, max = 300 } = {}) {
  const out = [];
  for (const f of lines) {
    const [ax, az] = f.a, [bx, bz] = f.b, L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / every));
    for (let i = 0; i <= n && out.length < max; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      out.push({ x: r2(x), y: r2(groundAt(x, z) + (f.h ?? height)), z: r2(z), fence: true });
    }
  }
  return out;
}
const r2 = v => Math.round(v * 100) / 100;

// who lives round a farm valley, by season and time of day: [kind, look names, groups, birds per group, style, where]
// where: perch = roofs + fences + trees (+ the ground), pond = on the water, rim = the pond's edge, sky = over the fields
const CAST = {
  day: [
    ['songbird', ['Sparrow', 'Finch', 'Robin', 'Starling', 'Wren'], 4, [3, 6], 'roam', 'perch'],
    ['songbird', ['Swallow'], 1, [3, 5], 'roam', 'perch', ['spring', 'summer']],
    ['crow', ['Carrion crow', 'Jackdaw', 'Magpie'], 2, [2, 4], 'roam', 'perch'],
    ['duck', ['Mallard drake', 'Mallard hen', 'Teal'], 1, [3, 6], 'roam', 'pond'],
    ['heron', ['Grey heron'], 1, [1, 1], 'wade', 'rim'],
    ['hawk', ['Buzzard', 'Red kite'], 1, [1, 1], 'circle', 'sky'],
    ['goose', ['Swan'], 1, [2, 3], 'roam', 'pond', ['winter']],
  ],
  dusk: [
    ['songbird', ['Starling', 'Sparrow', 'Robin'], 3, [3, 5], 'roam', 'perch'],
    ['crow', ['Carrion crow', 'Jackdaw'], 1, [3, 5], 'roam', 'perch'],
    ['duck', ['Mallard drake', 'Mallard hen'], 1, [3, 5], 'roam', 'pond'],
    ['bat', ['Brown bat'], 1, [4, 7], 'flit', 'sky', ['spring', 'summer', 'autumn']],
  ],
  night: [
    ['owl', ['Tawny owl', 'Barn owl'], 1, [1, 2], 'perch', 'perch'],
    ['bat', ['Brown bat'], 1, [4, 8], 'flit', 'sky', ['spring', 'summer', 'autumn']],
    ['duck', ['Mallard drake', 'Mallard hen'], 1, [2, 4], 'roam', 'pond'],
  ],
};
/** The look index of a named look of a kind (birds.js BIRDS[kind].looks), from a names table passed in (keeps this file pure). */
const lookIndex = (names, name) => Math.max(0, names.indexOf(name));

/**
 * The valley's birds for one place, season and time. Plain data: same inputs + seed → the same list.
 * opts: area { x, z, r } (the stretch of valley to fill), ponds [{ x, z, r, y }], roofs / fences / trees [{ x, y, z }]
 *       (perch points: perchesFromRoofs, perchesFromFences, perchesFromTrees), season, time ('day' | 'dusk' | 'night'),
 *       density (1 = as above), seed, geeseV (false: no V of geese — owner to look first), lookNames { kind: [names] }
 *       (BIRDS[kind].looks names — the drawing half passes them; without them look 0 is used)
 */
export function planValleyBirds(opts = {}) {
  const { area = { x: 0, z: 0, r: 60 }, ponds = [], roofs = [], fences = [], trees = [], season = 'summer', time = 'day', density = 1, seed = 1, geeseV = false, lookNames = {} } = opts;
  const rng = makeRng(seed * 131 + 7);
  const perches = [...roofs.map(p => ({ ...p, roof: true })), ...fences, ...trees];
  const flocks = [];
  const cast = CAST[time] || CAST.day;
  let n = 0;
  for (const [kind, looks, groups, [lo, hi], style, where, seasons] of cast) {
    if (seasons && !seasons.includes(season)) continue;
    if ((where === 'pond' || where === 'rim') && !ponds.length) continue;
    if (where === 'perch' && !perches.length && style !== 'roam') continue;
    const g = Math.max(1, Math.round(groups * density));
    for (let i = 0; i < g; i++) {
      const count = lo + Math.floor(rng() * (hi - lo + 1));
      const look = looks[Math.floor(rng() * looks.length)];
      const pond = ponds.length ? ponds[Math.floor(rng() * ponds.length)] : null;
      let fa;
      if (where === 'pond') fa = { x: pond.x, z: pond.z, r: Math.max(pond.r, 3) };
      else if (where === 'rim') fa = { x: pond.x, z: pond.z, r: pond.r + 1.5 };
      else if (where === 'sky') fa = { x: area.x, z: area.z, r: area.r * 0.7 };
      else {
        // a home patch for the group: round a random perch (they hop between the roofs / fences / trees near it)
        const p = perches.length ? perches[Math.floor(rng() * perches.length)] : { x: area.x + (rng() - 0.5) * area.r, z: area.z + (rng() - 0.5) * area.r };
        fa = { x: p.x, z: p.z, r: 14 + rng() * 10 };
      }
      const near = perches.filter(p => Math.hypot(p.x - fa.x, p.z - fa.z) < fa.r + 4);
      flocks.push({
        id: `${kind}-${++n}`, kind, style, count, look: lookIndex(lookNames[kind] || [], look), lookName: look,
        area: { x: r2(fa.x), z: r2(fa.z), r: r2(fa.r) },
        perches: where === 'perch' ? (near.length >= 3 ? near : perches).slice(0, 80) : [],
        waters: where === 'pond' || where === 'rim' ? ponds.map(p => ({ ...p })) : [],
        water: where === 'pond' || where === 'rim' ? { y: pond.y } : null,
        seed: seed * 977 + n * 31,
      });
    }
  }
  // the geese V: only when the owner has said yes (setting, default off)
  const vee = geeseV && season !== 'summer' && time === 'day'
    ? { kind: 'goose', preset: 'v', count: 9 + Math.floor(rng() * 8), bounds: { x: area.x, z: area.z, r: area.r * 1.6 }, seed: seed * 59 + 3 }
    : null;
  return { flocks, vee, counts: { flocks: flocks.length, birds: flocks.reduce((s, f) => s + f.count, 0) + (vee?.count || 0) } };
}
