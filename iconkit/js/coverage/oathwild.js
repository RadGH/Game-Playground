// Icon coverage adapter: Oathwild (read-only).
// Reads: its class trees (data/classes.json), its spell catalogue (js/rules/spells.js over the files js/rules/data.js
// names), its item bases (the borrowed Emberveil items.json: weapons, armour, potions), its own icon module
// (js/client/ui/icons.js: the button and line glyphs) and the HUD's window-button list (js/client/play/hud.js `WINS`).
// It draws nothing itself: every picture comes from the Icon Kit exactly as the game asks for it
// (spells: hairline ring in the class colour; passives: the passive look; items: the square item frame).
import { kitSpellSource, kitItemSource, arrayLiteral } from '../coverage.js';

const OW = 'prototypes/oathwild/';
/** Oathwild's look for spells (icons.js OW_LOOK). */
const OW_LOOK = { frame: 'hairline', frameColor: 'class', shape: 'circle', game: 'oathwild' };   // game: its ability map (round 4)
/** A training / weapon-mastery node shows that weapon's item picture (mirrors icons.js TRAIN_ITEM). */
const TRAIN_ITEM = { dagger: 'item-dagger', sword: 'item-sword', axe: 'item-battleaxe', mace: 'item-iron-mace', spear: 'item-spear', staff: 'item-staff', twohand: 'item-sword2h', bow: 'item-bow', crossbow: 'item-crossbow', wand: 'item-wand', scepter: 'item-scepter', orb: 'item-orb', tome: 'item-tome', leather: 'item-light-chest', mail: 'item-medium-chest', plate: 'item-heavy-chest', shield: 'item-shield', dualWield: 'item-sword', cloth: 'item-cloth-chest', light: 'item-light-chest', medium: 'item-medium-chest', heavy: 'item-heavy-chest', javelin: 'item-javelin' };
/** weapon masteries (win-classes.js KINDS): a passive with `<kind>Pct` shows that weapon */
const MASTERY = ['dagger', 'sword', 'axe', 'mace', 'spear', 'staff', 'twohand', 'bow', 'crossbow', 'wand', 'scepter'];

export const sources = ['data/classes.json', 'data/spells.json', 'js/rules/spells.js', 'emberveil/data/items.json', 'data/armour-sets.json', 'js/client/ui/icons.js', 'js/client/play/hud.js'];

export async function collect({ kit, root, readJson, readText, importModule }) {
  const at = p => new URL(p, root);
  const [{ rulesDataUrl }, { buildCatalog }, owIcons, gameIcons] = await Promise.all([
    importModule(at(OW + 'js/rules/data.js').href),
    importModule(at(OW + 'js/rules/spells.js').href),
    importModule(at(OW + 'js/client/ui/icons.js').href),
    importModule(at('icons/js/game-icons.js').href),
  ]);
  const data = {};
  await Promise.all(['skills', 'tvSkills', 'tvClasses', 'spells', 'classes', 'items'].map(async k => { data[k] = await readJson(rulesDataUrl(k)); }));
  const cat = buildCatalog({ data });
  const classes = data.classes.classes;
  const entries = [], bars = {};
  const spellRow = id => (cat[id] ? { id, ...cat[id].base } : null);
  const draw = spec => size => kit.iconHtml({ ...spec, size });

  // ---- spells, per class (each class's action bar holds its own spells + the healing draught) ----
  for (const [cls, c] of Object.entries(classes)) {
    const bar = `bar:${cls}`;
    bars[bar] = { name: `${c.name} action bar` };
    const seen = new Set();
    for (const n of c.nodes || []) {
      if (n.kind !== 'spell' || seen.has(n.spell)) continue;
      seen.add(n.spell);
      const row = spellRow(n.spell);
      if (!row) { entries.push({ id: n.spell, name: n.spell, group: 'spell', source: 'legacy', picture: `old:${n.spell}`, bars: [bar], why: 'not in the catalogue: the old medallion', sub: c.name, cls }); continue; }
      const s = kitSpellSource(kit, row, cls, OW_LOOK);
      entries.push({ id: n.spell, name: row.name || n.spell, group: 'spell', source: s.source, picture: s.picture, bars: [bar], why: s.why, sub: `${c.name} · level ${n.level ?? 1}`, cls, draw: draw({ ...s.pick.spec, state: 'ready' }) });
    }
    // ---- passives, training and modifiers: never pressed, never on a bar ----
    for (const n of c.nodes || []) {
      if (n.kind === 'spell') continue;
      const mastery = n.kind === 'passive' && MASTERY.find(k => n.mods?.[`${k}Pct`]);
      const train = n.kind === 'prof' ? (n.grants?.[0] === 'twohand' ? 'twohand' : n.grants?.[0]) : mastery || null;
      let s;
      if (n.kind === 'mod' && spellRow(n.on)) s = kitSpellSource(kit, spellRow(n.on), cls, OW_LOOK), s.why = `the spell it changes — ${s.why}`;
      else if (train && kit.glyph(TRAIN_ITEM[train])) {
        const g = kit.glyph(TRAIN_ITEM[train]);
        const painted = !!g.file && !/\.svg$/i.test(g.file);
        s = { source: painted ? 'authored' : 'legacy', picture: `kit:${g.id}`, why: `${g.name}: the ${train} it trains`, pick: { spec: { ...kit.iconFor({ name: n.name, mechanic: 'buff' }, cls, OW_LOOK).spec, glyph: g.id, glow: null } } };
      } else {
        // a passive's name says its element ("Fire Study"); else physical (icons.js passiveIcon)
        const w = String(n.name || '').toLowerCase().split(/[^a-z]+/), els = kit.data.themes.elements;
        const element = Object.keys(els).find(e => w.includes(e) || (els[e].words || []).some(x => w.includes(x))) || 'physical';
        s = kitSpellSource(kit, { name: n.name, mechanic: 'buff', element }, cls, OW_LOOK);
      }
      const what = { passive: mastery ? 'Weapon mastery' : 'Passive', prof: 'Training', mod: 'Modifier' }[n.kind] || n.kind;
      entries.push({ id: `${cls}.${n.id}`, name: n.name || n.id, group: 'passive', source: s.source, picture: s.picture, bars: [], why: s.why, sub: `${c.name} · ${what}`, cls, draw: draw({ ...s.pick.spec, state: 'passive' }) });
    }
  }

  // ---- items: every weapon, armour and potion base the game can drop or sell ----
  const it = data.items;
  for (const [key, b] of [...Object.entries(it.weaponBases || {}), ...Object.entries(it.armorBases || {})]) {
    const item = { baseKey: key, subtype: b.subtype, slot: b.slot || (b.type === 'weapon' ? 'weapon' : ''), type: b.type, name: b.name, isShield: b.slot === 'offhand' && /shield/i.test(key) };
    const s = kitItemSource(kit, item);
    entries.push({ id: key, name: b.name || key, group: 'item', source: s.source, picture: s.picture, bars: [], why: s.why, sub: [b.type, b.slot || b.subtype].filter(Boolean).join(' · '), draw: draw(s.pick.spec) });
  }
  // ---- named armour-set pieces (data/armour-sets.json, laid over the borrowed bases in the game): their own picture
  // rendered from the Tabard model (P2b 2026-12-04) — or, as icons.js does when that row is missing, the plain kind's
  let sets = null; try { sets = await readJson(at(OW + 'data/armour-sets.json').href); } catch { sets = null; }
  for (const [key, b] of Object.entries(sets?.bases || {})) {
    const own = kit.glyph('item-' + key.replace(/_/g, '-'));
    const item = { baseKey: own ? key : (b.icon || key), slot: b.slot, type: b.type, name: b.name };
    const s = kitItemSource(kit, item);
    if (own?.render === 'tabard') s.why = `${own.name}: drawn from the worn Tabard model (${(own.tabard || []).join(' + ')})`;
    else if (!own) s.why = `no picture of its own yet: the plain ${b.icon} — ${s.why}`;
    entries.push({ id: key, name: b.name || key, group: 'item', source: own ? s.source : (s.source === 'authored' ? 'legacy' : s.source), picture: s.picture, bars: [], why: s.why, sub: `armour set · ${sets.sets?.[b.armourSet]?.name || b.armourSet} · ${b.slot}`, draw: draw(s.pick.spec) });
  }
  for (const [key, p] of Object.entries(it.potions || {})) {
    const s = kitItemSource(kit, { baseKey: key, type: 'potion', name: p.name });
    entries.push({ id: key, name: p.name || key, group: 'item', source: s.source, picture: s.picture, bars: [], why: s.why, sub: 'potion', draw: draw(s.pick.spec) });
  }

  // ---- buttons: the window buttons under the bar (hud.js WINS) + the menu button; the draught on every action bar ----
  const hud = await readText(at(OW + 'js/client/play/hud.js'));
  const wins = arrayLiteral(hud, 'WINS') || [];
  bars['bar:windows'] = { name: 'Window buttons' };
  const btn = (id, name, ic, barIds) => {
    const codex = !!gameIcons.UI_ICONS[ic];
    const line = owIcons.glyph(ic, 24);
    const source = codex || line ? 'legacy' : 'missing';
    const why = codex ? `"${ic}": the shared Codex button picture (old Game Icons set)` : line ? `"${ic}": Oathwild's own line glyph` : `"${ic}" draws nothing`;
    entries.push({ id, name, group: 'button', source, picture: source === 'missing' ? null : `ow:${ic}`, bars: barIds, why, sub: 'HUD', draw: () => `<span class="ikr-svgic">${owIcons.uiIcon(ic, 28) || ''}</span>` });
  };
  for (const [id, ic, name] of wins) btn(`win.${id}`, name, ic, ['bar:windows']);
  btn('menu', 'Menu', 'menu', ['bar:windows']);
  btn('potion', 'Healing draught', 'flask', Object.keys(bars).filter(b => b !== 'bar:windows'));

  const notes = [];
  if (!wins.length) notes.push('Could not read the window-button list (hud.js WINS) — buttons are partial.');
  return { entries, bars, notes, sources };
}

export default { id: 'oathwild', sources, collect };
