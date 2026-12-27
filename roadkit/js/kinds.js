// Road Kit — road kinds (data/kinds.json) and their cross-sections. Pure: node, a Web Worker or the page.
//
//   KINDS, KIND_ORDER, kindOf(id)
//   section(kind, lanes?) → { kind, width, left, right, bands: [{ type, w, dir, o0, o1, mid, surface, raised }], lanes: [...],
//                             paved: [[o0, o1]…] (road-level asphalt / concrete runs), curbs: [{ o, side }], walk: [[o0,o1]…] }
//   Offsets are metres from the centre line, + = to the driver's right ((-sin h, cos h)).

const url = new URL('../data/kinds.json', import.meta.url);
async function load() {
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  return (await fetch(url)).json();
}
const data = await load();
export const KINDS = data.kinds;
export const KIND_ORDER = data.order;
export const kindOf = k => KINDS[k] || KINDS.street;
export const MPH = 0.44704;                        // metres a second per mph
export const RAISED = 0.15;                        // curb / sidewalk height (m)
const ROAD_LEVEL = new Set(['lane', 'turn', 'parking', 'shoulder', 'gutter', 'barrier', 'apron']);
const RAISED_TYPES = new Set(['sidewalk', 'verge', 'curb', 'median']);

const cacheS = new Map();
/**
 * The cross-section of a kind with `lanes` lanes each way (or the kind's default). `lanes` may be [against, along]
 * for a road with more lanes one way (an added lane before an exit, after an entrance): a two-way road then keeps its
 * centre divider at offset 0, so the shared lanes line up with the road it continues.
 */
export function section(kindId, lanes = null) {
  const K = kindOf(kindId);
  const clamp = v => Math.max(K.lanesMin || 1, Math.min((K.lanesMax || 8) + 1, v));
  const pair = Array.isArray(lanes) ? [clamp(lanes[0]), clamp(lanes[1])] : [clamp(lanes ?? K.lanes ?? 1), clamp(lanes ?? K.lanes ?? 1)];
  const n = pair[1];
  const key = kindId + '|' + pair.join('/');
  if (cacheS.has(key)) return cacheS.get(key);
  const raw = [];
  for (const b of K.bands) {
    const [type, w, dir = 0, surface = null] = b;
    if (type === 'lanes') for (let i = 0; i < (dir < 0 ? pair[0] : pair[1]); i++) raw.push({ type: 'lane', w, dir, surface });
    else raw.push({ type, w, dir, surface });
  }
  const width = raw.reduce((a, b) => a + b.w, 0);
  // anchor: the middle of the centre divider (between the last lane one way and the first lane the other way) at 0;
  // one-way roads stay centred
  let anchor = width / 2;
  { let acc = 0, lastBack = -1, firstFwd = -1; const ends = [];
    raw.forEach((b, i) => { ends.push([acc, acc + b.w]); acc += b.w; if (b.type === 'lane' && b.dir < 0) lastBack = i; if (b.type === 'lane' && b.dir > 0 && firstFwd < 0) firstFwd = i; });
    if (lastBack >= 0 && firstFwd > lastBack) anchor = (ends[lastBack][1] + ends[firstFwd][0]) / 2; }
  let o = -anchor;
  const bands = raw.map((b, i) => {
    const out = { ...b, i, o0: o, o1: o + b.w, mid: o + b.w / 2, raised: RAISED_TYPES.has(b.type) && !(b.type === 'median' && b.surface === 'swale') };
    if (!out.surface) out.surface = ['lane', 'turn', 'parking', 'shoulder'].includes(b.type) ? K.surface : b.type === 'gutter' ? 'concrete' : b.type === 'apron' ? 'gravel' : b.type;
    o += b.w;
    return out;
  });
  bands.forEach((b, i) => { if (b.type === 'curb' && (bands[i - 1]?.type === 'median' || bands[i + 1]?.type === 'median')) b.nearMedian = true; });
  // lanes: driving lanes in order from the left edge; index from the driver's left for each direction
  const lanesOut = bands.filter(b => b.type === 'lane').map(b => ({ o: b.mid, w: b.w, dir: b.dir, band: b.i }));
  for (const d of [1, -1]) {
    const mine = lanesOut.filter(l => l.dir === d).sort((a, b) => d > 0 ? a.o - b.o : b.o - a.o);
    mine.forEach((l, k) => { l.ix = k; l.of = mine.length; });   // ix 0 = the leftmost lane for a driver going that way
  }
  // road-level runs (one surface ribbon each) and walkable / raised runs
  const runs = (test) => {
    const out = [];
    for (const b of bands) {
      if (!test(b)) continue;
      const last = out[out.length - 1];
      if (last && Math.abs(last[1] - b.o0) < 1e-6) last[1] = b.o1; else out.push([b.o0, b.o1]);
    }
    return out;
  };
  const paved = runs(b => ROAD_LEVEL.has(b.type) && b.type !== 'apron');
  const curbs = [];
  bands.forEach((b, i) => {
    if (b.type !== 'curb') return;
    const prev = bands[i - 1], next = bands[i + 1];
    // the face of the curb is on the side of the road-level band
    if (next && ROAD_LEVEL.has(next.type)) curbs.push({ o: b.o1, side: 1, back: b.o0 });
    else if (prev && ROAD_LEVEL.has(prev.type)) curbs.push({ o: b.o0, side: -1, back: b.o1 });
  });
  // the edge of the carriageway (curb face / pavement edge) on each side
  const pav0 = paved.length ? paved[0][0] : -anchor, pav1 = paved.length ? paved[paved.length - 1][1] : width - anchor;
  const s = {
    kind: kindId, K, lanesEach: n, lanesPair: pair, width, half: Math.max(anchor, width - anchor), left: -anchor, right: width - anchor, bands, lanes: lanesOut, paved, curbs,
    edgeL: pav0, edgeR: pav1,                     // carriageway edges (curb faces or pavement edges)
    sidewalk: !!K.sidewalk, oneway: !!K.oneway, divided: !!K.divided,
    walk: runs(b => b.type === 'sidewalk'),
    median: bands.filter(b => b.type === 'median' || b.type === 'barrier').map(b => [b.o0, b.o1, b.type]),
  };
  cacheS.set(key, s);
  return s;
}

/** Speed limit of a kind in m/s. */
export const speedOf = k => kindOf(k).mph * MPH;
export const roundMph = v => Math.round(v / MPH / 5) * 5;
