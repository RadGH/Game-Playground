// Larkfield — the save format (PLAN §2.23). PURE (no storage here: js/client/save-local.js and the server store it).
// One format both ways (solo in the browser, co-op on the server). The farm's typed arrays go as RLE + base64 per array
// (a fresh farm ≈ a few KB); everything else is plain JSON. Versioned with migrations; real old saves are kept as
// fixtures in tests/sim/fixtures/ (never regenerated) and must keep loading.
//
//   SAVE_VERSION
//   encodeArray(typed) / decodeArray(str, Type, length)
//   encodeFarm(farm) / decodeFarm(json, farmSeed) farm object ↔ save.farm (the per-tile seed is re-derived)
//   migrate(save)                                 an older save → this version (in place; returns it)
//   MIGRATIONS                                    { fromVersion: save => void }
import { blankFarm, ARRAY_NAMES } from './farm.js';
import { tileSeed } from './rng.js';

// the per-tile quality seed is worked out again from the farm seed (it would be most of the save otherwise)
const DERIVED = new Set(['seed']);

export const SAVE_VERSION = 1;

// ------------------------------------------------------------------ base64 + varint RLE (no Buffer: browser and node alike)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    s += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)] + (b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)]) + (c === undefined ? '=' : B64[c & 63]);
  }
  return s;
}
function fromB64(s) {
  const out = [];
  const v = ch => B64.indexOf(ch);
  for (let i = 0; i < s.length; i += 4) {
    const a = v(s[i]), b = v(s[i + 1]), c = s[i + 2] === '=' ? -1 : v(s[i + 2]), d = s[i + 3] === '=' ? -1 : v(s[i + 3]);
    out.push((a << 2) | (b >> 4));
    if (c >= 0) out.push(((b & 15) << 4) | (c >> 2));
    if (d >= 0) out.push(((c & 3) << 6) | d);
  }
  return out;
}
const pushVar = (out, n) => { n = n >>> 0; while (n >= 128) { out.push((n & 127) | 128); n = Math.floor(n / 128); } out.push(n); };
function readVar(bytes, pos) { let n = 0, mul = 1, b; do { b = bytes[pos.i++]; n += (b & 127) * mul; mul *= 128; } while (b & 128); return n; }
const signed = T => T === Int8Array || T === Int16Array || T === Int32Array;
const zig = v => (v >= 0 ? v * 2 : -v * 2 - 1), unzig = n => (n % 2 ? -(n + 1) / 2 : n / 2);

/** A typed array → "RLE pairs (value, run) as varints, base64". */
export function encodeArray(arr) {
  const s = signed(arr.constructor), out = [];
  for (let i = 0; i < arr.length;) {
    const v = arr[i]; let j = i + 1;
    while (j < arr.length && arr[j] === v) j++;
    pushVar(out, s ? zig(v) : v); pushVar(out, j - i);
    i = j;
  }
  return toB64(out);
}
export function decodeArray(str, Type, length) {
  const bytes = fromB64(str), out = new Type(length), s = signed(Type), pos = { i: 0 };
  let k = 0;
  while (pos.i < bytes.length && k < length) {
    const raw = readVar(bytes, pos), run = readVar(bytes, pos), v = s ? unzig(raw) : raw;
    out.fill(v, k, k + run); k += run;
  }
  return out;
}

export function encodeFarm(f) {
  const arrays = {};
  for (const n of ARRAY_NAMES) if (!DERIVED.has(n)) arrays[n] = encodeArray(f[n]);
  return { w: f.w, h: f.h, x0: f.x0, z0: f.z0, cropIds: f.cropIds.slice(), arrays, giants: structuredClone(f.giants), placed: structuredClone(f.placed), firsts: { ...f.firsts }, layout: f.layout ? structuredClone(f.layout) : null };
}
export function decodeFarm(j, farmSeed = 1) {
  const f = blankFarm(j.w, j.h, j.cropIds);
  for (let jj = 0; jj < j.h; jj++) for (let i = 0; i < j.w; i++) f.seed[jj * j.w + i] = tileSeed(farmSeed, i, jj);
  f.x0 = j.x0; f.z0 = j.z0; f.layout = j.layout || null;
  for (const n of ARRAY_NAMES) if (j.arrays[n] != null) f[n] = decodeArray(j.arrays[n], f[n].constructor, j.w * j.h);
  f.giants = structuredClone(j.giants || []); f.placed = { ...f.placed, ...structuredClone(j.placed || {}) }; f.firsts = { ...(j.firsts || {}) };
  f.placedAt = {};
  for (const list of Object.values(f.placed)) for (const p of list) f.placedAt[p.j * f.w + p.i] = p.kind;
  return f;
}

/** Migrations: MIGRATIONS[v] turns a v save into v + 1. Round 1 is v 1; the table grows with the game. */
export const MIGRATIONS = Object.freeze({});
export function migrate(save) {
  if (!save || typeof save !== 'object') throw new Error('not a save');
  save.v ??= 1;
  if (save.v > SAVE_VERSION) throw new Error(`save v${save.v} is newer than this game (v${SAVE_VERSION})`);
  while (save.v < SAVE_VERSION) { const m = MIGRATIONS[save.v]; if (!m) throw new Error(`no migration from v${save.v}`); m(save); save.v++; }
  return save;
}
