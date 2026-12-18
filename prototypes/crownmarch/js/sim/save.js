// Crownmarch — saving a running world (R4): the sim's whole state as plain JSON and back, so a room server can write
// every world to disk (every 30 s, when the last player leaves, on a restart) and carry on from it later, exactly where
// it stopped. Pure (node and the browser).
//
//   const blob = S.saveState()              → a JSON-safe object (every module adds its own part, sim.js)
//   S2.loadState(blob)                       into a fresh sim made from the same March and data
//   enc(v) / dec(v)                          the value coding the modules use: Map, Set, typed arrays, Infinity / NaN
//
// What the coding keeps: numbers exactly (JSON keeps every double; Float32Array as its raw bytes), Maps and Sets with
// their order, integer typed arrays run-length coded (the grid's arrays are long runs of zeros), nested objects. What it
// drops: undefined fields and functions (the sim keeps none in its state). A save carries its format number (SAVE_FORMAT)
// and the build that wrote it; old formats are upgraded by `upgrade` below (tests keep a fixture of every format).
export const SAVE_FORMAT = 8;            // 1: R4; 2: R5 — research, strengths, power, the lab's clock, units' base numbers; 3: R6 — hero classes, ways, bags, skills' cooldowns and lasting effects, things on the ground, camp buildings' contents, mercenaries; 4: R7 — quests (givers, quests taken, the town's events), the random events (obelisk, rebel camps, war bands, plague), deserters' army; 5: R8 — the whole Keep (its 244 spots, the boss fight, who did what), the difficulty vote, the foes' powers (cooldowns on units, falling fire); 6: R8 follow-up — spells meet no armour (the map's rule): a world saved before plays on by it; 7: R9 — the late ages (the wonders' rifts and launches, a wonder's clock on its building, walking bombs, the Falling Star in the air); an older world opens the full ladder; 8: R10 — long sessions: slots the long dead gave up (saved as null, with the list of free slots), the session timeline, the session pace (tuning), the caretaker's notes

const TA = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray };
const INT_TA = new Set(['Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Uint8ClampedArray']);

// ---------------------------------------------------------------- base64 (node and browser)
const B64 = typeof Buffer !== 'undefined'
  ? { to: u8 => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64'), from: s => { const b = Buffer.from(s, 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength).slice(); } }
  : { to: u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }, from: s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } };

/** An integer typed array as [value, run, value, run, …] (a grid row of zeros is two numbers). */
function rle(a) {
  const out = [];
  let v = a[0], n = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] === v) n++; else { out.push(v, n); v = a[i]; n = 1; } }
  if (a.length) out.push(v, n);
  return out;
}
function unrle(r, A, n) { const a = new A(n); let k = 0; for (let i = 0; i < r.length; i += 2) { a.fill(r[i], k, k + r[i + 1]); k += r[i + 1]; } return a; }

/** A value as plain JSON (see the header). */
export function enc(v) {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $: v > 0 ? 'inf' : v < 0 ? '-inf' : 'nan' };
  if (typeof v !== 'object') return undefined;
  if (Array.isArray(v)) return v.map(x => { const e = enc(x); return e === undefined ? null : e; });
  if (v instanceof Map) return { $: 'map', e: [...v].map(([k, x]) => [enc(k), enc(x)]) };
  if (v instanceof Set) return { $: 'set', e: [...v].map(enc) };
  const tn = v.constructor?.name;
  if (ArrayBuffer.isView(v) && TA[tn]) {
    if (INT_TA.has(tn)) { const r = rle(v); if (r.length < v.length) return { $: 'rle', k: tn, n: v.length, r }; return { $: 'ta', k: tn, a: Array.from(v) }; }
    return { $: 'ta', k: tn, b: B64.to(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
  }
  const o = {};
  for (const k of Object.keys(v)) { const e = enc(v[k]); if (e !== undefined) o[k] = e; }
  if ('$' in o) return { $: 'obj', o };
  return o;
}
/** Back from enc(). */
export function dec(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(dec);
  switch (v.$) {
    case undefined: { const o = {}; for (const k of Object.keys(v)) o[k] = dec(v[k]); return o; }
    case 'inf': return Infinity;
    case '-inf': return -Infinity;
    case 'nan': return NaN;
    case 'map': return new Map(v.e.map(([k, x]) => [dec(k), dec(x)]));
    case 'set': return new Set(v.e.map(dec));
    case 'rle': return unrle(v.r, TA[v.k], v.n);
    case 'ta': { const A = TA[v.k]; if (v.a) return A.from(v.a); const u = B64.from(v.b); return new A(u.buffer, u.byteOffset, u.byteLength / A.BYTES_PER_ELEMENT); }
    case 'obj': { const o = {}; for (const k of Object.keys(v.o)) o[k] = dec(v.o[k]); return o; }
  }
  return v;
}

/** Copy a typed array's saved values into the live one (the grid's arrays are shared by reference all over the sim). */
export function into(live, saved) {
  const a = dec(saved);
  if (!a || a.length !== live.length) throw new Error('crownmarch save: an array does not fit this map');
  live.set(a);
}

/** A save from an older format brought up to this one. Format 1 (R4) → 2 (R5): nothing moves; each module fills what it
 *  lacks as it loads (an empire's research at level 0 and no strength yet — its town hall offers the choice once — the lab's
 *  clocks, a unit's base numbers taken from what it has: an R4 world had no research, so those ARE its base). */
export function upgrade(blob) {
  if (!blob || typeof blob !== 'object') throw new Error('crownmarch save: not a save');
  if ((blob.format || 0) > SAVE_FORMAT) throw new Error(`crownmarch save: made by a newer game (format ${blob.format})`);
  if ((blob.format || 1) < 2) blob = { ...blob, format: 2, upgradedFrom: blob.format || 1 };
  // 2 (R5) → 3 (R6): nothing moves either: a hero from an R5 world keeps his kind as his class (the Warrior), gets an empty
  // bag and chooses his way (Freelancer, Builder, General) once from his window (js/sim/hero.js loadState)
  if (blob.format < 3) blob = { ...blob, format: 3, upgradedFrom: blob.upgradedFrom || blob.format };
  // 3 (R6) → 4 (R7): nothing moves: the quests' and events' modules start fresh (the towns' eight givers, the clocks due now)
  if (blob.format < 4) blob = { ...blob, format: 4, upgradedFrom: blob.upgradedFrom || blob.format };
  // 4 (R7) → 5 (R8): the R3 Keep (30 guards) leaves on the first step and the whole garrison takes the crag (js/sim/keep.js);
  // the vote is long over (the world plays at its tuning value); the boss keeps his life
  if (blob.format < 5) blob = { ...blob, format: 5, upgradedFrom: blob.upgradedFrom || blob.format };
  // 5 (R8) → 6: R8 saved its tuning with spellArmour 1 (armour cut spells); the map's rule (0) now holds in every world
  if (blob.format < 6) blob = { ...blob, format: 6, upgradedFrom: blob.upgradedFrom || blob.format, tuning: blob.tuning ? { ...blob.tuning, spellArmour: 0 } : blob.tuning };
  // 6 → 7 (R9): nothing moves: the wonders start with no rift open; a world that stopped at the R5–R8 last age (12) opens
  // the full ladder (ages 13–20)
  if (blob.format < 7) blob = { ...blob, format: 7, upgradedFrom: blob.upgradedFrom || blob.format, tuning: blob.tuning && (blob.tuning.ageCap == null || blob.tuning.ageCap === 12 || blob.tuning.ageCap === 13) ? { ...blob.tuning, ageCap: 20 } : blob.tuning };
  // 7 → 8 (R10): nothing moves: every unit keeps its slot (the dead leave the list as the world plays on), the timeline
  // starts where this build first carries the world on, the pace is the map's
  if (blob.format < 8) blob = { ...blob, format: 8, upgradedFrom: blob.upgradedFrom || blob.format };
  return blob;
}
