// Saves (lessons rule 36): every field round-trips through the real write/load; describe() gives the "which save?"
// choice real lines and never invents a time; fight events land on the right hero (loot in that pid's bag, gold, xp,
// levels); a full bag sells the find; a cleared chapter opens the next place. Run: node --test prototypes/wyrmroad/tests/ui/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const data = Object.fromEntries(['classes', 'enemies', 'chapters', 'items', 'story', 'acts'].map(k => [k, JSON.parse(readFileSync(join(D, `${k}.json`), 'utf8'))]));
data.storyActs = JSON.parse(readFileSync(join(D, 'story-acts.json'), 'utf8'));
const { mergeActs, routeFor, progressOf } = await import('../../js/sim/route.js');
mergeActs(data);

// a tiny localStorage for node
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() };

const S = await import('../../js/save.js');
const { createLocalSession } = await import('../../js/game.js');

function sample() {
  const save = S.freshSave();
  const a = S.newHero(data, { name: 'Ash', cls: 'vanguard', look: { body: { form: 'fem', chestSize: 'round', skin: '#c98e66' }, hair: { id: 'bob', color: '#a8642a' }, eyes: { id: 'almond', color: '#3a6a9a' }, brows: { id: 'arched' }, extras: { id: 'freckles' }, facialHair: { id: 'none' }, skin: { color: '#c98e66' } } });
  const b = S.newHero(data, { name: 'Bryn', cls: 'arcanist' });
  a.gold = 123; a.xp = 200; a.level = 3; a.bag.push({ uid: 'x1', base: 'briarwood_vanguard_weapon', rarity: 'rare', bonus: [{ stat: 'crit', v: 2 }, { stat: 'hp', v: 9 }] });
  // Acts II/III: both choices, an ending found on another road earlier (rule 36: every new field round-trips)
  a.story = { reached: 12, done: ['millbrook', 'thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow', 'brokenreach', 'underway', 'bellwater', 'ashfall'],
    ending: 'free', choices: { act1: 'free', act2: 'bond' }, finale: 'song', endings: ['song'],
    flags: { grell_fate: 'spare', millbrook_purse: 'take', blood_bell: 'ring' }, got: ['millbrook_purse:take'] };   // R7: choices with a price
  b.story = { reached: 2, done: ['millbrook', 'thornwood'], ending: null, choices: {}, finale: null, endings: [], flags: {}, got: [] }; a.playTime = 1234.5; a.best = { millbrook: 301 };
  a.shop = { turn: 3, stock: [{ uid: 's1', base: 'homespun_vanguard_armour', rarity: 'fine', bonus: [{ stat: 'def', v: 1 }] }] };
  save.heroes.push(a, b); save.lastHero = a.id;
  return save;
}

test('every field of every hero survives write → load', () => {
  store.clear();
  const save = sample();
  assert.ok(S.writeSave(save));
  assert.ok(save.playedAt > 0, 'writing play stamps the time');
  const back = S.loadSave(data);
  assert.deepEqual(back, JSON.parse(JSON.stringify(save)));
  // and every key a new hero has is one that comes back
  for (const k of Object.keys(save.heroes[0])) assert.ok(k in back.heroes[0], `hero.${k} round-trips`);
});

test('a broken or foreign save never crashes and keeps what it can', () => {
  store.clear();
  store.set(S.SAVE_KEY, '{nope');
  assert.deepEqual(S.loadSave(data).heroes, []);
  store.set(S.SAVE_KEY, JSON.stringify({ v: 1, heroes: [{ name: 'Odd', cls: 'nobody' }, { name: 'Real', cls: 'warden', xp: 400, gear: { weapon: { junk: 1 } } }] }));
  const s = S.loadSave(data);
  assert.equal(s.heroes.length, 1);
  assert.equal(s.heroes[0].name, 'Real');
  assert.equal(s.heroes[0].level, 4, 'level comes from experience (400 xp)');
  assert.equal(s.heroes[0].gear.weapon, undefined, 'a broken item is dropped');
  assert.equal(s.playedAt, 0, 'no time recorded → 0, never "now"');
});

test('describe() shows heroes, levels and chapters, and never invents a time', () => {
  const save = sample(); save.playedAt = 1_700_000_000_000;
  const d = S.describeSaves({ save: JSON.stringify(save) }, data);
  assert.equal(d.playedAt, 1_700_000_000_000);
  assert.match(d.lines[0], /^Ash: level 3 Vanguard, at Halvenhold, 123 gold$/);
  assert.match(d.lines[1], /^Bryn: level 1 Arcanist, at Fenmere Crossing/);   // R7: the new chapter after Thornwood
  assert.match(d.lines.at(-1), /12 chapters cleared, 21 min played/);
  const noTime = S.describeSaves({ save: JSON.stringify({ ...save, playedAt: undefined }) }, data);
  assert.equal(noTime.playedAt, 0);
  assert.deepEqual(S.describeSaves({ save: null }).lines, ['No heroes saved']);
  assert.deepEqual(S.describeSaves({ save: '{' }).lines, ['No heroes saved']);
  for (let i = 0; i < 4; i++) save.heroes.push(S.newHero(data, { name: `H${i}`, cls: 'duelist' }));
  assert.ok(S.describeSaves({ save: JSON.stringify(save) }, data).lines.some(l => /and 3 more heroes/.test(l)));
});

test('fight events land on the right hero: loot to that pid, gold, experience, levels', () => {
  const save = sample(), [a, b] = save.heroes;
  const heroOf = pid => ({ p1: a, p2: b }[pid] || null);
  const it = { uid: 'n1', base: 'homespun_arcanist_head', rarity: 'common', bonus: [] };
  const bagA = a.bag.length, bagB = b.bag.length;
  S.applyEvents(save, data, heroOf, [
    { type: 'loot', pid: 'p2', item: it }, { type: 'gold', pid: 'p1', amount: 17 }, { type: 'xp', pid: 'p2', amount: 70 },
    { type: 'levelUp', pid: 'p2', level: 2 }, { type: 'gold', pid: 'bot', amount: 99 }, { type: 'loot', pid: 'bot', item: it },
  ]);
  assert.equal(a.bag.length, bagA); assert.equal(b.bag.length, bagB + 1); assert.equal(b.bag.at(-1).uid, 'n1');
  assert.equal(a.gold, 140); assert.equal(b.gold, 0);
  assert.equal(b.xp, 70); assert.equal(b.level, 2);
});

test('a full bag sells the find for gold instead of losing it', () => {
  const save = sample(), [a] = save.heroes;
  while (a.bag.length < S.BAG_SIZE) a.bag.push({ uid: `f${a.bag.length}`, base: 'homespun_vanguard_head', rarity: 'common', bonus: [] });
  const notes = S.applyEvents(save, data, () => a, [{ type: 'loot', pid: 'p1', item: { uid: 'z', base: 'homespun_vanguard_feet', rarity: 'rare', bonus: [] } }], { salvage: () => 12 });
  assert.equal(a.bag.length, S.BAG_SIZE);
  assert.equal(a.gold, 135);
  assert.equal(notes[0].kind, 'bagFull');
});

test('clearing a chapter marks it, opens the next place on the hero\'s own road and keeps the best time', () => {
  const h = S.newHero(data, { name: 'C', cls: 'warden' });
  S.chapterCleared(data, h, 'millbrook', 400); S.chapterCleared(data, h, 'millbrook', 350); S.chapterCleared(data, h, 'millbrook', 500);
  assert.deepEqual(h.story.done, ['millbrook']); assert.equal(h.story.reached, 1); assert.equal(h.best.millbrook, 350);
  for (const id of ['thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow']) S.chapterCleared(data, h, id, 600);
  assert.equal(h.story.reached, 7, 'no choice made yet: the road ends at Crownhollow, which offers the choice again');
  assert.equal(progressOf(data, h.story).route[7], 'crownhollow', 'R7: the two added chapters were passed by, not in the way');
});

test('Acts II/III: old saves, choices, the road, the finale and every ending found (rule 36)', () => {
  // a round-1 save: `ending` was the Act I choice
  store.clear();
  const save = S.freshSave(), old = S.newHero(data, { name: 'Old', cls: 'duelist' });
  old.story = { reached: 5, done: ['millbrook', 'thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow'], ending: 'hold' };
  save.heroes.push(old); S.writeSave(save);
  let h = S.loadSave(data).heroes[0];
  assert.equal(h.story.choices.act1, 'hold');
  assert.equal(routeFor(data, h.story.choices)[h.story.reached], 'kingsway', 'an old hold-road hero stands at Kingsway');
  // play the hold road to the Kiln, choose "break", walk Act III to its end
  for (const id of ['kingsway', 'rookhaven', 'kiln']) S.chapterCleared(data, h, id, 300);
  assert.equal(h.story.reached, 11, 'the Kiln waits for its choice (R8: Gallows Moor, added behind it, is passed by)');
  h.story.choices.act2 = 'break';
  for (const id of ['wildwyrm', 'wraithlight']) assert.deepEqual(S.chapterCleared(data, h, id, 300), { finale: null });
  assert.deepEqual(S.chapterCleared(data, h, 'burningcrown', 300), { finale: 'unbound' });
  assert.equal(h.story.finale, 'unbound'); assert.deepEqual(h.story.endings, ['unbound']);
  // co-op: a friend's road puts this hero on it for the run
  const f = S.newHero(data, { name: 'Friend', cls: 'arcanist' });
  S.chapterCleared(data, f, 'brokenreach', 200);
  assert.equal(f.story.choices.act1, 'free', 'playing a free-road chapter puts the hero on the free road');
  // everything comes back from the real save
  const s2 = S.freshSave(); s2.heroes.push(h, f); S.writeSave(s2);
  const back = S.loadSave(data);
  assert.deepEqual(back.heroes[0].story, JSON.parse(JSON.stringify(h.story)));
  assert.equal(progressOf(data, back.heroes[0].story).act, 3);
  // junk is cleaned, never crashes
  const junk = S.freshSave(); junk.heroes.push({ ...S.newHero(data, { name: 'J', cls: 'vanguard' }), story: { done: ['nowhere', 'millbrook'], choices: { act1: 'sideways', act2: 'crown' }, endings: ['made_up', 'song'], finale: 'nope' } });
  S.writeSave(junk);
  const j = S.loadSave(data).heroes[0].story;
  assert.deepEqual(j.done, ['millbrook']); assert.deepEqual(j.choices, {}); assert.deepEqual(j.endings, ['song']); assert.equal(j.finale, null); assert.equal(j.reached, 1);
});

test('equip: other classes cannot wear it; a two-handed weapon keeps the off hand (R3: bracers, a hip focus, an arm-shield)', () => {
  const h = S.newHero(data, { name: 'W', cls: 'warden' });
  assert.ok(h.gear.offhand, 'the Warden starts with a shield');
  h.bag.push({ uid: 'v', base: 'briarwood_vanguard_weapon', rarity: 'common', bonus: [] });
  assert.equal(S.equip(data, h, 'v'), false);
  const two = data.items.items.find(b => b.hand === 'two' && b.cls.includes('vanguard'));
  const v = S.newHero(data, { name: 'V', cls: 'vanguard' });
  v.gear.offhand = { uid: 'o', base: 'homespun_warden_offhand', rarity: 'common', bonus: [] };
  v.bag.push({ uid: 't', base: two.id, rarity: 'fine', bonus: [] });
  assert.ok(S.equip(data, v, 't'));
  assert.equal(v.gear.weapon.uid, 't'); assert.equal(v.gear.offhand.uid, 'o', 'the off hand stays on');
});

test('the local session never drops a press that lands between steps', () => {
  const T = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(D, 'tuning.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, v.value]));
  const s = createLocalSession({ data, T, chapter: 'millbrook', heroes: [{ pid: 'p1', name: 'A', cls: 'duelist', level: 1 }], seed: 5 });
  // a 144 Hz frame: no step yet, but the press is remembered…
  let r = s.tick(1 / 144, { p1: { heavy: true } });
  assert.equal(r.events.length, 0);
  // …and the next frame's step swings it
  r = s.tick(1 / 60, { p1: {} });
  assert.ok(r.events.some(e => e.type === 'move' && e.kind === 'heavy'), 'the Heavy pressed between steps happened');
  // a Defend tap that is up again before the next step still rolls (a dodge) — once the Heavy is over
  for (let k = 0; k < 6; k++) s.tick(0.2, { p1: {} });
  s.tick(1 / 144, { p1: { defend: true } });
  r = s.tick(1 / 60, { p1: {} });
  assert.ok(r.events.some(e => e.type === 'roll'), 'the quick Defend tap rolled');
  assert.ok(r.alpha >= 0 && r.alpha < 1);
  const h = s.G.heroes[0];
  assert.ok('px' in h && 'pz' in h, 'previous positions are set for smooth drawing');
  // paused: presses are not kept for later
  s.pause(); s.tick(1 / 60, { p1: { attack: true } }); s.resume();
  r = s.tick(1 / 30, { p1: {} });
  assert.ok(!r.events.some(e => e.kind === 'combo'), 'a press during the pause does not fire after it');
});

test('co-op trading: Give moves a bag item (or a worn one) to the other hero, and the save keeps it (#111)', () => {
  const a = S.newHero(data, { name: 'Ash', cls: 'vanguard', look: {} }), b = S.newHero(data, { name: 'Bryn', cls: 'arcanist', look: {} });
  const item = { uid: 'g1', base: data.items.items[0].id, rarity: 'fine', bonus: [] };
  a.bag.push(item);
  assert.equal(S.giveItem(a, b, { uid: 'g1' })?.uid, 'g1');
  assert.ok(!a.bag.some(i => i.uid === 'g1') && b.bag.some(i => i.uid === 'g1'));
  const worn = Object.keys(a.gear)[0];
  if (worn) { const it = a.gear[worn]; assert.equal(S.giveItem(a, b, { slot: worn }), it); assert.ok(!a.gear[worn] && b.bag.includes(it)); }
  while (b.bag.length < S.BAG_SIZE) b.bag.push({ uid: `f${b.bag.length}`, base: item.base, rarity: 'common', bonus: [] });
  a.bag.push({ uid: 'g2', base: item.base, rarity: 'common', bonus: [] });
  assert.equal(S.giveItem(a, b, { uid: 'g2' }), null, 'a full bag refuses');
  assert.equal(S.giveItem(a, a, { uid: 'g2' }), null, 'not to yourself');
  // round trip through the real save calls
  store.clear();
  S.writeSave({ v: 1, heroes: [a, b], settings: {} });
  const back = S.loadSave(data);
  assert.ok(back.heroes[1].bag.some(i => i.uid === 'g1') && !back.heroes[0].bag.some(i => i.uid === 'g1'));
});
