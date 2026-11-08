// Story Night (Expansion 1, M8): the story data and the grammar. Every arc file is linted, then hundreds of stories are
// played through each one with random choices and random minigame results, 1-4 players, with and without CPUs and
// with awkward names. Rules checked: every branch can be finished, callbacks only recall things that happened earlier
// in that story, no placeholder is ever left in a line, a card is never more than 3 lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY_DATA, ARC_FILES, INDEX } from './story-fixture.js';
import { createStory, planFor, assignTitles, STORY_ARCS, STORY } from '../js/sim/story.js';
import { KEYS, keysIn, allLines, render, safeName, fill } from '../js/sim/story-text.js';
import { makeRng } from '../js/shared/rng.js';
import { GAMES } from '../js/games/index.js';
import { KINDS } from '../js/games/tags.js';

const ARCS = STORY_DATA.arcs, COMMON = STORY_DATA.common;
const BANNED = /muster|\bember|\bveil/i;   // "remember" and "December" are fine; names like "Emberly" are not

test('the arc list: index.json, the files and STORY_ARCS agree', () => {
  assert.deepEqual(INDEX.arcs, [...STORY_ARCS], 'index.json lists the arcs in STORY_ARCS order');
  assert.deepEqual(STORY_DATA.skipped, [], 'every arc file loads');
  for (const id of STORY_ARCS) assert.ok(ARC_FILES.includes(id), `data/story/arcs/${id}.json exists`);
  for (const id of ARC_FILES) assert.ok(STORY_ARCS.includes(id), `${id} is listed`);
});

test('the plan: 3-5 beats, interludes between, a climax and an end', () => {
  for (const n of [3, 4, 5]) {
    const p = planFor(n);
    assert.equal(p.filter(s => s.slot === 'beat').length, n);
    assert.equal(p[0].slot, 'hook'); assert.equal(p.at(-2).slot, 'climax'); assert.equal(p.at(-1).slot, 'end');
    assert.ok(p.filter(s => s.slot === 'interlude').length >= 1);
    assert.deepEqual(p.filter(s => s.slot === 'beat').map(s => s.act).filter((a, i, l) => i && a < l[i - 1]), [], 'acts never go backwards');
  }
  assert.equal(planFor(9).filter(s => s.slot === 'beat').length, STORY.MAX_BEATS);
  assert.equal(planFor(1).filter(s => s.slot === 'beat').length, STORY.MIN_BEATS);
});

test('the text: one pass, missing values drop the line, names lose their braces', () => {
  assert.equal(fill('{hero} wins', { hero: '{villain}' }), '{villain} wins', 'a value is never expanded again');
  assert.equal(fill('{loser} falls', {}), null);
  assert.deepEqual(render(['{hero} runs.', '{loser} trips.'], { hero: 'Mo' }, Math.random), ['Mo runs.']);
  assert.equal(safeName('{villain}<b>'), 'villainb');
  assert.equal(safeName('   '), 'Someone');
  assert.equal(safeName('A very very long name indeed').length <= 16, true);
});

// ------------------------------------------------------------------ the data
/** Every event of an arc with where it sits. */
const eventsOf = arc => [...arc.hooks.map(e => ['hook', e]), ...arc.beats.map(e => ['beat', e]), ...(arc.interludes || []).map(e => ['interlude', e]), ...arc.climax.map(e => ['climax', e])];
const LONG = { hero: 'W'.repeat(16), winner: 'W'.repeat(16), loser: 'W'.repeat(16), who: `${'W'.repeat(16)} and ${'W'.repeat(16)}` };
const longest = list => list.reduce((a, b) => (b.length > a.length ? b : a), '');

for (const id of ARC_FILES) {
  test(`arc ${id}: shape, placeholders, games, lengths, flags`, () => {
    const arc = ARCS[id], bad = [];
    const castLong = Object.fromEntries(Object.entries(arc.cast).map(([k, v]) => [k, longest(v)]));
    const say = (where, msg) => bad.push(`${where}: ${msg}`);
    assert.equal(arc.id, id); assert.ok(arc.title && arc.blurb && arc.icon, 'title, blurb, icon');
    for (const k of ['villain', 'ally', 'place', 'prize']) assert.ok(arc.cast[k]?.length, `cast.${k}`);
    assert.ok(arc.hooks.length >= 2, '2+ hooks'); assert.ok(arc.climax.length >= 2, '2+ climax events');
    const acts = [1, 2, 3].map(a => arc.beats.filter(e => (e.act ?? 2) === a).length);
    assert.ok(acts[0] >= 2 && acts[1] >= 3 && acts[2] >= 2, `beats per act ${acts} (need 2/3/2+)`);
    assert.ok(arc.epilogue?.win && arc.epilogue?.lose, 'epilogue win + lose');
    const ids = new Set(), set = new Set(), need = new Set();
    const text = (where, t, allowed, maxLines = 2) => {
      if (t == null) return;
      for (const k of keysIn(t)) if (!allowed.includes(k)) say(where, `placeholder {${k}} not allowed here`);
      const alts = t && t.any ? t.any : [t];
      for (const a of alts) { const n = typeof a === 'string' ? 1 : a.length; if (n > maxLines) say(where, `${n} lines (max ${maxLines})`); }
      for (const l of allLines(t)) {
        if (BANNED.test(l)) say(where, `banned word in "${l}"`);
        const full = l.replace(/\{([a-z]+)\}/g, (_, k) => LONG[k] ?? castLong[k] ?? 'x'.repeat(20));
        const max = /\{(who|deed)\}/.test(l) ? 112 : 96;     // a callback carries a name (or two) and a whole deed
        if (full.length > max) say(where, `line too long (${full.length}): "${l}"`);
      }
    };
    const CAST = ['villain', 'ally', 'place', 'prize'], BASE = [...CAST, 'hero'];
    const outcome = (where, o, allowed) => { if (!o) return; text(where, o.text, allowed); for (const f of o.flags || []) set.add(f); if (o.deed) { if (!o.deed.text || !o.deed.tags?.length) say(where, 'deed needs text + tags'); text(where + '.deed', o.deed.text, CAST, 1); } };
    const game = (where, g) => {
      for (const k of g.kinds || []) if (!KINDS[k]) say(where, `unknown kind ${k}`);
      for (const p of g.prefer || []) if (!GAMES[p]) say(where, `unknown game ${p}`);
      text(where + '.intro', g.intro, BASE, 1);
      if (!g.win) say(where, 'game needs win');
      outcome(where + '.win', g.win, g.coop ? BASE : [...BASE, 'winner', 'loser']);
      outcome(where + '.lose', g.lose, g.coop ? BASE : [...CAST, 'loser']);
      if (!g.coop && g.lose && !keysIn(g.lose.text).includes('loser')) say(where + '.lose', 'a competitive lose line must name {loser}');
    };
    for (const [slot, e] of eventsOf(arc)) {
      const w = `${slot} ${e.id}`;
      if (ids.has(e.id)) say(w, 'duplicate id'); ids.add(e.id);
      for (const f of [...(e.requires || []), ...(e.not || [])]) need.add(f);
      if (e.title && render(e.title, castLong, () => 0)[0].length > 32) say(w, 'title too long');
      text(w + '.title', e.title, CAST, 1);
      text(w + '.text', e.text, BASE);
      for (const cb of e.callbacks || []) { text(w + '.callback', cb.text, [...BASE, 'who', 'deed'], 1); if (!cb.tags?.length) say(w, 'callback needs tags'); if (!keysIn(cb.text).includes('who')) say(w, 'callback must name {who}'); }
      for (const x of e.extra || []) { text(w + '.extra', x.text, BASE, 1); for (const f of x.requires || []) need.add(f); }
      if (e.who && !['active', 'vote'].includes(e.who)) say(w, 'who is active | vote');
      const choices = e.choices || [];
      if (choices.length && (choices.length < 2 || choices.length > 4)) say(w, '2-4 choices');
      if (e.game) game(w + '.game', e.game);
      for (const [i, c] of choices.entries()) {
        const cw = `${w}.choice${i}`;
        if (!c.label || render(c.label, castLong, () => 0)[0]?.length > 26) say(cw, `label missing or too long: ${c.label}`);
        text(cw + '.label', c.label, CAST, 1);
        for (const f of [...(c.requires || []), ...(c.not || [])]) need.add(f);
        if (c.mood && !['bold', 'kind', 'clever', 'silly'].includes(c.mood)) say(cw, 'mood');
        outcome(cw, c, BASE);
        if (c.game) game(cw + '.game', c.game);
        if ((slot === 'beat' || slot === 'climax') && !c.game && !e.game) say(cw, 'every beat / climax path leads to a minigame');
        if ((slot === 'hook' || slot === 'interlude') && (c.game || e.game)) say(cw, 'hooks and interludes have no minigame');
      }
      if (!choices.length && (slot === 'beat' || slot === 'climax') && !e.game) say(w, 'a beat with no choices needs a game');
    }
    for (const x of arc.epilogue.lines || []) { for (const f of x.requires || []) need.add(f); text('epilogue.line', x.text, CAST, 1); }
    text('epilogue.win', arc.epilogue.win, CAST); text('epilogue.lose', arc.epilogue.lose, CAST);
    for (const f of need) if (!set.has(f) && !COMMON.interludes.some(e => (e.choices || []).some(c => (c.flags || []).includes(f)))) say('flags', `"${f}" is needed but never set`);
    const cbs = eventsOf(arc).flatMap(([, e]) => e.callbacks || []);
    assert.ok(cbs.length >= 3, `${id}: 3+ callbacks (has ${cbs.length})`);
    assert.deepEqual(bad, [], bad.join('\n'));
  });
}

test('common.json: recall lines, interludes, titles', () => {
  for (const l of COMMON.recall) { assert.deepEqual(keysIn(l).sort(), ['deed', 'who'], l); assert.ok(!BANNED.test(l)); }
  for (const e of COMMON.interludes) { assert.ok(e.choices.length >= 2); for (const c of e.choices) { assert.ok(!c.game); for (const k of keysIn(c.text)) assert.ok(['hero', 'villain', 'ally', 'place', 'prize'].includes(k), k); } }
  assert.ok(COMMON.titles.filter(t => t.stat === 'fallback').length >= 4, 'enough fallback titles for four players');
});

// ------------------------------------------------------------------ playing stories
const NAMES = ['Mabel', '{villain}', 'Zoë <b>Bold</b>', 'Bartholomew-Longname the Third'];
/** Plays one whole story with random choices and minigame results. Returns everything it saw. */
function play({ arcId, seed, n, cpus = 0, beats, choose = null, results = null }) {
  const rng = makeRng(seed), pick = makeRng(seed * 7 + 3);
  const players = Array.from({ length: n }, (_, i) => ({ pid: i + 1, name: NAMES[i], cpu: i >= n - cpus && i > 0 }));
  const points = Object.fromEntries(players.map(p => [p.pid, 0]));
  const s = createStory({ data: STORY_DATA, arcId, beats, rng, players: () => players, award: (pid, k) => { points[pid] += k; } });
  const cards = [], games = [];
  for (let guard = 0; guard < 200; guard++) {
    const step = s.next();
    if (step.t === 'end') break;
    if (step.t === 'card') {
      cards.push(step.card);
      if (step.card.choices) {
        const i = choose ? choose(step.card, pick) : Math.floor(pick() * step.card.choices.length);
        const voters = step.card.who === 'vote' ? players.filter(() => pick() < 0.7).map(p => p.pid) : null;
        const out = s.choose(i, { voters: voters?.length ? voters : null });
        assert.ok(out, 'a choice gives an outcome card'); cards.push(out);
      }
      continue;
    }
    if (step.t === 'game') {
      const coop = results ? results.coop(step.hook, pick) : (step.hook.coop ? true : pick() < 0.15);
      let res;
      const pids = players.map(p => p.pid);
      if (coop) res = { coop: { success: results ? results.success(pick) : pick() < 0.5 }, order: [pids], scores: {} };
      else { const sh = makeRng(Math.floor(pick() * 1e9)).shuffle(pids), order = []; for (const p of sh) { if (order.length && pick() < 0.25) order.at(-1).push(p); else order.push([p]); } res = { order, scores: {} }; }
      games.push({ hook: step.hook, res });
      const out = s.gameResult(res, pids); assert.ok(out, 'a minigame gives an outcome card'); cards.push(out);
      continue;
    }
    assert.fail(`unexpected step ${step.t}`);
  }
  const epi = s.epilogue(points);
  return { s, cards, games, epi, players, points };
}

for (const id of ARC_FILES) {
  test(`arc ${id}: 600 stories, 1-4 players, with and without CPUs, all finish cleanly`, () => {
    const seenChoice = new Set(), seenBranch = new Set(), endings = new Set(), firstBeats = new Set();
    for (let seed = 1; seed <= 75; seed++) for (const n of [1, 2, 3, 4]) for (const cpus of n > 1 ? [0, n - 1] : [0]) {
      const r = play({ arcId: id, seed: seed * 13 + n, n, cpus, beats: 3 + (seed % 3) });
      assert.equal(r.s.arc.id, id);
      const beatsPlayed = r.s.log.filter(l => l.kind === 'scene' || l.kind === 'say').length;
      assert.ok(beatsPlayed > 3, 'cards were shown');
      assert.equal(r.games.length, (3 + (seed % 3)) + 1, 'one minigame a beat plus the climax');
      for (const c of r.cards) {
        const text = [c.title, ...c.lines, ...(c.choices || []).map(x => x.label)];
        for (const t of text) { assert.ok(!/[{}<>]/.test(t), `no braces or tags: "${t}" (${id} seed ${seed})`); }
        assert.ok(c.lines.length >= 1 && c.lines.length <= STORY.MAX_LINES, `1-3 lines, got ${c.lines.length}: ${JSON.stringify(c)}`);
        if (c.choices) for (const x of c.choices) assert.ok(x.label.length <= 26, x.label);
      }
      // callbacks: only memories recorded BEFORE the card that recalls them
      for (const l of r.s.log) for (const mid of l.recall || []) {
        const m = r.s.memory.find(x => x.id === mid);
        assert.ok(m, `recalled memory ${mid} exists`);
        assert.ok(m.at < l.n, `memory ${mid} (card ${m.at}) was made before card ${l.n}`);
        assert.ok(m.pids.every(p => r.players.some(q => q.pid === p)), 'about a real player');
        assert.ok(!/[{}<>]/.test(m.name));
      }
      for (const l of r.s.log) if (l.event) { const ch = r.s.log.find(x => x.chose && x.event === l.event); if (ch) seenChoice.add(`${l.event}:${ch.chose}`); }
      for (const g of r.s.log.filter(x => x.game)) seenBranch.add(`${g.event}:${g.success}`);
      firstBeats.add(r.s.log.find(l => l.event && ARCS[id].beats.some(b => b.id === l.event))?.event);
      endings.add(r.epi.won);
      assert.equal(r.epi.rows.length, n, 'everyone in the epilogue');
      assert.ok(r.epi.lines.length >= 1 && r.epi.lines.length <= STORY.MAX_LINES);
      for (const t of [...r.epi.lines, ...r.epi.rows.flatMap(x => [x.name, x.title, ...x.deeds])]) assert.ok(!/[{}<>]/.test(t), t);
      const titles = r.epi.rows.map(x => x.title).filter(Boolean); assert.equal(new Set(titles).size, titles.length, 'no title twice');
      assert.equal(titles.length, n, 'everyone gets a title');
      if (r.epi.hero != null) assert.ok(r.epi.rows[0].pid === r.epi.hero);
    }
    // every choice of every event that came up, and both endings, were reached and finished
    const arc = ARCS[id];
    for (const [slot, e] of eventsOf(arc)) {
      if (slot === 'interlude' && !(arc.interludes || []).includes(e)) continue;
      for (const c of e.choices || []) if (!(c.requires || []).length) assert.ok(seenChoice.has(`${e.id}:${c.label}`), `${id}: the choice "${c.label}" of ${e.id} was played to the end`);
    }
    assert.ok(endings.has(true) && endings.has(false), `${id}: both endings happen`);
    assert.ok(firstBeats.size >= 2, `${id}: the first beat varies between runs`);
  });
}

test('two runs of the same arc with different seeds tell different stories', () => {
  for (const id of ARC_FILES) {
    const a = play({ arcId: id, seed: 1, n: 3 }).s.log.map(l => l.event).filter(Boolean).join();
    const b = play({ arcId: id, seed: 2, n: 3 }).s.log.map(l => l.event).filter(Boolean).join();
    const c = play({ arcId: id, seed: 3, n: 3 }).s.log.map(l => l.event).filter(Boolean).join();
    assert.ok(new Set([a, b, c]).size >= 2, `${id}: varied`);
  }
});

test('the same seed tells the same story (the room can be replayed)', () => {
  const a = play({ arcId: ARC_FILES[0], seed: 42, n: 4 }), b = play({ arcId: ARC_FILES[0], seed: 42, n: 4 });
  assert.deepEqual(a.cards, b.cards);
});

test('callbacks happen and name the right player', () => {
  let recalled = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = play({ arcId: ARC_FILES[seed % ARC_FILES.length], seed, n: 2 });
    for (const l of r.s.log) for (const mid of l.recall || []) {
      recalled++;
      const m = r.s.memory.find(x => x.id === mid), line = l.lines[0];
      assert.ok(line.toLowerCase().includes(m.name.toLowerCase()), `"${line}" names ${m.name}`);
      assert.ok(m.name === COMMON.party || m.pids.map(p => safeName(r.players.find(q => q.pid === p).name)).join(' and ') === m.name);
    }
  }
  assert.ok(recalled > 40, `callbacks are common (${recalled})`);
});

test('a minigame winner leads the next card when the encounter says so', () => {
  let checked = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const rng = makeRng(seed), players = [1, 2, 3].map(pid => ({ pid, name: 'P' + pid }));
    const s = createStory({ data: STORY_DATA, arcId: ARC_FILES[0], rng, players: () => players });
    let lastHook = null, winner = null;
    for (let g = 0; g < 200; g++) {
      const step = s.next(); if (step.t === 'end') break;
      if (step.t === 'card') { if (lastHook?.lead === 'winner' && step.card.kind !== 'say' && winner != null) { assert.equal(step.card.lead, winner); checked++; lastHook = null; } if (step.card.choices) { s.choose(0); } continue; }
      lastHook = step.hook; winner = 1 + (g % 3); s.gameResult({ order: [[winner], [1, 2, 3].filter(p => p !== winner)] }, [1, 2, 3]);
    }
  }
  assert.ok(checked > 10, `checked ${checked}`);
});

test('titles: the leader of a stat gets it, nobody gets two, fallbacks fill the rest', () => {
  const st = { 1: { stars: 9, led: 1, wins: 0, lasts: 0, moods: {}, deeds: [] }, 2: { stars: 2, led: 0, wins: 3, lasts: 0, moods: {}, deeds: [] }, 3: { stars: 1, led: 0, wins: 0, lasts: 0, moods: {}, deeds: [] }, 4: { stars: 0, led: 0, wins: 0, lasts: 0, moods: {}, deeds: [] } };
  const t = assignTitles([1, 2, 3, 4].map(pid => ({ pid })), COMMON.titles, pid => st[pid], 4);
  assert.equal(t[1].id, 'hero'); assert.equal(t[2].id, 'champ');
  assert.equal(new Set(Object.values(t).map(x => x.id)).size, 4);
});
