// Round 10 (report #21: "the other person won but their score was only 2 instead of 5 at the end"). For every
// minigame, played through a real room by bot phones: the score the game's own top bar showed last (its state's
// `sc` / `scores` / `pts` / `bank`) is exactly the score on the results card, and the results card's order follows
// those scores. A game whose HUD counts one thing and whose result() counts another fails here by name.
// (The report itself turned out to be the cards not saying what their numbers were — js/client/scoretext.js.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, withBots } from './helpers.js';
import { GAMES } from '../js/games/index.js';
import { gameScoreText, awardText, finalScoreText, finalHowText } from '../js/client/scoretext.js';

const hudScores = g => g && (g.sc || g.scores || g.pts || g.bank || null);

test('every minigame: the last score its HUD showed is the score on the results card', () => {
  const checked = [];
  for (const id of Object.keys(GAMES)) {
    const w = world({ seed: 7 });
    const host = withBots(w.phone()); host.send({ t: 'create' });
    const p2 = withBots(w.phone()); p2.send({ t: 'join', code: host.room.code });
    for (const [key, value] of [['mode', 'marathon'], ['rounds', 2], ['pool', [id]], ['holiday', GAMES[id].meta.season || 'off']]) host.send({ t: 'opt', key, value });
    host.send({ t: 'start' });
    w.run(8 * 60 * 1000, () => host.got.some(m => m.t === 'phase' && m.phase === 'results'));
    const res = host.got.find(m => m.t === 'phase' && m.phase === 'results');
    assert.ok(res, `${id}: reached the results`);
    if (res.game !== id) continue;                      // (the room may not offer a game the pool asked for)
    const states = host.got.filter(m => m.t === 's' && m.g), hud = hudScores(states[states.length - 1]?.g);
    if (!hud || typeof Object.values(hud)[0] !== 'number') continue;
    for (const pid of Object.keys(res.result.scores || {})) assert.equal(hud[pid] ?? 0, res.result.scores[pid], `${id}: player ${pid}'s HUD score vs results`);
    if (!res.result.coop) { const flat = res.result.order.map(g => res.result.scores[g[0]]); assert.ok(flat.every((v, i) => i === 0 || v <= flat[i - 1]) || GAMES[id].meta.scoring !== 'points', `${id}: best score first`); }
    checked.push(id);
  }
  assert.ok(checked.length >= 50, `checked ${checked.length} games`);
});

test('the cards say what their numbers count', () => {
  assert.equal(gameScoreText(5, 'blocks'), '5 blocks'); assert.equal(gameScoreText(1, 'points'), '1 point'); assert.equal(gameScoreText(undefined, 'x'), '');
  assert.equal(awardText(4, 'points'), '+4 points'); assert.equal(awardText(1, 'tickets'), '+1 ticket');
  assert.equal(finalScoreText({ ribbons: 2, tickets: 31 }, 'board'), '2 ribbons · 31 tickets');
  assert.equal(finalScoreText({ ribbons: 1, tickets: 1 }, 'board'), '1 ribbon · 1 ticket');
  assert.equal(finalScoreText({ points: 12 }, 'marathon'), '12 points');
  assert.match(finalHowText('board'), /most ribbons wins/); assert.match(finalHowText('board', 100), /first to 100 tickets/); assert.match(finalHowText('marathon'), /every minigame/);
  assert.equal(GAMES['stack-attack'].meta.unit, 'points', 'a gold block is worth 2, so Stack Attack counts points');
});
