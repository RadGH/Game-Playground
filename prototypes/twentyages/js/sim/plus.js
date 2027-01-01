// What the Enhanced game adds to the unit table: who can now make or build what. The units themselves are in data/units.json, marked "plus".
const add = (o, k, l) => ({ ...o, [k]: [...o[k] ?? [], ...l] });
const ARSENAL = { trains: { 'wooden-barracks': ['battering-ram'], 'improved-barracks': ['pikeman', 'banner-bearer', 'engineer'], 'archery-range': ['crossbowman'], 'siege-workshop': ['trebuchet'], stables: ['war-elephant'], 'training-grounds': ['grenadier'] }, upgradesTo: { foundation: ['granary', 'school', 'bank'], 'woodcutters-house': ['sawmill'] }, builds: { worker: ['well', 'statue', 'park', 'beacon'] } };
const SEA = { builds: { worker: ['harbour'] } }, WONDER = { builds: { worker: ['wonder'] } };
const GATES = Object.fromEntries(['wooden', 'strong', 'reinforced', 'steel', 'laser'].map(k => [k + '-wall', [k + '-gate']]));
export function grow(units, r) { const sets = [r.autoGates && { upgradesTo: GATES }, r.arsenal && ARSENAL, r.boats && SEA, r.wonder && WONDER].filter(Boolean); if (!sets.length) return units; const out = { ...units }; for (const s of sets) for (const [what, by] of Object.entries(s)) for (const [id, l] of Object.entries(by)) if (out[id]) out[id] = add(out[id], what, l.filter(t => units[t])); return out; }
// Bonuses of the new buildings: each one counts, up to five of a kind
export const TOWN = { granary: ['food', .08], bank: ['gold', .08], school: ['science', .1] }, MOST = 5;
