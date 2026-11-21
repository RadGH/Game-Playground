// Acts II/III effects (js/render/fx-acts.js through js/render/fx.js) under node: every zone look SIM uses lands with an
// effect, strip warnings ('col' / 'row') and lasting hazard patches are drawn and given back, and the new events
// (rise, expose, sky, gust, calm, enrage, a wisp's burst) reach a handler — nothing throws, nothing is left on screen.
//   node --test prototypes/wyrmroad/tests/render/fx.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : (/^create.*Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {})) }) }) };
const THREE = await import('three');
const { createFx } = await import('../../js/render/fx.js');
const { ZONE_LOOKS } = await import('../../js/render/fx-acts.js');

const J = f => JSON.parse(readFileSync(new URL('../../data/' + f + '.json', import.meta.url)));
const enemies = J('enemies'), chapters = J('chapters');
const data = { chapters, enemies };

/** Every zone look anywhere in enemies.json (moves' aoe / hazards / leave) — the renderer must know each. */
function looksInData() {
  const out = new Set();
  const walk = o => { if (!o || typeof o !== 'object') return; if (typeof o.look === 'string' && !o.speed) out.add(o.look); for (const v of Object.values(o)) walk(v); };
  for (const g of [enemies.foes, enemies.bosses]) for (const d of Object.values(g)) walk(d.moves), walk(d.hazards);
  return out;
}

test('every zone look in the enemy data has a landing in the renderer', () => {
  const shotLooks = new Set();
  for (const g of [enemies.foes, enemies.bosses]) for (const d of Object.values(g)) for (const m of d.moves || []) if (m.shot?.look) shotLooks.add(m.shot.look);
  const missing = [...looksInData()].filter(l => !ZONE_LOOKS[l] && !shotLooks.has(l));
  assert.deepEqual(missing, [], `zone looks with no landing: ${missing.join(', ')}`);
});

test('strips, patches and the new events draw and clean up', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const fx = createFx({ scene, data, quality: 'high', camera });
  const actor = { group: { position: new THREE.Vector3(5, 0, -1) }, height: 2, yaw: 0 };
  const actors = { get: () => actor };
  const G = { t: 0, camX: 10, heroes: [], foes: [{ id: 1, x: 5, z: -1 }], shots: [], props: [], zones: [] };
  let id = 100;
  for (const look of Object.keys(ZONE_LOOKS)) for (const shape of ['circle', 'col', 'row']) {
    const zn = { id: id++, kind: 'aoe', shape, look, x: 10, z: 0.5, r: 1.4, len: 12, t: 0.3, delay: 1, team: 1 };
    G.zones = [zn];
    fx.sync(G, 1, 1 / 60);
    fx.handle([{ type: 'zoneHit', ...zn }], G, actors);
    G.zones = [{ ...zn, id: id++, kind: 'hazard', life: 3, t: 1 }];
    for (let i = 0; i < 20; i++) { fx.sync(G, 1, 1 / 60); fx.update(1 / 60); }
  }
  const evs = [
    { type: 'rise', id: 1, x: 4, z: 0, time: 1.2, how: 'ground' }, { type: 'rise', id: 1, x: 4, z: 0, time: 1, how: 'fade' },
    { type: 'expose', id: 1, part: 'claw', on: true, x: 6, z: 0.5, time: 3 }, { type: 'expose', id: 1, part: 'claw', on: false },
    { type: 'sky', who: 'ossmara', fire: 'gold', x0: 0, x1: 20, z: 0.5, delay: 1.2 }, { type: 'sky', who: 'ossmara', fire: 'green', x0: 0, x1: 20, z: -1, delay: 1 },
    { type: 'gust', id: 1, dir: -1, time: 1 }, { type: 'calm', id: 1, x: 5, z: -1 }, { type: 'enrage', id: 1, by: 2 },
    { type: 'kill', id: 3, x: 4, z: 0, burst: true },
  ];
  fx.handle(evs, G, actors);
  G.zones = [];
  for (let i = 0; i < 400; i++) { fx.sync(G, 1, 1 / 60); fx.update(1 / 60); }
  assert.equal(fx.liveCount, 0, 'every effect has finished and gone back to its pool');
  let shown = 0; fx.root.traverse(o => { if (o !== fx.root && o.visible && (o.isMesh || o.isSprite || o.isLineSegments)) shown++; });
  assert.equal(shown, 0, 'nothing is left on screen');
});

test('every word label the effects draw has a glyph in the atlas', async () => {
  const { WORDS } = await import('../../js/render/kit.js');
  const src = ['fx.js', 'fx-acts.js'].map(f => readFileSync(new URL('../../js/render/' + f, import.meta.url), 'utf8')).join('\n');
  const used = new Set([...src.matchAll(/text\([^;]*?'([A-Z][A-Za-z !]*)'[^;]*?word: true/g)].map(m => m[1]));
  const missing = [...used].filter(w => !WORDS.includes(w));
  assert.ok(used.size >= 5, 'found the word labels');
  assert.deepEqual(missing, [], `words with no glyph: ${missing.join(', ')}`);
});
