// Shared by the sim tests: every JSON in data/ by file name (the same object the Worker builds), and a copy with one
// tuning key moved (rule 32: move a knob to an odd value and check the game changes).
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const DATA = new URL('../../data/', import.meta.url);
export function loadData() {
  const out = Object.fromEntries(readdirSync(DATA).filter(f => f.endsWith('.json')).map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(new URL(f, DATA), 'utf8'))]));
  out.world = {};
  for (const f of ['brief', 'places', 'state-layer', 'town', 'nav']) {
    const u = new URL('world/' + f + '.json', DATA);
    if (existsSync(u)) out.world[f.replace('-', '_')] = JSON.parse(readFileSync(u, 'utf8'));
  }
  return out;
}
export const data = loadData();
export function withTune(base, key, value) {
  const d = { ...base, tuning: { ...base.tuning, [key]: { ...(base.tuning[key] || {}), value } } };
  return d;
}
export const fixture = name => JSON.parse(readFileSync(new URL('../fixtures/' + name, import.meta.url), 'utf8'));
