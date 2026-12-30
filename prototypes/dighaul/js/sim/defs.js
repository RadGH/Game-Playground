// Dig and Haul: sizes, ids and the lookups built from the data files. Pure (node and browser).
// The ground is W × H tiles; rows above G are open sky, row G is the first row of earth. Lumps live on a grid three
// times finer (SUB): a tile holds nine. A tile is about 3 m and is the size of the machine.
export const W = 44, H = 148, G = 8, N = W * H, SUB = 3, SW = W * SUB, SH = H * SUB, DT = 1 / 30;
export const HQ = { x0: 22, x1: 25, intakes: [21, 26], y: G - 1, cx: 23.5, start: [19, G - 1] };
/** Main-layer piece ids and back-layer bits (data/pieces.json carries the same numbers). */
export const P = { belt: 1, lift: 2, chute: 3, hopper: 4, deck: 5, relay: 6, sorter: 7, splitter: 8, tube: 9 };
export const BACK = { rail: 1, lamp: 2, relay: 4 };   // (the relay stands at the back since report #348, so belts and lifts can share its tile; P.relay is for old saves)
/** What a lump place is: open, solid, a slippery slope, an HQ intake, a hopper's mouth, a lift's boot, the open part of
 *  a chute sloping right / left. */
export const F = { open: 0, solid: 1, slip: 2, intake: 3, mouth: 4, boot: 5, chuteR: 6, chuteL: 7 };
export const HEADS = ['auger', 'breaker', 'cutter'];
export const HEAD_NAME = { auger: 'Auger', breaker: 'Breaker', cutter: 'Cutter' };
export const HEAD_CLS = { auger: 'soft', breaker: 'stone', cutter: 'hard' };
/** Tube directions: right, down, left, up. */
export const DIR4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const cellOf = (x, y) => y * W + x;
export const subOf = (x, y, cx, cy) => (y * SUB + cy) * SW + x * SUB + cx;
export const depthM = y => Math.max(0, (y - G + 1) * 3);

export function buildDefs(data) {
  const D = { rocks: [null], rockId: {}, lumps: [null], lumpId: {}, piece: {}, pieces: [], mainById: [], layers: data.materials.layers, vault: data.materials.vault, bedrock: data.materials.bedrock, hq: data.upgrades.hq, lines: data.upgrades.lines, line: {} };
  data.materials.rocks.forEach((r, i) => { const o = { ...r, id: i + 1 }; D.rocks.push(o); D.rockId[r.key] = o.id; });
  data.materials.lumps.forEach((l, i) => { const o = { ...l, id: i + 1 }; D.lumps.push(o); D.lumpId[l.key] = o.id; });
  for (const p of data.pieces.pieces) { D.piece[p.key] = p; D.pieces.push(p); if (p.layer === 'main') D.mainById[p.id] = p; }
  for (const l of D.lines) D.line[l.key] = l;
  D.layerAt = y => { const d = y - G; let at = 0; for (let i = 0; i < D.layers.length; i++) if (d >= D.layers[i].from) at = i; return at; };
  return D;
}

/** Small seeded generator (mulberry32) and a hash for places. */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash2(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

/** Bytes to text and back, for saves. */
export function packBytes(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
export function unpackBytes(text, into) { const s = atob(text); if (s.length !== into.length) throw new Error('save: wrong size'); for (let i = 0; i < s.length; i++) into[i] = s.charCodeAt(i); return into; }
