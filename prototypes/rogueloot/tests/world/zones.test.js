import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkZone } from '../../js/world/check.js';
import { buildArea, scatterProps } from '../../js/world/zone.js';
import { PROP_KIT } from '../../js/world/props.js';

const rd = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url)));
const ids = rd('zones/index.json').zones;
for (const id of ids) test(`zone ${id}: everything is reachable from the start`, () => { const r = checkZone(rd(`zones/${id}.json`)); assert.deepEqual(r.problems, []); assert.ok(r.stats.props > 20); });
test('scatter is the same every time (seeded)', () => { const z = rd(`zones/${ids[0]}.json`); assert.deepEqual(scatterProps(z), scatterProps(z)); });
test('every prop kind has a mesh builder and every builder a kind', () => {
  const src = readFileSync(new URL('../../js/client/prop-meshes.js', import.meta.url), 'utf8');
  const built = new Set([...src.matchAll(/^  ([a-z_]+): \(\) =>/gm)].map(m => m[1]));
  assert.deepEqual([...built].sort(), Object.keys(PROP_KIT).sort());
});
test('a blocked start is caught', () => { const z = rd(`zones/${ids[0]}.json`); const bad = { ...z, props: [...z.props, { k: 'boulder', x: 0, z: 6 }] }; assert.ok(checkZone(bad).problems.some(p => /start/.test(p))); });
test('buildArea gives the sim a spawn, bounds and blockers', () => { const a = buildArea(rd(`zones/${ids[0]}.json`)); assert.ok(a.blockers.length > 50 && a.bounds.x1 > a.bounds.x0 && Number.isFinite(a.spawn.x)); });
test('every ground type a zone paints is a known surface (an unknown one falls back to grass green)', async () => {
  const { SURFACES } = await import('../../js/world/zone.js');
  const { readFileSync } = await import('node:fs');
  const ids = JSON.parse(readFileSync(new URL('../../data/zones/index.json', import.meta.url))).zones;
  for (const id of ids) { const z = JSON.parse(readFileSync(new URL(`../../data/zones/${id}.json`, import.meta.url))); for (const s of [z.base, ...(z.surfaces || []).map(x => x.s)]) assert.ok(SURFACES[s], `${id}: ${s}`); }
});
