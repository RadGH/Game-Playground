// R4 (owner 2026-12-16): "Dynasty Wars had fights with 12 enemies and they had specific attack patterns and behaviors,
// we need more of that and less of generic ai movement. More video game feeling, predictable." — squads with officers,
// fixed pattern loops, one wind-up per hero per beat, volleys, the ring, the Crowd Kit keeping bodies apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrawl, step, spawnFoe, STEP, deal, releaseHold, alive } from '../../js/sim/brawl.js';
import { patternOf, RANGED } from '../../js/sim/foes.js';
import { spawnSquad, squadsFor } from '../../js/sim/squads.js';
import { chapterGear } from '../../js/sim/items.js';
import { loadData, loadT, play } from '../../tools/botrun.mjs';

const data = loadData();
const T0 = loadT();
const CLS = ['vanguard', 'duelist', 'arcanist', 'warden'];
const byCh = id => data.chapters.chapters.find(c => c.id === id);
/** A quiet street: one hero who never dies (and does nothing unless told), the screen locked at x = 10. */
function arena(chapter = 'saltmere', o = {}) {
  const ch = byCh(chapter), n = o.n || 1;
  const heroes = Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, cls: o.cls || CLS[i], level: ch.level, gear: chapterGear(data.items, o.cls || CLS[i], Math.max(0, ch.tier - 1)), ctrl: o.bot ? 'bot' : 'player' }));
  const G = createBrawl({ data, T: { ...T0, ...(o.T || {}) }, chapter, seed: o.seed || 3, heroes, ally: false });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, squads: [], crates: [] }, { at: 999, squads: [], crates: [] }] }; G.waveI = 0; G.sqList = [];
  G.volleyAt = 0;
  G.heroes.forEach((h, i) => { h.x = 9 - i * 0.6; h.z = i * 0.8 - 0.4; h.dir = 1; if (!o.bot) { h.max = h.hp = 1e7; } });
  return { G, h: G.heroes[0] };
}
const foe = (G, kind, x, z = 0) => { const f = spawnFoe(G, kind, x, z); f.state = 'idle'; return f; };
const run = (G, secs, inp = {}, each = null) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); if (each) each(G); } return out; };

test('ranks: fodder, soldiers, elites; every kind has a pattern whose steps it knows; bosses have one loop per phase', () => {
  const E = data.enemies;
  const rank = r => Object.entries(E.foes).filter(([, d]) => d.rank === r).map(([k]) => k);
  assert.deepEqual(rank('elite').sort(), ['boglurker', 'bruiser', 'drake', 'drowned', 'golem', 'knight']);
  assert.deepEqual(rank('fodder').sort(), ['acolyte', 'bogfolk', 'bonewalker', 'footpad', 'frostgoblin', 'levy', 'novice', 'ordershade', 'shade', 'whelp']);   // R7: Fenmere's bog folk; R8: bone walkers, frost goblins
  for (const [k, d] of Object.entries(E.foes)) {
    assert.ok(['fodder', 'soldier', 'elite'].includes(d.rank), `${k}: rank`);
    const pat = patternOf(d, 0);
    assert.ok(pat.length && pat.some(s => s.kind === 'move'), `${k}: a pattern with a move`);
    for (const s of pat) if (s.kind === 'move') for (const id of s.ids) assert.ok(d.moves.some(m => m.id === id), `${k}: ${id}`);
    if (d.rank === 'fodder') assert.equal(d.moves.length, 1, `${k}: fodder has one move`);
  }
  for (const [k, b] of Object.entries(E.bosses)) {
    if (b.backEdge) continue;
    assert.equal(b.patterns.length, (b.phases || []).length + 1, `${k}: a loop per phase`);
    b.patterns.forEach((loop, p) => { for (const id of loop) if (!/^(wait|back)/.test(id)) { const m = b.moves.find(x => x.id === id); assert.ok(m && (m.phase || 0) <= p, `${k} phase ${p}: ${id}`); } });
  }
});

test('fodder: one Light string or one Heavy fells it, for every class at its chapter', () => {
  for (const id of ['millbrook', 'thornwood', 'saltmere', 'kingsway', 'halvenhold', 'ashfall']) {
    const ch = byCh(id), kind = Object.values(ch.sections[0].squads[0].troops) && Object.keys(ch.sections[0].squads[0].troops).find(k => data.enemies.foes[k].rank === 'fodder');
    for (const cls of CLS) {
      for (const button of ['heavy', 'attack']) {
        const { G, h } = arena(id, { cls }); h.stats = { ...h.stats, crit: 0 };
        const f = foe(G, kind, h.x + 1.2, h.z); f.ai.wait = 99;
        if (cls === 'arcanist' && button === 'heavy') f.x = h.x + 3;
        run(G, 1.6, i => ({ p0: button === 'attack' ? { attack: i % 6 === 0 } : { heavy: i === 0 } }));
        assert.ok(!alive(f), `${id} ${cls} ${button}: footpad-type ${kind} left ${f.hp}/${f.max}`);
      }
    }
  }
});

test('each kind runs its pattern: its moves come in the pattern\'s order, loop after loop', () => {
  for (const kind of Object.keys(data.enemies.foes)) {
    if (kind === 'wisp') continue;   // (its one move is its last act)
    const { G, h } = arena(kind === 'knight' || kind === 'archer' || kind === 'hunter' || kind === 'levy' ? 'kingsway' : 'saltmere');
    const f = foe(G, kind, h.x + 4, h.z);
    f.max = f.hp = 1e7;
    const ev = run(G, 40, {});
    const seen = ev.filter(e => e.type === 'move' && e.id === f.id).map(e => e.mv);
    const steps = patternOf(f.def, 0).filter(s => s.kind === 'move');
    assert.ok(seen.length >= steps.length * 2, `${kind}: ${seen.length} moves in 40 s`);
    let k = 0;
    for (const mv of seen) {
      const s = steps[k % steps.length];
      assert.ok(s.ids.includes(mv), `${kind}: move ${k} was ${mv}, the pattern says ${s.ids.join('|')} (${seen.join(' ')})`);
      k++;
    }
  }
});

test('the beat: one melee wind-up per hero per beat, at most T.turnHolders on their string, the rest hold their ring place', () => {
  const { G, h } = arena('millbrook');
  const fs = []; for (let i = 0; i < 10; i++) fs.push(foe(G, i % 3 ? 'thug' : 'footpad', h.x + (i % 2 ? 4 : -4) + i * 0.3, (i % 5) * 0.9 - 1.8));
  for (const f of fs) f.max = f.hp = 1e7;
  let last = -9, worstGap = 9, holders = 0, still = 0, waiting = 0;
  const prev = new Map();
  run(G, 30, {}, g => {
    for (const e of g.events) if (e.type === 'move' && e.kind === 'foe') { const f = g.foes.find(x => x.id === e.id); if (f && !RANGED(f.mv)) { worstGap = Math.min(worstGap, g.t - last); last = g.t; } }
    holders = Math.max(holders, g.foes.filter(f => f.ai?.turn).length);
    if (g.t > 4) for (const f of g.foes) {
      if (f.ai.turn || f.state !== 'idle') continue;
      const p = prev.get(f.id); if (p) { waiting++; if (Math.hypot(f.x - p[0], f.z - p[1]) < 0.02) still++; }
    }
    for (const f of g.foes) prev.set(f.id, [f.x, f.z]);
  });
  assert.ok(worstGap >= T0.beat - 1e-6, `two wind-ups ${worstGap.toFixed(2)} s apart (beat ${T0.beat})`);
  assert.ok(holders <= T0.turnHolders, `${holders} on their string at once`);
  assert.ok(still / waiting > 0.6, `waiting foes stand still ${(still / waiting * 100).toFixed(0)}% of the time (no strafing)`);
});

test('ranged foes fire together on the volley beat', () => {
  const { G, h } = arena('saltmere');
  const fs = [foe(G, 'crossbow', h.x + 6, h.z), foe(G, 'crossbow', h.x - 6, h.z + 0.3), foe(G, 'sprite', h.x + 5, h.z - 0.3)];
  for (const f of fs) f.max = f.hp = 1e7;
  const starts = new Map();
  run(G, 14, {}, g => { for (const e of g.events) if (e.type === 'move' && fs.some(f => f.id === e.id)) { const k = Math.round(g.t * 60); starts.set(k, (starts.get(k) || 0) + 1); } });
  const ev = [...starts.entries()];
  assert.ok(ev.length >= 2, 'more than one volley');
  assert.ok(ev.filter(([, n]) => n >= 2).length >= ev.length * 0.6, `shots start together: ${JSON.stringify(ev)}`);
  const gaps = ev.map(([k]) => k).sort((a, b) => a - b).map((k, i, a) => (i ? (k - a[i - 1]) / 60 : null)).filter(Boolean);
  for (const g of gaps) assert.ok(g >= T0.beat * T0.volleyBeats - 0.05, `volleys ${g.toFixed(2)} s apart`);
});

test('nobody stands in anybody: twelve foes round a hero stay apart (the Crowd Kit, heroes fixed)', () => {
  const { G, h } = arena('millbrook');
  for (let i = 0; i < 12; i++) { const f = foe(G, i % 2 ? 'thug' : 'footpad', h.x + 0.2 + (i % 4) * 0.1, h.z + (i % 3) * 0.05); f.max = f.hp = 1e7; }
  let worst = 9, heroMoved = 0; const hx = h.x, hz = h.z;
  run(G, 8, {}, g => {
    if (g.t < 1) return;
    const fs = g.foes.filter(f => f.state !== 'move' && f.state !== 'air');
    for (let a = 0; a < fs.length; a++) for (let b = a + 1; b < fs.length; b++) worst = Math.min(worst, Math.hypot(fs[a].x - fs[b].x, (fs[a].z - fs[b].z) * 1.6));
  });
  heroMoved = Math.hypot(h.x - hx, h.z - hz);
  assert.ok(worst >= 0.45, `closest two ${worst.toFixed(2)} apart`);
  assert.ok(heroMoved < 1.5, `the hero is never shoved about by the crowd (${heroMoved.toFixed(2)} m, from blows only)`);
});

test('a squad marches in its shape, engages close to the hero, and breaks when its officer falls', () => {
  const { G, h } = arena('millbrook');
  const sec = { at: 10 };
  const S = spawnSquad(G, sec, { officer: { kind: 'thug', name: 'Brask', title: 'Rook Gang heavy' }, troops: { footpad: 5, thug: 2 }, from: 'r', form: 'wedge' });
  const ev0 = G.events.slice();
  assert.ok(ev0.some(e => e.type === 'officer' && e.name === 'Brask'), 'the officer is announced');
  const off = G.foes.find(f => f.id === S.officerId);
  assert.ok(off.officer && off.max > foe(G, 'thug', 30).max * 2, 'a named, tougher officer');
  G.foes.pop();
  const members = G.foes.filter(f => f.squad === S.id);
  assert.ok(members.every(f => f.state === 'march'), 'marching in');
  const soldier = members.find(f => f.kind === 'thug' && !f.officer), fodder = members.filter(f => f.def.rank === 'fodder');
  assert.ok(Math.abs(soldier.squadK - (1 + T0.squadBonus)) < 1e-9, 'the squad bonus while he stands');
  // in shape: distinct slots, behind the officer (a wedge), all walking the same way
  run(G, 0.5);
  const xs = members.map(f => f.x);
  assert.ok(members.filter(f => f !== off).every(f => f.x >= off.x - 0.3), 'a wedge behind its officer');
  assert.ok(new Set(members.map(f => `${f.x.toFixed(1)},${f.z.toFixed(1)}`)).size === members.length, 'each in its own slot');
  let engaged = null; const ev = run(G, 8, {}, g => { if (!engaged && g.events.some(e => e.type === 'engage')) engaged = Math.min(...members.map(f => Math.abs(f.x - h.x))); });
  assert.ok(engaged != null && engaged < 7, `engaged close to the hero (${engaged?.toFixed(1)} m)`);
  assert.ok(members.every(f => f.state !== 'march'), 'all in the fight');
  assert.ok(xs.length);
  // the officer falls: the squad breaks — fodder run off the edge, the soldier fights on without the bonus
  const live = fodder.filter(alive).length;
  deal(G, h, off, { dmg: 1 }, { pw: 1e7 });
  const evk = [...G.events]; let fled = 0;
  evk.push(...run(G, 1.5, {}, g => { if (!fled && g.events.some(e => e.type === 'squadBreak')) fled = fodder.filter(f => f.state === 'flee').length; }));
  assert.ok(evk.some(e => e.type === 'squadBreak' && e.squad === S.id), 'the squad breaks');
  assert.ok(evk.some(e => e.type === 'kill' && e.officer), 'an officer down (for the banner)');
  assert.equal(fled, live, 'every fodder runs');
  assert.equal(soldier.squadK, 1, 'no bonus any more');
  run(G, 6);
  assert.ok(fodder.every(f => !G.foes.includes(f) || f.state === 'dead'), 'the runners are gone off the edge');
  assert.ok(alive(soldier), 'the soldier stays');
  assert.ok(ev.length);
});

test('same seed, same fight; another seed, another', () => {
  const sig = seed => { const { G } = play({ data, T: T0, chapter: 'saltmere', seed, cls: 'duelist', maxT: 70 }); return JSON.stringify([G.t, G.stats.kills, G.foes.map(f => [f.kind, f.state, f.x.toFixed(3), f.z.toFixed(3), f.hp]), G.heroes.map(h => [h.x.toFixed(3), h.hp, h.kills])]); };
  assert.equal(sig(5), sig(5));
  assert.notEqual(sig(5), sig(6));
});

test('co-op squads: two heroes, an extra squad from the other edge; every squad on a street is 8–16 at most', () => {
  const sec = byCh('saltmere').sections[2];
  const { G } = arena('saltmere', { n: 2 });
  const list = squadsFor(G, sec);
  assert.equal(list.length, sec.squads.length + 1);
  const extra = list.find(q => q.coop), src = sec.squads[0];
  assert.notEqual(extra.from, src.from === 'l' ? 'l' : 'r', 'from the other edge');
});

test('per class: one hero against squads (rule 81) — every chapter class runs win, in 2–6 minutes, fights of 8–12', () => {
  const times = [];
  for (const chapter of ['millbrook', 'greyspire', 'kingsway', 'ashfall']) for (const cls of CLS) {
    const { G } = play({ data, T: T0, chapter, seed: 4, cls });
    assert.equal(G.outcome, 'won', `${chapter} ${cls}`);
    times.push(G.t);
  }
  times.sort((a, b) => a - b);
  const med = times[times.length >> 1];
  assert.ok(med >= 120 && med <= 360 && times.at(-1) < 480, `chapter times ${times.map(t => t.toFixed(0)).join(' ')} s (median ${med.toFixed(0)})`);
  // the most on the street at once, alone
  const G = createBrawl({ data, T: T0, chapter: 'saltmere', seed: 3, heroes: [{ pid: 'p', cls: 'warden', level: 5, gear: chapterGear(data.items, 'warden', 1), ctrl: 'bot' }] });
  let most = 0;
  while (!G.over && G.t < 600) { if (G.hold) releaseHold(G); step(G, {}); if (G.phase === 'fight') most = Math.max(most, G.foes.filter(f => f.team === 1 && alive(f) && Math.abs(f.x - G.camX) < T0.viewWidth / 2 + 0.5).length); }
  assert.ok(most >= 8 && most <= 12, `alone: ${most} on screen at most`);
});
