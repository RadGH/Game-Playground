// The world map shows each city's own picture (owner 2026-11-16): saveRegionTo stores it beside the city, loadWorld
// hands it back on the region's summary, the cloud save carries it, deleting the world removes it, and a picture that
// doesn't fit in storage never stops the city itself from saving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCity } from './arcline-setup.mjs';
import { newWorldSave, saveRegionTo, loadWorld, deleteWorld, CLOUD, snapKey, storage } from '../js/save.js';

class Mem { constructor(limit = Infinity) { this.m = new Map(); this.limit = limit; } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } removeItem(k) { this.m.delete(k); }
  setItem(k, v) { if (String(v).length > this.limit) { const e = new Error('quota exceeded'); e.name = 'QuotaExceededError'; throw e; } this.m.set(k, String(v)); } }

test('a city saves its world-map picture beside it and gets it back on the summary', async () => {
  globalThis.localStorage = new Mem();
  const ws = newWorldSave({ name: 'Snap', seed: 12, cells: 8 });
  const { r } = startCity();
  const snap = { url: 'data:image/webp;base64,AAAA', w: 288, h: 175, top: 29 };
  const res = await saveRegionTo(ws.meta.id, r, { snap });
  assert.ok(res.ok); assert.equal(res.snap, true);
  assert.ok(Object.values(CLOUD.prefixes).some(p => snapKey(ws.meta.id, r.id).startsWith(p)), 'the cloud save carries it');
  const back = await loadWorld(ws.meta.id);
  assert.deepEqual(back.world.regions[r.id].city.snap, snap);
  assert.ok(back.meta.regions[r.id].snapAt > 0);
  assert.ok(!storage.get('arcline.worlds').includes('data:image'), 'the picture stays out of the world index');
  // saving again without a picture keeps the old one
  assert.ok((await saveRegionTo(ws.meta.id, r)).ok);
  assert.deepEqual((await loadWorld(ws.meta.id)).world.regions[r.id].city.snap, snap);
  deleteWorld(ws.meta.id);
  assert.equal(storage.get(snapKey(ws.meta.id, r.id)), null, 'deleted with the world');
});

test('a picture that does not fit is skipped; the city still saves', async () => {
  globalThis.localStorage = new Mem(400000);
  const ws = newWorldSave({ name: 'Full', seed: 12, cells: 8 });
  const { r } = startCity();
  const res = await saveRegionTo(ws.meta.id, r, { snap: { url: 'data:image/webp;base64,' + 'A'.repeat(500000), w: 288, h: 175, top: 29 } });
  assert.ok(res.ok); assert.equal(res.snap, false);
});
