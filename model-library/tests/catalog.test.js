// The Model Library catalog stays honest: every row is a two-legged mob with a look, a height and clips; a row marked
// ready has its GLB, card picture and reference sheet; no Kestrel body sneaks in (owner 2026-11-11: not for games).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const cat = JSON.parse(readFileSync(new URL('data/models.json', root), 'utf8'));

test('every row is complete', () => {
  const ids = new Set();
  for (const m of cat.models) {
    assert.ok(/^[a-z_]+$/.test(m.id) && !ids.has(m.id), m.id); ids.add(m.id);
    for (const k of ['name', 'group', 'role', 'look']) assert.ok(m[k], `${m.id}.${k}`);
    assert.ok(m.height > 0.5 && m.height < 4, `${m.id}.height`);
    assert.ok(Object.keys(m.clips).length >= 4 && Object.values(m.clips).every(Number.isInteger), `${m.id}.clips`);
    assert.ok(!/kestrel|male body|female body/i.test(m.id + m.name), 'Kestrel bodies are not for this library');
  }
});

test('ready models have their files', () => {
  for (const m of cat.models.filter(m => m.status === 'ready')) {
    for (const f of [`models/${m.id}.glb`, `models/${m.id}.webp`, `ref/${m.id}/turnaround.webp`, `ref/${m.id}/prompt.txt`]) assert.ok(existsSync(new URL(f, root)), `${m.id}: ${f}`);
  }
});
