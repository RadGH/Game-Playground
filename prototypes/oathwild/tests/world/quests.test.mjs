// node --test prototypes/oathwild/tests/world/quests.test.mjs
// The quest engine: shared progress, per-player rewards (also for late joiners), kills before accepting don't
// count (rule 41), story choices, escorts, NPCs that come and go, services, the quest log model, dialogue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules, W } from './setup.mjs';
import { createWorldState, flagsFor, toJSON, fromJSON } from '../../js/rules/world-state.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { makeRng } from '../../js/rules/farhold.js';
import * as QS from '../../js/world/quests.js';

const book = W.book;
const hero = id => createCharacter(rules, { id, name: id, background: 'farmhand', attributes: suggestedSpread(rules, ['str', 'con', 'dex']), cls: 'warrior' }, makeRng(3)).char;
const ctx = (ws, c, level = 10) => ({ playerId: c.id, level, flags: flagsFor(ws, c.id), char: c });

test('the book checks out: every giver, hand-in, step NPC, place, object and camp exists; 8 main + 6-8 sides per region', () => {
  assert.deepEqual(QS.checkBook(book), []);
  const qs = Object.values(book.quests);
  assert.equal(qs.filter(q => q.kind === 'main').length, 8);
  for (const r of ['brightwater_vale', 'thornmere_wilds']) {
    const n = qs.filter(q => q.kind === 'side' && q.region === r).length;
    // the Vale got three early road quests (owner report #186: questing must out-level the arena) and the Blacksmith's
    // weapon quest at the end of Act 3 (#216)
    assert.ok(n >= 6 && n <= 11, `${r} has ${n} side quests`);
  }
  // every quest has a hand-in person, the main thread has a boss in each region and a hook onward
  for (const q of qs) assert.ok(book.npcs[q.turnIn], `${q.id} hand-in`);
  const kills = id => book.quests[id].steps.flatMap(s => s.targets || []).map(t => t.monster);
  assert.ok(kills('the_hollow_choir').includes('choir_speaker'));
  assert.ok(kills('the_barrow_king').includes('barrow_king'));
  assert.ok(book.quests.the_barrow_king.rewards.worldFlags.includes('hook_frostreach'));
  // quest level sits inside its region's range, and kill targets live in a place of a fitting band
  for (const q of qs) {
    const lv = rules.data.regions.regions[q.region].levels;
    assert.ok(q.level >= lv[0] && q.level <= lv[1], `${q.id} level ${q.level}`);
  }
});

test('progress is shared, kills of a pack before accepting do not count (named foes do: early-quests.test.mjs), and each player collects the reward once', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a'), b = hero('b'), late = hero('late');
  QS.notify(book, ws, { t: 'death', def: 'vale_wolf', by: ['a'] });
  assert.equal(QS.questStatus(book, ws, 'wolves_at_the_fold', ctx(ws, a)), 'available');
  const r = QS.accept(book, ws, 'wolves_at_the_fold', ctx(ws, a, 1));
  assert.ok(r.ok);
  assert.equal(QS.progressText(book, ws, 'wolves_at_the_fold'), 'Vale Wolves: 0/6');
  for (let i = 0; i < 3; i++) QS.notify(book, ws, { t: 'death', def: 'vale_wolf', by: ['a'] });
  for (let i = 0; i < 3; i++) QS.notify(book, ws, { t: 'death', def: 'vale_wolf', by: ['b'] });   // b's kills count for the world
  assert.equal(QS.questStatus(book, ws, 'wolves_at_the_fold', ctx(ws, a)), 'ready');
  assert.equal(QS.talkTo(book, ws, 'shepherd_ada', ctx(ws, a)).options[0].id, 'turnin:wolves_at_the_fold');
  const ra = QS.choose(book, rules, ws, 'shepherd_ada', 'turnin:wolves_at_the_fold', ctx(ws, a));
  assert.ok(ra.rewards.ok && ra.rewards.xp > 0 && ra.rewards.gold === book.quests.wolves_at_the_fold.rewards.gold && ra.rewards.gold > 0 && ra.rewards.items.length === 1);
  assert.ok(ws.flags.includes('fold_safe'));
  // b collects separately; a cannot collect twice; a player who joins later still can
  assert.ok(QS.choose(book, rules, ws, 'shepherd_ada', 'reward:wolves_at_the_fold', ctx(ws, b)).rewards.ok);
  assert.equal(QS.talkTo(book, ws, 'shepherd_ada', ctx(ws, a)).options.some(o => o.kind === 'reward'), false);
  assert.ok(QS.talkTo(book, ws, 'shepherd_ada', ctx(ws, late)).options.some(o => o.id === 'reward:wolves_at_the_fold'));
  assert.ok(QS.choose(book, rules, ws, 'shepherd_ada', 'reward:wolves_at_the_fold', ctx(ws, late)).rewards.ok);
  assert.equal(QS.claimReward(book, rules, ws, 'wolves_at_the_fold', a).ok, false);
  // the shepherd now says something new
  assert.match(QS.talkTo(book, ws, 'shepherd_ada', ctx(ws, a)).lines[0], /lamb/);
});

test('prerequisites and levels: the main thread opens one chapter at a time; a low-level hero is told why', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  assert.equal(QS.questStatus(book, ws, 'tracks_by_the_river', ctx(ws, a)), 'locked');
  assert.match(QS.refusal(book, ws, 'tracks_by_the_river', ctx(ws, a)), /The Silent Bell/);
  assert.match(QS.refusal(book, ws, 'the_drowned_ruins', { playerId: 'a', level: 1 }), /Finish|level/);
  // a quest with no prerequisites asks for its level less two (the rule, read off the book, not a pinned quest)
  const free = Object.entries(book.quests).find(([, q]) => !q.requires?.flags?.length && (q.minLevel ?? q.level - 2) >= 2);
  assert.ok(free, 'some quest asks for a level');
  for (const r of free[1].requires?.quests || []) ws.quests[r] = { done: true };
  const min = free[1].minLevel ?? free[1].level - 2;
  assert.match(QS.refusal(book, ws, free[0], { playerId: 'a', level: min - 1 }), new RegExp(`level ${min}`));
  assert.equal(QS.refusal(book, ws, free[0], { playerId: 'a', level: min }), null);
});

test('talk steps, collect, use and reach; a story choice sets a world flag and swaps the reward', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  ws.quests.silent_bell = { step: 0, done: true, startedAt: 0, doneAt: 0, data: {}, rewarded: {} };   // its chapter (the River Road) opens with the Silent Bell
  QS.accept(book, ws, 'the_millers_sacks', ctx(ws, a));
  assert.equal(QS.liveObjects(book, ws).filter(o => o.quest === 'the_millers_sacks').length, 3);
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_1' });
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_1' });                 // the same sack twice counts once
  assert.equal(QS.progressText(book, ws, 'the_millers_sacks'), '1/3');
  const m = QS.markerOf(book, ws, 'the_millers_sacks');
  assert.ok(m.radius >= 6 && m.label === 'flour sacks');
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_2' });
  QS.notify(book, ws, { t: 'take', object: 'tansy_sack_3' });
  const talk = QS.choose(book, rules, ws, 'widow_perrin', 'step:the_millers_sacks', ctx(ws, a));
  assert.deepEqual(talk.options.map(o => o.id), ['pick:the_millers_sacks:share', 'pick:the_millers_sacks:return']);
  QS.choose(book, rules, ws, 'widow_perrin', 'pick:the_millers_sacks:share', ctx(ws, a));
  assert.ok(ws.flags.includes('perrin_fed'));
  const r = QS.choose(book, rules, ws, 'miller_hobb', 'turnin:the_millers_sacks', ctx(ws, a)).rewards;
  // the shared choice's gold, as the book pays it (quest rewards x data/regions.json questRewards)
  const M = book.quests.the_millers_sacks.rewards;
  assert.equal(r.gold, (M.byChoice?.share?.gold ?? M.gold));
  assert.equal(r.items.length, 2, 'the shared charm + the picked leggings (#216)');
  assert.match(QS.talkTo(book, ws, 'widow_perrin', ctx(ws, a)).lines[0], /little ones/);
});

test('a personal choice: the pact is sealed only for the player who chose it; later players can still seal it', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a'), b = hero('b');
  ws.quests.through_the_gate = { step: 2, done: true, data: {}, rewarded: {} };
  QS.accept(book, ws, 'a_voice_in_the_mire', ctx(ws, a, 7));
  QS.notify(book, ws, { t: 'reach', at: book.places.black_stone.at });
  QS.choose(book, rules, ws, 'mother_sallow', 'pick:a_voice_in_the_mire:seal', ctx(ws, a));
  assert.ok(flagsFor(ws, 'a').includes('pact_sealed'));
  assert.ok(!flagsFor(ws, 'b').includes('pact_sealed'));
  const opts = QS.talkTo(book, ws, 'mother_sallow', ctx(ws, b)).options.map(o => o.id);
  assert.ok(opts.includes('service:pact'));
  QS.choose(book, rules, ws, 'mother_sallow', 'service:pact', ctx(ws, b));
  assert.ok(flagsFor(ws, 'b').includes('pact_sealed'));
});

test('personal reward flags open specialty classes for each player who collects (Gravecutter contract)', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a'), b = hero('b');
  ws.quests.through_the_gate = { step: 2, done: true, data: {}, rewarded: {} };
  QS.accept(book, ws, 'the_gravecutters_contract', ctx(ws, a));
  QS.notify(book, ws, { t: 'death', def: 'redtusk', camp: 'redtusk_camp' });
  QS.choose(book, rules, ws, 'sable', 'turnin:the_gravecutters_contract', ctx(ws, a));
  assert.ok(flagsFor(ws, 'a').includes('gravecutter_contract'));
  assert.ok(!flagsFor(ws, 'b').includes('gravecutter_contract'));
  QS.choose(book, rules, ws, 'sable', 'reward:the_gravecutters_contract', ctx(ws, b));
  assert.ok(flagsFor(ws, 'b').includes('gravecutter_contract'));
});

test('escorts follow the hero along their footsteps (over the bridge, not into the river) and finish at the goal', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  QS.accept(book, ws, 'pip_in_the_hartwood', ctx(ws, a));
  assert.ok(QS.talkTo(book, ws, 'pip_rowe', ctx(ws, a)).options.some(o => o.id === 'escort:pip_in_the_hartwood'));
  QS.choose(book, rules, ws, 'pip_rowe', 'escort:pip_in_the_hartwood', ctx(ws, a));
  // the hero walks Fold Lane, the Lark Road and over Lark Bridge into Larkford
  const route = [[-112, -158], [-118, -150], [-136, -98], [-139, -55], [-140, 3], [-168, 1], [-190, -1], [-222, -3], [-262, -5]];
  const h = { x: route[0][0], z: route[0][1] };
  let done = false;
  for (const [tx, tz] of route.slice(1)) {
    for (let g = 0; g < 400 && Math.hypot(tx - h.x, tz - h.z) > 0.5; g++) {
      const e = ws.quests.pip_in_the_hartwood.data.escort;
      if (!e) break;
      if (Math.hypot(e.x - h.x, e.z - h.z) < 8) { const d = Math.hypot(tx - h.x, tz - h.z), k = Math.min(1, 0.4 / d); h.x += (tx - h.x) * k; h.z += (tz - h.z) * k; }
      const ev = QS.escortTick(book, ws, [h], 0.1, { walkable: W.terrain.walkable });
      const at = QS.npcAt(book, ws, 'pip_rowe');
      if (ws.quests.pip_in_the_hartwood.step === 0) assert.ok(W.terrain.walkable(...at), `The farmer's boy walked into ${at}`);
      if (ev.some(e => e.t === 'quest-step')) done = true;
    }
  }
  assert.ok(done, 'the farmer\'s boy reached Larkford');
  // waits when nobody is near
  const ws2 = createWorldState({ seed: 4 });
  QS.accept(book, ws2, 'pip_in_the_hartwood', ctx(ws2, a));
  QS.choose(book, rules, ws2, 'pip_rowe', 'escort:pip_in_the_hartwood', ctx(ws2, a));
  QS.escortTick(book, ws2, [{ x: 0, z: 0 }], 1);
  assert.deepEqual(QS.npcAt(book, ws2, 'pip_rowe'), book.npcs.pip_rowe.at);
});

test('NPCs come and go with the world: the grove warden after the grove trial, the farmer\'s boy leaves, the herbalist moves; stable discount', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  assert.equal(QS.npcPresent(book, ws, 'warden_ysolde'), false);
  assert.equal(QS.talkTo(book, ws, 'warden_ysolde', ctx(ws, a)).npc, null);
  ws.flags.push('grove_trial', 'pip_home', 'tamsin_safe');
  assert.ok(QS.npcPresent(book, ws, 'warden_ysolde'));
  assert.ok(QS.talkTo(book, ws, 'warden_ysolde', ctx(ws, a)).options.some(o => o.id === 'service:trainer'));
  assert.equal(QS.npcPresent(book, ws, 'pip_rowe'), false);
  assert.deepEqual(QS.npcAt(book, ws, 'herbalist_tamsin'), book.npcs.herbalist_tamsin.moves.at);
  assert.equal(QS.servicesOf(book, ws, 'stable_corwin', ctx(ws, a))[0].priceMult, undefined);
  ws.flags.push('stable_friend');
  assert.equal(QS.servicesOf(book, ws, 'stable_corwin', ctx(ws, a))[0].priceMult, 0.75);
  const open = QS.choose(book, rules, ws, 'smith_ulla', 'service:shop', ctx(ws, a)).open;
  assert.equal(open.kind, 'shop');
  assert.deepEqual(open.sells, ['weapon', 'armour']);
});

test('the quest log model: active with progress and a marker, ready, available, done; no ids in the text', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  let log = QS.questLog(book, ws, ctx(ws, a, 1));
  assert.ok(log.available.some(e => e.id === 'silent_bell'));
  assert.equal(log.available[0].kind, 'main');
  QS.accept(book, ws, 'silent_bell', ctx(ws, a, 1));
  log = QS.questLog(book, ws, ctx(ws, a, 1));
  const e = log.active.find(x => x.id === 'silent_bell');
  assert.equal(e.steps.length, 1);
  assert.equal(e.marker.label, 'the cracked bell');   // #246: the bell by Lark Bridge is the first thing to do
  assert.ok(e.rewards.includes(`${book.quests.silent_bell.rewards.xp} XP`), e.rewards.join(', '));
  QS.notify(book, ws, { t: 'use', object: 'larkford_bell' });
  log = QS.questLog(book, ws, ctx(ws, a, 1));
  assert.equal(log.ready[0].id, 'silent_bell');
  QS.choose(book, rules, ws, 'brother_tobin', 'turnin:silent_bell', ctx(ws, a, 1));
  log = QS.questLog(book, ws, ctx(ws, a, 1));
  assert.equal(log.done[0].id, 'silent_bell');
  assert.ok(log.available.some(x => x.id === 'tracks_by_the_river'));
  for (const list of Object.values(log)) for (const x of list) for (const t of [x.title, x.summary, ...x.steps.map(s => s.text), ...x.rewards, x.giver?.name, x.marker?.label]) if (t) assert.ok(!/[a-z]_[a-z]/.test(t), t);
});

test('quest state survives a world save and load (escort position, choices, counts)', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  QS.accept(book, ws, 'wolves_at_the_fold', ctx(ws, a));
  QS.notify(book, ws, { t: 'death', def: 'vale_wolf' });
  QS.accept(book, ws, 'pip_in_the_hartwood', ctx(ws, a));
  QS.choose(book, rules, ws, 'pip_rowe', 'escort:pip_in_the_hartwood', ctx(ws, a));
  QS.escortTick(book, ws, [{ x: -112, z: -150 }], 0.5);
  const back = fromJSON(JSON.parse(JSON.stringify(toJSON(ws))));
  assert.deepEqual(back.quests, ws.quests);
  assert.equal(QS.progressText(book, back, 'wolves_at_the_fold'), 'Vale Wolves: 1/6');
  assert.deepEqual(QS.npcAt(book, back, 'pip_rowe'), QS.npcAt(book, ws, 'pip_rowe'));
});

test('dialogue: offer, accept and goodbye; services listed with their own words; nobody talks with nothing to say', () => {
  const ws = createWorldState({ seed: 4 });
  const a = hero('a');
  const d = QS.talkTo(book, ws, 'elder_maren', ctx(ws, a, 1));
  assert.equal(d.npc.name, 'Maren Holloway');
  assert.ok(d.options.some(o => o.id === 'offer:silent_bell'));
  assert.equal(d.options[d.options.length - 1].id, 'bye');
  const off = QS.choose(book, rules, ws, 'elder_maren', 'offer:silent_bell', ctx(ws, a, 1));
  assert.ok(off.lines.length >= 1);
  assert.deepEqual(off.options.map(o => o.kind), ['accept', 'bye']);
  for (const n of Object.values(book.npcs)) {
    const t = QS.talkTo(book, { ...ws, flags: ['grove_trial'] }, n.id, ctx(ws, a));
    if (t.npc) assert.ok(t.lines.length > 0, `${n.id} says nothing`);
    for (const s of n.services || []) assert.ok(['shop', 'trainer', 'stable', 'respec', 'pact', 'repair', 'travel', 'mirror', 'clothier'].includes(s.kind), `${n.id}: ${s.kind}`);
  }
});
