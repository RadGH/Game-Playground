// Copies the Twenty Ages packs we use into assets/models/ta/ (only the models named in js/data/looks.js stay in the manifest).
//   node tools/borrow.mjs
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'; import { LOOKS } from '../js/data/looks.js';
const from = new URL('../../twentyages/assets/models/', import.meta.url), to = new URL('../assets/models/ta/', import.meta.url); mkdirSync(to, { recursive: true });
const man = JSON.parse(readFileSync(new URL('manifest.json', from))), rigs = JSON.parse(readFileSync(new URL('rigs.json', from))), out = {}, add = id => { const m = man[id]; if (!m) throw new Error('Twenty Ages has no ' + id); out[id] = m; if (m.same) add(m.same); };
for (const l of Object.values(LOOKS)) if (!l.src) add(l.of);
const packs = new Set(Object.values(out).map(m => m.pack).filter(Boolean)), keep = new Set([...packs].map(p => p + '.glb').concat('manifest.json', 'rigs.json', 'rigs.bin', 'atlas.png', 'atlas.webp')); for (const p of packs) copyFileSync(new URL(p + '.glb', from), new URL(p + '.glb', to)); for (const f of ['rigs.bin', 'atlas.png']) copyFileSync(new URL(f, from), new URL(f, to));
for (const f of readdirSync(to)) if (!keep.has(f)) unlinkSync(new URL(f, to)); writeFileSync(new URL('rigs.json', to), JSON.stringify(rigs)); writeFileSync(new URL('manifest.json', to), JSON.stringify(out, null, 1)); console.log(Object.keys(out).length, 'models,', packs.size, 'packs:', [...packs].join(' '));
