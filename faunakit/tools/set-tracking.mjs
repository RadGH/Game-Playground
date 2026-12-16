#!/usr/bin/env node
// Keep data/fauna.json's tracking in step with the models we have (data/rigs.json): for every animal its role, the
// models of each set (fal.ai / free CC0 / our code), which set it uses TODAY and the chosen LONG-TERM set.
// Owner 2026-11-30: "get fal.ai creatures, and actually use them for regular creatures too … keep track of which is
// which so that we can eventually have a consistent set." → fal is the default for regular large animals where we have
// one, CC0 stays as a fallback, our code draws the birds and small animals.
//   node faunakit/tools/set-tracking.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const FA = new URL('../data/fauna.json', import.meta.url), RI = new URL('../data/rigs.json', import.meta.url);
const D = JSON.parse(readFileSync(FA, 'utf8')), R = JSON.parse(readFileSync(RI, 'utf8'));
const BIRD = ['songbird', 'crow', 'gull', 'hawk', 'owl', 'duck', 'goose', 'heron', 'parrot', 'hen', 'bat', 'spirit_bird'];
const FARM = ['cow', 'bull', 'pig', 'sheep', 'goat', 'hen', 'dog', 'cat', 'donkey', 'llama', 'chick', 'duckling', 'bee'];
const MONSTER = ['shadow_hound'];
// new kinds (owner 2026-11-30: farm animals for villages; the savanna's animals)
const NEW = {
  donkey: { label: 'Donkey', class: 'mammal', size: 1.8, height: 1.35, group: [1, 4], active: 'day', temper: 'tame', habitat: ['farm', 'open'], move: 'herd', perHa: 0.03, variations: ['grey', 'brown', 'pale'], anims: ['idle', 'graze', 'walk', 'trot'] },
  dog: { label: 'Village dog', class: 'mammal', size: 0.9, height: 0.75, group: [1, 3], active: 'both', temper: 'tame', habitat: ['farm'], move: 'solo', perHa: 0.03, variations: ['brown and white', 'black', 'sandy'], anims: ['idle', 'sit', 'walk', 'trot', 'run'] },
  cat: { label: 'Village cat', class: 'mammal', size: 0.5, height: 0.42, group: [1, 2], active: 'both', temper: 'skittish', habitat: ['farm', 'roofs'], move: 'solo', perHa: 0.03, variations: ['tabby', 'black', 'ginger', 'grey'], anims: ['idle', 'sit', 'walk', 'trot'] },
  zebra: { label: 'Zebra', class: 'mammal', size: 2.3, height: 1.65, group: [4, 14], active: 'day', temper: 'skittish', habitat: ['open'], move: 'herd', perHa: 0.05, variations: ['plains', 'foal (small)'], anims: ['idle', 'graze', 'walk', 'trot', 'gallop'] },
  lion: { label: 'Lion', class: 'mammal', size: 2.4, height: 1.35, group: [1, 5], active: 'dusk', temper: 'hostile', habitat: ['open'], move: 'pack', perHa: 0.008, variations: ['male (mane)', 'lioness (a tint, no mane: needs her own model)'], anims: ['idle', 'walk', 'trot', 'run'] },
  llama: { label: 'Llama', class: 'mammal', size: 1.8, height: 1.8, group: [1, 6], active: 'day', temper: 'tame', habitat: ['farm', 'rocks'], move: 'herd', perHa: 0.03, variations: ['cream', 'brown', 'pied'], anims: ['idle', 'graze', 'walk', 'trot'] },
  reindeer: { label: 'Reindeer', class: 'mammal', size: 1.9, height: 1.7, group: [4, 20], active: 'both', temper: 'skittish', habitat: ['open'], move: 'herd', perHa: 0.05, variations: ['grey-brown', 'pale', 'calf (small)'], anims: ['idle', 'graze', 'walk', 'trot', 'gallop'] },
  warthog: { label: 'Warthog', class: 'mammal', size: 1.3, height: 0.85, group: [1, 5], active: 'day', temper: 'defensive', habitat: ['open'], move: 'herd', perHa: 0.04, variations: ['grey', 'piglet (small)'], anims: ['idle', 'root', 'walk', 'trot'] },
};
for (const [id, k] of Object.entries(NEW)) if (!D.kinds[id]) D.kinds[id] = { ...k, source: { kind: 'needs-paid' }, status: 'needs-paid', recommend: '' };
const put = (b, k, v) => { if (D.biomes[b] && !D.biomes[b][k]) D.biomes[b][k] = v; };
put('savanna', 'zebra', 'a'); put('savanna', 'lion', 'u'); put('savanna', 'warthog', 'c'); put('tropical_dry', 'warthog', 'u'); put('tropical_dry', 'zebra', 'u');
put('tundra', 'reindeer', 'c'); put('boreal_taiga', 'reindeer', 'u'); put('frostwood', 'reindeer', 'u'); put('snow_peaks', 'reindeer', 'r'); put('alpine_treeline', 'llama', 'r');
 put('meadow', 'donkey', 'r'); put('olive_grove', 'donkey', 'u'); put('mediterranean', 'donkey', 'r');

const byKind = {};
for (const [id, m] of Object.entries(R.models)) {
  if (m.young) continue;   // a young one (js/young.js) is not its kind's adult model
  const src = m.treat === 'cc0' || /CC0/.test(m.licence || '') ? 'cc0' : m.procedural ? 'procedural' : 'fal';
  (byKind[m.kind] ||= { fal: [], cc0: [], procedural: [] })[src].push({ id, file: m.file || m.source, role: m.role || 'scenery', dress: m.dress });
}
// animals drawn as a tint of another model
const TINT = { shadow_hound: ['wolf_fal', 'monster'], frost_fox: ['fa_fox', 'scenery'] };
for (const [kind, [model, role]] of Object.entries(TINT)) if (R.models[model]) (byKind[kind] ||= { fal: [], cc0: [], procedural: [] }).fal.push({ id: model, file: R.models[model].file, role, tint: true });
for (const [id, k] of Object.entries(D.kinds)) {
  const drawn = BIRD.includes(id) || k.source?.kind === 'procedural';
  const sets = byKind[id] || { fal: [], cc0: [], procedural: [] };
  const role = MONSTER.includes(id) ? 'monster' : FARM.includes(id) ? 'farm' : 'scenery';
  const regularFal = sets.fal.filter(m => m.role !== 'monster');
  const today = drawn ? 'procedural' : regularFal.length ? 'fal' : sets.cc0.length ? 'cc0' : sets.fal.length ? 'fal' : sets.procedural.length ? 'procedural' : 'none';
  const longTerm = drawn ? 'procedural' : 'fal';
  k.role = role;
  k.set = {
    today, longTerm,
    fal: sets.fal.map(m => ({ model: m.id, file: m.file, role: m.role, ...(m.dress ? { dress: m.dress } : {}) })),
    cc0: sets.cc0.map(m => ({ model: m.id, file: m.file, role: m.role })),
    procedural: drawn ? [{ file: k.source?.file || (BIRD.includes(id) ? 'faunakit/js/birds.js' : 'faunakit/js/critters.js') }] : sets.procedural.map(m => ({ model: m.id, file: m.file })),
  };
  if (!drawn) {
    if (today === 'fal') { const f = regularFal[0] || sets.fal[0]; k.source = { ...k.source, kind: 'fal', model: f.file, licence: 'ours (paid, fal.ai Tripo P1)' }; k.status = 'ready'; }
    else if (today === 'cc0') { k.source = { ...k.source, kind: 'quaternius' }; k.status = 'ready'; }
    else if (today === 'procedural') { const p = sets.procedural[0]; k.source = { kind: 'code', model: p.id, file: p.file, licence: 'ours (code)' }; k.status = 'ready'; k.recommend = `built in code here (T6, 2026-12-16): ${sets.procedural.map(m => m.id).join(', ')} — rigged to our four-leg rig; a fal model could still replace it.`; }
    else { k.status = 'needs-paid'; }
    if (today === 'fal') k.recommend = `fal.ai model (default for regular animals since 2026-11-30): ${regularFal.map(m => m.id).join(', ') || sets.fal.map(m => m.id).join(', ')}${sets.cc0.length ? `; free CC0 fallback: ${sets.cc0.map(m => m.id).join(', ')}` : ''}${sets.fal.some(m => m.role === 'monster') ? `; monster version: ${sets.fal.filter(m => m.role === 'monster').map(m => m.id).join(', ')}` : ''}.`;
  }
}
D._about = D._about.replace(/ Tracking \(2026-11-30\).*$/, '') + ' Tracking (2026-11-30): every kind has `role` (scenery | farm | monster) and `set` = { today, longTerm, fal: [models], cc0: [models], procedural: [files] } — written by faunakit/tools/set-tracking.mjs from data/rigs.json; fal.ai is the default for regular large animals where a model exists, free CC0 the fallback, our code the birds and small animals.';
writeFileSync(FA, JSON.stringify(D, null, 1) + '\n');
const count = s => Object.values(D.kinds).filter(k => k.set.today === s).length;
console.log(`today: fal ${count('fal')}, cc0 ${count('cc0')}, procedural ${count('procedural')}, none ${count('none')}`);
