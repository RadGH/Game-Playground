// Schedule Kit — the day planner on every House Kit settlement preset (node, no browser).
//   node --test schedulekit/tests/schedule.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlement, settlementFromBuild } from '../../housekit/js/settlement.js';
import { describeLayout, insideBox } from '../../housekit/js/layout.js';
import { KITS, EXTRA } from '../../avatar-3d/tabard/js/anims-catalog.js';
import { createTown, townFromSettlement, makeRoster, planDay, whereAt, checkDay, createTownLife, openAt, shiftsFor, dayName, hm, clockText } from '../../shared/schedule.js';
import DATA from '../../shared/schedule-data.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const STYLES = J('../../housekit/data/styles.json'), PRESETS = J('../../housekit/data/settlements.json');
const PLACES = ['farming-village', 'farmstead', 'market-town', 'frontier-outpost'];
const RATE = DATA.rate;
function make(place, seed = 3, count = 100) {
  const P = planSettlement(place, STYLES, PRESETS, { seed });
  const town = createTown(townFromSettlement(P));
  const roster = makeRoster(town, DATA, { seed, count });
  return { P, town, roster, ctx: { town, data: DATA, rate: RATE } };
}

test('every preset × 2 seeds × every day of the week: everyone reaches every place, every place is staffed while open', () => {
  for (const place of PLACES) for (const seed of [1, 3]) {
    const { town, roster } = make(place, seed);
    assert.equal(town.issues.length, 0, `${place}/${seed}: ${JSON.stringify(town.issues)}`);
    for (let day = 0; day < 7; day++) {
      const c = checkDay(town, DATA, roster, { day, rate: RATE });
      assert.ok(c.ok, `${place} seed ${seed} ${dayName(day)}: ${JSON.stringify(c.issues.slice(0, 4))}`);
    }
  }
});

test('weather and seasons: still reachable and staffed in rain, storm, snow and winter; rain empties the square', () => {
  const { town, roster, ctx } = make('farming-village');
  for (const weather of ['rain', 'storm', 'snow']) assert.ok(checkDay(town, DATA, roster, { day: 2, rate: RATE, weather }).ok, weather);
  assert.ok(checkDay(town, DATA, roster, { day: 2, rate: RATE, season: 'winter' }).ok, 'winter');
  const outAt = (wx, m) => { const w = {}; let n = 0; for (const p of roster) { whereAt(p, 2, m, { ...ctx, weather: wx, _plans: null }, w); if (!w.inside && !w.work && w.act !== 'work') n++; } return n; };
  let clear = 0, rain = 0; for (const m of [600, 660, 720, 1020, 1200]) { clear += outAt('clear', m); rain += outAt('rain', m); }
  assert.ok(rain < clear * 0.75, `out of doors (not working): clear ${clear}, rain ${rain}`);
  // winter mornings start later than spring ones (the season moves morning blocks)
  const v = roster.find(p => p.role === 'villager');
  const first = season => planDay(v, 2, { ...ctx, season, _plans: null }).blocks.find(b => b.act === 'morning')?.t;
  assert.ok(first('winter') > first('spring'), `winter ${first('winter')} vs spring ${first('spring')}`);
});

test('walks keep out of buildings (sampled every 2 minutes all day; the doorstep metre excepted)', () => {
  for (const place of PLACES) {
    const { P, roster, ctx } = make(place, 2, 60);
    const houses = P.layout.boxes.filter(b => /^house|^mill/.test(b.kind) && (b.y0 ?? 0) < 2.2).map(b => ({ ...b, w: b.w - 0.4, d: b.d - 0.4 }));
    const w = {};
    for (const p of roster) for (let m = 0; m < 1440; m += 2) {
      whereAt(p, 1, m, ctx, w);
      if (!w.moving || w.seg.kind !== 'walk') continue;
      const d = (m - w.seg.t0) / (w.seg.t1 - w.seg.t0) * w.seg.path.len;
      if (d < 1.2 || w.seg.path.len - d < 1.2) continue;
      const hit = houses.find(b => insideBox(b, w.x, w.z));
      assert.ok(!hit, `${place}: ${p.id} walks through ${hit?.id || hit?.kind} at ${clockText(m)} (${w.x.toFixed(1)}, ${w.z.toFixed(1)})`);
    }
  }
});

test('same town + seed + day + minute → the same place (and a fresh build agrees)', () => {
  const A = make('market-town', 5), B = make('market-town', 5);
  assert.deepEqual(A.roster.map(p => [p.id, p.role, p.job, p.home, p.seed, p.speed]), B.roster.map(p => [p.id, p.role, p.job, p.home, p.seed, p.speed]));
  const wa = {}, wb = {};
  for (const m of [300, 480, 733, 1020, 1300]) for (let i = 0; i < A.roster.length; i += 7) {
    whereAt(A.roster[i], 3, m, A.ctx, wa); whereAt(B.roster[i], 3, m, B.ctx, wb);
    assert.deepEqual([wa.x, wa.z, wa.act, wa.clip, wa.inside], [wb.x, wb.z, wb.act, wb.clip, wb.inside]);
  }
  const C = make('market-town', 6);
  assert.notDeepEqual(A.roster.map(p => p.home), C.roster.map(p => p.home), 'another seed, other homes');
});

test('the roster: jobs from lots, shifts over long hours, traders on market days, guards on rounds, homes first', () => {
  const { town, roster, ctx } = make('farming-village');
  const saloon = roster.filter(p => p.work?.lot === 'saloon');
  assert.equal(saloon.length, 3);
  assert.deepEqual([...new Set(saloon.map(p => `${clockText(p.work.shift.from)}-${clockText(p.work.shift.to)}`))].sort(), ['11:00-18:00', '18:00-01:00']);
  assert.deepEqual(shiftsFor({ open: 0, close: 24 }, 2), [{ from: 360, to: 1080 }, { from: 1080, to: 1800 }]);
  const traders = roster.filter(p => p.job === 'trader');
  assert.equal(traders.length, 6, 'one a market stall');
  const w = {};
  const atStall = day => traders.filter(p => { whereAt(p, day, 600, ctx, w); return w.act === 'work' && !w.moving; }).length;
  assert.equal(atStall(5), 6, 'Saturday (market day): every stall has its trader at 10:00');
  assert.equal(atStall(0), 0, 'Monday: no market');
  assert.ok(roster.some(p => p.job === 'guard'), "the sheriff's round");
  const g = roster.find(p => p.job === 'guard');
  whereAt(g, 0, 12 * 60, ctx, w); assert.ok(w.moving && w.seg.kind === 'round', 'the guard walks the round at noon');
  // every home anchor is somebody's home before anybody doubles up
  const homes = town.lots.filter(l => l.role === 'home').length;
  const used = new Set(roster.map(p => p.home).filter(h => town.anchor(h)?.type === 'home'));
  assert.equal(used.size, homes, `${used.size} of ${homes} homes lived in`);
  // a night shift: the frontier outpost's tower is watched at 02:00 and the saloon is staffed at 00:30
  const O = make('frontier-outpost');
  const tower = O.roster.filter(p => p.work?.lot === 'tower');
  assert.ok(tower.some(p => { whereAt(p, 2, 120, O.ctx, w); return w.act === 'work' && !w.moving; }), 'the tower watched at 02:00');
  assert.ok(saloon.some(p => { whereAt(p, 2, 30, ctx, w); return w.act === 'work' && !w.moving && w.lot === 'saloon'; }), 'the saloon staffed at 00:30');
});

test('the day reads like a day: asleep at 03:00, out and about at 11:00, home again by 23:30', () => {
  const { roster, ctx } = make('farming-village', 3, 120);
  const w = {};
  const share = (m, f) => roster.filter(p => { whereAt(p, 1, m, ctx, w); return f(w); }).length / roster.length;
  assert.ok(share(180, w => w.act === 'sleep' || w.act === 'work') > 0.9, 'night: asleep (or on a night shift)');
  assert.ok(share(660, w => !w.inside) > 0.35, 'late morning: a good share outdoors');
  assert.ok(share(23.5 * 60, w => w.inside || w.act === 'work') > 0.85, 'late evening: in (or working)');
  const acts = new Set(); for (const p of roster) for (let m = 0; m < 1440; m += 10) acts.add(whereAt(p, 1, m, ctx, w).act);
  for (const a of ['sleep', 'morning', 'work', 'eat', 'supper', 'socialise', 'shop', 'errand', 'stroll', 'home', 'play', 'read']) assert.ok(acts.has(a), `someone does "${a}"`);
});

test('every clip the data names is one Tabard has', () => {
  const tabard = readFileSync(new URL('../../avatar-3d/tabard/js/tabard.js', import.meta.url), 'utf8');
  const base = Object.keys(Function(`return ${/export const CLIPS = (\{[\s\S]*?\});/.exec(tabard)[1]}`)());
  const have = new Set([...base, ...Object.keys(EXTRA), ...KITS.bare.clips]);
  const named = new Set([...Object.values(DATA.activities).flatMap(a => a.clips || []), ...DATA.jobs.flatMap(j => j.clips || []), ...Object.values(DATA.workClips).flat()]);
  for (const c of named) assert.ok(have.has(c), `clip "${c}" is not a Tabard clip`);
});

test('opening hours: past midnight belongs to the day it opened; the House Kit agrees', () => {
  const sal = { open: 11, close: 1, days: ['fri'] };
  assert.ok(openAt(sal, 23 * 60, 'fri')); assert.ok(openAt(sal, 30, 'sat')); assert.ok(!openAt(sal, 30, 'fri')); assert.ok(!openAt(sal, 12 * 60, 'sat'));
  assert.ok(openAt(null, 0, 'mon'));
  assert.equal(hm('07:45'), 465); assert.equal(clockText(1500), '01:00');
});

test('settlementFromBuild: a town that is not a preset (Splat Town) gets lots, anchors and a working day', () => {
  const src = readFileSync(new URL('../../splat-town/js/world.js', import.meta.url), 'utf8');
  const TOWN = Function(`const STREETS = ${/const STREETS = (\[[\s\S]*?\]);/.exec(src)[1]}; return ${/export const TOWN = (\{[\s\S]*?\n\});/.exec(src)[1]};`)();
  const L = describeLayout(TOWN, STYLES);
  const P = settlementFromBuild(TOWN, L, PRESETS, { id: 'splat', bounds: [-72, -56, 84, 56] });
  const role = id => P.lots.find(l => l.id === id)?.role;
  assert.equal(role('house1'), 'inn'); assert.equal(role('house2'), 'civic'); assert.equal(P.lots.find(l => l.id === 'house2').kind, 'chapel');
  assert.ok(P.anchors.filter(a => a.type === 'stall').length >= 3, 'a trader spot behind every stall');
  assert.ok(P.anchors.some(a => a.type === 'water') && P.anchors.some(a => a.type === 'sit'), 'the fountain and the bench');
  for (const a of P.anchors.filter(x => x.type !== 'door' && x.type !== 'home')) assert.ok(!L.boxes.some(b => (b.y0 ?? 0) < 2.2 && insideBox(b, a.at[0], a.at[1])), `${a.id} stands in something`);
  const town = createTown(townFromSettlement(P));
  const roster = makeRoster(town, DATA, { seed: 12, count: 12 });
  for (let day = 0; day < 7; day++) assert.ok(checkDay(town, DATA, roster, { day, rate: 1 }).ok, dayName(day));
  // Sunday: worship at the chapel
  const w = {}, ctx = { town, data: DATA, rate: 1 };
  assert.ok(roster.some(p => { for (let m = 480; m < 720; m += 10) if (whereAt(p, 6, m, ctx, w).act === 'pray') return true; return false; }), 'someone goes to the chapel on Sunday');
});

test('createTownLife: near people never overlap, nobody stands inside a building, the queries answer', () => {
  const { P, town, roster } = make('farming-village', 3, 100);
  const life = createTownLife({ town, data: DATA, roster, rate: RATE, near: 60, seed: 3 });
  const houses = P.layout.boxes.filter(b => /^house/.test(b.kind)).map(b => ({ ...b, w: b.w - 0.5, d: b.d - 0.5 }));
  let minute = 9 * 60, worst = Infinity;
  for (let f = 0; f < 600; f++) {                  // 20 s of real time at walking pace
    minute += (1 / 30) * RATE;
    life.update(1 / 30, { day: 1, minute, focus: [0, 0] });
    if (f % 30 === 29) { worst = Math.min(worst, life.crowd.minGap()); for (const p of life.people) if (!p.inside && p.near) assert.ok(!houses.some(b => insideBox(b, p.x, p.z)), `${p.npc.id} inside a house`); }
  }
  assert.ok(worst >= 0.95, `closest two near people: ${worst.toFixed(2)} × touching`);
  const st = life.stats();
  assert.ok(st.near > 10, `${st.near} people in the detail zone`);
  const someone = life.people.find(p => !p.inside);
  assert.equal(life.find(someone.npc.id), someone);
  assert.ok(life.who(someone.x, someone.z, 0.5).includes(someone));
  assert.equal(life.isOpen('general-store'), true, '09:xx Tuesday');
  assert.equal(life.staffed('general-store'), true);
  assert.ok(life.schedule(someone.npc.id).segs.length > 4);
});
