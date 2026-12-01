#!/usr/bin/env node
// Write data/rigs.json rows for every finished Fauna Kit fal animal (avatar-3d/fal/models/final/fa-*.glb).
//   node faunakit/tools/set-rows.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const F = new URL('../data/rigs.json', import.meta.url), FAL = new URL('../../avatar-3d/fal/', import.meta.url);
const R = JSON.parse(readFileSync(F, 'utf8'));
// id: [label, matrix kind, height to the top (m), hip / withers (m), role, style]
export const SET = {
  'fa-cow': ['Cow', 'cow', 1.5, 0.95, 'farm'], 'fa-bull': ['Bull', 'bull', 1.65, 1.05, 'farm'], 'fa-ox': ['Ox', 'bull', 1.75, 1.1, 'farm'],
  'fa-pig': ['Pig', 'pig', 0.85, 0.5, 'farm'], 'fa-sheep': ['Sheep', 'sheep', 1.0, 0.6, 'farm'], 'fa-ram': ['Ram', 'sheep', 1.05, 0.62, 'farm'],
  'fa-goat': ['Goat', 'goat', 1.0, 0.62, 'farm'], 'fa-donkey': ['Donkey', 'donkey', 1.35, 0.85, 'farm'], 'fa-pony': ['Pony', 'horse', 1.3, 0.8, 'farm'],
  'fa-dog': ['Village dog', 'dog', 0.75, 0.45, 'farm'], 'fa-cat': ['Village cat', 'cat', 0.42, 0.24, 'farm'],
  'fa-stag': ['Red deer stag', 'deer', 2.0, 1.05, 'scenery'], 'fa-doe': ['Red deer doe', 'deer', 1.45, 0.9, 'scenery'],
  'fa-elk': ['Elk', 'elk', 2.6, 1.35, 'scenery'], 'fa-moose': ['Moose', 'elk', 2.7, 1.5, 'scenery'], 'fa-fox': ['Red fox', 'fox', 0.6, 0.36, 'scenery'],
  'fa-wolf': ['Grey wolf', 'wolf', 1.05, 0.72, 'scenery'], 'fa-boar': ['Wild boar', 'boar', 0.95, 0.6, 'scenery'], 'fa-bear': ['Brown bear', 'bear', 1.4, 0.95, 'scenery'],
  'fa-antelope': ['Antelope', 'antelope', 1.3, 0.75, 'scenery'], 'fa-ibex': ['Ibex', 'ibex', 1.4, 0.8, 'scenery'], 'fa-mountain-goat': ['Mountain goat', 'goat', 1.3, 0.8, 'scenery'],
  'fa-yak': ['Yak', 'yak', 1.9, 1.1, 'scenery'], 'fa-mammoth': ['Mammoth', 'mammoth', 3.6, 2.0, 'scenery'], 'fa-zebra': ['Zebra', 'zebra', 1.65, 1.1, 'scenery'],
  'fa-lion': ['Lion', 'lion', 1.35, 0.95, 'scenery'], 'fa-warthog': ['Warthog', 'warthog', 0.85, 0.55, 'scenery'], 'fa-badger': ['Badger', 'badger', 0.4, 0.22, 'scenery'],
  'fa-raccoon': ['Raccoon', 'raccoon', 0.45, 0.25, 'scenery'], 'fa-otter': ['Otter', 'otter', 0.35, 0.2, 'scenery'], 'fa-fey-deer': ['Fey deer', 'fey_deer', 1.8, 1.0, 'scenery'],
  'fa-lioness': ['Lioness', 'lion', 1.15, 0.9, 'scenery'], 'fa-polar-bear': ['Polar bear', 'bear', 1.55, 1.05, 'scenery'], 'fa-musk-ox': ['Musk ox', 'yak', 1.5, 1.05, 'scenery'],
  'fa-wild-horse': ['Wild horse', 'horse', 1.6, 1.15, 'scenery'], 'fa-llama': ['Llama', 'llama', 1.8, 0.95, 'farm'], 'fa-reindeer': ['Reindeer', 'reindeer', 1.7, 1.0, 'scenery'],
};
let n = 0;
for (const [id, [label, kind, height, hip, role]] of Object.entries(SET)) {
  const file = `avatar-3d/fal/models/final/${id}.glb`;
  if (!existsSync(new URL(`models/final/${id}.glb`, FAL))) continue;
  // id fa_<name>: never the same id as an older model (the fal monsters are <name>_fal)
  R.models['fa_' + id.replace(/^fa-/, '').replace(/-/g, '_')] = { label: `fal.ai ${label.toLowerCase()}`, kind, file, rig: 'quad_rig', height, hip, style: {}, licence: 'ours (paid, fal.ai Tripo P1)', cost: 0.5, role, set: 'fauna' };
  n++;
}
writeFileSync(F, JSON.stringify(R, null, 1) + '\n');
console.log(n + ' rows');
