// The save (js/save.js): every field survives a round trip, broken data becomes a clean save, settings stick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanSave, blankSave, markSolved, createSaves, defaultSettings, SETTING_CHOICES } from '../js/save.js';

const memStore = () => { const m = new Map(); return { get: (k, f = null) => (m.has(k) ? JSON.parse(m.get(k)) : f), set: (k, v) => (m.set(k, JSON.stringify(v)), true), remove: k => m.delete(k), raw: m }; };

test('every field round-trips through storage', () => {
  const store = memStore(), saves = createSaves({ store });
  const s = blankSave();
  markSolved(s, 'two-stones', { moves: 3, seconds: 12.4, at: 1700000000000 });
  markSolved(s, 'a-level-from-a-later-build', { moves: 9, seconds: 80, at: 1700000001000 });
  s.last = 'crossing'; s.warned = true; s.seen = { 'first-light': true, 'looking-glasses': true };
  s.settings = { sound: 'soft', visuals: 'wild', motion: true, quality: 'low', fps: 30, buzz: false };
  s.free = { n: 2, glass: 'six', tap: 'tune', mood: 'looking-glasses', fold: true, lights: [{ x: 1, y: 2, flip: true, pitch: -1, tone: 0 }, { x: -1, y: 3, flip: false, pitch: 0, tone: 0 }] };      // the last Open Water setup
  saves.write(s);
  assert.deepEqual(saves.load(), s);
  assert.deepEqual(Object.keys(saves.load()).sort(), ['free', 'last', 'seen', 'settings', 'solved', 'v', 'warned']);
});

test('broken or foreign data becomes a clean save; odd settings fall back one by one', () => {
  assert.deepEqual(cleanSave(null), blankSave());
  assert.deepEqual(cleanSave('nonsense'), blankSave());
  const s = cleanSave({ solved: { a: null, b: { moves: -4, seconds: 'x' } }, last: 7, settings: { sound: 'LOUD', visuals: 'calm', fps: 144, motion: 'yes' } });
  assert.deepEqual(s.solved, { b: { at: 0, moves: 0, seconds: 0 } });
  assert.equal(s.last, null);
  assert.equal(s.settings.sound, 'full'); assert.equal(s.settings.visuals, 'calm'); assert.equal(s.settings.fps, 60); assert.equal(s.settings.motion, false);
});

test('a device that asks for reduced motion starts calm', () => {
  assert.deepEqual(defaultSettings({ reducedMotion: true }), { sound: 'full', visuals: 'calm', motion: true, quality: 'auto', fps: 60, buzz: true });
  assert.equal(defaultSettings().visuals, 'vivid');
  for (const [k, list] of Object.entries(SETTING_CHOICES)) assert.ok(list.includes(defaultSettings()[k]), k);
});

test('solving again keeps the best run and the first date', () => {
  const s = blankSave();
  markSolved(s, 'x', { moves: 10, seconds: 50, at: 100 });
  markSolved(s, 'x', { moves: 14, seconds: 20, at: 200 });
  assert.deepEqual(s.solved.x, { at: 100, moves: 10, seconds: 50 });
  markSolved(s, 'x', { moves: 6, seconds: 70, at: 300 });
  assert.deepEqual(s.solved.x, { at: 100, moves: 6, seconds: 70 });
});

test('every tuning knob is read by the game, and every changelog entry is whole', () => {
  const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'));
  const src = ['../js/main.js', '../js/input.js'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  for (const [k, e] of Object.entries(tuning)) {
    if (k.startsWith('_')) continue;
    assert.ok(new RegExp(`\\b(T|tuning)\\.${k}\\b`).test(src), `${k} is read`);
    assert.ok(e.value >= e.min && e.value <= e.max && e.label && e.group, k);
  }
  const log = JSON.parse(readFileSync(new URL('../data/changelog.json', import.meta.url), 'utf8'));
  assert.ok(log.entries.length >= 1);
  for (const e of log.entries) assert.ok(e.id && e.date && e.title && e.items.length, e.id);
});
