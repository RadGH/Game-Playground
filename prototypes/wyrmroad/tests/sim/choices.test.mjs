// R7 — choices with a price (owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off"):
// the table is whole and asked where it says; every gain and cost is applied once and shown in numbers; boons live in
// heroStats only for their act; the world's choices reshape the chapters they name; spots in the street hold the fight
// and play out the option; old saves keep their place with the two new chapters on the road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, loadT, play } from '../../tools/botrun.mjs';
import { createBrawl, step, chooseSpot, makeFoe } from '../../js/sim/brawl.js';
import { squadsFor } from '../../js/sim/squads.js';
import { chapterGear, heroStats, baseOf } from '../../js/sim/items.js';
import { progressOf, routeFor } from '../../js/sim/route.js';
import { cond, asksFor, boonsFor, effectText, effectGood, grantChoice, choiceItem, cleanFlags, lineShown, isAsk, askedIn } from '../../js/sim/choices.js';

const data = loadData(), T = loadT();
const C = data.choices.choices;
const chOf = id => data.chapters.chapters.find(c => c.id === id);
const BANNED = /\b(ember|veil|muster|rim|gyre|shove)\b/i;

test('the table: every choice is asked where it says, every option has a gain and a cost in words, no banned words', () => {
  const asks = new Map();
  for (const [sid, sc] of Object.entries(data.story.scenes)) for (const l of sc.lines) if (isAsk(l)) asks.set(l[1], sid);
  const spots = new Map();
  for (const ch of data.chapters.chapters) { for (const s of ch.sections) if (s.spot) spots.set(s.spot.choice, ch.id); for (const sp of ch.spots || []) spots.set(sp.choice, ch.id); }
  for (const [id, c] of Object.entries(C)) {
    assert.ok(['outro', 'spot'].includes(c.at), `${id}: at`);
    for (const ch of String(c.chapter).split('|')) assert.ok(chOf(ch), `${id}: chapter ${ch}`);
    if (c.at === 'outro') { const sid = asks.get(id); assert.ok(sid, `${id} is asked in a scene`); assert.ok(askedIn(c, data.chapters.chapters.find(x => x.outro === sid)?.id), `${id}: asked in its own chapter's closing scene (${sid})`); }
    else assert.ok(askedIn(c, spots.get(id)), `${id}: a spot in its chapter`);
    assert.ok(c.options.length >= 2 && c.options.length <= 3, `${id}: two or three options`);
    for (const o of c.options) {
      assert.ok(o.gains?.length && o.costs?.length, `${id}.${o.id}: a gain and a cost`);
      for (const e of [...o.gains, ...o.costs]) assert.ok(effectText(data, e).length > 4, `${id}.${o.id}: words for ${JSON.stringify(e)}`);
      for (const t of [o.label, o.blurb, o.story, c.title, c.prompt]) assert.ok(!t || !BANNED.test(t), `${id}: banned word in "${t}"`);
      if (c.who) assert.ok(data.story.speakers[c.who], `${id}: who ${c.who}`);
    }
  }
  // every number that is a boon reads right side round: a cost of yours is red, a gain green
  assert.equal(effectGood({ boon: 'price', k: 0.15 }), false); assert.equal(effectGood({ boon: 'hp', k: -0.1 }), false);
  assert.equal(effectGood({ boon: 'spell', k: 0.2 }), true); assert.equal(effectGood({ boon: 'charge', k: -0.15 }), true);
  assert.equal(effectText(data, { gold: 150 }), '+150 gold, now');
  assert.equal(effectText(data, { boon: 'hp', k: -0.1, act: [1] }), '−10% max health in Act I');
  // conditions on scene lines name real choices and options
  for (const sc of Object.values(data.story.scenes)) for (const l of sc.lines) if (l[3]) for (const part of l[3].split('|')) { const [c0, o] = part.replace(/^!/, '').split('='); assert.ok(C[c0], `line condition ${l[3]}`); if (o) assert.ok(C[c0].options.some(x => x.id === o), `line condition ${l[3]}`); }
});

test('cond: chosen, not chosen, either', () => {
  assert.ok(cond({ a: 'x' }, 'a=x')); assert.ok(!cond({ a: 'y' }, 'a=x')); assert.ok(cond({}, '!a')); assert.ok(!cond({ a: 'x' }, '!a'));
  assert.ok(cond({ a: 'y' }, '!a=x')); assert.ok(cond({ b: 'z' }, 'a=x|b=z')); assert.ok(cond({}, null));
  assert.deepEqual(asksFor(data, 'thornwood', {}), ['maud_fate']);
  assert.deepEqual(asksFor(data, 'thornwood', { maud_fate: 'spare' }), ['maud_fate', 'thorn_mark']);
  assert.deepEqual(cleanFlags(data, { maud_fate: 'spare', nope: 'x', vessa_fate: 'kill' }), { maud_fate: 'spare' });
});

test('gains and costs are applied once: the purse is paid once, a toll every time, gear once for your class', () => {
  const h = { cls: 'duelist', gold: 400, bag: [], story: {} };
  let r = grantChoice(data, h, 'millbrook_purse', 'take'); assert.equal(r.gold, 150); assert.equal(h.gold, 550);
  r = grantChoice(data, h, 'millbrook_purse', 'take'); assert.equal(r.gold, 0, 'no second purse on a replay'); assert.equal(h.gold, 550);
  assert.equal(h.story.flags.millbrook_purse, 'take');
  grantChoice(data, h, 'fenmere_ferry', 'pay'); grantChoice(data, h, 'fenmere_ferry', 'pay'); assert.equal(h.gold, 550 - 240, 'the toll is paid each time');
  const made = [];
  const mk = spec => { const it = choiceItem(data, spec, h, 'saltmere', () => 0.42); made.push(it); return it; };
  r = grantChoice(data, h, 'vessa_fate', 'finish', { makeItem: mk });
  assert.equal(r.items.length, 1); const b = baseOf(data.items, r.items[0]);
  assert.equal(b.slot, 'weapon'); assert.ok(b.cls.includes('duelist')); assert.equal(r.items[0].rarity, 'storied'); assert.equal(b.chapter, chOf('saltmere').tier);
  r = grantChoice(data, h, 'vessa_fate', 'finish', { makeItem: mk }); assert.equal(r.items.length, 0, 'the sword once');
  r = grantChoice(data, h, 'grell_chase', 'chase', { makeItem: spec => choiceItem(data, spec, h, 'rookhaven', () => 0.3) });
  assert.equal(r.items[0].base, 'leg_rook_ring'); assert.equal(r.items[0].rarity, 'legendary');
});

test('boons live in the one stat function, only in their act: the thorn-mark, the Blood Bell, Sabel\'s blessing', () => {
  const gear = chapterGear(data.items, 'arcanist', 1);
  const base = heroStats(data.classes, data.items, { cls: 'arcanist', level: 5, gear });
  const marked = heroStats(data.classes, data.items, { cls: 'arcanist', level: 5, gear, boons: boonsFor(data, { thorn_mark: 'take' }, 1) });
  assert.equal(marked.hp, Math.round(base.hp * 0.9)); assert.equal(marked.spell, Math.round(base.spell * 1.2)); assert.equal(marked.power, base.power);
  assert.deepEqual(boonsFor(data, { thorn_mark: 'take' }, 2), [], 'Act I only');
  const bell = heroStats(data.classes, data.items, { cls: 'arcanist', level: 5, gear, boons: boonsFor(data, { blood_bell: 'ring' }, 2) });
  assert.equal(bell.power, Math.round(base.power * 1.15)); assert.equal(bell.foodK, 0.7);
  // in a chapter: the hero's numbers and the food they eat
  const G = createBrawl({ data, T, chapter: 'kingsway', seed: 2, heroes: [{ pid: 'p', cls: 'warden', level: 12, gear: chapterGear(data.items, 'warden', 5), flags: { blood_bell: 'ring' } }] });
  const H = G.heroes[0]; H.hp = 10;
  G.props.push({ id: 999, type: 'food', x: H.x, z: H.z, kind: 'apple' });
  step(G, {}); const ate = G.events.find(e => e.type === 'food');
  assert.equal(ate.amount, Math.round(H.max * T.foodHeal * 0.7), 'food heals 30% less');
  // Sabel spared: the spell charges 15% faster in Act III
  const S0 = createBrawl({ data, T, chapter: 'siege', seed: 2, heroes: [{ pid: 'p', cls: 'vanguard', level: 15, gear: chapterGear(data.items, 'vanguard', 8) }] }).heroes[0];
  const S1 = createBrawl({ data, T, chapter: 'siege', seed: 2, heroes: [{ pid: 'p', cls: 'vanguard', level: 15, gear: chapterGear(data.items, 'vanguard', 8), flags: { sabel_fate: 'spare' } }] }).heroes[0];
  assert.ok(Math.abs(S1.chargeMax - S0.chargeMax * 0.85) < 0.05, `charge ${S0.chargeMax} → ${S1.chargeMax}`);
});

test('the world\'s choices reshape the chapters they name: fewer squads, a harder gate, a stronger ally, helpers', () => {
  const count = (ch, flags) => { const G = createBrawl({ data, T, chapter: ch, seed: 1, heroes: [{ pid: 'p', cls: 'vanguard', level: 7, gear: {}, flags }] }); return chOf(ch).sections.map(s => squadsFor(G, s).length); };
  const g0 = count('greyspire', {}), g1 = count('greyspire', { vessa_fate: 'spare' });
  assert.deepEqual(g1.slice(0, 4), g0.slice(0, 4).map(n => n - 1), 'one fewer Lantern squad in each Greyspire fight');
  const s0 = count('spine', {}), s1 = count('spine', { caravan: 'ropes' });
  assert.deepEqual(s1.slice(0, 4), s0.slice(0, 4).map(n => n - 1), 'one fewer zealot squad in each Spine fight');
  for (const [i, s] of chOf('spine').sections.slice(0, 4).entries()) { const gone = s.squads.find(q => q.if === '!caravan=ropes'); assert.ok(gone?.troops.zealot, `Spine fight ${i + 1}: the squad that goes is a zealot squad`); }
  const o0 = count('siege', {}), o1 = count('siege', { orsolya_fate: 'spare' });
  assert.deepEqual(o1.slice(0, 4), o0.slice(0, 4).map(n => n - 1), 'one fewer Silver squad at the Siege');
  const hp = flags => { const G = createBrawl({ data, T, chapter: 'homefront', seed: 1, heroes: [{ pid: 'p', cls: 'vanguard', level: 16, gear: {}, flags }] }); return G; };
  const A = hp({}), B = hp({ grell_chase: 'chase' });
  const fa = makeFoe(A, 'thug', data.enemies.foes.thug, 0, 0), fb = makeFoe(B, 'thug', data.enemies.foes.thug, 0, 0);
  assert.ok(Math.abs(fb.max - fa.max * 1.2) <= 1, `enemies +20% health (${fa.max} → ${fb.max})`);
  assert.ok(Math.abs(fb.power / fa.power - 1.1) < 1e-6, 'enemies +10% damage');
  // Grell as your ally in Act I: spared at the mill bridge he is 25% stronger, robbed 20% weaker
  const ally = flags => createBrawl({ data, T, chapter: 'greyspire', seed: 1, heroes: [{ pid: 'p', cls: 'duelist', level: 7, gear: {}, flags }] }).foes.find(f => f.team === 0);
  const a0 = ally({}), a1 = ally({ grell_fate: 'spare' }), a2 = ally({ grell_fate: 'finish' });
  assert.equal(a1.max, Math.round(a0.max * 1.25)); assert.equal(a2.max, Math.round(a0.max * 0.8));
  assert.equal(ally({ grell_fate: 'spare' }).max, a1.max);
  const allyAct2 = createBrawl({ data, T, chapter: 'brokenreach', seed: 1, heroes: [{ pid: 'p', cls: 'duelist', level: 12, gear: {}, flags: { grell_fate: 'spare' } }] }).foes.find(f => f.team === 0);
  const allyAct2b = createBrawl({ data, T, chapter: 'brokenreach', seed: 1, heroes: [{ pid: 'p', cls: 'duelist', level: 12, gear: {} }] }).foes.find(f => f.team === 0);
  assert.equal(allyAct2.max, allyAct2b.max, 'Act I only');
});

test('helpers walk in with the boss: Maud\'s wolves at Fenmere, Marrow\'s dead in the Underway — only when spared', () => {
  for (const [ch, flags, kind] of [['fenmere', { maud_fate: 'spare' }, 'wolf'], ['underway', { marrow_fate: 'spare' }, 'hollowborn']]) {
    const run = f => { const G = createBrawl({ data, T, chapter: ch, seed: 3, section: chOf(ch).sections.findIndex(s => s.boss), heroes: [{ pid: 'p', cls: 'warden', level: 12, gear: {}, ctrl: 'bot', flags: f }] }); for (let i = 0; i < 60 * 40 && !G.foes.some(x => x.boss && x.team === 1); i++) { if (G.hold) G.hold.go = true; step(G, {}); } return G.foes.filter(x => x.team === 0 && x.kind === kind); };
    assert.equal(run(flags).length, 2, `${ch}: two helpers`);
    assert.equal(run({}).length, 0, `${ch}: none without the choice`);
  }
});

test('a choice in the street holds the fight: the toll paid skips the third fight, the crew fought brings a squad and a strongbox', () => {
  const at = chOf('fenmere').sections.findIndex(s => s.spot);
  const start = () => { const G = createBrawl({ data, T, chapter: 'fenmere', seed: 4, section: at, heroes: [{ pid: 'p', cls: 'vanguard', level: 4, gear: chapterGear(data.items, 'vanguard', 1) }] }); for (let i = 0; i < 60 * 20 && !G.waitSpot; i++) step(G, { p: { mx: 1, mz: 0 } }); return G; };
  let G = start();
  assert.ok(G.waitSpot, 'the screen stops at the ferry');
  for (let i = 0; i < 60 * 5; i++) step(G, {}); assert.equal(G.foes.filter(f => f.team === 1).length, 0, 'nothing comes while nobody answers');
  const sp = G.props.find(p => p.type === 'spot');
  assert.equal(chooseSpot(G, 'p', 'fenmere_ferry', 'pay'), false, 'out of reach: no answer');
  G.heroes[0].x = sp.x - 0.5; G.heroes[0].z = sp.z;
  assert.ok(chooseSpot(G, 'p', 'fenmere_ferry', 'pay'));
  assert.equal(G.flags.fenmere_ferry, 'pay');
  let cleared = false; for (let i = 0; i < 60 * 3 && !cleared; i++) { step(G, {}); cleared = G.events.some(e => e.type === 'sectionClear'); }
  assert.ok(cleared, 'paid: the third fight is skipped'); assert.equal(G.stats.kills, 0);
  // fight the crew: this fight's squads + one more, and the strongbox
  G = start(); const sq = chOf('fenmere').sections[at].squads.length;
  const p2 = G.props.find(p => p.type === 'spot'); G.heroes[0].x = p2.x - 0.5; G.heroes[0].z = p2.z;
  assert.ok(chooseSpot(G, 'p', 'fenmere_ferry', 'fight'));
  assert.equal(G.sqList.length, sq + 1, 'an extra squad'); assert.ok(G.props.some(p => p.type === 'crate' && p.holds === 'item'), 'the strongbox');
  step(G, {}); assert.ok(G.events.some(e => e.type === 'chosen' && e.world), 'the answer goes out with the next step');
});

test('Rookhaven: chase Grell — one more fight and the Lucky Hook for every hero; let him go — the chapter ends', () => {
  const { G } = play({ data, T, chapter: 'rookhaven', n: 2, seed: 2 });   // bots chase (the option marked bot)
  assert.equal(G.outcome, 'won'); assert.equal(G.flags.grell_chase, 'chase');
  const at = chOf('rookhaven').sections.findIndex(s => s.spot);
  const G2 = createBrawl({ data, T, chapter: 'rookhaven', seed: 5, section: at, heroes: [{ pid: 'p', cls: 'duelist', level: 13, gear: chapterGear(data.items, 'duelist', 6) }, { pid: 'q', cls: 'warden', level: 13, gear: chapterGear(data.items, 'warden', 6) }] });
  for (let i = 0; i < 60 * 20 && !G2.waitSpot; i++) step(G2, { p: { mx: 1, mz: 0 }, q: { mx: 1, mz: 0 } });
  const sp = G2.props.find(p => p.type === 'spot'); G2.heroes[0].x = sp.x - 0.5; G2.heroes[0].z = sp.z;
  assert.ok(chooseSpot(G2, 'p', 'grell_chase', 'chase'));
  for (const h of G2.heroes) h.ctrl = 'bot';
  const loot = []; for (let i = 0; i < 60 * 240 && !G2.over; i++) { step(G2, {}); loot.push(...G2.events.filter(e => e.type === 'loot' && e.item.base === 'leg_rook_ring')); }
  assert.equal(G2.outcome, 'won'); assert.deepEqual(loot.map(e => e.pid).sort(), ['p', 'q'], 'the hook for each hero');
  const G3 = createBrawl({ data, T, chapter: 'rookhaven', seed: 5, section: at, heroes: [{ pid: 'p', cls: 'duelist', level: 13, gear: chapterGear(data.items, 'duelist', 6) }] });
  for (let i = 0; i < 60 * 20 && !G3.waitSpot; i++) step(G3, { p: { mx: 1, mz: 0 } });
  const s3 = G3.props.find(p => p.type === 'spot'); G3.heroes[0].x = s3.x - 0.5; G3.heroes[0].z = s3.z;
  chooseSpot(G3, 'p', 'grell_chase', 'go');
  for (let i = 0; i < 60 * 3 && !G3.over; i++) step(G3, {});
  assert.equal(G3.outcome, 'won', 'let go: the chapter ends'); assert.equal(G3.stats.kills, 0);
});

test('the Blood Bell: one answer per hero on the road, each hero their own, a boon at once', () => {
  const G = createBrawl({ data, T, chapter: 'kingsway', seed: 2, heroes: [{ pid: 'p', cls: 'warden', level: 12, gear: {} }, { pid: 'q', cls: 'arcanist', level: 12, gear: {} }] });
  const sp = G.props.find(p => p.type === 'spot' && p.choice === 'blood_bell'); assert.ok(sp && sp.perHero);
  for (const h of G.heroes) { h.x = sp.x - 0.4; h.z = sp.z; }
  const before = G.heroes[0].stats.power;
  assert.ok(chooseSpot(G, 'p', 'blood_bell', 'ring')); assert.equal(G.heroes[0].stats.power, Math.round(before * 1.15));
  assert.ok(!sp.used, 'the other hero can still answer'); assert.equal(chooseSpot(G, 'p', 'blood_bell', 'pass'), false, 'once each');
  assert.ok(chooseSpot(G, 'q', 'blood_bell', 'pass')); assert.ok(sp.used);
  assert.equal(G.flags.blood_bell, undefined, 'a hero\'s own choice, not the world\'s');
});

test('the two new Act I chapters: on the road in order, their scenes, a boss, levels 1–11; old saves keep their place', () => {
  assert.deepEqual(data.acts.routes.act1, ['millbrook', 'thornwood', 'fenmere', 'saltmere', 'greyspire', 'highpass', 'spine', 'crownhollow']);
  const lv = data.acts.routes.act1.map(id => chOf(id).level);
  assert.deepEqual(lv, [...lv].sort((a, b) => a - b)); assert.equal(lv[0], 1); assert.equal(lv.at(-1), 11);
  for (const id of ['fenmere', 'highpass']) { const c = chOf(id); for (const k of ['intro', 'outro', 'bossScene']) assert.ok(data.story.scenes[c[k]], `${id}.${k}`); assert.ok(c.sections.at(-1).boss); assert.equal(c.act, 1); assert.ok(c.added); }
  // an old save that cleared Saltmere and Greyspire before the new chapters existed: Fenmere (behind them) is passed
  // by — open to play, never in the way — and the next place ahead is the High Pass, then the Spine
  const old = { done: ['millbrook', 'thornwood', 'saltmere', 'greyspire'], choices: {} };
  let P = progressOf(data, old); assert.equal(P.route[P.reached], 'highpass');
  P = progressOf(data, { done: [...old.done, 'spine'] }); assert.equal(P.route[P.reached], 'crownhollow', 'past the Spine: both new chapters behind, Crownhollow next');
  // one that stopped after Thornwood meets Fenmere next
  P = progressOf(data, { done: ['millbrook', 'thornwood'] }); assert.equal(P.route[P.reached], 'fenmere');
  // a whole old Act I + the hold road: still at Kingsway
  P = progressOf(data, { done: ['millbrook', 'thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow'], choices: { act1: 'hold' } });
  assert.equal(P.route[P.reached], 'kingsway');
  assert.equal(routeFor(data, { act1: 'hold' }).length, 12);   // R8: four chapters on each Act II road
});

test('bots win both new chapters alone (every class) and with 2 and 4', () => {
  for (const ch of ['fenmere', 'highpass']) {
    for (const cls of ['vanguard', 'duelist', 'arcanist', 'warden']) { const { G } = play({ data, T, chapter: ch, n: 1, seed: 3, cls }); assert.equal(G.outcome, 'won', `${ch} ${cls}`); assert.ok(G.t > 120 && G.t < 330, `${ch} ${cls}: ${Math.round(G.t)} s`); }
    for (const n of [2, 4]) assert.equal(play({ data, T, chapter: ch, n, seed: 3 }).G.outcome, 'won', `${ch} ×${n}`);
  }
});

test('scene lines follow the hero\'s choices', () => {
  const sc = data.story.scenes.ch3_intro;
  const said = flags => sc.lines.filter(l => !isAsk(l) && lineShown(l, flags)).map(l => l[1])[0];
  assert.match(said({}), /Since you're here/); assert.match(said({ grell_fate: 'spare' }), /let me walk away/); assert.match(said({ grell_fate: 'finish' }), /still rings/);
  const wl = data.story.scenes.wl_boss;
  assert.ok(wl.lines.some(l => lineShown(l, { vessa_fate: 'spare' }) && /let me go at the pier/.test(l[1])));
  assert.ok(!wl.lines.some(l => lineShown(l, {}) && /let me go at the pier/.test(l[1])));
});
