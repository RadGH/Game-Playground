// F4 (Far Wilds, 2026-12-28): every Oathwild spell read into Spell Kit PARTS (js/spellparts.js) — the look the kit
// builds for it, with each talent that changes it (a talent that adds bolts, a radius, a burst, a status… changes the
// parts, so the look), which Far Wilds button it sits on, and the spells a player could mistake for each other.
// Writes data/parts-catalogue.json (`spell-parts-catalogue/1`): the coverage page (coverage/) reads it, games read its
// `variants` so two spells with the same parts never share a flourish. Safe to run again:
//   node avatar-3d/spellkit/tools/parts-catalogue.mjs        (also data/parts-variants.json: just the flourishes, for games)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, partsKey, assignVariants, alikePairs, composeLook, paletteOf, toHex } from '../js/spellparts.js';
import { validateVisuals } from '../js/schema.js';

const HERE = dirname(fileURLToPath(import.meta.url)), KIT = join(HERE, '..'), PG = join(KIT, '..', '..'), OW = join(PG, 'prototypes', 'oathwild'), FW = join(PG, 'prototypes', 'farwilds');
const json = p => JSON.parse(readFileSync(p, 'utf8'));
const { bootRules } = await import(pathToFileURL(join(OW, 'js', 'rules', 'boot.js')).href);
const { spellRow } = await import(pathToFileURL(join(OW, 'js', 'rules', 'spells.js')).href);
const rules = await bootRules({ seed: 1 });
const lib = json(join(KIT, 'data', 'parts.json'));
const visuals = json(join(KIT, 'data', 'visuals.json')).visuals;
const classes = json(join(OW, 'data', 'classes.json')).classes;
const loadouts = json(join(FW, 'data', 'loadouts.json')).classes;

const taughtBy = {}, mods = {};
for (const [cls, c] of Object.entries(classes)) {
  for (const n of c.nodes || []) if (n.kind === 'spell' && !(n.rank > 1)) (taughtBy[n.spell] ||= []).push({ cls, level: n.level });
  for (const n of c.nodes || []) if (n.kind === 'mod') { const t = (c.nodes || []).find(x => x.id === n.on); if (t?.spell) (mods[t.spell] ||= []).push({ id: n.id, name: n.name, change: n.change, cls }); }
}
const slotOf = {};
for (const [cls, L] of Object.entries(loadouts)) for (const k of ['finisher', 'tap', 'hold', 'ult']) if (L[k]) (slotOf[L[k]] ||= []).push({ cls, slot: k });
const ULT = new Set(Object.values(loadouts).map(L => L.ult).filter(Boolean));

const ids = Object.keys(rules.spells).sort();
const base = ids.map(id => partsOf(spellRow(rules, id, { rank: 1 }), { id, ultimate: ULT.has(id), lib, variant: 0 }));
const variants = assignVariants(base);
const spells = {};
const all = [];
const problems = [];
const looks = new Set();
for (const id of ids) {
  const row = spellRow(rules, id, { rank: 1 });
  const p = partsOf(row, { id, ultimate: ULT.has(id), lib, variant: variants[id] });
  all.push(p);
  const { id: vid, def } = composeLook(p, { visuals, lib });
  looks.add(vid);
  for (const pr of validateVisuals({ visuals: { ...visuals, [vid]: def } }).filter(s => s.startsWith(vid))) problems.push(`${id}: ${pr}`);
  const pal = paletteOf(p, lib);
  // each talent that changes the spell: its parts with that talent learned (the look changes when the parts do)
  const talents = (mods[id] || []).map(m => {
    const r2 = spellRow(rules, id, { rank: 1, mods: [m] });
    const q = partsOf(r2, { id, ultimate: ULT.has(id), lib, variant: variants[id] });
    const changed = ['delivery', 'element', 'size', 'impact', 'count', 'statuses'].filter(k => JSON.stringify(q[k]) !== JSON.stringify(p[k]));
    return { node: `${m.cls}/${m.id}`, name: m.name, key: partsKey(q), changed, parts: { delivery: q.delivery, element: q.element, size: q.size, impact: q.impact, count: q.count, statuses: q.statuses } };
  });
  spells[id] = {
    name: row.name, element: row.element, shape: row.shape, key: partsKey(p), visual: vid, donor: def.parts.donor,
    parts: { delivery: p.delivery, element: p.element, size: p.size, sizeIndex: p.sizeIndex, R: p.R, impact: p.impact, count: p.count, statuses: p.statuses, theme: p.theme, power: p.power, ultimate: p.ultimate, wide: p.wide, spin: p.spin, variant: p.variant },
    palette: Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, toHex(v)])),
    classes: taughtBy[id] || [], farwilds: slotOf[id] || [], talents,
    shape0: { radius: row.radius || null, reach: row.reach || null, arc: row.arc || null, range: row.range || null, width: row.width || null, repeats: row.repeats || null, repeatEvery: row.repeatEvery || null, delay: row.delay || null, explode: row.explode?.radius || null, channel: !!row.channel },
  };
}
const pairs = alikePairs(all, 0.9);
const out = {
  format: 'spell-parts-catalogue/1',
  _doc: 'Every Oathwild spell as Spell Kit parts (F4, written by tools/parts-catalogue.mjs from the game rules — do not hand-edit). key = the look; variants = each spell\'s flourish (same parts never share one); talents = each talent that changes the spell, with what it changes in the look; farwilds = the class buttons it sits on in Far Wilds by default; alike = pairs a player could mistake for each other (score 0.9+).',
  counts: { spells: ids.length, looks: looks.size, keys: new Set(all.map(partsKey)).size, alike: pairs.length, talentChanges: Object.values(spells).reduce((n, s) => n + s.talents.filter(t => t.changed.length).length, 0) },
  variants, spells, alike: pairs,
};
writeFileSync(join(KIT, 'data', 'parts-catalogue.json'), JSON.stringify(out, null, 1) + '\n');
// the games need only the flourish per spell (a small file for phones)
writeFileSync(join(KIT, 'data', 'parts-variants.json'), JSON.stringify({ format: 'spell-parts-variants/1', _doc: 'Each spell\'s flourish (tools/parts-catalogue.mjs): spells with close parts never share one.', variants }) + '\n');
console.log(out.counts, problems.length ? problems.slice(0, 20) : 'all looks valid');
if (problems.length) process.exitCode = 1;
