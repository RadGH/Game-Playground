// House Kit — a whole town from a few knobs (pure, no three.js). Owner 2026-11-30: "Roads should have road hierarchy.
// Our town planning system should plan a downtown/market strip (in most cases) and branch off smaller roads and even
// smaller alleyways, depending on density. Our city generator should be able to build much larger scale cities like 8x
// bigger than the Market demo."
//
//   const T = planTown({ size, density, seed, culture, centre, yaw, market, exits }, S)
//   T.desc     a describeLayout / hk.build description: streets with tiers (market strip → main street → streets →
//              lanes → alleys), a market square, bounds (the plot's edge: the main street and the exits run to it),
//              core (the downtown circle: terraces, taller houses), every end connected (js/roads.js)
//   T.bounds   [x0, z0, x1, z1]      T.core { at, r }      T.info { size, area, streets: { tier: count } }
//
// size = area in Market demos (the Market tab's ground is 100 x 84 m): 1 = a village, 8 = a town ~280 x 240 m.
// density 0..1: blocks get shorter, lanes closer, alleys appear downtown (> 0.45), houses taller and terraced.
// The road layout: the main street runs through the middle along local x (its middle stretch the market strip, with
// the market square on its north side), streets branch off it square every `block` metres to the back lanes, back lanes
// run parallel to the main street and tie the streets together, alleys cut through the downtown blocks. Beyond the
// town (the `margin` of fields to the plot's edge) only the main street and one road out each way continue (exits).

const r2 = v => Math.round(v * 100) / 100;
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function planTown({ size = 1, density = 0.6, seed = 1, culture = 'market-town', centre = [0, 0], yaw = 0, market = true, exits = null, margin = 18 } = {}, S) {
  const k = Math.max(0.5, size), d = Math.max(0, Math.min(1, density)), r = rng(seed * 7919 + 17);
  const HX = r2(50 * Math.sqrt(k)), HZ = r2(42 * Math.sqrt(k));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const W = ([x, z]) => [r2(centre[0] + x * c + z * s), r2(centre[1] - x * s + z * c)];
  const T = S.roads.tiers, streets = [];
  const add = (tier, a, b, extra = {}) => streets.push({ tier, width: T[tier].width, pts: [W(a), W(b)], ...extra });
  const coreR = Math.max(HX, HZ) * lerp(0.28, 0.42, d);
  // the downtown is taller and shops more; the edge lower, smaller, detached
  const cellsAt = (a, b) => {
    const m = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) / Math.max(HX, HZ);
    if (m < 0.35) return { storeys: [[2, 3], [3, d > 0.5 ? 2 : 1]], shop: 0.35, oneStorey: 0 };
    if (m < 0.7) return { storeys: [[1, 1], [2, 3]], shop: 0.12, oneStorey: 0.2 };
    return { storeys: [[1, 3], [2, 1]], shop: 0.04, oneStorey: 0.5, wide: [2, 3] };
  };
  const xb = HX + margin, zb = HZ + margin;
  // ---- the main street with the market strip in its middle
  const ms = market ? Math.min(HX * 0.42, 26 + 6 * Math.sqrt(k)) : 0;
  add('main', [-xb, 0], [-HX, 0], { houses: false });
  if (market) {
    add('main', [-HX, 0], [-ms, 0], { cells: cellsAt([-HX, 0], [-ms, 0]) });
    add('market', [-ms, 0], [ms, 0], { market: true, stallEvery: lerp(24, 16, d) });
    add('main', [ms, 0], [HX, 0], { cells: cellsAt([ms, 0], [HX, 0]) });
  } else add('main', [-HX, 0], [HX, 0], { cells: cellsAt([-HX, 0], [HX, 0]) });
  add('main', [HX, 0], [xb, 0], { houses: false });
  // the market square on the strip's north side, its open front on the strip
  const sq = market ? { at: W([0, T.market.width / 2 + 0.6 + 11 + 0.5 * Math.sqrt(k)]), size: [r2(26 + 2 * Math.sqrt(k)), r2(20 + Math.sqrt(k))], yaw, shops: ['back', 'left', 'right'], stalls: Math.round(lerp(6, 12, d)) } : null;
  const sqHalfX = sq ? sq.size[0] / 2 + 10 : 0, sqTop = sq ? T.market.width / 2 + 0.6 + sq.size[1] + 10 : 0;
  // ---- back lanes parallel to the main street, both sides
  const laneGap = lerp(46, 38, d), lanes = [];
  for (let z = laneGap; z < HZ - 6; z += laneGap) lanes.push(z);
  // ---- streets off the main street, square to it, every `block` m
  const block = lerp(64, 40, d), xs = [];
  const nB = Math.max(1, Math.floor((2 * HX - 16) / block));
  for (let i = 0; i <= nB; i++) xs.push(r2(-nB * block / 2 + i * block + (r() - 0.5) * block * 0.15));
  const lastLane = lanes[lanes.length - 1];
  for (const side of [1, -1]) {
    // the lanes join the outermost streets on this side
    for (const z of lanes) add('lane', [xs[0], side * z], [xs[xs.length - 1], side * z], { cells: { ...cellsAt([0, z], [HX, z]) } });
    xs.forEach((x, i) => {
      if (side > 0 && sq && Math.abs(x) < sqHalfX && (lastLane ?? 0) < sqTop) return;        // (the square sits there)
      const z0 = side > 0 && sq && Math.abs(x) < sqHalfX ? sqTop : 0;
      // the middle street each way runs on out of the town (a road out); the others stop at the last lane, or end in a
      // turning circle when the town has no lane yet
      const mid = i === Math.floor(xs.length / 2), far = mid ? side * zb : side * (lastLane ?? HZ - 8);
      if (z0 && Math.abs(far) <= z0 + 6) return;
      const ext = { cells: cellsAt([x, z0], [x, far]) };
      if (!mid && !lanes.length) ext.deadEnd = true;
      if (z0) {
        // a street starting behind the square: it begins on the first lane past it (or runs on out)
        const startZ = lanes.find(z => z > sqTop - 10) ?? null;
        if (startZ == null) return;
        if (mid) add('street', [x, side * startZ], [x, side * zb], ext);
        return;
      }
      if (mid) {
        // (inside the town with houses, beyond it a road out with none)
        add('street', [x, 0], [x, side * HZ], ext);
        add('street', [x, side * HZ], [x, side * zb], { houses: false });
      } else add('street', [x, 0], [x, far], ext);
    });
  }
  // ---- alleys through the downtown blocks (density): from the main street to the first lane, half way between streets
  if (d > 0.45 && lanes.length) for (const side of [1, -1]) for (let i = 0; i < xs.length - 1; i++) {
    const x = r2((xs[i] + xs[i + 1]) / 2);
    if (Math.abs(x) > coreR * 1.1) continue;
    if (side > 0 && sq && Math.abs(x) < sqHalfX) continue;
    add('alley', [x, 0], [x, side * lanes[0]], { houses: false });
    if (d > 0.75) for (const xx of [r2((xs[i] + x) / 2), r2((x + xs[i + 1]) / 2)]) if (Math.abs(xx) < coreR * 0.7) add('alley', [xx, side * lanes[0]], [xx, side * (lanes[1] ?? lanes[0] + laneGap * 0.5)], { houses: false, ...(lanes[1] ? {} : { deadEnd: true }) });
  }
  streets.forEach((st, i) => { st.id = `${st.tier}${i + 1}`; });
  const bounds = (() => { const P = [W([-xb, -zb]), W([xb, -zb]), W([xb, zb]), W([-xb, zb])]; return [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))]; })();
  const desc = { seed, culture, streets, ...(sq ? { markets: [sq] } : {}), bounds, core: { at: centre, r: r2(coreR) }, ...(exits ? { exits } : {}) };
  const tiers = {}; for (const st of streets) tiers[st.tier] = (tiers[st.tier] || 0) + 1;
  return { desc, bounds, core: desc.core, info: { size: k, density: d, area: Math.round(4 * HX * HZ), town: [r2(2 * HX), r2(2 * HZ)], streets: tiers } };
}
