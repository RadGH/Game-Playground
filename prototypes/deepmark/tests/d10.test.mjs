// Deepmark round D10: act 2 "The Duskwater", second half — the Saltreach (16-18) and the Duskmouth (18-20), a dungeon and a
// named elite each, Captain Vell and the act boss Morrowmaw (three phases, every blow marked), the quests that chain through
// them to the marshal; the herald's softer pools and the per-phase special rows.
//   node --test prototypes/deepmark/tests/d10.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp } from '../js/rules/hero.js';
import { zoneList, zoneState, dungeonOf, homeOf, actMap, floorLevels } from '../js/rules/zones.js';
import { makeDungeon } from '../js/rules/briefs.js';
import { fightOf, phaseSpecials, bossLoot } from '../js/rules/bosses.js';
import { wantsBase, fitsHero } from '../js/rules/shop.js';
import { planFields } from '../js/rules/fields.js';
import { planSpawns } from '../js/rules/spawns.js';
import { createTownWalk } from '../js/rules/townwalk.js';
import { questList, stateOf, takeQuest, refreshQuests, markOf, wantsCaptive } from '../js/rules/quests.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { ensureTrip } from '../js/rules/journey.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json');
const FIELDS = read('../data/fields.json'), TOWN = read('../data/town.json'), TALK = read('../data/talk.json');
const STYLES = read('../../../housekit/data/styles.json');
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(seed)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level)); ensureTrip(c, TOWN); return c; };
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const HALF2 = ['saltreach', 'duskmouth'];
const done = (c, ids) => { const t = c.dm.trip; for (const id of ids) { (t.cleared ||= {})[id] = true; (t.slain ||= {})[id] = true; } };
const BEFORE = () => zoneList(D).filter(z => z.act === 'act1' || ['reedwater', 'mirewood'].includes(z.id)).map(z => z.id);

test('the second half opens in turn: the Saltreach once the Drowned Abbey is cleared, the Duskmouth on the Saltreach\'s named elite, in plain words', () => {
  const c = heroAt('warrior', 15); done(c, BEFORE()); c.dm.trip.slain.greymere = 'x';
  const s = zoneState(D, c, 'saltreach'); assert.equal(s.state, 'closed'); assert.match(s.why, /Drowned Abbey/);
  c.dm.trip.cleared.greymere = true;
  assert.equal(zoneState(D, c, 'saltreach').state, 'open');
  const d = zoneState(D, c, 'duskmouth'); assert.equal(d.state, 'closed'); assert.match(d.why, /Saltreach/);
  c.dm.trip.slain.saltreach = 'Salt Harrow';
  assert.equal(zoneState(D, c, 'duskmouth').state, 'open');
  for (const id of HALF2) assert.equal(homeOf(D, id), 'stonecross');
  const M = actMap(D, c, 'act2'); assert.deepEqual(M.zones.map(z => z.id).slice(-2), HALF2, 'on the act\'s map');
});

test('act 2 rises to 20: the Saltreach 16-18, the Duskmouth 18-20, their dungeons inside them, Captain Vell at 19 and Morrowmaw at 22 (three floors)', () => {
  const L = zoneList(D).filter(z => z.act === 'act2');
  assert.deepEqual(L.map(z => z.id), ['reedwater', 'mirewood', 'greymere', ...HALF2]);
  let last = 0;
  for (const z of L) { assert.ok(z.levels[0] >= last && z.levels[1] <= 20, `${z.id} ${z.levels}`); last = z.levels[0]; }
  const salt = dungeonOf(D, 'saltreach', 0), dusk = dungeonOf(D, 'duskmouth', 0);
  assert.equal(floorLevels(salt.levels, salt.floors).at(-1) + D.world.bossStep, 19);
  assert.ok(dusk.actBoss && dusk.floors === 3);
  assert.equal(floorLevels(dusk.levels, dusk.floors).at(-1) + D.world.bossStep + 1, 22, 'the act boss: the step + its own');
});

test('the new zones plan end to end (2 seeds): a waystone, a camp with someone to talk to, one named elite, packs at the zone\'s levels and weight, the long bridge walked, everything reached on foot', () => {
  for (const id of HALF2) for (const seed of [4242, 9]) {
    const F = planFields(FIELDS, D, id, seed, STYLES, { open: {} });
    const z = zoneList(D).find(q => q.id === id);
    const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
    assert.equal(F.packs.flatMap(p => p.members).filter(m => m.name).length, 1, `${id}: one named elite`);
    for (const p of F.packs) {
      assert.deepEqual(p.weight, FIELDS[id].packs.weight, `${id}: the zone's weight rides on its packs`);
      for (const m of p.members) {
        assert.ok(m.level >= z.levels[0] && m.level <= z.levels[1], `${id}: ${m.monster} at ${m.level}`);
        assert.ok(rules.data.monsters.monsters[m.monster], `${id}: ${m.monster} is a real monster`);
        assert.ok(!F.wet(m.at[0], m.at[1]), `${id}: ${m.monster} out of the water`);
      }
    }
    const sp = planSpawns(D, F.packs, { arrive: { x: -1e6, z: 0 }, heroLevel: z.levels[0], firstZone: false, sees: () => false });
    const n = sp.find(s => s.rank === 'normal'); assert.ok(Math.abs(n.hpK - D.world.packScale.normal.hp * F.packs[0].weight.hp) < 1e-9, `${id}: the weight reaches the spawn`);
    assert.ok(F.camp?.npc && TALK[F.camp.npc.talk], `${id}: a camp with someone to talk to`);
    const a = walk.standAt(...F.arrive.town.at);
    const goals = [F.waystone.at, ...F.packs.map(p => p.home), ...Object.values(F.ends).map(e => e.at), F.arrive.barrow.at, [F.camp.npc.x, F.camp.npc.z]];
    for (const g of goals) assert.ok(walk.path(a, walk.standAt(g[0], g[1]))?.length, `${id} seed ${seed}: reach ${g}`);
  }
  // the Saltreach: the Duskwater under a long timber bridge (House Kit long-trestle, walked since round D10)
  const S = planFields(FIELDS, D, 'saltreach', 4242, STYLES, {});
  assert.equal(FIELDS.saltreach.bridge.kind, 'long-trestle'); assert.equal(S.layout.bridges.length, 1);
  // Greymere's shore road east: off the road short of the abbey, reached from the shore's west end, and back again
  const G = planFields(FIELDS, D, 'greymere', 4242, STYLES, {});
  assert.equal(G.ends.east.to, 'saltreach'); assert.ok(G.arrive.east);
  const gw = createTownWalk({ bounds: G.walkBounds, boxes: G.layout.boxes, circles: [...G.biome.colliders, ...G.wood.colliders], groundAt: G.groundAt, water: G.wet, decks: G.layout.bridges });
  assert.ok(gw.path(gw.standAt(...G.arrive.town.at), gw.standAt(...G.ends.east.at))?.length, 'the road east is reached');
});

test('the Duskwater\'s puddles and pools (round D10): two in five puddles kept, 1.2-2 m across, ground cover kept off them; the older zones plan exactly as before', () => {
  const F = planFields(FIELDS, D, 'greymere', 4242, STYLES, {});
  const pu = F.biome.props.filter(p => p.kind === 'puddle_ring');
  assert.ok(pu.length > 10 && pu.length < 80, `puddles kept: ${pu.length}`);
  for (const p of pu) { assert.ok(p.scale >= 0.55 && p.scale <= 0.85); assert.equal(p.tone, '#ffffff'); assert.ok(F.bare(p.x, p.z), 'no grass in a puddle'); }
  assert.ok(F.pondLook?.pond && F.pondLook.lake, 'a lighter look for the pools and the lake');
  // a zone without scatter / pondLook / weight is untouched (Bleakmoor keeps its 5 puddles, its 7 packs)
  const B = planFields(FIELDS, D, 'bleakmoor', 4242, STYLES);
  assert.equal(B.biome.props.filter(p => p.kind === 'puddle_ring').length > 0, true); assert.equal(B.packs.length, 7); assert.equal(B.packs[0].weight, undefined);
});

test('each new dungeon generates and passes the kit\'s checks (5 seeds): its own name, roster and boss, the boss the strongest', () => {
  const want = { saltreach: ['saltcaves', 'The Wreckers\' Caves', 'wreck_captain', 19], duskmouth: ['wyrmdeep', 'The Sunken Cathedral', 'dusk_wyrm', 22] };
  for (const id of HALF2) {
    const row = dungeonOf(D, id, 0), [tpl, name, boss, lvl] = want[id];
    assert.equal(row.template, tpl);
    for (const seed of [1, 2, 3, 11, 64]) {
      const m = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep, actBoss: !!row.actBoss });
      assert.equal(m.plan.name, name);
      const all = m.plan.encounters.flatMap(e => e.members);
      for (const x of all) assert.ok(rules.data.monsters.monsters[x.monster], `${tpl}: ${x.monster}`);
      const b = all.find(x => x.monster === boss);
      assert.ok(b && b.level === lvl && b.level === Math.max(...all.map(x => x.level)), `${tpl} seed ${seed}: ${boss} at ${b?.level}`);
    }
  }
});

test('Captain Vell (two phases) and Morrowmaw (three, the act boss): real bodies, every blow one of Oathwild\'s marked specials with its warning shape and time, adds that exist, words, loot every class wants', () => {
  const M = rules.data.monsters.monsters;
  for (const [id, n] of [['wreck_captain', 2], ['dusk_wyrm', 3]]) {
    const f = fightOf(D, id); assert.ok(f, id);
    assert.equal(f.phases.length, n, `${id}: ${n} phases`);
    assert.ok(M[id] && (M[id].art || M[id].base), `${id}: a body`);
    for (const [k, p] of f.phases.entries()) {
      const sp = phaseSpecials(rules, f, k);
      assert.equal(sp.length, p.specials.length, `${id} phase ${k + 1}: every special is real`);
      for (const s of sp) {
        assert.ok(['cone', 'line', 'circle', 'ring', 'pool'].includes(s.shape), `${id}: ${s.name} has a warning shape`);
        assert.ok((s.windup ?? 1) >= 0.9, `${id}: ${s.name} is marked ${s.windup} s before it lands`);
        if (s.shape === 'ring') assert.ok(s.inner >= 2 && s.radius - s.inner >= 4, `${id}: ${s.name} leaves a safe middle`);
        assert.ok(s.name && !/[_]/.test(s.name), `${id}: ${s.name} reads as words`);
      }
      assert.ok(p.say && p.say.length > 10);
      for (const [mon] of p.adds) assert.ok(M[mon], `${id}: add ${mon}`);
    }
    assert.ok(f.phases.slice(1).every(p => p.adds.length), `${id}: calls help in every later phase`);
    for (const cls of CLASSES) {
      const c = heroAt(cls, 19);
      const L = bossLoot(rules, D, c, id, id === 'dusk_wyrm' ? 22 : 19, makeRng(5));
      assert.ok(L.guaranteed && fitsHero(rules, D, c, L.guaranteed) && wantsBase(rules, D, c, L.guaranteed.baseKey), `${id}: a piece the ${cls} wants and can wear`);
    }
  }
  const W = fightOf(D, 'dusk_wyrm');
  assert.ok(W.actBoss && W.phases[1].from === 0.66 && W.phases[2].from === 0.33, 'the act boss: thirds');
  assert.equal(phaseSpecials(rules, W, 0).find(s => s.id === 'cleave').name, 'Tide breath', 'a phase\'s own row over Oathwild\'s');
  assert.equal(rules.data.specials.kinds.cleave.name, 'Heavy cleave', 'Oathwild\'s row is untouched');
});

test('the herald\'s pools (round D10): 3 s, no poison carried out, in both phases; the dirge itself unchanged', () => {
  const f = fightOf(D, 'deep_herald');
  for (const [k] of f.phases.entries()) {
    const pool = phaseSpecials(rules, f, k).find(s => s.id === 'poison_pool');
    assert.ok(pool && pool.seconds === 3 && !pool.status, `phase ${k + 1}`);
  }
  const dirge = phaseSpecials(rules, f, 1).find(s => s.id === 'dirge');
  assert.deepEqual([dirge.inner, dirge.radius, dirge.windup], [2.4, 7.5, 1.3]);
});

test('the second half\'s quests chain from the marshal and two camps: every kind, words for every state, the wyrm handed in to the marshal', () => {
  const ids = ['wreckers-caves', 'salt-terror', 'salt-ledger', 'dusk-beast', 'lost-ringer', 'duskwater-wyrm'];
  const Q = questList(D, TOWN).filter(q => ids.includes(q.id));
  assert.equal(Q.length, 6);
  assert.deepEqual([...new Set(Q.map(q => q.kind))].sort(), ['clear', 'free', 'item', 'slay']);
  for (const q of Q) {
    for (const [npc, states] of [[q.giver, ['available', 'active']], [q.turnIn || q.giver, ['done']]]) {
      const T = TALK[npc]; assert.ok(T, `${q.id}: ${npc} talks`);
      for (const st of states) { const s = T.starts.find(x => x.quest === q.id && x.state === st); assert.ok(s && T.nodes[s.node], `${q.id}: ${npc} has words when it is ${st}`); }
    }
    assert.ok(q.reward.choices >= 3 && q.level >= 17 && q.level <= 22);
  }
  const c = heroAt('druid', 16); done(c, [...BEFORE(), 'greymere']);
  for (const id of ['sunken-bells', 'fen-terror', 'fen-lost', 'mire-beast', 'mire-lantern', 'shore-beast', 'drowned-abbot']) { (c.dm.trip.quests ||= {})[id] = { state: 'rewarded' }; }
  refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'wreckers-caves'), 'available'); assert.equal(markOf(D, TOWN, c, 'marshal'), '!');
  assert.equal(stateOf(D, TOWN, c, 'salt-terror'), 'available'); assert.equal(stateOf(D, TOWN, c, 'salt-ledger'), 'locked');
  // the captive waits in the cathedral once his quest opens; the wyrm handed in to the marshal
  for (const id of ['dusk-beast']) { takeQuest(D, TOWN, c, id); c.dm.trip.slain.duskmouth = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests[id].state = 'rewarded'; }
  assert.equal(wantsCaptive(D, TOWN, c, 'duskmouth')?.captive.name, 'Wenn Brigg');
  takeQuest(D, TOWN, c, 'lost-ringer'); (c.dm.trip.freed ||= {})['ringer-boy'] = true; refreshQuests(D, TOWN, c); c.dm.trip.quests['lost-ringer'].state = 'rewarded';
  assert.equal(stateOf(D, TOWN, c, 'duskwater-wyrm'), 'available');
  takeQuest(D, TOWN, c, 'duskwater-wyrm'); c.dm.trip.cleared.duskmouth = true; refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'duskwater-wyrm'), 'done'); assert.equal(markOf(D, TOWN, c, 'marshal'), '?');
  const text = JSON.stringify([Q, ['marshal', 'saltwarden', 'bellringer'].map(k => TALK[k]), HALF2.map(z => FIELDS[z].name), fightOf(D, 'dusk_wyrm'), fightOf(D, 'wreck_captain')]).toLowerCase();
  for (const w of ['muster', 'ember', ' veil', 'delve']) assert.ok(!text.includes(w), `no "${w}"`);
});

test('the Endless Deep: depths 1-21 unchanged by the second half; past the cap (22 on) its dungeons join the mix', async () => {
  const { deepRow } = await import('../js/rules/deep.js');
  const later = new Set(['saltcaves', 'wyrmdeep']);
  for (let depth = 1; depth <= 21; depth++) for (let seed = 1; seed <= 12; seed++) assert.ok(!deepRow(D, depth, seed).mix.some(t => later.has(t)), `depth ${depth} seed ${seed}`);
  let seen = 0;
  for (let depth = 22; depth <= 40; depth++) for (let seed = 1; seed <= 6; seed++) if (deepRow(D, depth, seed).mix.some(t => later.has(t))) seen++;
  assert.ok(seen > 10, `seen ${seen}`);
});
