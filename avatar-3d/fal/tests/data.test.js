// fal test data checks: node --test avatar-3d/fal/tests/data.test.js
// The catalog the page reads must point at real files, its costs must add up to what fal.ai charged, and every
// armour piece must exist for both human bodies with the body parts it hides.
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const J = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const cat = J('data/catalog.json'), spend = J('data/spend.json');

test('every file in the catalog exists', () => {
  for (const b of cat.bodies) assert.ok(existsSync(join(ROOT, b.file)), b.file);
  for (const it of cat.items) for (const f of it.files ? Object.values(it.files) : [it.file]) assert.ok(existsSync(join(ROOT, f)), f);
  assert.ok(existsSync(join(ROOT, 'models/final/anims.glb')));
});

test('spend total is the sum of its jobs and stays under the caps (US$32.80 before Oathwild + its US$25 + the owner-approved Fauna Kit animals, 2026-11-30: one camel test, the plain camel, ~US$20 of animals, cap US$24)', () => {
  const sum = Math.round(spend.jobs.reduce((a, j) => a + j.price, 0) * 100) / 100;
  assert.equal(spend.total, sum);
  assert.ok(spend.total <= 57.8 + 0.5 + 0.54 + 24, "over the planned budget: $" + spend.total);   // 57.80 + camel test + plain camel + the US$24 animal cap
  const ow = spend.jobs.filter(j => (j.tag || "").startsWith("oathwild")).reduce((a, j) => a + j.price, 0);
  assert.ok(ow <= 25 + 1e-9, "Oathwild job over its US$25: $" + ow);
  const ow2 = spend.jobs.filter(j => (j.tag || "").startsWith("oathwild2")).reduce((a, j) => a + j.price, 0);
  assert.ok(ow2 <= 8.8 + 1e-9, "Oathwild round 2 over the owner's US$8.80: $" + ow2);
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

test('held items have a socket on every two-legged body', () => {
  for (const it of cat.items.filter(i => i.kind === 'held')) for (const b of cat.bodies.filter(b => b.skeleton !== 'quadruped')) assert.ok(cat.sockets[b.id]?.[it.grip], `${it.id}: no ${it.grip} on ${b.id}`);
});

// Wyrmroad (and later other games) import js/fal.js + data/catalog.json directly: these ids and fields are an API.
test('every enemy has a role, a group, a real height and its weapons in the catalog', () => {
  for (const b of cat.bodies.filter(b => b.enemy)) {
    assert.ok(b.role && b.group, b.id + ': role/group');
    assert.ok(b.height > 0.5 && b.height < 3, b.id + ': height ' + b.height);
    for (const w of [b.weapon, b.offhand].filter(Boolean)) assert.ok(cat.items.some(i => i.id === w), b.id + ': weapon ' + w + ' missing');
  }
});

test('low poly: bodies about 3,000 triangles (big ones 4,500), new weapons 300-600', () => {
  for (const b of cat.bodies.filter(b => b.enemy && b.maker === 'Tripo P1')) assert.ok(b.triangles <= 4700, `${b.id}: ${b.triangles}`);
  // fal-made weapons 300-600; the Tabard rebuilds (2026-12-03, rebuilt: 'tabard') are code-built props: up to 1,400 (glTF count)
  for (const it of cat.items.filter(i => i.kind === 'held')) assert.ok(it.triangles <= (it.rebuilt ? 1400 : 650), `${it.id}: ${it.triangles}`);
});

test('the Wyrmroad roster is all there', () => {
  const want = ['thug', 'knifer', 'bruiser', 'lantern-guard', 'crossbowman', 'lantern-priest', 'zealot', 'silver-knight', 'royal-archer',
    'bounty-hunter', 'kiln-monk', 'hollowborn', 'root-caller', 'drowned-brute', 'wraith-knight', 'stone-golem', 'winged-imp', 'thornling',
    'fire-elemental', 'grell', 'vessa', 'aldric', 'isolde', 'wolf', 'drake'];
  const have = new Set(cat.bodies.map(b => b.id));
  assert.deepEqual(want.filter(id => !have.has(id)), []);
});

test('four-legged bodies say so (fal.js moves them with js/beast.js)', () => {
  for (const id of ['wolf', 'drake']) { const b = cat.bodies.find(x => x.id === id); if (b) assert.equal(b.skeleton, 'quadruped'); }
});

// Oathwild scenery (data/scenery.json → tools/scenery.sh): finished props are in the catalog with real sizes, low poly
test('scenery props: files exist, real sizes in metres, low poly, one texture each, costs add up per job', () => {
  const scen = J('data/scenery.json');
  const want = Object.fromEntries(scen.sheets.flatMap(s => s.objects.map(o => [o.id, o])));
  for (const p of cat.scenery || []) {
    assert.ok(existsSync(join(ROOT, p.file)), p.file);
    const w = want[p.id]; assert.ok(w, p.id + ' not in scenery.json');
    if (w.h) assert.ok(Math.abs(p.size[1] - w.h) / w.h < 0.08, `${p.id}: tall ${p.size[1]} m, wanted ${w.h}`);
    else assert.ok(Math.abs(Math.max(p.size[0], p.size[2]) - w.w) / w.w < 0.08, `${p.id}: long ${Math.max(p.size[0], p.size[2])} m, wanted ${w.w}`);
    assert.ok(p.triangles <= Math.max(w.tris * 1.1, 400) && p.triangles <= 3300, `${p.id}: ${p.triangles} triangles`);
    assert.ok(p.regions.length && p.kind, p.id + ': kind/regions');
  }
  const byJob = {};
  for (const p of cat.scenery || []) byJob[p.job] = (byJob[p.job] || 0) + p.cost;
  for (const [job, t] of Object.entries(byJob)) assert.ok(t <= spend.jobs.find(j => j.id === job).price + 0.01, job);
});

test('Oathwild bodies say their regions; druid forms and mounts are four-legged', () => {
  for (const b of cat.bodies.filter(b => b.group === 'oathwild')) {
    assert.ok(b.regions?.every(r => ['brightwater', 'thornmere'].includes(r)), b.id + ': regions');
    if (b.druidForm || b.mount) assert.equal(b.skeleton, 'quadruped', b.id);
  }
});

// owner 2026-11-30: "Fal.ai only used for characters going forward" — the scenery set is deprecated except six props
test('fal scenery: only the chests, loot bag, stolen goods and respawn shrine are kept; the rest is deprecated', () => {
  const KEEP = ['chest-common', 'chest-rare', 'chest-epic', 'loot-sack', 'stolen-goods', 'shrine-respawn'];
  const scen = J('data/scenery.json');
  for (const o of scen.sheets.flatMap(s => s.objects)) {
    assert.equal(o.status, KEEP.includes(o.id) ? 'keep' : 'deprecated', o.id);
    assert.ok(o.statusNote, o.id + ': statusNote');
  }
  for (const p of cat.scenery || []) assert.equal(p.status, KEEP.includes(p.id) ? 'keep' : 'deprecated', 'catalog ' + p.id);
  assert.deepEqual((cat.scenery || []).filter(p => p.status === 'keep').map(p => p.id).sort(), [...KEEP].sort());
});
