// fal test data checks: node --test avatar-3d/fal/tests/data.test.js
// The catalog the page reads must point at real files, its costs must add up to what fal.ai charged, and every
// armour piece must exist for both human bodies with the body parts it hides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const J = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const cat = J('data/catalog.json'), spend = J('data/spend.json');

test('every file in the catalog exists', () => {
  for (const b of cat.bodies) assert.ok(existsSync(join(ROOT, b.file)), b.file);
  for (const it of cat.items) for (const f of it.files ? Object.values(it.files) : [it.file]) assert.ok(existsSync(join(ROOT, f)), f);
  assert.ok(existsSync(join(ROOT, 'models/final/anims.glb')));
});

test('spend total is the sum of its jobs and stays under the US$10 cap', () => {
  const sum = Math.round(spend.jobs.reduce((a, j) => a + j.price, 0) * 100) / 100;
  assert.equal(spend.total, sum);
  assert.ok(spend.total <= 9.5, 'over the planned budget: $' + spend.total);
  assert.equal(new Set(spend.jobs.map(j => j.request_id)).size, spend.jobs.length, 'a job is listed twice');
});

test('item costs share their picture\'s price exactly', () => {
  const byJob = {};
  for (const it of cat.items) byJob[it.job] = (byJob[it.job] || 0) + it.cost;
  for (const [job, total] of Object.entries(byJob)) {
    const price = spend.jobs.find(j => j.id === job)?.price;
    assert.ok(price != null, 'no paid job ' + job);
    assert.ok(Math.abs(total - price) < 0.01, `${job}: items add up to ${total}, the job cost ${price}`);
  }
});

test('every armour piece fits both human bodies and hides at least one body part there', () => {
  for (const it of cat.items.filter(i => i.kind === 'wear')) for (const b of ['male', 'female']) {
    assert.ok(it.files[b], `${it.id} has no ${b} file`);
    assert.ok(it.hides[b]?.length, `${it.id} hides nothing on ${b}`);
  }
});

test('held items have a socket on every body', () => {
  for (const it of cat.items.filter(i => i.kind === 'held')) for (const b of cat.bodies) assert.ok(cat.sockets[b.id]?.[it.grip], `${it.id}: no ${it.grip} on ${b.id}`);
});
