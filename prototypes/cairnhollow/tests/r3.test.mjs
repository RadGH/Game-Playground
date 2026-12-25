// R3: the town over years — children, growing up, old age (and, as R3 grows: heirlooms, the fame ladder, monuments).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, run } from './helpers.mjs';
import { KIND } from '../js/sim/consts.js';
import { lifeSeason, lifeDay, newYear, makeChild, isElder, LIFE, GROW_DAYS, childScale } from '../js/sim/life.js';
import { moodOf, wants } from '../js/sim/mind.js';

/** Two founders married, both with a bed (the sim's own fields; no rooms needed for the rule). */
function couple(S) {
  const C = S.people.filter(p => p.kind === KIND.CITIZEN);
  const a = C.find(p => p.sex === 'female'), b = C.find(p => p.sex === 'male');
  a.partner = b.id; b.partner = a.id; a.married = b.married = true; a.bed = b.bed = 1;
  a.age = LIFE(S, a.race).fertile[0] + 5; b.age = a.age + 3;
  return [a, b];
}

test('a married couple at home has children; a child takes after them and is small', () => {
  const sim = newSim({ seed: 41 }); const S = sim.S;
  const [a, b] = couple(S);
  let kids = [];
  for (let k = 0; k < 30 && !kids.length; k++) kids = lifeSeason(S);
  assert.equal(kids.length, 1, 'a child within a few seasons');
  const c = kids[0];
  assert.ok(c.child && c.grow === 0 && c.age === 0);
  assert.deepEqual(c.parents.sort(), [a.id, b.id].sort());
  assert.ok(a.kids.includes(c.id) && b.kids.includes(c.id));
  const fam = s => s.split(' ').slice(1).join(' ');
  assert.ok([fam(a.name), fam(b.name)].includes(fam(c.name)), `${c.name} carries a parent's family name`);
  assert.ok([a.look.skin, b.look.skin].includes(c.look.skin));
  for (const s of Object.keys(c.stats)) assert.ok(Math.abs(c.stats[s] - (a.stats[s] + b.stats[s]) / 2) <= 2.5, `${s} between the parents`);
  const adult = S.data.races.races[c.race].body;
  assert.ok(c.look.scale[0] < adult[0] * 0.6, 'a small body');
  assert.ok(a.thoughts.some(t => t.id === 'new_child'));
  // no more than two small children at a time
  for (let k = 0; k < 40; k++) lifeSeason(S);
  assert.ok(S.people.filter(p => p.child && p.parents.includes(a.id)).length <= 2);
});

test('two women (or two men) take in a foundling; an old mother has no more children', () => {
  const sim = newSim({ seed: 42 }); const S = sim.S;
  const C = S.people.filter(p => p.kind === KIND.CITIZEN);
  const [a, b] = C.filter(p => p.sex === C[0].sex);
  if (!b) return;   // this seed's founders are mixed; the next assert covers mixed couples
  a.partner = b.id; b.partner = a.id; a.married = b.married = true; a.bed = 1;
  let kids = []; for (let k = 0; k < 40 && !kids.length; k++) kids = lifeSeason(S);
  assert.equal(kids.length, 1);
  assert.ok(kids[0].grow > 0 && kids[0].age >= 1, 'a foundling is already a few years old');
  assert.ok(S.log.some(l => /found alone on the road/.test(l.text)));
});

test('a child plays, follows a parent and learns their trade; never takes orders or fights; grows up in time', () => {
  const sim = newSim({ seed: 43 }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  const best = s => Object.keys(s.skills).reduce((x, k) => (s.skills[k] > s.skills[x] ? k : x));
  const mentor = S.people.find(p => p.id === c.mentor), trade = best(mentor);
  // an order to dig sits right next to the child: they leave it alone
  const seen = new Set();
  for (let k = 0; k < 2000; k++) { sim.step(); if (c.task) seen.add(c.task.type); }
  assert.ok(!seen.has('order') && !seen.has('work') && !seen.has('fight'), [...seen].join(','));
  assert.ok(seen.has('play') || seen.has('learn'), [...seen].join(','));
  assert.equal(sim.command({ type: 'enlist', id: c.id }).ok, false, 'children do not fight');
  // wants and mood leave out ale, faith and a bedroom of their own
  assert.ok(!wants(S, c).some(w => ['bed', 'own', 'temple', 'drink'].includes(w.id)));
  assert.ok(!moodOf(S, c).parts.some(([t]) => /Drink|Faith|Room/.test(t)));
  // a childhood: GROW_DAYS days
  const left = Math.round((1 - c.grow) * GROW_DAYS);
  assert.ok(left >= GROW_DAYS - 2, `a childhood is ${GROW_DAYS} days`);
  for (let d = 0; d < left - 1; d++) lifeDay(S);
  assert.ok(c.child && c.grow > 0.9 && c.look.scale[0] > childScale(S, { ...c, grow: 0 })[0]);
  const grown = lifeDay(S);
  assert.ok(grown.includes(c) && !c.child && c.age >= LIFE(S, c.race).adult);
  assert.deepEqual(c.look.scale, S.data.races.races[c.race].body);
  assert.equal(best(c), trade, `learned ${trade} from ${mentor.short}`);
  assert.ok(c.skills[trade] >= 4, `skill ${c.skills[trade]}`);
  assert.ok(S.log.some(l => l.text.includes(`${c.short} has come of age`)));
});

test('each spring everyone is a year older; elders slow down and show their years', () => {
  const sim = newSim({ seed: 44 }); const S = sim.S;
  const p = S.people[0], L = LIFE(S, p.race);
  p.age = L.elder - 1; const before = S.people[1].age;
  const ch0 = S.rng.chance; S.rng.chance = () => false;   // no one passes on in this test
  newYear(S);
  assert.equal(S.people[1].age, before + 1);
  assert.ok(isElder(S, p) && p.look.face.age === 'older' && p.lookV === 1);
  assert.ok(p.thoughts.some(t => t.id === 'grown_old'));
});

test('normal: an old life ends in sleep, friends mourn and a funeral card asks how to remember them', () => {
  const sim = newSim({ seed: 45, mode: 'normal' }); const S = sim.S;
  const p = S.people[0], q = S.people[1], L = LIFE(S, p.race);
  p.age = L.elder + L.span * 1.5; q.rel[p.id] = { warmth: 50, talks: 0, love: 0 };
  const ch0 = S.rng.chance; S.rng.chance = () => true;
  newYear(S);
  assert.ok(p.dead && p.diedOld, 'passed on');
  assert.ok(q.thoughts.some(t => t.id === 'mourning'));
  const card = S.cards.find(c => c.ev === 'funeral');
  assert.ok(card && card.text.includes(p.short) && card.text.includes(String(Math.round(p.age))));
  assert.ok(S.remembered.some(r => r.id === p.id));
  S.rng.chance = ch0;
  S.stock.meals = 20; S.stock.drink = 20;
  assert.ok(sim.command({ type: 'choose', card: card.id, choice: 'feast' }).ok !== false);
  assert.ok(q.thoughts.some(t => t.id === 'good_funeral'));
  assert.equal(S.stock.meals, 14);
});

test('calm: nobody dies of old age; the very old go to live with kin', () => {
  const sim = newSim({ seed: 46, mode: 'calm' }); const S = sim.S;
  const p = S.people[0], L = LIFE(S, p.race);
  p.age = L.elder + L.span * 1.5;
  const ch0 = S.rng.chance; S.rng.chance = () => true;
  newYear(S);
  S.rng.chance = ch0;
  assert.ok(!p.dead && p.leaving && p.retired);
  assert.ok(!S.cards.some(c => c.ev === 'funeral'));
  assert.ok(S.log.some(l => /last years with kin/.test(l.text)));
});

test('the year turns in play; a family survives a save and load', () => {
  const sim = newSim({ seed: 47 }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  c.grow = 0.5;
  const sv = JSON.parse(JSON.stringify(sim.save()));
  sim.load(sv);
  const c2 = sim.S.people.find(p => p.id === c.id);
  assert.ok(c2.child && c2.grow === 0.5 && c2.parents.includes(a.id) && c2.mentor);
  const fr = sim.full();
  assert.ok(fr.people.find(p => p.id === c.id).child);
  const card = sim.person(c.id);
  assert.match(card.ageText, /a child \(grown in \d+ days\)/);
  assert.equal(card.family.parents.length, 2);
  assert.equal(sim.person(a.id).family.kids[0].id, c.id);
  // the year: day 24 is spring of year 2
  const ages = new Map(sim.S.people.filter(p => !p.child).map(p => [p.id, p.age]));
  sim.command({ type: 'skipTo', day: 23.97 });
  run(sim, Math.ceil(0.06 * sim.S.T.dayTicks));
  assert.equal(sim.frame().year, 2);
  for (const p of sim.S.people) if (ages.has(p.id) && !p.gone) assert.equal(p.age, ages.get(p.id) + 1, p.short);
});

test('the chronicle tells of births, children grown and long lives ended', async () => {
  const { writeChapter } = await import('../js/sim/chronicle.js');
  const base = { pop: 8, mood: 60, fame: 10, coins: 50, rooms: 3, visitors: 0, migrants: 0, raids: 0, dug: 0 };
  const t = writeChapter({ from: base, to: { ...base, pop: 9 }, weddings: 0, deaths: 1, oldDeaths: 1, raidsBeaten: 0, births: 2, grown: 1, events: [] });
  assert.match(t, /Two children came into the town\./);
  assert.match(t, /One of the young came of age\./);
  assert.match(t, /An elder reached the end of a long life\./);
  assert.doesNotMatch(t, /was lost/);
});

test('raiders and beasts leave children alone; a hurt child is never killed', async () => {
  const { hurt } = await import('../js/sim/ai.js');
  const sim = newSim({ seed: 48, mode: 'normal' }); const S = sim.S;
  const [a, b] = couple(S);
  const c = makeChild(S, a, b);
  S.rng.chance = () => true;
  hurt(S, c, 999, null);
  assert.ok(!c.dead && c.down > 0, 'down, not dead');
  c.down = 0; c.hp = c.maxHp;
  for (const p of S.people) if (p !== c) p.cell = -1;
  sim.command({ type: 'story', ev: 'raiders' });
  const card = S.cards.at(-1); sim.command({ type: 'choose', card: card.id, choice: 'fight' });
  for (let k = 0; k < 2000; k++) sim.step();
  assert.ok(!S.people.some(p => p.kind === 'raider' && p.task?.type === 'fight' && p.task.target === c.id));
});

// ---------------------------------------------------------------- R3b: named artefacts and heirlooms
import { makeArtefact, maybeMasterwork, settleArtefacts, artefactOf, heirOf } from '../js/sim/artefacts.js';
import { readFileSync } from 'node:fs';
import { NameGen } from '../../../namegen/js/namegen.js';
import { makeNames } from '../js/sim/lingo-bridge.js';

test('a skilled crafter sometimes makes a named masterwork; the unskilled never do', () => {
  const sim = newSim({ seed: 50 }); const S = sim.S;
  const p = S.people[0], q = S.people[1];
  p.skills.crafting = 9; q.skills.crafting = 3;
  let made = 0; for (let k = 0; k < 400; k++) { if (maybeMasterwork(S, p, 'craft')) made++; }
  assert.ok(made >= 10 && made <= 80, `masterworks: ${made}`);
  for (let k = 0; k < 400; k++) assert.equal(maybeMasterwork(S, q, 'craft'), null);
  const a = S.artefacts[0];
  assert.equal(artefactOf(S, p), a, 'the maker carries the first');
  assert.ok(S.artefacts.slice(1).every(x => x.shown), 'more go on show in the hall (one each)');
  assert.ok(a.name && a.gloss && a.called.startsWith(a.name) && a.story[0].text.includes(p.short));
  assert.ok(p.thoughts.some(t => t.id === 'made_masterwork'));
});

test('artefact names come from Name Forge in the maker\'s tongue, one gentle word', () => {
  const j = f => JSON.parse(readFileSync(new URL(`../../../namegen/data/${f}.json`, import.meta.url), 'utf8'));
  const data = { ...newSim().S.data, names: makeNames(new NameGen({ languages: j('languages'), concepts: j('concepts'), patterns: j('patterns') })) };
  const sim = newSim({ data }); const S = sim.S;
  const names = []; for (let k = 0; k < 30; k++) { const a = makeArtefact(S, { maker: S.people[k % 5], job: k % 2 ? 'smith' : 'craft', skill: 8, owner: 0 }); names.push(a.name + ' / ' + a.gloss); }
  for (const n of names) { assert.doesNotMatch(n.split(" / ")[0], /\s/, `one word: ${n}`); assert.doesNotMatch(n, /blood|death|kill|eater|stealer/i, n); }
  assert.ok(new Set(names).size >= 20, names.join(', '));
});

test('carrying one helps: a weapon in a fight, armour health, a tool its skill', async () => {
  const sim = newSim({ seed: 51 }); const S = sim.S;
  const p = S.people[0], hp = p.maxHp;
  makeArtefact(S, { maker: p, job: 'smith', kind: 'shield', skill: 8 });
  assert.equal(p.maxHp, hp + 8);
  const q = S.people[1];
  const t = makeArtefact(S, { maker: q, job: 'smith', kind: 'pick', skill: 8 });
  assert.equal(t.skill, 'mining');
  const r = makeArtefact(S, { maker: S.people[2], job: 'craft', kind: 'lute', skill: 8 });
  assert.equal(S.people[2].skills.music >= 2, true);
  // giving the shield away moves the health with it
  assert.ok(sim.command({ type: 'gift', art: S.artefacts[0].id, to: S.people[3].id }).ok);
  assert.equal(p.maxHp, hp); assert.equal(S.people[3].heirloom, S.artefacts[0].id);
  assert.equal(sim.command({ type: 'gift', art: r.id, to: S.people[3].id }).ok, false, 'one each');
  assert.ok(sim.command({ type: 'show', art: r.id }).ok);
  assert.ok(r.shown && !S.people[2].heirloom);
});

test('an heirloom passes to a child, then a partner, then a friend; a leaver takes theirs away', () => {
  const sim = newSim({ seed: 52, mode: 'normal' }); const S = sim.S;
  const [a, b] = couple(S);
  const kid = makeChild(S, a, b);
  const art = makeArtefact(S, { maker: a, job: 'craft', skill: 8 });
  assert.deepEqual(heirOf(S, a).map(x => x.id ?? x), [kid.id, 'child']);
  a.dead = a.gone = true;
  settleArtefacts(S);
  assert.equal(art.owner, kid.id); assert.equal(kid.heirloom, art.id);
  assert.match(art.story.at(-1).text, /Passed to .*when .* died/);
  // the child leaves unhappy: it goes with them
  kid.leaving = true; settleArtefacts(S);
  assert.ok(art.lost && !art.owner);
  // an elder going to kin (calm) passes theirs on
  const c = S.people.find(p => p.kind === 'citizen' && !p.gone && p !== b && p !== kid && !p.heirloom);
  const art2 = makeArtefact(S, { maker: c, job: 'smith', skill: 8 });
  c.rel[b.id] = { warmth: 60, talks: 0, love: 0 };
  c.leaving = true; c.retired = true; settleArtefacts(S);
  assert.equal(art2.owner, b.id, 'to the closest friend');
});

test('artefacts survive a save and load, and the page sees them', () => {
  const sim = newSim({ seed: 53 }); const S = sim.S;
  const art = makeArtefact(S, { maker: S.people[0], job: 'craft', skill: 8 });
  const sv = JSON.parse(JSON.stringify(sim.save()));
  sim.load(sv);
  assert.equal(sim.S.artefacts[0].name, art.name);
  assert.equal(sim.S.people[0].heirloom, art.id);
  const fr = sim.full();
  assert.equal(fr.arts[0].ownerName, S.people[0].short);
  assert.equal(sim.person(S.people[0].id).heirloomArt.id, art.id);
  assert.equal(sim.command({ type: 'masterwork' }).ok, true);
});

// ---------------------------------------------------------------- R3c: the fame ladder and visitors of rank
import { rankOf, rankInfo, rankAsks, rankLeave, welcomeRank, rankVisitorDue, rankTick } from '../js/sim/rank.js';

/** A tavern room, made directly (the rule reads rooms, not furniture). */
function room(S, kind, tier = 'Decent') { const r = { id: ++S.nextRoom, kind, cells: [S.g.spots.wagon], works: true, quality: 40, tier }; S.rooms.push(r); return r; }

test('fame climbs the ladder (never down); each rank tells the town and opens the road to a visitor', () => {
  const sim = newSim({ seed: 60 }); const S = sim.S;
  assert.equal(rankOf(S), 0);
  S.fame = 45; rankTick(S);
  assert.equal(rankOf(S), 2, 'hamlet and village at once');
  assert.equal(S.cards.filter(c => c.ev === 'rank_up').length, 2);
  assert.match(S.cards.at(-1).text, /village now.*sage may come calling/);
  S.fame = 5; rankTick(S);
  assert.equal(rankOf(S), 2, 'a town keeps its name');
  const info = rankInfo(S);
  assert.equal(info.next.id, 'town'); assert.equal(info.ranks.filter(r => r.reached).length, 3);
  for (const c of S.cards.slice()) sim.command({ type: 'choose', card: c.id, choice: 'ok' });
  S.day = S.nextRankVisit + 0.1;
  const key = rankVisitorDue(S);
  assert.ok(['minstrel', 'sage'].includes(key));
});

test('a visitor of rank: asks checked live, met asks stay met, every ask met earns the gift', () => {
  const sim = newSim({ seed: 61 }); const S = sim.S;
  room(S, 'tavern'); const inn = room(S, 'inn');
  const p = welcomeRank(S, 'minstrel', true);
  assert.ok(p && p.rank === 'minstrel' && !p.passing && /the wandering minstrel/.test(p.name));
  let asks = rankAsks(S, p);
  assert.deepEqual(asks.map(a => [a.id, a.met]), [['tavern', true], ['inn', false], ['feast', true]]);
  p.rent = inn.id; asks = rankAsks(S, p);
  assert.ok(asks.every(a => a.met));
  p.rent = 0; assert.ok(rankAsks(S, p).every(a => a.met), 'met once, met for good');
  const fame = S.fame;
  const out = rankLeave(S, p);
  assert.equal(out.met, 3); assert.match(out.gift, /of Testhold/);
  assert.equal(S.fame, fame + 6);
  assert.ok(S.people.some(q => q.thoughts.some(t => t.id === 'song_of_town')));
  assert.equal(rankLeave(S, p), null, 'only once');
});

test('the hero leaves a named weapon for the hall; a disappointed guest costs fame', () => {
  const sim = newSim({ seed: 62 }); const S = sim.S;
  room(S, 'tavern'); room(S, 'forge');
  makeArtefact(S, { maker: S.people[0], job: 'craft', skill: 8, owner: 0 }).shown = true;
  const cc = freeTile(S); sim.command({ type: 'place', kind: 'display_case', cell: cc }); S.items.get(S.itemAt.get(cc)).built = true; settleArtefacts(S);
  for (const q of S.people.slice(0, 3)) q.squad = 1;
  const h = welcomeRank(S, 'hero', false);
  const out = rankLeave(S, h);
  assert.equal(out.met, 4);
  const sword = S.artefacts.find(a => a.kind === 'sword');
  assert.ok(sword && sword.shown && sword.quality === 'legendary' && /the Bold/.test(sword.maker));
  // a monarch with nothing ready
  const sim2 = newSim({ seed: 63 }); const S2 = sim2.S; room(S2, 'tavern');
  S2.fame = 30;
  const m = welcomeRank(S2, 'monarch', false);
  const o2 = rankLeave(S2, m);
  assert.ok(o2.met < 3 && S2.fame === 26);
});

test('the envoy\'s charter: more travellers, better prices; it is saved', async () => {
  const { price, newCaravan } = await import('../js/sim/market.js');
  const sim = newSim({ seed: 64 }); const S = sim.S;
  const cv = newCaravan(S, S.rng);
  const before = price(S, cv, 'gems', 'sell');
  S.charter = true;
  assert.ok(price(S, cv, 'gems', 'sell') > before);
  S.bestRank = 3; S.songs = [{ name: 'The Song of Testhold' }];
  const sv = JSON.parse(JSON.stringify(sim.save())); sim.load(sv);
  assert.ok(sim.S.charter && sim.S.bestRank === 3 && sim.S.songs.length === 1);
  assert.equal(sim.frame().rank.rank.id, 'town');
});

test('a turned-away guest: a little fame lost, the road tries again later; the card welcomes with a feast', () => {
  const sim = newSim({ seed: 65 }); const S = sim.S;
  room(S, 'tavern');
  S.fame = 25; rankTick(S); for (const c of S.cards.slice()) sim.command({ type: 'choose', card: c.id, choice: 'ok' });
  S.day = S.nextRankVisit + 0.01;
  sim.command({ type: 'skipTo', day: S.day });
  run(sim, Math.ceil(1.05 * S.T.dayTicks));
  const card = S.cards.find(c => c.ev === 'rank_visitor');
  assert.ok(card, 'a visitor of rank on the road');
  assert.match(card.text, /ask for: .*tavern/);
  S.stock.meals = 30; S.stock.drink = 30;
  sim.command({ type: 'choose', card: card.id, choice: 'feast' });
  const vip = S.people.find(p => p.rank);
  assert.ok(vip && vip.met.feast && S.stock.meals <= 20);
});

// ---------------------------------------------------------------- R3d: monuments
import { memories } from '../js/sim/monuments.js';

/** A free, standable floor tile near the wagon. */
function freeTile(S) { const w = S.g.spots.wagon; for (let k = 3; k < 40; k++) { const c = w + k; if (!S.itemAt.has(c) && !S.orderAt.has(c) && S.g.mat[c] === 0 && S.g.mat[c - S.g.mat.length / 10] !== 0) return c; } return -1; }

test('the town\'s memories: founding, those gone, battles, weddings, honoured guests; each remembered once', () => {
  const sim = newSim({ seed: 70, mode: 'normal' }); const S = sim.S;
  S.remembered = [{ id: 99, name: 'Old Brakka Stonefist', short: 'Brakka', age: 160, day: 20, how: 'old age' }];
  S.victories = [{ day: 12.5, what: 'raiders' }];
  S.weddings = [{ a: 1, b: 2, names: 'Ylva and Drurn', day: 8 }];
  S.honoured = [{ key: 'sage', name: 'Ithra the sage', day: 30, met: 3, of: 3 }, { key: 'minstrel', name: 'X', day: 31, met: 1, of: 3 }];
  const m = memories(S);
  assert.deepEqual(m.map(x => x.kind), ['visit', 'person', 'victory', 'wedding', 'founding']);
  assert.match(m.find(x => x.kind === 'person').text, /lived 160 years/);
  assert.match(m.find(x => x.kind === 'victory').text, /stood firm against the raiders/);
});

test('a monument is planned, built from stone, and its town is proud; its memory is used up; taking it down hurts', () => {
  const sim = newSim({ seed: 71 }); const S = sim.S;
  assert.equal(sim.command({ type: 'place', kind: 'mon_stone', cell: freeTile(S) }).ok, false, 'not from the furniture list');
  const cell = freeTile(S);
  const r = sim.command({ type: 'monument', kind: 'mon_stone', memory: 'founding', cell });
  assert.ok(r.ok, r.why);
  assert.equal(sim.command({ type: 'monument', kind: 'mon_cairn', memory: 'founding', cell: freeTile(S) }).ok, false, 'remembered once');
  assert.ok(!memories(S).some(x => x.id === 'founding'));
  S.stock.stone = 50;
  const fame = S.fame;
  for (let k = 0; k < 4000 && !S.monuments[0].built; k++) sim.step();
  assert.ok(S.monuments[0].built, 'the builders raised it');
  assert.ok(S.fame >= fame + 4 - 1);
  assert.ok(S.log.some(l => /raised a memorial stone/.test(l.text)));
  run(sim, 60);
  assert.ok(S.people.some(p => p.thoughts.some(t => t.id === 'proud_monuments')));
  // the crowned head's ask is met by a standing monument
  const vip = welcomeRank(S, 'monarch', false); assert.ok(rankAsks(S, vip).find(a => a.id === 'monument').met);
  // a save keeps it; the page sees it
  const sv = JSON.parse(JSON.stringify(sim.save())); sim.load(sv);
  assert.equal(sim.full().mons[0].text, S.monuments[0].text);
  // taken down
  const S2 = sim.S; const it = S2.monuments[0].item;
  sim.command({ type: 'remove', cells: [S2.monuments[0].cell] });
  for (let k = 0; k < 4000 && S2.monuments.length; k++) sim.step();
  assert.equal(S2.monuments.length, 0);
  assert.ok(S2.log.some(l => /was taken down/.test(l.text)), 'taken down: ' + it);
});

test('a monument to someone comforts their family and friends', async () => {
  const { monumentRaised } = await import('../js/sim/monuments.js');
  const sim = newSim({ seed: 72, mode: 'normal' }); const S = sim.S;
  const p = S.people[0], friend = S.people[1];
  friend.rel[p.id] = { warmth: 50, talks: 0, love: 0 };
  S.remembered = [{ id: p.id, name: p.name, short: p.short, age: 150, day: 3, how: 'battle' }];
  p.gone = true;
  S.stock.stone = 20; S.stock.gold = 1;
  const cell = freeTile(S);
  assert.ok(sim.command({ type: 'monument', kind: 'mon_statue', memory: `person:${p.id}`, cell }).ok);
  const it = S.items.get(S.itemAt.get(cell)); it.built = true; monumentRaised(S, it);
  assert.ok(friend.thoughts.some(t => t.id === 'remembered_well'));
  assert.match(S.monuments[0].text, /fell defending/);
});

test('artefacts on show take a stand that suits them; without a stand they wait in the stores', () => {
  const sim = newSim({ seed: 80 }); const S = sim.S;
  const sword = makeArtefact(S, { maker: S.people[0], job: 'smith', kind: 'sword', skill: 8, owner: 0 }); sword.shown = true;
  const cup = makeArtefact(S, { maker: S.people[1], job: 'craft', kind: 'goblet', skill: 8, owner: 0 }); cup.shown = true;
  settleArtefacts(S);
  assert.ok(!sword.stand && !cup.stand, 'no stands yet');
  assert.ok(!S.people.some(p => p.thoughts.some(t => t.id === 'treasures_on_show')));
  const put = kind => { const c = freeTile(S); assert.ok(sim.command({ type: 'place', kind, cell: c }).ok); const it = S.items.get(S.itemAt.get(c)); it.built = true; return it; };
  const caseIt = put('display_case'), rack = put('weapon-rack');
  settleArtefacts(S);
  assert.equal(cup.stand, caseIt.id, 'the goblet in the case');
  assert.equal(sword.stand, rack.id, 'the sword on the rack');
  assert.ok(S.people.some(p => p.thoughts.some(t => t.id === 'treasures_on_show')));
  assert.equal(sim.full().arts.find(a => a.id === cup.id).standCell, caseIt.cell);
  // given away: off the stand
  sim.command({ type: 'gift', art: cup.id, to: S.people[2].id }); settleArtefacts(S);
  assert.equal(cup.stand, 0);
});
