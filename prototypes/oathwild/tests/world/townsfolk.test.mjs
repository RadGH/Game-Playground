// The townsfolk's days (K5 Schedule Kit, js/world/townsfolk.js): every villager reaches every place they go, never
// walks through a house, a stall, a fence or the fountain, is home when the day turns at 21:00 (no jumps on screen), and
// the same clock gives the same place on every machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTerrain } from '../../js/world/terrain.js';
import { planTowns, toLocal } from '../../js/world/town.js';
import { planTownsfolk, townClock, OATHWILD_SCHEDULE, OATHWILD_CLIP, DAY_FROM, DAY_TO, TOWNSFOLK_RATE } from '../../js/world/townsfolk.js';
import { checkDay, whereAt, dayName } from '../../../../shared/schedule.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const map = J('../../data/map.json'), towns = J('../../data/towns.json'), placements = J('../../data/placements.json'), npcsFile = J('../../data/npcs.json');
const kit = J('../../../../housekit/data/styles.json'), castle = J('../../../../housekit/data/castle.json'), presets = J('../../../../housekit/data/settlements.json');
const P = planTowns(createTerrain(map), towns, { placements, npcs: npcsFile.npcs, kit, castle });
const IDS = ['larkford', 'thornwatch', 'crossbrook', 'fernstead'];
const inBox = (b, x, z, pad = 0) => { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad; };

test('every town: the plan\'s villagers each get a day; every place they go is reachable, all week', () => {
  for (const id of IDS) {
    const R = planTownsfolk(P, id, presets, towns);
    const mine = P.villagers.filter(v => v.town === id && !v.traveller);
    assert.equal(R.roster.length, mine.length, `${id}: one day per villager`);
    assert.deepEqual(R.roster.map(p => p.id), mine.map(v => v.id), `${id}: the plan's ids (one body each)`);
    for (let day = 0; day < 7; day++) { const c = checkDay(R.town, OATHWILD_SCHEDULE, R.roster, { day, rate: TOWNSFOLK_RATE, staff: false }); assert.ok(c.ok, `${id} ${dayName(day)}: ${JSON.stringify(c.issues.slice(0, 3))}`); }
  }
});

test('they never walk through a house, a stall, a fence, a wall or the fountain (every game minute, three days)', () => {
  for (const id of IDS) {
    const R = planTownsfolk(P, id, presets, towns), ctx = { town: R.town, data: OATHWILD_SCHEDULE, rate: TOWNSFOLK_RATE }, w = {};
    for (const p of R.roster) for (const day of [0, 4, 6]) for (let m = DAY_FROM; m < DAY_TO; m++) {
      whereAt(p, day, m, ctx, w);
      if (w.inside) continue;
      const b = P.boxes.find(q => inBox(q, w.x, w.z, -0.15));
      assert.ok(!b, `${p.id} ${dayName(day)} ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} in ${b?.house || b?.prop || b?.fence || 'a wall'} (${w.x.toFixed(1)}, ${w.z.toFixed(1)})`);
      for (const c of P.circles) assert.ok(Math.hypot(w.x - c.x, w.z - c.z) > c.r - 0.15, `${p.id} walks through the fountain`);
    }
  }
});

test('the day turns at 21:00 with everyone at home (nobody jumps on screen); the town is lively at 11:00', () => {
  for (const id of IDS) {
    const R = planTownsfolk(P, id, presets, towns), ctx = { town: R.town, data: OATHWILD_SCHEDULE, rate: TOWNSFOLK_RATE }, w = {};
    for (let day = 0; day < 7; day++) {
      const out = R.roster.filter(p => !whereAt(p, day, DAY_TO - 1, ctx, w).inside).map(p => `${p.id} ${w.label}`);
      assert.deepEqual(out, [], `${id} ${dayName(day)} 20:59 still out`);
      // at 07:00 someone may be stepping out of their own front door — never anywhere else
      const away = R.roster.filter(p => { whereAt(p, day + 1, DAY_FROM, ctx, w); const h = R.town.anchor(p.home).at; return !w.inside && Math.hypot(w.x - h[0], w.z - h[1]) > 4; });
      assert.deepEqual(away.map(p => p.id), [], `${id}: away from home at 07:00`);
    }
    const lively = R.roster.filter(p => !whereAt(p, 2, 11 * 60, ctx, w).inside).length / R.roster.length;
    assert.ok(lively >= 0.4, `${id}: ${Math.round(lively * 100)}% out at 11:00`);
  }
});

test('the clock: the world clock → a 07:00–21:00 day; the same moment gives the same place', () => {
  assert.deepEqual(townClock(0), { day: 0, minute: DAY_FROM });
  const len = (DAY_TO - DAY_FROM) / TOWNSFOLK_RATE;
  assert.ok(Math.abs(townClock(len - 1).minute - (DAY_TO - TOWNSFOLK_RATE)) < 1e-9);
  assert.deepEqual(townClock(len), { day: 1, minute: DAY_FROM });
  const A = planTownsfolk(P, 'larkford', presets, towns), B = planTownsfolk(P, 'larkford', presets, towns), wa = {}, wb = {};
  for (const s of [1000, 123456, 9e8]) { const { day, minute } = townClock(s); for (let i = 0; i < A.roster.length; i++) {
    whereAt(A.roster[i], day, minute, { town: A.town, data: OATHWILD_SCHEDULE, rate: TOWNSFOLK_RATE }, wa); whereAt(B.roster[i], day, minute, { town: B.town, data: OATHWILD_SCHEDULE, rate: TOWNSFOLK_RATE }, wb);
    assert.deepEqual([wa.x, wa.z, wa.act], [wb.x, wb.z, wb.act]);
  } }
  for (const c of Object.values(OATHWILD_CLIP)) assert.ok(['talk', 'dance', 'idle'].includes(c), c);
});
