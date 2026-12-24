// Deepmark round D12: act 3 "The High Barrens", second half — the Stonewood (26-28) and the Cinderscar (28-30), a dungeon
// and a named elite each, Gorvash Cinderhand and the act boss Ordrun the Star-Called (four phases, every blow marked, a
// lake-of-fire arena), the quests that chain through them to the warden and how the act ends; a boss row's drawn `size`;
// the bard's class fix; the Endless Deep borrowing act 3's dungeons past the cap.
//   node --test prototypes/deepmark/tests/d12.test.mjs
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
import { questList, stateOf, takeQuest, refreshQuests, markOf, wantsCaptive, wantsItem } from '../js/rules/quests.js';
import { deepRow } from '../js/rules/deep.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { ensureTrip } from '../js/rules/journey.js';
import { buildDungeon } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const { rules, D } = await bootDeepmark({ seed: 7 });
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const purposes = read('../../../dungeonkit/data/purposes.json');
const FIELDS = read('../data/fields.json'), TOWN = read('../data/town.json'), TALK = read('../data/talk.json'), BOSSES = read('../data/bosses.json');
const STYLES = read('../../../housekit/data/styles.json');
const heroAt = (cls, level, seed = 3) => { const c = createHero(rules, D, { cls, name: 'T' }, makeRng(seed)); if (level > 1) gainXp(rules, D, c, xpToReach(rules, level)); ensureTrip(c, TOWN); return c; };
const CLASSES = ['warrior', 'ranger', 'rogue', 'mage', 'cleric', 'druid', 'bard', 'shaman'];
const HALF2 = ['stonewood', 'cinderscar'];
const done = (c, ids) => { const t = c.dm.trip; for (const id of ids) { (t.cleared ||= {})[id] = true; (t.slain ||= {})[id] = true; } };
const BEFORE = () => zoneList(D).filter(z => z.act !== 'act3' || ['windscour', 'rimewood'].includes(z.id)).map(z => z.id);
const walkOf = F => createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });

test('the second half opens in turn: the Stonewood once the Glassfall Vault is cleared, the Cinderscar on the Stonewood\'s named elite, in plain words', () => {
  const c = heroAt('warrior', 25); done(c, BEFORE()); c.dm.trip.slain.glassbarrens = 'x';
  const s = zoneState(D, c, 'stonewood'); assert.equal(s.state, 'closed'); assert.match(s.why, /Colossus/);
  c.dm.trip.cleared.glassbarrens = true;
  assert.equal(zoneState(D, c, 'stonewood').state, 'open');
  const d = zoneState(D, c, 'cinderscar'); assert.equal(d.state, 'closed'); assert.match(d.why, /Stonewood/);
  c.dm.trip.slain.stonewood = 'Ashmaw';
  assert.equal(zoneState(D, c, 'cinderscar').state, 'open');
  for (const id of HALF2) assert.equal(homeOf(D, id), 'highmere');
  const M = actMap(D, c, 'act3'); assert.deepEqual(M.zones.map(z => z.id).slice(-2), HALF2, 'on the act\'s map');
});

test('act 3 rises to 30: the Stonewood 26-28, the Cinderscar 28-30, their dungeons inside them, Gorvash at 29 and Ordrun at 32 (three floors)', () => {
  const L = zoneList(D).filter(z => z.act === 'act3');
  assert.deepEqual(L.map(z => z.id), ['windscour', 'rimewood', 'glassbarrens', ...HALF2]);
  let last = 0;
  for (const z of L) { assert.ok(z.levels[0] >= last && z.levels[1] <= 30, `${z.id} ${z.levels}`); last = z.levels[0]; }
  assert.equal(L.at(-1).levels[1], rules.data.levels.cap, 'the act ends at the hero cap');
  const stone = dungeonOf(D, 'stonewood', 0), scar = dungeonOf(D, 'cinderscar', 0);
  assert.equal(floorLevels(stone.levels, stone.floors).at(-1) + D.world.bossStep, 29);
  assert.ok(scar.actBoss && scar.floors === 3);
  assert.equal(floorLevels(scar.levels, scar.floors).at(-1) + D.world.bossStep + 1, 32, 'the act boss: the step + its own');
});

test('the new zones plan end to end (2 seeds): a waystone, a camp with someone to talk to, one named elite, packs at the zone\'s levels and weight, everything reached on foot; the Glass Barrens\' road east', () => {
  for (const id of HALF2) for (const seed of [4242, 9]) {
    const F = planFields(FIELDS, D, id, seed, STYLES, { open: {} });
    const z = zoneList(D).find(q => q.id === id);
    const walk = walkOf(F);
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
  assert.ok(planFields(FIELDS, D, 'cinderscar', 4242, STYLES, {}).keep, 'the burned hall where the road ends');
  // the Glass Barrens' road east: off the road short of the tower, reached from its west end, and back again
  const G = planFields(FIELDS, D, 'glassbarrens', 4242, STYLES, {});
  assert.equal(G.ends.east.to, 'stonewood'); assert.ok(G.arrive.east);
  const gw = walkOf(G);
  assert.ok(gw.path(gw.standAt(...G.arrive.town.at), gw.standAt(...G.ends.east.at))?.length, 'the road east is reached');
  assert.ok(gw.path(gw.standAt(...G.arrive.east.at), gw.standAt(...G.arrive.barrow.at))?.length, 'and the tower from it');
  assert.equal(FIELDS.stonewood.ends.west.to, 'glassbarrens'); assert.equal(FIELDS.cinderscar.ends.west.to, 'stonewood');
});

test('each new dungeon generates and passes the kit\'s checks (5 seeds): its own name, roster and boss, the boss the strongest; the act boss stands in an arena with fire in it', () => {
  const want = { stonewood: ['stoneroot', 'The Stoneroot Deep', 'ash_chief', 29], cinderscar: ['crownfire', 'The Crownfire Deep', 'star_king', 32] };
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
      if (tpl === 'crownfire') {
        const room = m.plan.grid.rooms.find(r => r.id === 'boss-room');
        assert.equal(room.purpose, 'arena');
        const fire = m.plan.grid.features.filter(f => f.kind === 'pit' && f.room === 'boss-room' && f.fluid === 'lava');
        assert.ok(fire.length >= 1, `seed ${seed}: fire in the arena`);
        // the king never stands in it, and neither does the hero's way in
        const cell = (x, z) => m.plan.grid.cells[Math.floor(z / m.plan.grid.tile) * m.plan.grid.cols + Math.floor(x / m.plan.grid.tile)];
        assert.equal(cell(b.at[0], b.at[2]), 1, `seed ${seed}: the king on the floor`);
      }
    }
  }
});

test('Gorvash Cinderhand (two phases) and Ordrun the Star-Called (four, the act boss): real bodies drawn bigger in their own colours, every blow a marked shape with its time, adds that exist, words, loot every class wants', () => {
  const M = rules.data.monsters.monsters;
  for (const [id, n] of [['ash_chief', 2], ['star_king', 4]]) {
    const f = fightOf(D, id); assert.ok(f, id);
    assert.equal(f.phases.length, n, `${id}: ${n} phases`);
    assert.ok(M[id] && (M[id].art || M[id].base), `${id}: a body`);
    assert.ok(M[id].size > 1 && M[id].size <= 1.7, `${id}: drawn bigger (${M[id].size})`);
    assert.match(M[id].recolour?.hue || '', /^#[0-9a-f]{6}$/, `${id}: its own colours`);
    const names = new Set();
    for (const [k, p] of f.phases.entries()) {
      const sp = phaseSpecials(rules, f, k);
      assert.equal(sp.length, p.specials.length, `${id} phase ${k + 1}: every special is real`);
      for (const s of sp) {
        assert.ok(['cone', 'line', 'circle', 'ring', 'pool'].includes(s.shape), `${id}: ${s.name} has a warning shape`);
        assert.ok((s.windup ?? 1) >= 0.9, `${id}: ${s.name} is marked ${s.windup} s before it lands`);
        if (s.shape === 'ring') assert.ok(s.inner >= 1.6 && s.radius - s.inner >= 3.4, `${id}: ${s.name} leaves a safe middle`);
        assert.ok(s.name && !/[_]/.test(s.name), `${id}: ${s.name} reads as words`);
        names.add(s.name);
      }
      assert.ok(p.say && p.say.length > 10);
      for (const [mon] of p.adds) assert.ok(M[mon], `${id}: add ${mon}`);
      if (k) assert.ok(p.from < f.phases[k - 1].from && p.every <= f.phases[k - 1].every, `${id}: phase ${k + 1} later and no slower`);
    }
    assert.ok(f.phases.slice(1).every(p => p.adds.length), `${id}: calls help in every later phase`);
    for (const nm of names) assert.ok(!Object.values(rules.data.specials.kinds).some(k => k.name === nm), `${id}: "${nm}" is its own name, not Oathwild's`);
    for (const cls of CLASSES) {
      const c = heroAt(cls, id === 'star_king' ? 30 : 28);
      const L = bossLoot(rules, D, c, id, id === 'star_king' ? 32 : 29, makeRng(5));
      assert.ok(L.guaranteed && fitsHero(rules, D, c, L.guaranteed) && wantsBase(rules, D, c, L.guaranteed.baseKey), `${id}: a piece the ${cls} wants and can wear`);
    }
  }
  const K = fightOf(D, 'star_king');
  assert.ok(K.actBoss && K.act === 'act3');
  assert.deepEqual(K.phases.map(p => p.from), [1, 0.7, 0.4, 0.15]);
  assert.equal(rules.data.specials.kinds.shadow_cleave.name, 'Grave cleave', 'Oathwild\'s row is untouched');
  assert.equal(M.barrow_king.size, undefined, 'and so is the body\'s own row');
  // the variants: the body, rules and specials of the row they are `of`, a name and colours of their own
  for (const [id, of] of [['stone_thornling', 'thornling'], ['cinder_hound', 'vale_wolf'], ['ash_goblin', 'goblin_warrior'], ['ash_sneak', 'goblin_sneak'], ['ash_shaman', 'goblin_shaman'], ['ash_orc', 'orc_grunt'], ['basalt_ogre', 'hill_ogre'], ['slag_golem', 'earth_elemental'], ['cinder_drake', 'drake_whelp'], ['burned_guard', 'wraith_knight']]) {
    assert.equal(M[id].art, M[of].art, `${id}: ${of}'s body`); assert.notEqual(M[id].name, M[of].name); assert.ok(M[id].recolour?.hue, `${id}: colours`);
    assert.deepEqual(rules.data.specials.monsters[id], rules.data.specials.monsters[of], `${id}: ${of}'s marked blows`);
  }
});

test('the second half\'s quests chain from the warden and two camps: every kind, words for every state, the act boss handed in to the warden, and the act ends with words', () => {
  const ids = ['kings-road', 'stone-champion', 'stone-charter', 'scar-terror', 'lost-watchman', 'star-called'];
  const Q = questList(D, TOWN).filter(q => ids.includes(q.id));
  assert.equal(Q.length, 6);
  assert.deepEqual([...new Set(Q.map(q => q.kind))].sort(), ['clear', 'free', 'item', 'slay']);
  for (const q of Q) {
    for (const [npc, states] of [[q.giver, ['available', 'active']], [q.turnIn || q.giver, ['done']]]) {
      const T = TALK[npc]; assert.ok(T, `${q.id}: ${npc} talks`);
      for (const st of states) { const s = T.starts.find(x => x.quest === q.id && x.state === st); assert.ok(s && T.nodes[s.node], `${q.id}: ${npc} has words when it is ${st}`); }
    }
    assert.ok(q.reward.choices >= 3 && q.level >= 27 && q.level <= 32);
  }
  // every node a start or a reply names exists; every quest action names a real quest
  for (const k of ['hm-warden', 'stonecutter', 'watchserjeant']) {
    const T = TALK[k];
    for (const s of T.starts) assert.ok(T.nodes[s.node], `${k}: start ${s.node}`);
    for (const [id, n] of Object.entries(T.nodes)) for (const r of n.replies) {
      if (r.then) assert.ok(T.nodes[r.then], `${k}.${id}: then ${r.then}`);
      if (r.do?.startsWith('quest:')) assert.ok(questList(D, TOWN).some(q => q.id === r.do.split(':')[2]), `${k}.${id}: ${r.do}`);
    }
  }
  const c = heroAt('druid', 26); done(c, [...BEFORE(), 'glassbarrens']);
  for (const q of questList(D, TOWN)) if (!ids.includes(q.id)) (c.dm.trip.quests ||= {})[q.id] = { state: 'rewarded' };
  refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'kings-road'), 'available'); assert.equal(markOf(D, TOWN, c, 'hm-warden'), '!');
  assert.equal(stateOf(D, TOWN, c, 'stone-champion'), 'available'); assert.equal(stateOf(D, TOWN, c, 'stone-charter'), 'locked');
  takeQuest(D, TOWN, c, 'stone-champion'); c.dm.trip.slain.stonewood = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests['stone-champion'].state = 'rewarded';
  assert.equal(wantsItem(D, TOWN, c, 'stonewood')?.item.id, 'cutters-charter', 'the charter lies where the warchief falls');
  takeQuest(D, TOWN, c, 'scar-terror'); c.dm.trip.slain.cinderscar = 'x'; refreshQuests(D, TOWN, c); c.dm.trip.quests['scar-terror'].state = 'rewarded';
  assert.equal(wantsCaptive(D, TOWN, c, 'cinderscar')?.captive.name, 'Corin Pike');
  takeQuest(D, TOWN, c, 'lost-watchman'); (c.dm.trip.freed ||= {})['watchman-pike'] = true; refreshQuests(D, TOWN, c); c.dm.trip.quests['lost-watchman'].state = 'rewarded';
  assert.equal(stateOf(D, TOWN, c, 'star-called'), 'available');
  takeQuest(D, TOWN, c, 'star-called'); c.dm.trip.cleared.cinderscar = true; refreshQuests(D, TOWN, c);
  assert.equal(stateOf(D, TOWN, c, 'star-called'), 'done'); assert.equal(markOf(D, TOWN, c, 'hm-warden'), '?');
  // the warden's first words by where the hero is in the act (the first matching start, as ui.js talk() picks it)
  const first = () => { const T = TALK['hm-warden']; return (T.starts.find(s => stateOf(D, TOWN, c, s.quest) === s.state) || { node: T.start }).node; };
  assert.equal(first(), 'star-called-turnin');
  c.dm.trip.quests['star-called'].state = 'rewarded';
  assert.equal(first(), 'kings-road-offer', 'his own errand still stands if it was skipped');
  c.dm.trip.quests['kings-road'] = { state: 'rewarded' };
  assert.equal(first(), 'act-after'); assert.match(JSON.stringify(TALK['hm-warden'].nodes['act-after']), /Endless Deep/, 'the act ends by pointing at the Endless Deep');
  const main = readFileSync(new URL('../js/client/main.js', import.meta.url), 'utf8');
  for (const id of HALF2) assert.match(main, new RegExp(`\\n  ${id}: ['"]`), `${id}: words when its dungeon is cleared`);
  const text = JSON.stringify([Q, ['hm-warden', 'stonecutter', 'watchserjeant'].map(k => TALK[k]), HALF2.map(z => [FIELDS[z].name, FIELDS[z].camp, FIELDS[z].ends, FIELDS[z].packs.named]), ['ash_chief', 'star_king'].map(k => [fightOf(D, k), BOSSES.monsters[k].name])]).toLowerCase();
  for (const w of ['muster', 'ember', ' veil', 'delve']) assert.ok(!text.includes(w), `no "${w}"`);
});

test('the Endless Deep borrows act 3\'s dungeons past the cap: depths 1-23 build as before, the first half from 24, the second from 28', () => {
  const half1 = new Set(['dusttombs', 'rimehalls', 'glassvault']), half2 = new Set(['stoneroot', 'crownfire']);
  for (let depth = 1; depth <= 23; depth++) for (let seed = 1; seed <= 12; seed++) assert.ok(!deepRow(D, depth, seed).mix.some(t => half1.has(t) || half2.has(t)), `depth ${depth} seed ${seed}`);
  for (let depth = 24; depth <= 27; depth++) for (let seed = 1; seed <= 12; seed++) assert.ok(!deepRow(D, depth, seed).mix.some(t => half2.has(t)), `depth ${depth} seed ${seed}`);
  let a = 0, b = 0;
  for (let depth = 24; depth <= 40; depth++) for (let seed = 1; seed <= 6; seed++) { const mix = deepRow(D, depth, seed).mix; if (mix.some(t => half1.has(t))) a++; if (mix.some(t => half2.has(t))) b++; }
  assert.ok(a > 15 && b > 8, `seen ${a} / ${b}`);
  // a depth that starts in the Crownfire Deep builds, passes the kit's checks and keeps no boss waiting (the guardian rises instead)
  let built = 0;
  for (let seed = 1; seed <= 40 && built < 3; seed++) {
    const row = deepRow(D, 30, seed); if (!row.mix.some(t => half2.has(t))) continue;
    const m = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep, mix: row.mix });
    assert.ok(m.plan.grid.rooms.length >= row.floors * 3); built++;
  }
  assert.equal(built, 3);
});

test('the bard\'s class fix (round D12): road-hardened from level 11 — more health and armour a level on his sheet, act 1 untouched, his damage and every other class as before', async () => {
  const { classTrait } = await import('../js/rules/ranks.js');
  const { sheetOf } = await import('../../oathwild/js/rules/sheet.js');
  const { castRow } = await import('../../oathwild/js/rules/classes.js');
  assert.equal(classTrait(D, heroAt('bard', 5)), null, 'nothing before level 6 (round D13: a gentle early step from 6 to 15, tests/d13.test.mjs)');
  const b25 = heroAt('bard', 25), T = classTrait(D, b25);
  assert.equal(T.source, 'Road-hardened'); assert.deepEqual(T.mods, { maxHpPct: 51, armorPct: 63 });   // (round D13's early step has faded by 25)
  assert.equal(classTrait(D, heroAt('bard', 11)).mods.maxHpPct, 17.8);
  for (const cls of CLASSES.filter(c => c !== 'bard' && c !== 'mage')) assert.equal(classTrait(D, heroAt(cls, 25)), null, `${cls}: no trait`);
  assert.ok(rules.modsLayer(b25).some(s => s.source === 'Road-hardened'), 'on the sheet as its own line');
  // the same hero without the trait: less health, less armour, the same blows
  const row = D.ranks.classMods.bard; delete D.ranks.classMods.bard;
  const plain = sheetOf(rules, b25), blast = castRow(rules, b25, 'sound_blast').mult;
  D.ranks.classMods.bard = row;
  const with_ = sheetOf(rules, b25);
  assert.ok(with_.maxHp > plain.maxHp * 1.4 && with_.maxHp < plain.maxHp * 1.6, `health ${plain.maxHp} -> ${with_.maxHp}`);
  assert.ok(with_.armor > plain.armor * 1.5, `armour ${plain.armor} -> ${with_.armor}`);
  assert.equal(castRow(rules, b25, 'sound_blast').mult, blast, 'his damage is unchanged');
});
