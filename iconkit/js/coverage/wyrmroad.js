// Icon coverage adapter: Wyrmroad (read-only). Rewritten R5 (2026-12-16) on the oathwild.js pattern: Wyrmroad now
// shows the Icon Kit's PAINTED pictures for everything a player presses or picks (its js/ui/pictures.js) through its
// own map, data/ability-maps/wyrmroad.json: the four buttons (Light, Heavy, the Defend kind, the spell), every spell
// (class spells and the ones spell charms give), every Defend upgrade, every charm's change; gear pictures are drawn
// from the Tabard model the piece puts on a hero and baked ahead (Wyrmroad tools/item-icons.mjs → img/items/, listed
// in data/item-icons.json); a trinket is the painting of what it does or of its jewellery (the map's `jewellery`).
// Reads: data/classes.json, data/items.json, data/item-icons.json, js/input/touch.js `BTNS`, this kit's map file.
//
//   a mapped painting (ability library / painted jewellery)   authored
//   gear with a baked picture from its own model               authored
//   gear drawn in the page (no baked picture yet)              legacy (the line outline shows until it is drawn)
//   nothing mapped                                             generic (the game's line glyph)
import { arrayLiteral } from '../coverage.js';

const WR = 'prototypes/wyrmroad/';
export const sources = ['data/classes.json', 'data/items.json', 'data/item-icons.json', 'js/input/touch.js', 'iconkit/data/ability-maps/wyrmroad.json'];

export async function collect({ kit, root, readJson, readText }) {
  const at = p => new URL(WR + p, root);
  const [classes, items, baked, touch, wmap, kitItems] = await Promise.all([
    readJson(at('data/classes.json')), readJson(at('data/items.json')), Promise.resolve().then(() => readJson(at('data/item-icons.json'))).catch(() => ({ icons: {} })),
    readText(at('js/input/touch.js')), readJson(new URL('iconkit/data/ability-maps/wyrmroad.json', root)), readJson(new URL('iconkit/data/items.json', root)),
  ]);
  const map = wmap.map || {}, jewel = wmap.jewellery || {};
  const kitRec = new Map((kitItems.items || []).map(r => [r.id, r]));
  const entries = [], bars = {};
  const img = (src, round = '22%') => size => `<img src="${src}" width="${size}" height="${size}" style="border-radius:${round};display:block" alt="">`;
  const painting = id => { const lib = map[id], g = lib && kit.glyph(`ability:${lib}`); return g ? { lib, url: kit.url(g.file) } : null; };
  const row = (base, id, name) => {
    const p = painting(id);
    return p ? { ...base, source: 'authored', picture: `ability:${p.lib}`, why: `painted "${p.lib}" (ability library, Wyrmroad's map)`, draw: img(p.url) }
      : { ...base, source: 'generic', picture: `wr:${id}`, why: `no painting mapped for "${id}" (the line glyph shows)` };
  };
  const clsIds = Object.keys(classes.classes);
  for (const cls of clsIds) bars[`bar:${cls}`] = { name: `${classes.classes[cls].name} buttons` };
  const allBars = clsIds.map(c => `bar:${c}`);

  // the four buttons (touch.js BTNS; the keyboard / pad bar is the same four). Spell / Action shows the class's spell.
  const btns = arrayLiteral(touch, 'BTNS') || [];
  for (const [a, label] of btns) {
    if (a === 'spell') continue;
    if (a === 'defend') {
      // Block with a shield / buckler / ward, Dodge without: both are drawn on the Defend button
      entries.push(row({ id: 'btn.defend.block', name: 'Block', group: 'button', bars: allBars, sub: 'Defend button (shield, buckler, ward)' }, 'defend.block'));
      entries.push(row({ id: 'btn.defend.dodge', name: 'Dodge', group: 'button', bars: allBars, sub: 'Defend button (no shield)' }, 'defend.dodge'));
    } else entries.push(row({ id: `btn.${a}`, name: label, group: 'button', bars: allBars, sub: 'Action button' }, `btn.${a}`));
  }
  for (const [cls, c] of Object.entries(classes.classes)) {
    if (c.spell) { const S = classes.spells[c.spell] || {}; entries.push(row({ id: c.spell, name: S.name || c.spell, group: 'spell', bars: [`bar:${cls}`], sub: `${c.name} · its spell (Spell / Action button)` }, c.spell)); }
    for (const k of c.kit?.defend || []) entries.push(row({ id: `${cls}.${k.id}`, name: k.name, group: 'move', bars: [], sub: `${c.name} · ${k.on} upgrade, level ${k.level}` }, k.id));
  }
  const classSpells = new Set(Object.values(classes.classes).map(c => c.spell));
  for (const [id, S] of Object.entries(classes.spells || {})) if (!classSpells.has(id)) entries.push(row({ id, name: S.name || id, group: 'spell', bars: [], sub: 'from a spell charm (trinket): on the Spell / Action button then' }, id));

  // gear
  for (const b of items.items || []) {
    const base = { id: b.id, name: b.name || b.id, group: 'item', bars: [], sub: [b.slot, b.set].filter(Boolean).join(' · ') };
    if (b.slot === 'trinket') {
      const key = b.spell || (b.mod?.id && 'mod.' + b.mod.id) || (b.effect?.id && 'effect.' + b.effect.id);
      const p = key && painting(key);
      if (p) { entries.push({ ...base, source: 'authored', picture: `ability:${p.lib}`, why: `the painting of what it does ("${p.lib}")`, draw: img(p.url) }); continue; }
      const rec = kitRec.get(jewel[b.look?.accessory?.id]);
      if (rec?.file) { entries.push({ ...base, source: 'authored', picture: `kit:${rec.id}`, why: `painted jewellery: ${rec.name} (its ${b.look.accessory.id})`, draw: img(kit.url(rec.file), '0') }); continue; }
      entries.push({ ...base, source: 'generic', picture: 'wr:trinket', why: 'no painting for it: the trinket outline' });
      continue;
    }
    const f = baked?.icons?.[b.id];
    if (f) entries.push({ ...base, source: 'authored', picture: `wr-model:${b.id}`, why: 'drawn from the Tabard model it puts on a hero (baked: img/items)', draw: img(new URL(WR + f.file, root).href, '0') });
    else if (b.look) entries.push({ ...base, source: 'legacy', picture: `wr-model:${b.id}`, why: 'drawn from its model in the page (not baked yet): the line outline shows until then' });
    else entries.push({ ...base, source: 'generic', picture: `wr:${b.slot || 'bag'}`, why: 'no model part: the slot outline' });
  }
  const notes = ['Pictures are the Icon Kit\'s paintings and Tabard renders exactly as Wyrmroad shows them (its js/ui/pictures.js, js/render/item-icons.js).'];
  if (!btns.length) notes.push('Could not read the touch buttons (touch.js BTNS) — buttons are missing from this list.');
  return { entries, bars, notes, sources };
}

export default { id: 'wyrmroad', sources, collect };
