// High-detail models (data/hd-models.json → js/render/hd-map.js): every id the table names exists in the REAL catalogs,
// read through the real loaders (avatar-3d/fal js/fal.js loadCatalog, avatar-3d/tabard js/tabard.js loadTabardData), so a
// model renamed or removed over there fails here, not in the game. Also: every piece of gear and every person's look
// reaches a Tabard part, every clip the game plays has a model clip, gear changes the body, and no player-facing wisps.
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
// the runtimes fetch their data next to themselves: serve file: URLs from disk
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  const url = String(u);
  if (!url.startsWith('file:')) return realFetch(u, o);
  try { const body = readFileSync(new URL(url)); return new Response(body, { status: 200 }); } catch { return new Response('', { status: 404 }); }
};
const { loadCatalog, CLIPS: FAL_CLIPS } = await import('../../../../avatar-3d/fal/js/fal.js');
const { loadTabardData, CLIPS: TABARD_CLIPS } = await import('../../../../avatar-3d/tabard/js/tabard.js');
const { hdIndex, hdSpecFor, tabardFromLook, pickClip } = await import('../../js/render/hd-map.js');
const { mergeActs } = await import('../../js/sim/route.js');
const { chapterGear, dressedLook } = await import('../../js/sim/items.js');

const J = f => JSON.parse(readFileSync(new URL('../../data/' + f + '.json', import.meta.url)));
const data = mergeActs({ story: J('story'), chapters: J('chapters'), enemies: J('enemies'), classes: J('classes'), items: J('items'), acts: J('acts'), storyActs: J('story-acts') });
const MAP = J('hd-models');
const fal = await loadCatalog(), tabard = await loadTabardData();
const H = hdIndex(MAP, fal, tabard);
const items = tabard.items.items;
const lists = obj => Object.entries(obj || {}).filter(([k]) => k !== '_doc');

// A body may be a list: the first in the catalog is drawn, so a planned model takes over when it lands. The LAST one is
// the fallback and must exist; the ones before it may still be waiting to be made (printed, not failed).
test('every fal body and weapon the table names is in the fal catalog', () => {
  const bodies = new Set(fal.bodies.map(b => b.id)), weapons = new Set(fal.items.filter(i => i.kind !== 'wear').map(i => i.id));
  const waiting = new Set();
  for (const group of ['foes', 'bosses', 'speakers']) {
    for (const [id, e] of lists(MAP[group])) {
      const list = [].concat(e.body || []);
      if (list.length) assert.ok(bodies.has(list.at(-1)), `${group}.${id}: fal body "${list.at(-1)}" is not in avatar-3d/fal/data/catalog.json`);
      for (const b of list) if (!bodies.has(b)) waiting.add(b);
      for (const k of ['weapon', 'offhand']) if (e[k]) assert.ok(weapons.has(e[k]), `${group}.${id}: fal ${k} "${e[k]}" is not in the catalog`);
      assert.ok(e.body || e.legacy || e.tabard, `${group}.${id} says nothing (body, legacy or tabard)`);
    }
  }
  if (waiting.size) console.log('# high-detail models not made yet (their fallbacks are drawn):', [...waiting].join(', '));
});

test('every enemy and boss the table names exists in Wyrmroad', () => {
  for (const [id] of lists(MAP.foes)) assert.ok(data.enemies.foes[id], `foes.${id} is not an enemy`);
  for (const [id] of lists(MAP.bosses)) assert.ok(data.enemies.bosses[id], `bosses.${id} is not a boss`);
  for (const [id] of lists(MAP.speakers)) assert.ok(data.story.speakers[id]?.look, `speakers.${id} is not a story person with a look`);
});

test('every Tabard item the hero tables name exists (fal weapons as Tabard adds them)', () => {
  const T = MAP.heroes;
  for (const table of ['heads', 'shoulders', 'held', 'offhand', 'cape'])
    for (const [id, list] of lists(T[table])) for (const it of list) assert.ok(items[it], `heroes.${table}.${id}: Tabard has no item "${it}"`);
  for (const [id, list] of lists(T.offhand)) for (const it of list) assert.equal(items[it].slot, 'offhand', `heroes.offhand.${id}: ${it} is not an off-hand item`);
  for (const [id, list] of lists(T.held)) for (const it of list) assert.equal(items[it].slot, 'mainhand', `heroes.held.${id}: ${it} is not a main-hand item`);
  assert.ok(T.body.masc in { male: 1, female: 1 } && T.body.fem in { male: 1, female: 1 });
});

test('every outfit paint list reaches a Tabard piece (a paint not made yet is skipped until it is)', () => {
  const paints = new Set(Object.values(items).map(i => i.paint).filter(Boolean));
  for (const [id, list] of lists(MAP.heroes.wear)) assert.ok(list.some(p => paints.has(p)), `heroes.wear.${id}: none of ${list.join(', ')} is a Tabard outfit`);
});

test('every look part in the game (gear, enemies, story people, road weapons) has a high-detail entry', () => {
  const T = MAP.heroes, missing = [];
  const table = { top: 'wear', bottom: 'wear', shoes: 'wear', hat: 'heads', held: 'held', offhand: 'offhand', cape: 'cape' };
  const check = (look, where) => { for (const [k, tb] of Object.entries(table)) { const id = look?.[k]?.id; if (id && id !== 'none' && id !== 'barefoot' && !(id in T[tb])) missing.push(`${where} ${k}=${id} (heroes.${tb})`); } };
  for (const it of data.items.items) check(it.look, it.id);
  for (const [id, d] of [...Object.entries(data.enemies.foes), ...Object.entries(data.enemies.bosses)]) if (d.body !== 'creature') check(d.look, id);
  for (const [id, sp] of Object.entries(data.story.speakers)) check(sp.look, 'speaker ' + id);
  for (const [id, p] of Object.entries(data.chapters.pickups)) if (!(p.held in T.held) && !(p.held in T.offhand)) missing.push(`road weapon ${id} held=${p.held}`);
  assert.deepEqual(missing, []);
});

test('heroes: gear reaches the Tabard body (later gear changes what is worn), one item per slot, the form picks the body', () => {
  for (const cls of Object.keys(data.classes.classes)) {
    const at = ch => tabardFromLook(H, dressedLook(data.classes, data.items, { cls, look: {}, gear: chapterGear(data.items, cls, ch, 'rare') }));
    const a = at(0), b = at(9);
    assert.notDeepEqual(a.items, b.items, `${cls}: chapter 1 and chapter 10 gear look the same in high detail`);
    for (const x of [a, b]) {
      assert.ok(x.items.some(id => items[id].slot === 'chest'), `${cls}: no chest piece`);
      assert.ok(x.items.some(id => items[id].slot === 'mainhand'), `${cls}: nothing in the hand`);
      const slots = x.items.map(id => items[id].slot); assert.equal(new Set(slots).size, slots.length, `${cls}: two items in one slot`);
    }
  }
  assert.equal(tabardFromLook(H, { body: { form: 'fem' } }).body, MAP.heroes.body.fem);
  assert.equal(tabardFromLook(H, { body: { form: 'masc' } }).body, MAP.heroes.body.masc);
  // the warden's shield is worn; a two-hander leaves the off hand empty
  const w = tabardFromLook(H, dressedLook(data.classes, data.items, { cls: 'warden', look: {}, gear: chapterGear(data.items, 'warden', 0) }));
  assert.ok(w.items.some(id => items[id].slot === 'offhand'), 'the warden carries no shield');
});

test('every enemy and boss: a high-detail model, or the old one on purpose (giants at the back edge always old)', () => {
  const seen = { hd: [], legacy: [] };
  for (const [kind, def] of [...Object.entries(data.enemies.foes), ...Object.entries(data.enemies.bosses)]) {
    const s = hdSpecFor(H, data, { side: 'foe', kind });
    (s ? seen.hd : seen.legacy).push(kind);
    const e = MAP.foes[kind] || MAP.bosses[kind];
    if (def.backEdge) assert.equal(s, null, `${kind} stands at the back edge: it keeps its old model`);
    if (e?.body) assert.ok(s, `${kind} maps to ${e.body} but draws the old model`);
  }
  assert.ok(seen.hd.length > 0, 'nothing is high detail');
  // a story person mapped to Tabard is drawn from their own look
  for (const [id, e] of lists(MAP.speakers)) if (e.tabard) assert.equal(hdSpecFor(H, data, { side: 'npc', speaker: id, lookDirect: data.story.speakers[id].look })?.type, 'tabard');
  // with nothing loaded, nothing is high detail (the game keeps the old models)
  assert.equal(hdSpecFor(hdIndex(null, null, null), data, { side: 'foe', kind: 'thug' }), null);
});

test('every clip the game plays has a model clip on both runtimes', () => {
  const falHas = k => FAL_CLIPS.some(c => c[0] === k), tabHas = k => k in TABARD_CLIPS;
  const names = new Set(['idle', 'walk', 'run', 'ready', 'jump', 'block', 'guard', 'dead', 'hit', 'cheer', 'talk', 'getup', 'parry', 'throw', 'whirl', 'castPoint']);   // + the sim's own (js/sim/brawl.js)
  const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'anim' && typeof v === 'string') names.add(v); else walk(v); } };
  walk(data.classes); walk(data.enemies); walk(data.story); walk(data.chapters);
  for (const n of names) {
    assert.ok(MAP.clips[n], `no clip entry for "${n}"`);
    assert.ok(pickClip(H, n, falHas, { once: true }), `"${n}": no fal clip among ${MAP.clips[n]}`);
    assert.ok(pickClip(H, n, tabHas, { once: true }), `"${n}": no Tabard clip among ${MAP.clips[n]}`);
  }
  assert.equal(pickClip(H, 'dead', falHas), 'death');
  assert.equal(pickClip(H, 'slash', falHas, { once: true }), 'attack');
});

test('no wisps in anything a player reads (owner 2026-11-23: "NO MORE WISPS. Make them into elementals")', () => {
  const words = [];
  for (const d of [...Object.values(data.enemies.foes), ...Object.values(data.enemies.bosses)]) words.push(d.name, d.title || '');
  for (const d of Object.values(data.enemies.foes)) assert.notEqual(d.look?.type, 'wisp', `${d.name} is still drawn as a wisp`);
  const text = o => { if (typeof o === 'string') words.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(text); };
  text(data.story.scenes); text(data.story.banter); text(data.story.bossLines); text(J('changelog'));
  const bad = words.filter(w => /wisp/i.test(w));
  assert.deepEqual(bad, []);
  assert.equal(data.enemies.foes.wisp.name, 'Lantern Elemental');
});

test('high detail: every face and hair choice in the hero creator has its Tabard equivalent (owner 2026-11-23)', async () => {
  const { LOOK } = await import('../../js/ui/looks.js');
  const { FACE_OPTIONS } = await import('../../../../avatar-3d/tabard/js/face.js');
  const hair = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/hair.json', import.meta.url)));
  const styles = new Set([...Object.keys(hair.styles), ...Object.keys(hair.aliases || {})]);
  for (const [id] of LOOK.hair) assert.ok(styles.has(id), `hair style ${id} has no Tabard hair`);
  for (const key of ['eyes', 'brows', 'extras', 'facialHair', 'skin', 'eyeColor']) {
    const have = new Set(FACE_OPTIONS[key].map(o => o[0]));
    for (const [id] of LOOK[key]) assert.ok(have.has(id), `${key} ${id} has no Tabard face option`);
  }
  // the hero's look reaches Tabard as is (face + hair fields)
  const look = { body: { form: 'fem' }, skin: { color: '#8d5a3c' }, hair: { id: 'locs', color: '#1d1a22' }, eyes: { id: 'cat', color: '#4a7a4a' }, brows: { id: 'thin' }, extras: { id: 'freckles' }, facialHair: { id: 'none' } };
  const t = tabardFromLook(H, look);
  assert.deepEqual(t.look.hair, look.hair); assert.deepEqual(t.look.eyes, look.eyes); assert.equal(t.look.skin.color, '#8d5a3c');
});
