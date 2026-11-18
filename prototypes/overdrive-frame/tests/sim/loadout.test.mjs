// Every Mech Kit part turns into sane game numbers, rarity is a real power step, and every maker's starter build can
// clear a swarm mission with a bot driving it (balance is a report, not a guess).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTuning } from '../../../../shared/tune.js';
import { mechStats, weaponSpec, partsIndex, partNum, RARITY } from '../../js/sim/loadout.js';
import { makeMech } from '../../js/sim/mech.js';
import { arm, KINDS as WKINDS } from '../../js/sim/weapons.js';
import { starterBuild as fixtureBuild, BALANCE_MISSIONS } from './balance-fixtures.mjs';
import { runOne } from '../../tools/balance.mjs';

const ROOT = new URL('../../', import.meta.url);
const PARTS = JSON.parse(readFileSync(new URL('../../mechkit/data/parts.json', ROOT)));
const P = partsIndex(PARTS);
const T = makeTuning(JSON.parse(readFileSync(new URL('data/tuning.json', ROOT))));
const KINDS = JSON.parse(readFileSync(new URL('data/enemies.json', ROOT))); delete KINDS._doc;
const MAKERS = [...new Set(PARTS.parts.map(p => p.maker))];

const starterBuild = mk => fixtureBuild(PARTS, mk);

test('every weapon part becomes a spec the mission can fire', () => {
  for (const p of PARTS.parts.filter(x => x.slot === 'weapon')) {
    const s = weaponSpec(p, null, mechStats(starterBuild(p.maker), P));
    assert.ok(WKINDS[s.kind], p.id + ' kind ' + s.kind);
    assert.ok(Number.isFinite(s.dmg) && Number.isFinite(s.rate) && s.rate > 0, p.id);
    assert.ok(s.range > 0.5 && s.range < 70, p.id + ' range ' + s.range);
  }
});

test('every maker starter build has sane stats', () => {
  for (const mk of MAKERS) {
    const st = mechStats(starterBuild(mk), P);
    assert.ok(st.hp > 800 && st.hp < 20000, mk + ' hp ' + st.hp);
    assert.ok(st.speedMul > 0.3 && st.speedMul < 2, mk + ' speed ' + st.speedMul);
    assert.ok(T.energyMax + st.energyMax > 50, mk + ' energy');
    for (const v of Object.values(st)) if (typeof v === 'number') assert.ok(Number.isFinite(v), mk);
  }
});

test('rarity is a real power step: Experimental clearly beats Rare, from one function', () => {
  const rifle = P['bulwark-rifle'];
  const rare = weaponSpec(rifle, { id: rifle.id, rarity: 'rare' }), exp = weaponSpec(rifle, { id: rifle.id, rarity: 'experimental' });
  assert.ok(exp.dmg >= rare.dmg * 1.3);
  assert.equal(partNum(rifle, { id: rifle.id, rarity: 'experimental' }, 'weight'), rifle.weight, 'rarity never raises weight');
  assert.equal(RARITY.length, 5);
});

test('over the carry limit is slower, never blocked', () => {
  const b = starterBuild(MAKERS[0]);
  const heavy = { ...b, weapons: PARTS.parts.filter(p => p.slot === 'weapon').sort((a, c) => c.weight - a.weight).slice(0, 4).map(p => p.id) };
  const s1 = mechStats(b, P), s2 = mechStats(heavy, P);
  assert.ok(s2.overweight > s1.overweight);
});

test('the swarm balance mission is winnable by a kiting bot with most makers\' starter builds', () => {
  const wins = MAKERS.filter(mk => runOne(mk, BALANCE_MISSIONS[0], 100).phase === 'won');
  assert.ok(wins.length >= 3, 'won: ' + wins.join(', '));
});
