// Wyrmroad Acts II/III rules (docs/STORY.md): the new enemies' mechanics, the big back-edge bodies, the boss pair, the
// calm-down fight, Ossmara's sky fire, the pre-boss scene hold, loot by tier and the level cap. Each test checks a rule
// changes the game (lessons rule 32). Data is loaded with mergeActs (all 24 chapters).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrawl, step, spawnFoe, riseFoe, alive, hittable, STEP, startMove, deal, releaseHold, levelUp, DEPTH } from '../../js/sim/brawl.js';
import { starterGear, chapterGear, itemStats, levelFor, heroStats } from '../../js/sim/items.js';
import { routeFor } from '../../js/sim/route.js';
import { loadData, loadT, play } from '../../tools/botrun.mjs';

const data = loadData();
const T0 = loadT();
const T = (o = {}) => ({ ...T0, ...o });
const byCh = id => data.chapters.chapters.find(c => c.id === id);
const bossAt = id => byCh(id).sections.findIndex(s => s.boss);
/** Every foe kind a section names (R4: its squads — officers and troops). */
const kindsOf = s => (s.squads || []).flatMap(q => [...(q.officer ? [q.officer.kind] : []), ...Object.keys(q.troops || {})]);

/** A quiet street in any chapter: heroes, the screen locked at x = 10, no waves. */
function arena(chapter = 'brokenreach', o = {}) {
  const ch = byCh(chapter), n = o.n || 1, cls = ['vanguard', 'arcanist', 'duelist', 'warden'];
  const heroes = Array.from({ length: n }, (_, i) => ({ pid: i ? 'q' + i : 'p', cls: o.cls || cls[i], level: o.level || ch.level, gear: chapterGear(data.items, o.cls || cls[i], ch.tier - 1) }));
  const G = createBrawl({ data, T: T(o.T), chapter, seed: o.seed || 3, heroes, ally: false });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] }; G.waveI = 0;
  const h = G.heroes[0]; h.x = 8; h.z = 0; h.dir = 1;
  return { G, h };
}
function foe(G, type, x, z = 0) { const f = spawnFoe(G, type, x, z); if (f.state === 'enter') f.state = 'idle'; f.ai.think = 99; f.ai.wait = 99; f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); return f; }
const run = (G, secs, inp = {}) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); } return out; };
const tough = f => { f.max = f.hp = 99999; return f; };
const moveOf = (f, id) => f.def.moves.find(m => m.id === id);

// ------------------------------------------------------------------------------------------------ data
test('every enemy and boss the new chapters name exists, every boss has its lines, finales have three phases', () => {
  const E = data.enemies;
  for (const ch of data.acts.chapters) for (const s of ch.sections) {
    for (const k of kindsOf(s)) assert.ok(E.foes[k], `${ch.id}: ${k}`);
    if (s.boss) {
      const B = E.bosses[s.boss]; assert.ok(B, `${ch.id}: boss ${s.boss}`);
      for (const k of ['start', 'end']) assert.ok(data.story.lines[`${s.boss}_${k}`] && B.lines[k] === `${s.boss}_${k}`, `${s.boss}_${k}`);
      if (B.partner) assert.ok(E.bosses[B.partner]?.pairOf === s.boss, `${s.boss}'s partner`);
    }
  }
  for (const id of ['undermaw', 'ossmara_wrath', 'aldric_eternal', 'lantern_wraith']) {
    const B = E.bosses[id]; assert.equal(B.phases.length, 2, `${id}: three phases`);
    assert.ok(data.story.lines[B.lines.phase2], `${id}_phase2 line`);
  }
  for (const [id, B] of Object.entries(E.bosses)) for (const l of Object.values(B.lines || {})) assert.ok(data.story.lines[l], `${id}: ${l}`);
  // the summoned and hazard looks are named, and every route reaches a real chapter
  for (const r of [{ act1: 'free', act2: 'bond' }, { act1: 'free', act2: 'seal' }, { act1: 'hold', act2: 'crown' }, { act1: 'hold', act2: 'break' }]) for (const id of routeFor(data, r)) assert.ok(byCh(id), id);
  assert.equal(data.chapters.chapters.length, 32);   // R7: Fenmere Crossing and The High Pass joined Act I; R8: Glowroot Hollow, Gallows Moor + four side paths
});

// ------------------------------------------------------------------------------------------------ new enemy mechanics
test('rise-ups climb out of the street away from the heroes, warned, and cannot be hit until they are up', () => {
  const { G, h } = arena('brokenreach');
  const f = riseFoe(G, 'hollowborn', h.x + 0.3, h.z);
  assert.ok(G.events.some(e => e.type === 'rise' && e.id === f.id && e.how === 'ground'));
  assert.ok(Math.abs(f.x - h.x) >= T0.riseClear, `came up ${Math.abs(f.x - h.x).toFixed(2)} m away`);
  assert.equal(hittable(f), false, 'not hittable while rising');
  run(G, f.def.rise + 0.1);
  assert.equal(f.state, 'idle'); assert.ok(hittable(f));
  const wide = arena('brokenreach', { T: { riseClear: 4 } }); const g = riseFoe(wide.G, 'hollowborn', wide.h.x, 0);
  assert.ok(Math.abs(g.x - wide.h.x) >= 4, 'riseClear is the knob');
  // wraiths fade in the same way
  const w = riseFoe(G, 'wraith', 14, 1); assert.ok(G.events.some(e => e.type === 'rise' && e.id === w.id && e.how === 'fade'));
});

test('root snares warn, then root you; nets slow you; glass leaves a burning patch that hurts over time', () => {
  // snare
  { const { G, h } = arena('brokenreach'); const f = foe(G, 'rootcaster', 13); f.dir = -1; startMove(G, f, moveOf(f, 'snare'), 'foe');
    const ev = run(G, 2.4); assert.ok(ev.some(e => e.type === 'zoneWarn' && e.look === 'roots'));
    assert.ok(ev.some(e => e.type === 'hit' && e.id === h.id), 'it lands'); }
  { const { G, h } = arena('brokenreach'); const f = foe(G, 'rootcaster', 13); startMove(G, f, moveOf(f, 'snare'), 'foe');
    let rooted = false; run(G, 2.4, () => { if (h.freezeT > 0) rooted = true; return {}; }); assert.ok(rooted, 'rooted in place'); }
  // net
  { const { G, h } = arena('kingsway'); const f = foe(G, 'hunter', 13); f.dir = -1; startMove(G, f, moveOf(f, 'net'), 'foe');
    let slowed = 0; run(G, 2, () => { slowed = Math.max(slowed, h.slowT > 0 ? h.slowK : 0); return {}; }); assert.ok(slowed >= 0.5, `slowed ${slowed}`); }
  // glass: a lasting hazard, not blockable
  { const { G, h } = arena('kiln'); const f = foe(G, 'glassmonk', 13); f.dir = -1; startMove(G, f, moveOf(f, 'glass'), 'foe');
    run(G, 1.6);
    const hz = G.zones.find(z => z.kind === 'hazard'); assert.ok(hz, 'a burning patch is left');
    h.x = hz.x; h.z = hz.z; const hp = h.hp; run(G, 1.2, { p: { block: true } });
    assert.ok(h.hp < hp, 'standing in it hurts, even blocking');
    run(G, hz.def.time + 0.5); assert.ok(!G.zones.includes(hz), 'and it burns out'); }
});

test('flyers swoop down to hit and climb back; a wisp winds up, bursts and is gone', () => {
  const { G, h } = arena('underway');
  const w = foe(G, 'wingspawn', 11); w.dir = -1; w.y = w.def.float;
  startMove(G, w, moveOf(w, 'swoop'), 'foe');
  let top = 0, low = 9; run(G, 1.6, () => { top = Math.max(top, w.y); if (w.state === 'move') low = Math.min(low, w.y); return {}; });
  assert.ok(top > w.def.float + 0.3 && low < 0.8, `climbs to ${top.toFixed(2)} then dives to ${low.toFixed(2)}`);
  const b = arena('kiln'); const wisp = foe(b.G, 'wisp', 9.2); wisp.dir = -1;
  const mv = moveOf(wisp, 'burst'); startMove(b.G, wisp, mv, 'foe');
  const ev = run(b.G, mv.t[0] + 0.5);
  assert.ok(mv.t[0] >= 0.8, 'a long, visible wind-up');
  assert.ok(ev.some(e => e.type === 'hit' && e.id === b.h.id), 'the burst hits'); assert.ok(ev.some(e => e.type === 'kill' && e.id === wisp.id && e.burst), 'and the wisp is gone');
});

// ------------------------------------------------------------------------------------------------ big bodies
test('a back-edge giant is out of reach until a strike brings a part down onto the road', () => {
  const { G, h } = arena('bellwater', { cls: 'vanguard' });
  const b = tough(foe(G, 'maw_hand', 10)); b.ai.cd = {}; b.ai.wait = 0; b.ai.think = 0;
  assert.ok(b.hidden && b.z < -DEPTH, 'it waits behind the street');
  h.x = b.x - 1; h.z = -DEPTH; h.dir = 1;
  let ev = run(G, 0.6, i => ({ p: { attack: i === 0 } }));
  assert.ok(!ev.some(e => e.type === 'hit' && e.id === b.id), 'no blow reaches it');
  // a slam: warned, then the hand rests on the road
  b.ai.cd = Object.fromEntries(b.def.moves.map(m => [m.id, m.id === 'slam' ? 0 : 99]));
  ev = run(G, 3);
  const warn = ev.find(e => e.type === 'zoneWarn'), on = ev.find(e => e.type === 'expose' && e.on);
  assert.ok(warn && on && on.part === 'hand', 'warned, then the hand comes down');
  assert.ok(!b.hidden && b.z >= -DEPTH, 'on the road now');
  h.x = b.x - 1.2; h.z = b.z; h.dir = 1; h.state = 'idle';
  ev = run(G, 0.6, i => ({ p: { attack: i === 0 } }));
  assert.ok(ev.some(e => e.type === 'hit' && e.id === b.id), 'now it can be hit');
  ev = run(G, b.def.moves[0].expose.time + 0.5);
  assert.ok(ev.some(e => e.type === 'expose' && !e.on) && b.hidden, 'and it goes back');
});

test('finales: three phases with their own lines, adds when a phase starts, and arena hazards', () => {
  const { G, h } = arena('undermaw');
  const b = tough(foe(G, 'undermaw', 10)); b.max = b.hp = 3000;
  const lines = [];
  b.hp = b.max * 0.6; let ev = run(G, 0.5); lines.push(...ev.filter(e => e.type === 'line').map(e => e.line));
  assert.ok(ev.some(e => e.type === 'bossPhase' && e.phase === 1));
  const adds = G.foes.filter(f => f.team === 1 && !f.boss).length; assert.ok(adds >= 2, `phase 1 brings ${adds} adds`);
  b.hp = b.max * 0.3; ev = run(G, 0.5); lines.push(...ev.filter(e => e.type === 'line').map(e => e.line));
  assert.ok(ev.some(e => e.type === 'bossPhase' && e.phase === 2));
  assert.ok(lines.includes('undermaw_phase') && lines.includes('undermaw_phase2'), lines.join());
  // hazards keep coming, each warned first
  G.foes = G.foes.filter(f => f === b); ev = run(G, 9);
  assert.ok(ev.filter(e => e.type === 'zoneWarn' && e.team === 1).length >= 2, 'warned hazards');
  // every big body's strikes are warned zones (no unwarned instant hits across the lanes)
  for (const [id, B] of Object.entries(data.enemies.bosses)) if (B.backEdge) for (const m of B.moves) {
    if (m.aoe) assert.ok(m.aoe.delay >= 0.8, `${id} ${m.id}`); if (m.cols) assert.ok(m.cols.delay >= 0.8, `${id} ${m.id}`);
    assert.ok(!m.reach, `${id} ${m.id}: no melee from behind the street`);
  }
});

// ------------------------------------------------------------------------------------------------ pair + calm
test('a boss pair: both arrive, share one set of phase lines, the survivor gets angry, and both must fall', () => {
  const G = createBrawl({ data, T: T0, chapter: 'homefront', seed: 4, section: bossAt('homefront'), heroes: [{ pid: 'p', cls: 'warden', level: 17, gear: chapterGear(data.items, 'warden', 9) }], ally: false });
  let ev = []; for (let i = 0; i < 600 && !ev.some(e => e.type === 'boss'); i++) { if (G.hold) releaseHold(G); step(G, { p: { mx: 1 } }); ev.push(...G.events); }
  const bosses = ev.filter(e => e.type === 'boss').map(e => e.boss);
  assert.deepEqual(bosses.sort(), ['grell_last', 'tamsin_last']);
  const [g, t] = ['grell_last', 'tamsin_last'].map(k => G.foes.find(f => f.kind === k));
  g.hp = Math.round(g.max * 0.2); t.hp = Math.round(t.max * 0.6);   // together under half
  ev = run(G, 2.5);   // they finish walking in first
  assert.equal(ev.filter(e => e.type === 'line' && e.line === 'grell_last_phase').length, 1, 'one phase line for the pair');
  const pw = t.power; deal(G, G.heroes[0], g, { dmg: 9999 }, { pw: 99 }); ev = run(G, 1.5);
  assert.ok(t.power > pw && ev.some(e => e.type === 'enrage' && e.id === t.id), 'Tamsin fights harder');
  G.foes.filter(f => f.team === 1 && !f.boss).forEach(f => { f.state = 'dead'; });
  ev = run(G, 0.5); assert.ok(!ev.some(e => e.type === 'sectionClear'), 'not over while one stands');
  deal(G, G.heroes[0], t, { dmg: 99999 }, { pw: 99 }); ev = run(G, 3);
  assert.ok(ev.some(e => e.type === 'sectionClear' || e.type === 'chapterClear') || G.outcome === 'won');
});

test('Ossmara, Maddened: the fight ends when she calms, with no kill — and the chapter is won', () => {
  const G = createBrawl({ data, T: T0, chapter: 'wildwyrm', seed: 4, section: bossAt('wildwyrm'), heroes: [{ pid: 'p', cls: 'vanguard', level: 15, gear: chapterGear(data.items, 'vanguard', 8) }], ally: false });
  let ev = []; for (let i = 0; i < 900 && !G.foes.some(f => f.kind === 'ossmara_mad'); i++) { if (G.hold) releaseHold(G); step(G, { p: { mx: 1 } }); ev.push(...G.events); }
  const o = G.foes.find(f => f.kind === 'ossmara_mad');
  G.foes.filter(f => !f.boss).forEach(f => { f.state = 'dead'; });
  o.hidden = false; const xp0 = G.heroes[0].xp;
  deal(G, G.heroes[0], o, { dmg: 1 }, { pw: o.max });   // a huge blow
  assert.ok(G.events.some(e => e.type === 'calm' && e.id === o.id) && !G.events.some(e => e.type === 'kill' && e.id === o.id));
  assert.equal(o.state, 'calm'); assert.ok(o.hp >= Math.round(o.max * o.def.calmAt) - 1, 'she stops at her calm share');
  assert.ok(G.heroes[0].xp > xp0, 'the heroes still get the boss reward');
  run(G, 4); assert.equal(G.outcome, 'won');
});

// ------------------------------------------------------------------------------------------------ sky + hold
test("Ossmara's sky fire: warned, along a lane, hurts foes only, says her line once — off with skyAlly 0", () => {
  const sky = o => {
    const { G, h } = arena('halvenhold', { T: o });
    const f = tough(foe(G, 'hollowborn', 12, 1)); h.x = 12; h.z = 1;   // a hero standing in the same lane
    const hp = h.hp; const ev = run(G, G.ch.sky.every + G.T.skyDelay + 0.5);
    return { ev, f, hurtHero: h.hp < hp, foeHit: ev.some(e => e.type === 'hit' && e.id === f.id) };
  };
  const on = sky({});
  const s = on.ev.find(e => e.type === 'sky');
  assert.ok(s && s.fire === 'gold' && s.x1 - s.x0 >= T0.viewWidth - 0.5, 'a fly-over across the screen');
  assert.ok(on.ev.some(e => e.type === 'zoneWarn' && e.shape === 'row' && e.team === 0), 'a warning line first');
  assert.ok(on.foeHit && !on.hurtHero, 'foes burn, heroes do not');
  assert.equal(on.ev.filter(e => e.type === 'line' && e.line === 'sky_gold').length, 1);
  const off = sky({ skyAlly: 0 }); assert.ok(!off.ev.some(e => e.type === 'sky'));
  // a chapter without sky never gets it
  const none = arena('kingsway'); foe(none.G, 'thug', 12); assert.ok(!run(none.G, 30).some(e => e.type === 'sky'));
});

test('a pre-boss scene holds everything until it is released', () => {
  const ch = byCh('brokenreach'), bi = ch.sections.findIndex(s => s.boss);
  const G = createBrawl({ data, T: T0, chapter: 'brokenreach', seed: 2, section: bi, heroes: [{ pid: 'p', cls: 'duelist', level: 12, gear: chapterGear(data.items, 'duelist', 5) }], ally: false });
  let ev = []; for (let i = 0; i < 1200 && !G.hold; i++) { step(G, { p: { mx: 1 } }); ev.push(...G.events); }
  assert.ok(ev.some(e => e.type === 'bossScene' && e.scene === ch.bossScene && e.boss === 'marrow'));
  assert.ok(!G.foes.some(f => f.boss), 'the boss waits for the scene');
  const t = G.t, x = G.heroes[0].x;
  run(G, 2, { p: { mx: 1, attack: true } });
  assert.equal(G.t, t, 'no clock'); assert.equal(G.heroes[0].x, x, 'nobody moves');
  releaseHold(G); ev = run(G, 0.2);
  assert.ok(ev.some(e => e.type === 'boss' && e.boss === 'marrow') && G.t > t, 'released: the boss walks in');
  // a chapter without a scene never holds
  const a1 = createBrawl({ data, T: T0, chapter: 'millbrook', section: bossAt('millbrook'), heroes: [{ pid: 'p', cls: 'duelist', level: 11 }] });
  for (let i = 0; i < 1200; i++) { step(a1, { p: { mx: 1 } }); assert.ok(!a1.hold); }
});

// ------------------------------------------------------------------------------------------------ loot, levels, numbers
test('loot follows the chapter tier, new sets keep rarer = stronger, the level cap is 20 and level 13 brings a move', () => {
  const G = createBrawl({ data, T: T0, chapter: 'belltower', seed: 5, heroes: [{ pid: 'p', cls: 'arcanist', level: 17 }] });
  assert.equal(G.tier, byCh('belltower').tier);
  const f = spawnFoe(G, 'drake', 12, 0); f.state = 'idle';
  G.phase = 'fight'; G.ch = { ...G.ch, sections: [{ at: G.camX, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] };
  const loot = []; for (let k = 0; k < 40; k++) { const g = spawnFoe(G, 'drake', G.camX + 2, 0); g.state = 'idle'; deal(G, G.heroes[0], g, { dmg: 99999 }, { pw: 99 }); loot.push(...run(G, 1.5).filter(e => e.type === 'loot')); }
  assert.ok(loot.length > 0 && loot.every(e => { const b = data.items.items.find(x => x.id === e.item.base); return b.chapter === G.tier || (b.anyTier && b.chapter <= G.tier); }), 'drops are this tier\'s pieces');
  for (let tier = 6; tier < 12; tier++) for (const cls of ['vanguard', 'duelist', 'arcanist', 'warden']) for (const slot of ['weapon', 'armour', 'offhand']) {
    const b = data.items.items.find(x => x.chapter === tier && x.slot === slot && x.cls.includes(cls) && !x.legendary);
    assert.ok(b, `tier ${tier} ${cls} ${slot}`);
    if (slot === 'weapon') { const p = data.items.rarity.map(r => itemStats(data.items, { base: b.id, rarity: r.id, bonus: [] }).power); for (let i = 1; i < p.length; i++) assert.ok(p[i] > p[i - 1], b.id); }
  }
  // a tier's set beats the tier before
  const pw = t => { const g = chapterGear(data.items, 'vanguard', t); delete g.trinket; return heroStats(data.classes, data.items, { cls: 'vanguard', level: 15, gear: g }).power; };
  for (let t = 6; t < 12; t++) assert.ok(pw(t) > pw(t - 1), `tier ${t}`);
  assert.equal(levelFor(data.classes, 1e9), 20);
  for (const ch of data.acts.chapters) assert.ok(ch.level <= 20);
  for (const [cls, C] of Object.entries(data.classes.classes)) {
    const k13 = C.kit.defend.find(k => k.level === 13 && !k.needs) || C.kit.defend.find(k => k.level === 9 && !k.needs); assert.ok(k13, `${cls} late Defend move`);
    const { G: g2, h } = arena('foundry', { cls, level: k13.level - 1 }); levelUp(g2, h, k13.level);
    assert.ok(g2.events.find(e => e.type === 'levelUp').learnedMove.includes(k13.name));
  }
});

test('the same seed plays the same Act III chapter', () => {
  const a = play({ data, T: T0, chapter: 'burningcrown', n: 2, seed: 9 }).G, b = play({ data, T: T0, chapter: 'burningcrown', n: 2, seed: 9 }).G;
  assert.equal(a.t, b.t); assert.equal(a.stats.kills, b.stats.kills); assert.deepEqual(a.heroes.map(h => h.hp), b.heroes.map(h => h.hp));
});

test('a lone bot finishes every Act II/III chapter without the wyrm in the sky', () => {
  for (const ch of data.acts.chapters) {
    const { G } = play({ data, T: T({ skyAlly: 0 }), chapter: ch.id, n: 1, seed: 3 });
    assert.equal(G.outcome, 'won', `${ch.id} alone, no sky: ${G.outcome || 'never ended'} at section ${G.secI}`);
  }
});

test('the Arcanist bot keeps away from Captain Vessa (bolt range, Rift Step out of her cut) and beats her alone', () => {
  // 2026-11-29: the old bot stood in her sword range and won 0 of 16 Saltmere runs
  let wins = 0, cutDmg = 0, steps = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const G = createBrawl({ data, T: T0, chapter: 'saltmere', seed, section: bossAt('saltmere'), heroes: [{ pid: 'p', cls: 'arcanist', level: 5, gear: chapterGear(data.items, 'arcanist', 1), ctrl: 'bot' }], ally: false });
    const h = G.heroes[0];
    while (!G.over && G.t < 400) {
      if (G.hold) releaseHold(G);
      step(G, {});
      for (const e of G.events) {
        if (e.type === 'kit' && e.id === h.id && e.kind === 'teleport') steps++;
        if (e.type === 'hit' && e.id === h.id) { const f = G.foes.find(o => o.id === e.by); if (f?.mv?.id === 'cut') cutDmg += e.dmg; }
      }
    }
    if (G.outcome === 'won') wins++;
  }
  assert.ok(wins >= 6, `won ${wins} of 8`);
  assert.ok(steps > 8, `Rift Step used ${steps} times`);
  assert.ok(cutDmg / 8 < 150, `Vessa's cut dealt ${Math.round(cutDmg / 8)} a fight`);
});
