// Girderfall rules (pure): blueprints, joint maths, breaking up, goals and stars, the kit, the save, the job data.
//   node --test prototypes/girderfall/tests/rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { expandBuilding, floating, jointStrength, jointLoad, jointFate, partMass, partBox } from '../js/rules/blueprint.js';
import { fracturePieces, breakEnergy, cutInTwo } from '../js/rules/fracture.js';
import { judge, stars, createKit, goalText, goalValueText, goalChipText, TOOL_ORDER } from '../js/rules/goals.js';
import { cleanSave, blankSave, markDone, openJobs, chapterState, nextJob, totalStars, SETTING_CHOICES } from '../js/save.js';
import { LOOK_NAMES } from './looks.mjs';
import { data, materials, tools, tuning, jobs } from './helpers.mjs';
import { VEHICLES, VEHICLES_ON } from '../js/rules/vehicles.js';
const book = data('levels.json');

const frame = (over = {}) => expandBuilding({ id: 'f', modules: [{ kind: 'frame', bays: [2, 1], bay: [4, 4], storeys: 3, height: 3.2, skin: 'glass', ...over }] });

test('a frame blueprint: columns, beams, slabs, glass, and a joint wherever two parts touch', () => {
  const b = frame(), tags = t => b.parts.filter(p => p.tag === t).length;
  assert.equal(tags('column'), 6 * 3); assert.equal(tags('beam'), (2 * 2 + 3 * 1) * 3); assert.equal(tags('slab'), 2 * 3);
  assert.equal(b.panes.length, 6 * 3, 'a pane on every outside bay of every storey');
  assert.equal(floating(b).length, 0, 'every part reaches the ground through joints');
  assert.equal(b.joints.filter(j => j.b < 0).length, 6, 'the six ground columns stand on the ground');
  for (const j of b.joints) { assert.ok(j.area >= 0.09 && j.axis >= 0 && j.axis <= 2); if (j.b >= 0) assert.notEqual(j.a, j.b); }
  // every beam is held by a column at each end; every slab hangs on exactly two beams
  const of = i => b.joints.filter(j => j.a === i || j.b === i).map(j => b.parts[j.a === i ? j.b : j.a]?.tag);
  b.parts.forEach((p, i) => { if (p.tag === 'beam') assert.equal(of(i).filter(t => t === 'column').length, 2); if (p.tag === 'slab') assert.equal(of(i).filter(t => t === 'beam').length, 2); });
  assert.ok(Math.abs(b.height - 9.6) < 0.01);
});
test('blueprint numbers are read: a wider bay, more storeys, another skin', () => {
  assert.ok(frame({ bay: [6, 4] }).bounds.max[0] > frame().bounds.max[0] + 3);
  assert.equal(frame({ storeys: 5 }).parts.filter(p => p.tag === 'column').length, 30);
  const brick = frame({ skin: 'brick' });
  assert.equal(brick.panes.length < 18 && brick.parts.some(p => p.tag === 'wall' && p.m === 'brick'), true, 'a brick skin is real wall parts (some with a window)');
  assert.equal(floating(brick).length, 0);
  assert.equal(frame({ open: [0] }).panes.length, 12, 'an open storey has no skin');
  assert.throws(() => expandBuilding({ id: 'x', modules: [{ kind: 'nope' }] }), /Unknown module/);
});
test('a house and a stack: walls with windows, floors, a pitched roof; courses that lap', () => {
  const h = expandBuilding({ id: 'h', modules: [{ kind: 'house', size: [7, 6], storeys: 2, height: 2.9, pitch: 1.7 }] });
  assert.equal(floating(h).length, 0);
  assert.ok(h.panes.length >= 6 && h.parts.some(p => p.tag === 'roof' && p.rot) && h.parts.some(p => p.tag === 'floor' && p.m === 'wood'));
  // no two wall parts sit inside each other (the corners are laid pinwheel)
  const walls = h.parts.filter(p => p.tag === 'wall').map(partBox);
  for (let i = 0; i < walls.length; i++) for (let k = i + 1; k < walls.length; k++) { const o = [0, 1, 2].map(d => Math.min(walls[i].max[d], walls[k].max[d]) - Math.max(walls[i].min[d], walls[k].min[d])); assert.ok(Math.min(...o) < 0.05, 'wall parts only touch'); }
  const s = expandBuilding({ id: 's', modules: [{ kind: 'stack', side: 2.6, thick: 0.6, course: 1.2, height: 12 }] });
  assert.equal(s.parts.length, 40); assert.equal(floating(s).length, 0);
  assert.ok(s.parts[0].at[0] !== s.parts[4].at[0] || s.parts[0].at[2] !== s.parts[4].at[2], 'a course is turned against the one below');
});

test('joint strength: the weaker material decides, bigger joints hold more, only steel yields', () => {
  const ss = jointStrength('steel', 'steel', 0.16, materials), sc = jointStrength('steel', 'concrete', 0.16, materials), cc = jointStrength('concrete', 'concrete', 0.16, materials);
  assert.equal(sc.pull, cc.pull); assert.ok(ss.pull > cc.pull);
  assert.ok(ss.yield > 0 && ss.yield < ss.twist && ss.snap > 0); assert.equal(sc.yield, 0); assert.equal(cc.snap, 0);
  const big = jointStrength('brick', 'brick', 0.64, materials), small = jointStrength('brick', 'brick', 0.16, materials);
  assert.ok(Math.abs(big.pull / small.pull - 4) < 1e-9, 'pull grows with the area'); assert.ok(Math.abs(big.twist / small.twist - 8) < 1e-9, 'twist with the area times its width');
  assert.ok(Math.abs(jointStrength('wood', 'wood', 0.2, materials, 2).slide / jointStrength('wood', 'wood', 0.2, materials).slide - 2) < 1e-9, 'a building\'s own strength multiplies it');
});
test('joint load and fate: pushing never breaks, pull + slide + twist add up, steel bends before it breaks', () => {
  const s = jointStrength('steel', 'steel', 0.16, materials), c = jointStrength('concrete', 'concrete', 0.16, materials);
  assert.equal(jointLoad(c, { pull: -1e9, slide: 0, twist: 0 }), 0, 'a column under any weight is not loaded');
  assert.ok(Math.abs(jointLoad(c, { pull: c.pull / 2, slide: c.slide / 4, twist: c.twist / 4 }) - 1) < 1e-9);
  assert.equal(jointFate(c, 0.99, { twist: c.twist * 0.9 }), 'hold'); assert.equal(jointFate(c, 1, { twist: 0 }), 'break');
  assert.equal(jointFate(s, 0.6, { twist: s.yield * 1.01 }), 'bend', 'past its yield a steel joint bends');
  assert.equal(jointFate(s, 0.2, { twist: s.yield * 0.9 }), 'hold');
  assert.equal(jointFate(s, 0.2, { twist: 0 }, s.snap + 0.01), 'break', 'bent past its limit it tears');
  assert.equal(jointFate(c, 0.5, { twist: c.twist }), 'hold', 'concrete never bends: it holds or breaks');
});

test('breaking up: chunks fill the part exactly, eight at most, and small chunks are not cut again', () => {
  for (const [m, size] of [['concrete', [4, 0.2, 4]], ['brick', [2.2, 2.8, 0.3]], ['wood', [2.4, 0.16, 6]], ['concrete', [0.5, 3, 0.5]]]) {
    const mat = materials[m], ps = fracturePieces(size, mat, 7, 0);
    assert.ok(ps && ps.length >= 2 && ps.length <= 8, `${m} ${size}: ${ps?.length} chunks`);
    const vol = ps.reduce((n, p) => n + p.size[0] * p.size[1] * p.size[2], 0);
    assert.ok(Math.abs(vol - size[0] * size[1] * size[2]) < 1e-6, 'same volume');
    for (const p of ps) for (let d = 0; d < 3; d++) assert.ok(Math.abs(p.at[d]) + p.size[d] / 2 <= size[d] / 2 + 1e-9, 'inside the part');
    assert.deepEqual(fracturePieces(size, mat, 7, 0), ps, 'the same seed cuts the same way');
  }
  assert.equal(fracturePieces([4, 0.2, 4], materials.concrete, 1, materials.concrete.gens), null, 'no more generations');
  assert.equal(fracturePieces([0.5, 0.2, 0.5], materials.concrete, 1, 0), null, 'too small to cut');
  assert.equal(fracturePieces([4, 0.3, 0.3], materials.steel, 1, 0), null, 'steel does not shatter');
  assert.ok(breakEnergy([4, 0.2, 4], materials.concrete) > breakEnergy([1, 0.2, 1], materials.concrete)); assert.equal(breakEnergy([1, 1, 1], materials.steel), Infinity);
});
test('a cut goes across the long side and leaves a gap', () => {
  const { axis, pieces } = cutInTwo([0.4, 3, 0.4], 0);
  assert.equal(axis, 1); assert.equal(pieces.length, 2);
  assert.ok(pieces[0].size[1] + pieces[1].size[1] < 3 - 0.5, 'a slice is gone'); assert.ok(pieces[0].at[1] < 0 && pieces[1].at[1] > 0);
  const off = cutInTwo([5, 0.3, 0.3], 0.3); assert.ok(off.pieces[0].size[0] > off.pieces[1].size[0], 'the cut is where the cutter sits');
});

test('goals: below a line, keep standing; won and lost', () => {
  const level = { goals: [{ type: 'below', building: 'a', line: 6, allow: 0.1 }, { type: 'protect', building: 'b', keep: 0.9 }] };
  const v = (above, standing) => judge(level, { a: { above, standing: 0, top: 0 }, b: { above: 1, standing, top: 5 } });
  assert.equal(v(0.5, 1).won, false); assert.equal(v(0.1, 1).won, true); assert.equal(v(0.05, 0.95).won, true);
  assert.equal(v(0.05, 0.85).lost, true); assert.equal(v(0.05, 0.85).won, false, 'a wrecked neighbour is never a win');
  assert.ok(v(0.55, 1).goals[0].progress > 0.4 && v(0.55, 1).goals[0].progress < 0.6);
  assert.match(goalText(level.goals[0], 'the tower'), /the tower below the 6 m line/); assert.match(goalText(level.goals[1], 'the house'), /Keep the house standing/);
  assert.equal(goalValueText(level.goals[0], v(0.37, 1).goals[0]), '37% still above'); assert.equal(goalValueText(level.goals[1], v(0, 0.5).goals[1]), 'Wrecked');
  assert.equal(goalChipText(level.goals[0], v(0.37, 1).goals[0]), '37% above 6 m'); assert.equal(goalChipText(level.goals[0], v(0.02, 1).goals[0]), 'Down'); assert.equal(goalChipText(level.goals[1], v(0, 0.96).goals[1]), 'Keep: 96% standing');
  const w = st => judge({ goals: [{ type: 'wreck', building: 'a', allow: 0.3 }] }, { a: { above: 1, standing: st, top: 3 } });
  assert.equal(w(1).won, false); assert.equal(w(0.31).won, false); assert.equal(w(0.3).won, true); assert.equal(goalChipText({ type: 'wreck' }, w(0.6).goals[0]), '60% still standing'); assert.match(goalText({ type: 'wreck' }, 'the cottage'), /Knock the cottage down/);
  assert.throws(() => judge({ goals: [{ type: 'paint', building: 'a' }] }, {}), /Unknown goal/);
});
test('stars follow the money spent, from the job\'s own par', () => {
  const level = { par: [1000, 600] };
  assert.equal(stars(level, 1200), 1); assert.equal(stars(level, 1000), 2); assert.equal(stars(level, 601), 2); assert.equal(stars(level, 600), 3); assert.equal(stars(level, 0), 3);
  assert.equal(stars(level, 0, false), 0); assert.equal(stars({ par: [900, 100] }, 500), 2, 'another job, another par');
});
test('the kit: counts, money, taking back, crane time', () => {
  const kit = createKit({ tools: { charge: 2, cutter: 1 }, budget: 500 }, tools);
  assert.equal(kit.can('rope').ok, false); assert.match(kit.can('rope').why, /no rope/i);
  assert.equal(kit.take('charge').ok, true); assert.equal(kit.spent, tools.charge.price); assert.equal(kit.counts.charge, 1);
  assert.equal(kit.take('cutter').ok, true); assert.equal(kit.left(), 500 - tools.charge.price - tools.cutter.price);
  assert.equal(kit.can('charge').ok, false, 'not enough money for another charge'); assert.match(kit.can('charge').why, /money/i);
  assert.equal(kit.refund('cutter'), true); assert.equal(kit.counts.cutter, 1); assert.equal(kit.refund('cutter'), false, 'nothing to take back twice');
  assert.equal(kit.take('charge').ok, true); assert.match(kit.can('charge').why, /No charge left/);
  assert.equal(kit.charge(1e6), kit.budget - 2 * tools.charge.price, 'crane time never spends more than is left'); assert.equal(kit.left(), 0);
  const free = createKit({ tools: null, budget: Infinity }, tools); for (const id of TOOL_ORDER) assert.equal(free.take(id).ok, true, 'the sandbox has every tool');
});

test('the save round-trips every field, drops rubbish and keeps the best run', () => {
  const s = blankSave(); markDone(s, 'cottage', { stars: 2, spent: 600, at: 5 }); markDone(s, 'cottage', { stars: 3, spent: 450, at: 9 }); markDone(s, 'cottage', { stars: 1, spent: 100, at: 12 });
  s.last = 'chimney'; s.sandbox = 'office'; s.helped = true; s.settings = { sound: 'soft', quality: 'custom', fps: 30, shake: false, replay: false, frameTime: true, gfx: { base: 'high', shadows: 'off', ao: false, particles: 'few', scale: 0.75 } };
  s.views = { excavator: 'arm', crane: 'jib' };                       // (R5: camera views and the Graphics switches round-trip too)
  const back = cleanSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s); assert.deepEqual(back.jobs.cottage, { stars: 3, spent: 450, at: 5, tries: 3 });
  const junk = cleanSave({ jobs: { a: { stars: 9, spent: -4 }, b: null, c: { stars: 0 } }, settings: { sound: 'loud', fps: 144, shake: 'yes' }, last: 7 });
  assert.equal(junk.jobs.a.stars, 3); assert.equal(junk.jobs.a.spent, 0); assert.equal(junk.jobs.b, undefined); assert.equal(junk.jobs.c, undefined);
  assert.deepEqual(junk.settings, blankSave().settings); assert.equal(junk.last, null);
  assert.deepEqual(cleanSave(null), blankSave()); assert.equal(totalStars(back), 3);
  for (const [k, list] of Object.entries(SETTING_CHOICES)) assert.ok(list.includes(blankSave().settings[k]));
});
test('chapters open when half of the one before is done; inside a chapter jobs open one after another', () => {
  const s = blankSave(), ch = book.chapters.filter(c => c.id !== 'glass'), of = id => jobs.filter(j => j.chapter === id);
  assert.equal(openJobs(jobs, s).size, 1);
  for (const j of of(ch[0].id).slice(0, 4)) markDone(s, j.id, { stars: 1, spent: 0 });
  assert.ok(!openJobs(jobs, s).has(of(ch[1].id)[0].id), 'four of ten: chapter 2 is still shut');
  markDone(s, of(ch[0].id)[4].id, { stars: 1, spent: 0 });
  const open = openJobs(jobs, s); assert.ok(open.has(of(ch[1].id)[0].id), 'five of ten: chapter 2 opens'); assert.ok(!open.has(of(ch[1].id)[1].id)); assert.ok(open.has(of(ch[0].id)[5].id)); assert.ok(!open.has(of(ch[2].id)[0].id));
  assert.deepEqual(chapterState(jobs, s, book.chapters).map(c => c.open), [true, true, true, ...ch.slice(2).map(() => false)]);
});
test('R7: the new order of chapter 1 and the bonus chapter lock nobody out', () => {
  const old = ['cottage', 'chimney', 'office', 'depot', 'stacks', 'pair', 'neighbour', 'swing', 'mill', 'tower'], glass = jobs.filter(j => j.chapter === 'glass');
  for (let n = 1; n <= old.length; n++) {                              // a save from before R7 with the first n jobs done
    const s = blankSave(); for (const id of old.slice(0, n)) markDone(s, id, { stars: 1, spent: 0 });
    const open = openJobs(jobs, s); for (const id of [...old.slice(0, n + 1), 'glasstower']) assert.ok(open.has(id), `${n} done: ${id} is open`);
    assert.equal(open.has('dock-shed') || open.has(jobs.find(j => j.chapter === 'dock').id), n >= 5); assert.equal(open.has(glass[0].id), n >= 2);
  }
  const s = blankSave(); for (const id of ['glasstower', 'chimney']) markDone(s, id, { stars: 1, spent: 0 });
  const st = chapterState(jobs, s, book.chapters); assert.equal(st[1].id, 'glass'); assert.equal(st[1].open, true); assert.equal(st[2].open, false); assert.equal(st[2].need, 3); assert.equal(st[2].needIn, 'First Jobs');
});
test('jobs open one after another', () => {
  const s = blankSave();
  assert.deepEqual([...openJobs(jobs, s)], [jobs[0].id]); assert.equal(nextJob(jobs, s).id, jobs[0].id);
  markDone(s, jobs[0].id, { stars: 1, spent: 0 });
  assert.deepEqual([...openJobs(jobs, s)], [jobs[0].id, jobs[1].id]); assert.equal(nextJob(jobs, s).id, jobs[1].id);
});

test('the job data holds together', () => {
  assert.ok(jobs.length >= 8, `${jobs.length} jobs`);
  assert.equal(new Set(jobs.map(j => j.id)).size, jobs.length); assert.equal(new Set(jobs.map(j => j.name)).size, jobs.length);
  let parts = 0;
  for (const j of jobs) {
    assert.ok(j.name && j.brief && LOOK_NAMES.includes(j.look), `${j.id}: name, brief, look`);
    const ids = j.site.buildings.map(b => b.id), zones = (j.site.zones || []).map(z => z.id);
    assert.ok(book.chapters.some(c => c.id === j.chapter), `${j.id}: chapter ${j.chapter}`);
    for (const v of j.site.vehicles || []) assert.ok(VEHICLES[v.kind] && Math.max(Math.abs(v.at[0]), Math.abs(v.at[1])) < j.half - 3, `${j.id}: vehicle ${v.kind}`);
    assert.ok(j.goals.length >= 1 && j.goals.some(g => g.type === 'below' || g.type === 'wreck'), `${j.id} has something to bring down`);
    for (const g of j.goals) { if (g.type === 'clear') { assert.ok(zones.includes(g.building), `${j.id}: zone ${g.building}`); continue; } assert.ok(ids.includes(g.building), `${j.id}: goal building ${g.building}`); const b = expandBuilding(j.site.buildings.find(x => x.id === g.building)); if (g.type === 'below') assert.ok(g.line > 1 && g.line < b.height * 0.65, `${j.id}: the line is well under the roof`); else if (g.type === 'wreck') assert.ok(g.allow > 0.1 && g.allow <= 0.6); else assert.equal(j.site.buildings.find(x => x.id === g.building).role, 'protect'); }
    for (const b of j.site.buildings) { const e = expandBuilding(b); if (!b.rests) assert.equal(floating(e).length, 0, `${j.id}/${b.id}: nothing floats`); parts += e.parts.length; assert.ok(Math.max(...[0, 2].flatMap(d => [Math.abs(e.bounds.max[d]), Math.abs(e.bounds.min[d])])) < j.half - 3, `${j.id}/${b.id} is inside the site`); for (const p of e.parts) assert.ok(materials[p.m], `material ${p.m}`); }
    for (const id of Object.keys(j.tools)) assert.ok(TOOL_ORDER.includes(id), `${j.id}: tool ${id}`);
    const kit = Object.entries(j.tools).reduce((n, [id, c]) => n + c * tools[id].price, 0);
    assert.ok(j.par[0] >= j.par[1] && j.par[0] <= j.budget, `${j.id}: par inside the budget`); assert.ok(j.budget <= kit + (j.site.cranes || j.site.vehicles ? 10000 : 0), `${j.id}: the budget is no more than the whole kit costs`);
    for (const c of j.coach || []) assert.ok(c.when && c.text.length < 100, `${j.id}: a short coach line`);
    assert.ok(expandBuilding(j.site.buildings[0]).parts.reduce((n, p) => n + partMass(p, materials), 0) > 1000);
  }
  assert.ok(parts < 16000, `${parts} parts in all`);                   // (R5: two acts, 81 jobs; what matters for speed is each site, checked in check-act2 and the frame tests)
  // the machines are switched off until they are finished: no job puts one on its site, and no chapter talks about them
  if (!VEHICLES_ON) { assert.ok(jobs.every(j => !j.site.vehicles && !j.machinesOnly && !j.plain), 'no machine on any site'); assert.ok(book.chapters.every(c => !/bulldozer|excavator|robot|truck|machine/i.test(`${c.blurb} ${c.brings || ''}`)), 'no chapter promises a machine'); for (const j of jobs) assert.ok(!/bulldozer|excavator|robot|dump truck|ball crane|drive/i.test(`${j.brief} ${(j.coach || []).map(c => c.text).join(' ')}`), `${j.id}: no machine in its words`); }
  // with the machines on: every kind is driven somewhere, the Machine Yard is all machines, and (R2) every machine job also has explosives
  if (VEHICLES_ON) {
    const driven = new Set(jobs.flatMap(j => (j.site.vehicles || []).map(v => v.kind))); for (const k of Object.keys(VEHICLES)) assert.ok(driven.has(k), `the ${k} is on some site`);
    const yard = jobs.filter(j => j.chapter === 'mach'); assert.equal(yard.length, 6, 'six Machine Yard jobs'); for (const j of yard) assert.ok(j.site.vehicles?.length, `${j.id}: machines on site`);
    for (const j of jobs.filter(j => j.site.vehicles)) assert.ok(['charge', 'cutter', 'blast'].some(t => j.tools[t] > 0), `${j.id}: explosives too (the regular way)`);
    assert.ok(!/machines only|no charges/i.test(book.chapters.map(c => c.blurb).join(' ')), 'no chapter says machines only');
    assert.ok(jobs.some(j => j.id === 'dock-quay'), 'Clear the Quay is back');
  }
  // chapters: every one has jobs, its picture is one of its own jobs, and R0's ten are the first
  for (const c of book.chapters) { const mine = jobs.filter(j => j.chapter === c.id); assert.ok(c.name && c.blurb && mine.length >= 5 && mine.length <= 12, `${c.id}: ${mine.length} jobs`); assert.ok(mine.some(j => j.id === c.art), `${c.id}: its picture`); }
  assert.ok(book.chapters.length >= 5 && jobs.length >= 35); assert.equal(jobs.filter(j => j.chapter === 'first').length, 12);
  assert.ok(jobs.some(j => j.site.buildings.some(b => expandBuilding(b).height > 150)), 'a tower four times as tall as the old tallest');
  const kinds = new Set(jobs.flatMap(j => j.site.buildings.flatMap(b => expandBuilding(b).parts.map(p => p.m))));
  for (const m of ['steel', 'concrete', 'brick', 'wood']) assert.ok(kinds.has(m), `${m} is used`);
  assert.ok(jobs.some(j => j.site.cranes) && jobs.some(j => j.site.ropes) && jobs.some(j => j.goals.some(g => g.type === 'protect')) && jobs.some(j => j.site.buildings.filter(b => b.role === 'target').length > 1));
});
test('tuning and tools data are whole', () => {
  for (const [k, v] of Object.entries(data('tuning.json'))) { if (k.startsWith('_')) continue; assert.ok(v.min <= v.value && v.value <= v.max && v.label && v.group, k); }
  for (const id of TOOL_ORDER) assert.ok(tools[id].name && tools[id].short && tools[id].price > 0 && tools[id].says);
  assert.ok(tools.blast.blast > tools.charge.blast && tools.charge.blast > tools.cutter.blast, 'the big blast reaches furthest');
  assert.ok(tuning.strength === 1 && tuning.gravity > 9);
});
