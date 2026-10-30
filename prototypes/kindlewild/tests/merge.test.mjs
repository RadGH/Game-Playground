// Progress from two devices on one account is combined, never replaced (owner 2026-10-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshSave, recordLevel, buyPage, buyBoon, buyUpgrade, earn, mergeSaves } from '../js/game/progress.js';
import { data } from './helpers.mjs';

const d = data();
const all = d.levels.acts.flatMap(a => a.levels);
const win = { won: true, stars: [true, true, true], secs: 30 };
function played(n) { const s = freshSave(d.grimoire); for (const l of all.slice(0, n)) recordLevel(s, l, win); return s; }

test('a fresh device and an account with four acts gives the account copy, settings kept from the device', () => {
  const phone = played(21); buyBoon(phone, d.grimoire, 'manaCap');
  const pc = freshSave(d.grimoire); pc.settings.quality = 'fast';
  const m = mergeSaves(pc, phone, d);
  assert.deepEqual(m.levels, phone.levels);
  assert.equal(m.essence, phone.essence);
  assert.equal(m.essenceTotal, phone.essenceTotal);
  assert.deepEqual(m.boons, phone.boons);
  assert.equal(m.settings.quality, 'fast');
});

test('two devices that each played different things keep both, and Essence adds up honestly', () => {
  const a = played(6);
  const b = freshSave(d.grimoire); recordLevel(b, all[0], { won: true, stars: [true, false, false], secs: 20 });
  earn(b, 100);                                     // e.g. realm faith on the second device
  const page = d.grimoire.pages.find(p => !p.free && !a.pages.includes(p.id) && !buyPage(structuredClone(b), d.grimoire, p.id).reason && p.cost <= b.essence);
  assert.ok(page, 'no affordable page to test with');
  assert.ok(buyPage(b, d.grimoire, page.id).ok);
  const m = mergeSaves(a, b, d);
  assert.ok(m.pages.includes(page.id));
  for (const l of all.slice(0, 6)) assert.ok(m.levels[l.id].cleared);
  // a is the base (more earned); b's extras: no new clears or stars (a has 1-1 with 3 stars), the page bought
  assert.equal(m.essence, a.essence - page.cost);
  // and the other way round gives the same progress
  const m2 = mergeSaves(b, a, d);
  assert.deepEqual(Object.keys(m2.levels).sort(), Object.keys(m.levels).sort());
  assert.deepEqual([...m2.pages].sort(), [...m.pages].sort());
});

test('levels only one copy cleared pay their Essence into the result, upgrades only one copy bought are charged', () => {
  const a = played(3);
  const b = freshSave(d.grimoire); recordLevel(b, all[5], win); earn(b, 500); assert.ok(buyUpgrade(b, d.grimoire, 'meteor').ok || buyUpgrade(b, d.grimoire, Object.keys(d.spells.spells)[0]).ok);
  const m = mergeSaves(a, b, d);
  assert.ok(m.levels[all[5].id].cleared && m.levels[all[0].id].cleared);
  const base = (a.essenceTotal >= b.essenceTotal) ? a : b, other = base === a ? b : a;
  assert.ok(m.essenceTotal > base.essenceTotal || other.essenceTotal === 0);
  assert.ok(m.essence >= 0);
  assert.deepEqual(mergeSaves(m, m, d).levels, m.levels);          // merging a copy with itself changes nothing
  assert.equal(mergeSaves(m, m, d).essence, m.essence);
});
