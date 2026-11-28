// The recorded sound pack (2026-10-29): every id plays a real recording, every recording exists and is
// credited, and only beds loop (a one-shot marked as a loop is a sound that never stops).
// node --test sfx/tests/recordings.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { buildCredits } from '../tools/build-credits.mjs';

const ROOT = new URL('../', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('data/catalog.json', ROOT), 'utf8'));

test('every sound id has at least one recording', () => {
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

// Banned recordings (owner report Oathwild #171, 2026-11-28: the brass fanfares were "overly cartoony and
// silly ... I do not want them used in any more games"). sfx/data/recordings/banned.json lists them; none may be
// mapped to any id, kept on disk, or come back under a new name (checked by freesound id in the credit files).
test('no banned recording is mapped, on disk, or back under another name', async () => {
  const { readdirSync } = await import('node:fs');
  const ban = JSON.parse(readFileSync(new URL('data/recordings/banned.json', ROOT), 'utf8')).banned;
  assert.ok(ban.length >= 2);
  const ids = new Set(ban.map(b => b.freesound));
  const files = new Set(ban.map(b => b.file));
  const bad = [];
  const recDir = new URL('data/recordings/', ROOT);
  for (const name of readdirSync(recDir).filter(n => n.endsWith('.json') && n !== 'banned.json')) {
    const map = JSON.parse(readFileSync(new URL(name, recDir), 'utf8'));
    for (const [id, e] of Object.entries(map)) for (const f of e.files || []) if (files.has(f)) bad.push(`${name} ${id}: ${f}`);
  }
  for (const s of catalog.sounds) for (const f of s.library?.files || []) if (files.has(f)) bad.push(`catalog ${s.id}: ${f}`);
  for (const f of files) if (existsSync(new URL('assets/' + f, ROOT))) bad.push(`file still on disk: ${f}`);
  const fsDir = new URL('assets/fs/', ROOT);
  for (const name of readdirSync(fsDir).filter(n => n.endsWith('.ogg.json'))) {
    const c = JSON.parse(readFileSync(new URL(name, fsDir), 'utf8'));
    if (c.source === 'freesound' && ids.has(c.id)) bad.push(`banned freesound ${c.id} back as ${name}`);
  }
  for (const r of JSON.parse(readFileSync(new URL('data/credits.json', ROOT), 'utf8')).recordings || [])
    if (ids.has(r.id) || /\/sounds\/(\d+)\//.test(r.url || '') && ids.has(+r.url.match(/\/sounds\/(\d+)\//)[1])) bad.push(`credits name banned ${r.title}`);
  assert.deepEqual(bad, []);
});
