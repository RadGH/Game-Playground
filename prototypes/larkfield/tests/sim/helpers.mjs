// Shared by the sim tests: every JSON in data/ by file name (the same object the Worker builds), and a copy with one
// tuning key moved (rule 32: move a knob to an odd value and check the game changes). data.world carries helper A's
// baked valley (map, towns, places, state layer, road graph, interiors) and a tile store read from disk on demand — the
// sim walks on it (js/sim/ground.js), as the Worker's streamed store does in the game.
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const DATA = new URL('../../data/', import.meta.url);
const W = new URL('world/', DATA);
const J = u => JSON.parse(readFileSync(u, 'utf8'));

/** the baked tiles straight from disk (every tile is "loaded": a missing file is simply none) */
export function fsTiles() {
  const cache = { bytes: new Map(), scatter: new Map(), nav: new Map() };
  const get = (kind, tx, tz, file, parse) => {
    const k = tx + ',' + tz;
    if (!cache[kind].has(k)) { const u = new URL(file, W); cache[kind].set(k, existsSync(u) ? parse(readFileSync(u)) : null); }
    return cache[kind].get(k);
  };
  const buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return {
    version: 1,
    loaded: () => true,
    bytes: (tx, tz) => get('bytes', tx, tz, `tiles/${tx}_${tz}.wbt`, buf),
    scatter: (tx, tz) => get('scatter', tx, tz, `scatter/${tx}_${tz}.json`, b => JSON.parse(b.toString('utf8'))),
    nav: (tx, tz) => get('nav', tx, tz, `nav/${tx}_${tz}.bin`, b => new Uint8Array(buf(b))),
  };
}

export function loadData({ ground = true } = {}) {
  const out = Object.fromEntries(readdirSync(DATA).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), J(new URL(f, DATA))]));
  out.world = {};
  for (const f of ['brief', 'places', 'state-layer', 'town', 'map', 'towns']) {
    const u = new URL(f + '.json', W);
    if (existsSync(u)) out.world[f.replace('-', '_')] = J(u);
  }
  if (existsSync(new URL('nav/roads.json', W))) out.world.roads = J(new URL('nav/roads.json', W));
  out.world.dressing = out['farm-dressing'] || null;
  out.world.interiors = Object.fromEntries(readdirSync(new URL('interiors/', DATA)).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), J(new URL('interiors/' + f, DATA))]));
  if (ground) out.world.tiles = fsTiles();
  return out;
}
export const data = loadData();
export function withTune(base, key, value) {
  const d = { ...base, tuning: { ...base.tuning, [key]: { ...(base.tuning[key] || {}), value } } };
  return d;
}
export const fixture = name => JSON.parse(readFileSync(new URL('../fixtures/' + name, import.meta.url), 'utf8'));
