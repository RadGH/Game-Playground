// High-detail models (data/hd-models.json → js/render/hd-map.js): every id the table names exists in the REAL catalogs,
// read through the real loaders (avatar-3d/fal js/fal.js loadCatalog, avatar-3d/tabard js/tabard.js loadTabardData), so a
// model renamed or removed over there fails here, not in the game. Also: every piece of gear and every person's look
// reaches a Tabard part, every clip the game plays has a model clip, gear changes the body, and no player-facing wisps.
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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
const { hdIndex, hdSpecFor, tabardFromLook, tabardWear, heroTabard, wornOf, portraitWho, pickClip } = await import('../../js/render/hd-map.js');
const { mergeActs } = await import('../../js/sim/route.js');
const { chapterGear } = await import('../../js/sim/items.js');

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
      if (!e.library) for (const k of ['weapon', 'offhand']) if (e[k]) assert.ok(weapons.has(e[k]), `${group}.${id}: fal ${k} "${e[k]}" is not in the catalog`);
      assert.ok(e.body || e.giant || e.tabard || e.library || e.kit, `${group}.${id} says nothing (body, giant, tabard or library)`);
      assert.ok(!e.legacy, `${group}.${id}: no old models any more (R2)`);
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
  for (const [id, d] of [...Object.entries(data.enemies.foes), ...Object.entries(data.enemies.bosses)]) if ((MAP.foes[id] || MAP.bosses[id])?.tabard) check(d.look, id);   // only the people drawn from their look
  for (const [id, sp] of Object.entries(data.story.speakers)) check(sp.look, 'speaker ' + id);
  for (const [id, p] of Object.entries(data.chapters.pickups)) if (!(p.held in T.held) && !(p.held in T.offhand)) missing.push(`road weapon ${id} held=${p.held}`);
  assert.deepEqual(missing, []);
});

test('heroes: gear reaches the Tabard body (later gear changes what is worn), one item per slot, the form picks the body', () => {
  for (const cls of Object.keys(data.classes.classes)) {
    const at = ch => heroTabard(H, data, { cls, gear: chapterGear(data.items, cls, ch, 'rare'), preset: null });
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
  // the warden's shield is worn
  const w = heroTabard(H, data, { cls: 'warden', gear: chapterGear(data.items, 'warden', 0) });
  // (R3) a two-hander and an off hand: the Vanguard's bracers on its forearms, the Arcanist's focus at the hip, a
  // strapped arm-shield on the forearm — every off hand of every class reaches the body
  assert.ok(heroTabard(H, data, { cls: 'vanguard', gear: chapterGear(data.items, 'vanguard', 0) }).items.some(id => items[id].slot === 'bracers'), 'vanguard bracers worn');
  assert.ok(heroTabard(H, data, { cls: 'arcanist', gear: chapterGear(data.items, 'arcanist', 0) }).hip, 'arcanist focus at the hip');
  for (const b of data.items.items.filter(x => x.slot === 'offhand')) {
    const x = heroTabard(H, data, { cls: b.cls[0], gear: { offhand: { uid: 'o', base: b.id, rarity: 'common', bonus: [] } } });
    const shown = x.hip || x.dual || x.items.some(id => ['offhand', 'bracers'].includes(items[id].slot));
    assert.ok(shown, `${b.id}: the off hand is not drawn`);
    if (x.hip) assert.ok(existsSync(new URL(`../../../../avatar-3d/tabard/models/props/${x.hip}.glb`, import.meta.url)), `${b.id}: no prop ${x.hip}.glb`);
  }
  assert.deepEqual(tabardWear(H, { offhand: { id: 'none' } }).items, []);
  assert.ok(w.items.some(id => items[id].slot === 'offhand'), 'the warden carries no shield');
});

test('R2: every enemy, boss and story person has a Tabard, fal or kit-built body — nothing falls back to an old model', () => {
  for (const [kind, def] of [...Object.entries(data.enemies.foes), ...Object.entries(data.enemies.bosses)]) {
    const s = hdSpecFor(H, data, { side: 'foe', kind });
    assert.ok(s, `${kind} has no model`);
    assert.ok(['fal', 'tabard', 'giant', 'library', 'bat'].includes(s.type), `${kind}: ${s.type}`);
    if (s.type === 'library') assert.equal(def.rank, 'fodder', `${kind}: Model Library troops are the squads' fodder (R4)`);
    if (def.backEdge) assert.equal(s.type, 'giant', `${kind} stands at the back edge: a kit-built giant`);
    assert.notEqual(s.body, 'drake', `${kind} is drawn as a dragon (owner D4: no dragons)`);
  }
  // Ossmara is a stone serpent (owner D4: no dragons), the Brood Mother an Imp Queen on the winged imp
  for (const k of ['ossmara_wrath', 'ossmara_mad']) assert.equal(hdSpecFor(H, data, { side: 'foe', kind: k }).giant, 'serpent');
  assert.equal(hdSpecFor(H, data, { side: 'foe', kind: 'brood_mother' }).body, 'winged-imp');
  assert.ok(hdSpecFor(H, data, { side: 'foe', kind: 'brood_mother' }).recolour, 'the Imp Queen is recoloured, not tinted');
  for (const k of ['aldric_eternal', 'lantern_wraith']) { const s = hdSpecFor(H, data, { side: 'foe', kind: k }); assert.equal(s.type, 'fal'); assert.ok(s.aura && s.recolour && s.ghost, `${k}: a green see-through ghost with a flame aura`); }
  // every story speaker with a look is a person on Tabard or fal; every speaker and boss a portrait
  for (const [id, sp] of Object.entries(data.story.speakers)) {
    if (sp.look) { const s = hdSpecFor(H, data, { side: 'npc', speaker: id }); assert.ok(s && (s.type === 'tabard' || s.type === 'fal'), `speaker ${id}`); }
    if (sp.look || sp.boss) assert.ok(hdSpecFor(H, data, portraitWho(data, { who: id })), `portrait of ${id}`);
  }
  // R4 (owner D3): the fodder are Model Library troops — each model is in the library, with a .glb; R6.8 (lessons rule 77:
  // no untextured models): each weapon a fal weapon id whose painted Tabard prop exists — never a Grimring code-built one
  const lib = JSON.parse(readFileSync(new URL('../../../../model-library/data/models.json', import.meta.url), 'utf8'));
  const falHeld = new Map(fal.items.filter(i => i.kind === 'held').map(i => [i.id, i]));
  for (const [k, e] of lists(MAP.foes)) if (e.library) {
    const m = lib.models.find(x => x.id === e.library); assert.ok(m && m.status === 'ready', `${k}: library model ${e.library}`);
    assert.ok(existsSync(new URL(`../../../../model-library/${m.glb}`, import.meta.url)), `${k}: ${m.glb}`);
    for (const w of Object.values(e.weapon || {})) {
      const it = falHeld.get(w);
      assert.ok(it, `${k}: weapon "${w}" is not a fal held prop (a code-built Grimring weapon is untextured)`);
      assert.match(it.file, /tabard\/models\/props\/held_.+\.glb$/, `${k}: ${w} is a painted Tabard prop`);
      assert.ok(existsSync(new URL(`../../../../avatar-3d/fal/${it.file}`, import.meta.url)), `${k}: ${it.file}`);
    }
  }
  // every troop variant draws with the weapon its row names, and the same one for the same foe id (every screen)
  for (const k of Object.keys(MAP.foes)) if (MAP.foes[k]?.library) {
    const seen = new Set();
    for (let id = 0; id < 8; id++) {
      const s = hdSpecFor(H, data, { side: 'foe', kind: k, id }), again = hdSpecFor(H, data, { side: 'foe', kind: k, id });
      assert.equal(s.key, again.key, `${k} #${id}: the same body twice`);
      for (const w of Object.values(s.weapon)) assert.ok(falHeld.has(w), `${k} #${id}: ${w}`);
      seen.add(JSON.stringify(s.weapon));
    }
    const want = new Set([MAP.foes[k], ...(MAP.foes[k].variants || []).map(v => ({ ...MAP.foes[k], ...v }))].map(v => JSON.stringify(v.weapon || {})));
    assert.deepEqual([...seen].sort(), [...want].sort(), `${k}: ids 0-7 (the preload) reach every variant's weapon`);
  }
  // heroes: always Tabard, with or without a preset
  for (const cls of Object.keys(data.classes.classes)) assert.equal(hdSpecFor(H, data, { side: 'hero', cls, gear: {}, preset: null }).type, 'tabard');
  // with nothing loaded, nothing can be drawn (the stand-in stays and the console says why)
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

test('the creator offers Tabard own options: every hair style Tabard builds, the random looks only Tabard ids (R2.4)', async () => {
  const { HAIR, RANDOM_LISTS, randomPreset } = await import('../../js/ui/looks.js');
  const { FACE_OPTIONS } = await import('../../../../avatar-3d/tabard/js/face.js');
  const hair = JSON.parse(readFileSync(new URL('../../../../avatar-3d/tabard/data/hair.json', import.meta.url)));
  assert.deepEqual(HAIR.map(h => h[0]).sort(), Object.keys(hair.styles).sort(), 'the creator lists every Tabard hair style, and only those');
  for (const [key, list] of Object.entries(RANDOM_LISTS)) {
    const have = new Set(FACE_OPTIONS[key].map(o => o[0]));
    for (const id of list) assert.ok(have.has(id), `${key} ${id} has no Tabard face option`);
  }
  for (let i = 0; i < 40; i++) { const p = randomPreset(); assert.ok(hair.styles[p.hair.id], p.hair.id); assert.equal(p.format, 'tabard-look'); }
  // the hero's look reaches Tabard as is (face + hair fields)
  const look = { body: { form: 'fem' }, skin: { color: '#8d5a3c' }, hair: { id: 'locs', color: '#1d1a22' }, eyes: { id: 'cat', color: '#4a7a4a' }, brows: { id: 'thin' }, extras: { id: 'freckles' }, facialHair: { id: 'none' } };
  const t = tabardFromLook(H, look);
  assert.deepEqual(t.look.hair, look.hair); assert.deepEqual(t.look.eyes, look.eyes); assert.equal(t.look.skin.color, '#8d5a3c');
});

test('R5.1: no named boss or foe on a tinted stand-in — their own fal body, a recolour, Tabard from their look, the Fauna Kit bat', () => {
  for (const group of ['foes', 'bosses']) for (const [id, e] of lists(MAP[group])) {
    assert.ok(!e.tint, `${group}.${id}: a multiply tint muddies the painting — use a recolour (R5.1)`);
    for (const v of e.variants || []) assert.ok(!v.tint && !v.variants, `${group}.${id}: a variant is a plain partial entry with no tint`);
  }
  const spec = k => hdSpecFor(H, data, { side: 'foe', kind: k });
  assert.equal(spec('maud').body, 'marsh-hag');
  assert.equal(spec('corwen').body, 'shrine-cultist');
  assert.equal(spec('marrow').body, 'barrow-ghoul');
  for (const k of ['orsolya', 'sabel']) { const s = spec(k); assert.equal(s.type, 'tabard', `${k} is drawn from her own look`); assert.ok(s.items.length >= 3, `${k} wears her outfit`); }
  for (const k of ['wingspawn', 'gloomwing']) { const s = spec(k); assert.equal(s.type, 'bat'); assert.ok(s.span > data.enemies[k === 'gloomwing' ? 'bosses' : 'foes'][k].height, `${k}: wings wider than it is tall`); }
  for (const k of ['hound', 'wisp', 'wyrmling', 'golem_boss', 'bronze_warden']) assert.ok(spec(k).recolour, `${k}: a proper recolour`);
});

test('R5.2: variants — a squad of one kind is several bodies, picked by id the same way every time; a portrait is the base', async () => {
  const { variantOf } = await import('../../js/render/hd-map.js');
  for (const [id, e] of lists(MAP.foes)) {
    if (!e.variants) continue;
    const keys = new Set();
    for (let i = 0; i < 12; i++) keys.add(hdSpecFor(H, data, { side: 'foe', kind: id, id: i }).key);
    assert.equal(keys.size, e.variants.length + 1, `${id}: every variant is drawn somewhere in a squad`);
    assert.equal(hdSpecFor(H, data, { side: 'foe', kind: id, id: 5 }).key, hdSpecFor(H, data, { side: 'foe', kind: id, id: 5 }).key, 'same id, same body');
    assert.equal(variantOf(e, { kind: id }), e, 'no id (portrait, preload): the base');
  }
});
