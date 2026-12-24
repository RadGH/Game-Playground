import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanSave, blankSave, recordVillage, openVillages, nextVillage, totalStars, totalScore, createSaves, defaultSettings } from '../js/save.js';

const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));

test('a save round-trips every field through the real save call', () => {
  const mem = {}; const store = { get: (k, f) => (k in mem ? JSON.parse(mem[k]) : f), set: (k, v) => { mem[k] = JSON.stringify(v); return true; }, remove: k => delete mem[k] };
  const saves = createSaves({ store }), s = saves.load();
  assert.deepEqual(s, blankSave());
  recordVillage(s, 'pinewick', { stars: 2, score: 1234.4 }); s.lesson = true; s.ended = true;
  s.settings = { music: 0, sound: 1, mute: true, shake: false, aim: false };
  saves.write(s);
  assert.deepEqual(saves.load(), s);
  saves.clear(); assert.deepEqual(saves.load(), blankSave());
});

test('broken saves are cleaned, not trusted', () => {
  assert.deepEqual(cleanSave('nonsense'), blankSave());
  const s = cleanSave({ villages: { a: { stars: 9, score: -4 }, b: null }, settings: { music: 7, shake: 'yes', sound: 2 }, last: 5 });
  assert.deepEqual(s.villages.a, { stars: 3, score: 0, plays: 0 }); assert.equal(s.villages.b, undefined);
  assert.deepEqual(s.settings, { ...defaultSettings(), sound: 2 }); assert.equal(s.last, null);
});

test('best stars and best score are kept apart; villages open one by one', () => {
  const s = blankSave(), V = book.villages;
  assert.deepEqual([...openVillages(V, s)], [V[0].id]); assert.equal(nextVillage(V, s).id, V[0].id);
  assert.deepEqual(recordVillage(s, V[0].id, { stars: 0, score: 300 }), { newBest: false, moreStars: false, first: true });
  assert.equal(openVillages(V, s).size, 1, 'no stars: the next village stays shut');
  recordVillage(s, V[0].id, { stars: 3, score: 100 }); recordVillage(s, V[0].id, { stars: 1, score: 900 });
  assert.deepEqual(s.villages[V[0].id], { stars: 3, score: 900, plays: 3 });
  assert.ok(openVillages(V, s).has(V[1].id)); assert.equal(nextVillage(V, s).id, V[1].id);
  assert.equal(totalStars(s), 3); assert.equal(totalScore(s), 900);
});
