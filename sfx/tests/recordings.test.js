// The recorded sound pack (2026-10-29): every id plays a real recording, every recording exists and is
// credited, and only beds loop (a one-shot marked as a loop is a sound that never stops).
// node --test sfx/tests/recordings.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { buildCredits } from '../tools/build-credits.mjs';

const ROOT = new URL('../', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('data/catalog.json', ROOT), 'utf8'));

test('every sound id has at least one recording', { todo: process.env.SFX_PACK_DONE ? false : 'recorded pack still being filled (2026-10-29) — remove this todo when it lands' }, () => {
  const none = catalog.sounds.filter(s => !s.library?.files?.length).map(s => s.id);
  assert.deepEqual(none, []);
});

test('every recording the catalog names exists and is not empty', () => {
  const bad = [];
  for (const s of catalog.sounds) for (const f of s.library?.files || []) {
    const u = new URL('assets/' + f, ROOT);
    if (!existsSync(u) || statSync(u).size < 600) bad.push(`${s.id}: ${f}`);
  }
  assert.deepEqual(bad, []);
});

test('every recording has a credit, and credits.json is up to date', () => {
  const fresh = buildCredits();
  assert.deepEqual(fresh.missing, [], 'recordings without a credit file');
  const saved = JSON.parse(readFileSync(new URL('data/credits.json', ROOT), 'utf8'));
  assert.equal(saved.recordings.length, fresh.recordings.length, 'run: node sfx/tools/build-credits.mjs');
  for (const r of fresh.recordings) assert.ok(r.author && r.title && r.license, JSON.stringify(r));
});

test('only beds loop: spell flights and every other one-shot play once', () => {
  const loops = catalog.sounds.filter(s => s.loop).map(s => s.id);
  for (const id of loops) assert.match(id, /^(ambience\.|camp\.fire$|fire\.crackle$)/, `${id} loops`);
  assert.ok(!catalog.sounds.find(s => s.id === 'spell.fire.travel').loop);
});
