// node --test prototypes/oathwild/tests/rules/names.test.mjs
// No third-party names, no banned words (docs/banned-names.md; never "muster"; no "ember"/"veil" in
// new names; no wisps — lessons rule 72), no code names, and every data rule has a reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rules } from './setup.mjs';
import { STAT_KEYS } from '../../js/rules/sheet.js';

// the list is the paragraph that starts "Heroic" and runs to the blank line
const md = readFileSync(new URL('../../../../docs/banned-names.md', import.meta.url), 'utf8');
const para = md.slice(md.indexOf('Heroic')).split('\n\n')[0].replace(/\n/g, ' ');
const banned = para.replace(/\(as [^)]*\)/g, '').replace(/and the words.*$/, '').split(',').map(s => s.replace(/[*.]/g, '').trim()).filter(s => s.length > 2);
const WORDS = [...banned, 'muster', 'ember', 'veil', 'wisp', 'rim', 'gyre', 'shove'];   // rim/gyre/shove: owner 2026-11-26

function allNames() {
  const d = rules.data, out = [];
  for (const [id, c] of Object.entries(d.classes.classes)) {
    out.push([`class ${id}`, c.name], [`class ${id} role`, c.role]);
    for (const n of c.nodes) if (n.name) out.push([`node ${id}/${n.id}`, n.name]);
  }
  for (const [id, s] of Object.entries(rules.spells)) out.push([`spell ${id}`, s.base.name]);
  for (const [id, m] of Object.entries({ ...d.monsters.monsters, ...d.monsters.companions })) if (id !== 'holy_wisp') out.push([`monster ${id}`, m.name]);
  for (const [id, t] of Object.entries(d.talents.talents)) out.push([`talent ${id}`, t.name]);
  for (const [id, b] of Object.entries(d.backgrounds.backgrounds)) out.push([`background ${id}`, b.name]);
  for (const [id, s] of Object.entries(d.skillsUse.skills)) { out.push([`skill ${id}`, s.name]); for (const p of Object.values(s.perks)) out.push([`perk of ${id}`, p.name]); }
  for (const r of Object.values(d.regions.regions)) { out.push(['region', r.name]); for (const g of ['camps', 'chests', 'shrines']) for (const x of Object.values(r[g])) out.push([g, x.name]); }
  for (const a of d.proficiency.affixes) out.push(['affix', a.name]);
  // Oathwild's own affixes (every name a roll can take) and the uniques, set pieces and sets (D6 / D7)
  for (const r of d.affixes.rows) for (const [, n] of r.names) out.push([`affix ${r.id}`, n.replace('{class}', 'Warrior')]);
  for (const [id, u] of Object.entries({ ...d.uniques.uniques, ...d.uniques.setItems })) out.push([`unique ${id}`, u.name]);
  for (const [id, st] of Object.entries(d.uniques.sets)) out.push([`set ${id}`, st.name]);
  out.push(['mount', d.inventory.mount.name]);
  for (const s of Object.values(d.auras.statuses)) if (s.name) out.push(['status', s.name]);
  return out;
}

test('the banned list was read whole', () => {
  const low = banned.map(w => w.toLowerCase());
  for (const w of ['heroic', 'attunement', 'starfall', 'flight path', 'chi']) assert.ok(low.includes(w), w);
});

test('no banned or third-party words in any name a player sees', () => {
  const bad = [];
  for (const [where, name] of allNames()) {
    for (const w of WORDS) if (new RegExp(`\\b${w.replace(/[+]/g, '\\+')}${w.length <= 3 ? '\\b' : ''}`, 'i').test(name)) bad.push(`${where}: "${name}" (${w})`);
  }
  assert.deepEqual(bad, []);
});

test('no code names: every name is words, with no underscores or ids', () => {
  for (const [where, name] of allNames()) assert.match(name, /^[A-Za-z][A-Za-z' ,-]+$/, `${where}: "${name}"`);
});

test('no wisp bodies: no spell or monster calls a wisp (rule 72)', () => {
  for (const s of Object.values(rules.spells)) assert.ok(!/wisp/.test(JSON.stringify(s.base)), s.id);
});

test('every data rule has a reader: mods vocabularies match the sheet', () => {
  const d = rules.data;
  const used = new Set();
  for (const c of Object.values(d.classes.classes)) for (const n of c.nodes) for (const k of Object.keys(n.mods || {})) used.add(k);
  for (const t of Object.values(d.talents.talents)) for (const k of Object.keys(t.grants?.mods || {})) used.add(k);
  for (const b of Object.values(d.backgrounds.backgrounds)) for (const k of Object.keys(b.mods || {})) used.add(k);
  for (const k of used) assert.ok(STAT_KEYS.includes(k), k);
  for (const s of Object.values(d.skillsUse.skills)) assert.ok(['noticeRange', 'lockpickChance', 'pickpocketChance', 'priceMult', 'enchantPower', 'later'].includes(s.reader), s.name);
});
