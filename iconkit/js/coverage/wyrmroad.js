// Icon coverage adapter: Wyrmroad (read-only).
// Wyrmroad does not use the Icon Kit: it has one hand-drawn line icon set (js/ui/icons.js, lessons rule 17) and draws
// gear pictures from the worn 3D model (js/render/item-icons.js, rule 20). Reads: data/classes.json (each class's one
// spell, its Defend upgrades, the spells the spell charms give), data/items.json (gear: four slots since R3), js/ui/icons.js
// (which line glyphs exist), js/input/touch.js `BTNS` (the four buttons — Light, Heavy, Spell / Action, Defend; the
// same four are the keyboard / pad bar).
//
//   spell / move / button with its own line glyph   legacy (made for it, the game's simple line set — no kit art yet)
//   a missing glyph                                  generic (icons.js draws the "info" mark; a move falls back to
//                                                    the dodge / block glyph)
//   gear with a `look` part                          authored (drawn from the model it puts on you)
//   gear without one                                 generic (the slot outline)
import { arrayLiteral } from '../coverage.js';

const WR = 'prototypes/wyrmroad/';
export const sources = ['data/classes.json', 'data/items.json', 'js/ui/icons.js', 'js/input/touch.js', 'js/render/item-icons.js'];

export async function collect({ root, readJson, readText, importModule }) {
  const at = p => new URL(WR + p, root);
  const [classes, items, icons, touch] = await Promise.all([
    readJson(at('data/classes.json')), readJson(at('data/items.json')),
    importModule(at('js/ui/icons.js').href), readText(at('js/input/touch.js')),
  ]);
  const { icon, hasIcon } = icons;
  const entries = [], bars = {};
  const svg = name => size => `<span class="ikr-svgic" style="--s:${size}px">${icon(name)}</span>`;
  const glyphEntry = (base, name, glyph, fallback) => {
    const own = hasIcon(glyph);
    const shown = own ? glyph : fallback;
    return {
      ...base, source: own ? 'legacy' : 'generic', picture: `wr:${shown}`,
      why: own ? `its own line glyph "${glyph}"` : `no "${glyph}" glyph: shows ${fallback === 'info' ? 'the info mark' : `the "${fallback}" glyph`}`,
      draw: svg(shown),
    };
  };

  // the bar: the four buttons (touch.js BTNS; the Spell / Action button shows the class's spell, so it is listed there)
  const btns = (arrayLiteral(touch, 'BTNS') || []).filter(([a]) => a !== 'spell');
  const clsIds = Object.keys(classes.classes);
  for (const cls of clsIds) bars[`bar:${cls}`] = { name: `${classes.classes[cls].name} bar` };
  const allBars = clsIds.map(c => `bar:${c}`);
  for (const [a, label, ic] of btns) entries.push(glyphEntry({ id: `btn.${a}`, name: label, group: 'button', bars: allBars, sub: 'Action bar' }, label, ic, 'info'));

  for (const [cls, c] of Object.entries(classes.classes)) {
    // the class's one spell sits on the Spell / Action button (round 3)
    if (c.spell) { const S = classes.spells[c.spell] || {}; entries.push(glyphEntry({ id: c.spell, name: S.name || c.spell, group: 'spell', bars: [`bar:${cls}`], sub: `${c.name} · its spell` }, S.name, c.spell, 'info')); }
    // moves: the Defend upgrades by level (creator Class tab, level-up banner; the bar keeps the Defend button)
    for (const k of c.kit?.defend || []) {
      const on = k.on === 'block' ? 'block' : 'dodge';
      entries.push(glyphEntry({ id: `${cls}.${k.id}`, name: k.name, group: 'move', bars: [], sub: `${c.name} · ${on} upgrade, level ${k.level}` }, k.name, k.kind, on));
    }
  }
  // the other spells come from spell charms (R3: a trinket that makes the spell another one; on the Spell / Action button then)
  const classSpells = new Set(Object.values(classes.classes).map(c => c.spell));
  for (const [id, S] of Object.entries(classes.spells || {})) if (!classSpells.has(id)) entries.push(glyphEntry({ id, name: S.name || id, group: 'spell', bars: [], sub: 'from a spell charm (trinket)' }, S.name, id, 'info'));

  // gear: drawn from the worn model when the base has a look part
  for (const b of items.items || []) {
    const part = Object.values(b.look || {})[0];
    const has = !!part && !!part.id && part.id !== 'none';
    entries.push({
      id: b.id, name: b.name || b.id, group: 'item', bars: [], sub: [b.slot, b.set].filter(Boolean).join(' · '),
      source: has ? 'authored' : 'generic', picture: has ? `wr-model:${b.id}` : `wr:${b.slot || 'bag'}`,
      why: has ? `drawn from the worn model (${Object.keys(b.look)[0]}: ${part.id})` : `no model part: the "${b.slot || 'bag'}" outline`,
      // the review page shows the line outline the game shows until its model picture is rendered
      draw: svg(b.slot || 'bag'),
    });
  }
  const notes = ['Gear pictures are rendered from the 3D model in the game; this page shows the slot outline the game shows until then.'];
  if (!btns.length) notes.push('Could not read the touch buttons (touch.js BTNS) — buttons are missing from this list.');
  return { entries, bars, notes, sources };
}

export default { id: 'wyrmroad', sources, collect };
