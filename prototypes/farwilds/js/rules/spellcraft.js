// Far Wilds F5 — spellcrafting. Pure. The ONE reader of data/spellcraft.json.
//
// A spell is built from the Spell Kit's parts (delivery, element, size, effect, flourish) into a real Oathwild spell row:
// each delivery starts from one of Oathwild's own spells (its shape, range and timings), then takes the element, its size
// (one of its numbers scaled) and the effect (a status, a push, a drain). Damage, mana and wait come from one budget
// (delivery × size × effect), so a big spell hits wider for less each and costs more. The row is put into Oathwild's
// spell catalogue (rules.spells, in memory) under a slot id, with a hidden free talent node in every class pointing at
// it, so Oathwild's castRow, the sim and the loadout treat it like any spell the hero knows; the Spell Kit draws it from
// the same row's parts (the flourish is its look variant).
//
//   installSpellcraft(rules, D)               the slot spells + hidden nodes (once, at boot)
//   craftedState(fw)                          fw.spells: { list: [recipe | null] × slots }
//   SLOT_IDS(D)                               ['fwcraft_1', …]
//   recipeRow(rules, D, recipe)               → the spell row a recipe makes (pure, before the hero's power)
//   numbersOf(rules, D, recipe)               → { mult, mp, cooldown, size: metres, name } for the screen
//   choices(D, { tower })                     → what may be picked: deliveries, the sizes each allows, elements, effects, flourishes
//   craftRefusal(rules, D, char, recipe, { tower, place }) / craftSpell(rules, D, char, slot, recipe, opts)
//   applyCrafted(rules, D, char)              → the hero's recipes into the catalogue + the current class's nodes
//   variantOf(D, recipe)                      → 0-7 (the Spell Kit look variant)
import { castingLayer } from './casting.js';
import { spellRow } from '../../../oathwild/js/rules/spells.js';

const SC = D => D.spellcraft;
export const SLOT_IDS = D => Array.from({ length: SC(D).slots }, (_, i) => `fwcraft_${i + 1}`);
export const nodeIdOf = k => `fw-spellcraft-${k + 1}`;
const clone = o => JSON.parse(JSON.stringify(o));
const r2 = v => Math.round(v * 100) / 100;

export function craftedState(fw) {
  const s = (fw.spells ||= {});
  s.list ||= [];
  return s;
}

export function choices(D, { tower = false } = {}) {
  const sizesAll = Object.keys(SC(D).sizes);
  return {
    deliveries: Object.entries(SC(D).deliveries).map(([id, d]) => ({ id, name: d.name, about: d.about, sizes: (d.sizes || sizesAll).filter(s => tower || !SC(D).sizes[s].tower), locked: (d.sizes || sizesAll).filter(s => !tower && SC(D).sizes[s].tower) })),
    elements: Object.entries(SC(D).elements).map(([id, e]) => ({ id, name: e.name })),
    effects: Object.entries(SC(D).effects).map(([id, e]) => ({ id, name: e.name, about: e.about })),
    flourishes: SC(D).flourishes.map((name, i) => ({ id: i, name })),
    sizes: Object.entries(SC(D).sizes).map(([id, s]) => ({ id, name: s.name, tower: !!s.tower })),
  };
}

export function defaultRecipe(D) { return { delivery: 'lob', element: 'fire', size: 'medium', effect: 'burst', flourish: 0, name: '' }; }

/** A recipe made valid: a size its delivery allows (the nearest), known parts. */
export function cleanRecipe(D, r) {
  const d0 = defaultRecipe(D), out = { ...d0, ...(r || {}) };
  if (!SC(D).deliveries[out.delivery]) out.delivery = d0.delivery;
  if (!SC(D).elements[out.element]) out.element = d0.element;
  if (!SC(D).effects[out.effect]) out.effect = d0.effect;
  const D2 = SC(D).deliveries[out.delivery], allowed = D2.sizes || Object.keys(SC(D).sizes);
  if (!allowed.includes(out.size)) out.size = allowed.includes('medium') ? 'medium' : allowed[0];
  out.flourish = Math.max(0, Math.min(7, out.flourish | 0));
  out.name = String(out.name || '').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 22);
  return out;
}

export function autoName(D, r) {
  const sw = SC(D).sizeWords[r.size] || '', ew = SC(D).elements[r.element].word, dw = SC(D).deliveryWords[r.delivery];
  return [sw, ew, dw].filter(Boolean).join(' ');
}

function setPath(o, path, v) { const k = path.split('.'); let t = o; for (let i = 0; i < k.length - 1; i++) t = (t[k[i]] ||= {}); t[k[k.length - 1]] = v; }

/** The Oathwild spell row a recipe makes (rank 1, before the hero's class power and Far Wilds' spell power). */
export function recipeRow(rules, D, recipe) {
  const r = cleanRecipe(D, recipe), d = SC(D).deliveries[r.delivery], s = SC(D).sizes[r.size], e = SC(D).effects[r.effect];
  const row = clone(rules.spells[d.from]?.base || spellRow(rules, d.from, { rank: 1 }) || {});
  delete row.id; delete row.rank; delete row.maxRank; delete row.mods; delete row.castPower; delete row.talents; delete row.desc;
  row.name = r.name || autoName(D, r);
  row.element = r.element;
  // the size: one of the delivery's numbers (its burst, reach, ring, pool or storm), and a pool's lasting ground with it
  if (d.sizeField) {
    const base = d.sizeBase ?? SC(D).sizeBase[d.sizeField] ?? 6;
    const v = r2(base * s.k);
    setPath(row, d.sizeField, v);
    if (row.place?.radius) row.place.radius = v;
  }
  row.mult = r2(d.mult * s.mult * e.mult);
  if (row.place?.strike?.mult) row.place.strike.mult = r2(row.place.strike.mult * s.mult * e.mult);
  row.mp = Math.max(1, Math.round(d.mp * s.mp * e.mp));
  row.cooldown = Math.round(d.cooldown * s.cooldown * e.cooldown * 10) / 10;
  // the effect: what it carries to where it lands
  // (the catalogue's raw rows carry `status` / `statuses`, which Oathwild's spellRow turns into `applies`)
  delete row.status; delete row.stack;
  row.statuses = (e.applies || []).map(x => ({ id: x.id, ...(x.over || {}) }));
  delete row.applies;
  if (e.knock) row.knock = { ...(row.knock || {}), ...e.knock }; else if (row.knock?.down) row.knock = { push: row.knock.push || 2 };
  if (e.leech) row.leech = e.leech; else delete row.leech;
  if (r.delivery === 'chain') row.chain = true;            // (the Spell Kit draws it as a chain in any element; the sim never reads it)
  if (r.delivery === 'lob' && !row.explode) row.explode = { radius: SC(D).sizeBase['explode.radius'] * s.k };
  row.fwCrafted = { ...r };
  return row;
}

/** (char: as this hero casts it — js/rules/casting.js: mana and a cast time in place of a wait) */
export function numbersOf(rules, D, recipe, char = null) {
  const r = cleanRecipe(D, recipe), raw = recipeRow(rules, D, r), row = char ? castingLayer(D, rules, char, raw) : raw, d = SC(D).deliveries[r.delivery];
  const size = d.sizeField ? d.sizeField.split('.').reduce((o, k) => o?.[k], row) : null;
  return { name: row.name, mult: row.mult, mp: row.mp, cooldown: row.cooldown, size, range: row.range || row.reach || null, row };
}
export const variantOf = (D, recipe) => cleanRecipe(D, recipe).flourish;

/** The slot spells (a plain stand-in until a hero makes one) and a hidden free node in every class for each slot. */
export function installSpellcraft(rules, D) {
  if (rules.fwSpellcraft) return;
  const ids = SLOT_IDS(D);
  ids.forEach(id => putSpell(rules, D, id, defaultRecipe(D)));
  for (const def of Object.values(rules.data.classes.classes)) {
    if (!Array.isArray(def.nodes)) continue;
    ids.forEach((spell, k) => { if (!def.nodes.some(n => n.id === nodeIdOf(k))) def.nodes.push({ id: nodeIdOf(k), kind: 'spell', spell, name: 'Crafted spell', free: true, level: 99999, cost: 0, fwHidden: true }); });
  }
  rules.fwSpellcraft = true;
}
function putSpell(rules, D, id, recipe) {
  const row = recipeRow(rules, D, recipe);
  rules.spells[id] = { id, source: 'farwilds', dropped: [], base: row, ranks: [{}] };
}

export function craftRefusal(rules, D, char, recipe, { place = null } = {}) {
  if ((char.level || 1) < SC(D).minLevel) return `Spellcrafting opens at level ${SC(D).minLevel}.`;
  if (place && place !== 'town') return 'Spells are shaped at a trainer in a town.';
  const r = cleanRecipe(D, recipe);
  if (SC(D).sizes[r.size].tower && !recipe.tower) return `${SC(D).sizes[r.size].name} spells need the mage tower in Hearthstead.`;
  if ((char.gold || 0) < goldOf(D, char)) return `It costs ${goldOf(D, char)} gold.`;
  return null;
}
export const goldOf = (D, char) => Math.round(SC(D).gold * (1 + (char.level || 1) / 10));

/** Make a spell into a slot (0-based): pays, keeps the recipe, puts it in the catalogue and the hero's class. */
export function craftSpell(rules, D, char, slot, recipe, { tower = false, place = 'town' } = {}) {
  const why = craftRefusal(rules, D, char, { ...recipe, tower }, { place }); if (why) return { ok: false, why };
  if (!(slot >= 0 && slot < SC(D).slots)) return { ok: false, why: 'Pick a slot.' };
  const r = cleanRecipe(D, recipe);
  craftedState(char.fw).list[slot] = r;
  char.gold = (char.gold || 0) - goldOf(D, char);
  applyCrafted(rules, D, char);
  return { ok: true, id: SLOT_IDS(D)[slot], recipe: r, numbers: numbersOf(rules, D, r) };
}

/** The hero's recipes into the catalogue, and the current class's hidden nodes owned for the slots that hold one. */
export function applyCrafted(rules, D, char) {
  installSpellcraft(rules, D);
  const list = craftedState(char.fw).list, ids = SLOT_IDS(D), cls = char.fw.cls;
  char.nodes ||= {};
  ids.forEach((id, k) => {
    const r = list[k];
    putSpell(rules, D, id, r || defaultRecipe(D));
    const key = `${cls}/${nodeIdOf(k)}`;
    if (r) char.nodes[key] = 1; else delete char.nodes[key];
  });
  return ids.filter((id, k) => list[k]);
}
export const isCrafted = (D, id) => SLOT_IDS(D).includes(id);
