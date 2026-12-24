import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TUNES, parseNotes, harmonise, arrange, midiOf } from '../js/audio/tunes.js';

test('every carol fills whole bars and stays in a singable range', () => {
  for (const [id, t] of Object.entries(TUNES)) {
    if (t.like) continue;
    const notes = parseNotes(t.notes), total = notes.reduce((a, n) => a + n.len, 0);
    for (const n of notes) { assert.ok(n.len > 0 && Number.isFinite(n.len), `${id}: a note without a length`); if (n.midi != null) assert.ok(n.midi >= 55 && n.midi <= 79, `${id}: ${n.midi}`); }
    assert.ok(Math.abs((total / t.meter) % 1) < 1e-6, `${id}: ${total} beats is not whole bars of ${t.meter}`);
    const a = arrange(id);
    assert.equal(a.beats, total); assert.equal(a.chords.length, Math.ceil((total - t.pickup) / t.meter));
    assert.ok(a.bass.length >= a.chords.length && a.arp.length > 0);
  }
});

test('the arranger picks the chord that holds the bar, and ends at home', () => {
  const bar = t => harmonise(parseNotes(t), { meter: 4, key: 'C' });
  assert.equal(bar('C4:1 E4:1 G4:2 | C4:4')[0].name, 'C');
  assert.equal(bar('G4:1 B4:1 D5:2 | C4:4')[0].name, 'G');
  assert.equal(bar('F4:2 A4:2 | C4:4')[0].name, 'F');
  assert.equal(bar('F4:2 A4:2 | D4:4').at(-1).name, 'C');
  assert.equal(midiOf('A4'), 69); assert.equal(midiOf('F#4'), 66);
});

test('every village names a tune that exists', () => {
  const book = JSON.parse(readFileSync(new URL('../data/levels.json', import.meta.url), 'utf8'));
  for (const v of book.villages) assert.ok(arrange(v.tune), v.tune);
  assert.equal(arrange('jingle2').lead[0].midi, arrange('jingle').lead[0].midi + 2);
});
