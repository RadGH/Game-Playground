// Winter Fair (Expansion 1, M6): the season row, the preview flag, winter-only content, and that the winter reskins
// change looks only (same seed + same presses = the same result as the plain game).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { makeRng } from '../js/shared/rng.js';
import { SEASONS, seasonByDate, effectiveSeason, previewFromUrl, seasonName } from '../js/shared/seasons.js';
import { GAMES, eligible } from '../js/games/index.js';
import { createProfiles } from '../js/sim/profiles.js';
import { winterWords } from '../js/client/winter-words.js';
import * as heist from '../js/games/memory-heist/sim.js';

const D = (y, m, d) => new Date(y, m - 1, d, 12);
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));

test('winter is November 1 to January 6 (across New Year); Halloween is unchanged', () => {
  assert.equal(seasonByDate(D(2026, 10, 31)), 'halloween'); assert.equal(seasonByDate(D(2026, 11, 1)), 'winter'); assert.equal(seasonByDate(D(2026, 11, 30)), 'winter');
  assert.equal(seasonByDate(D(2026, 12, 1)), 'winter'); assert.equal(seasonByDate(D(2026, 12, 25)), 'winter'); assert.equal(seasonByDate(D(2026, 12, 31)), 'winter');
  assert.equal(seasonByDate(D(2027, 1, 1)), 'winter'); assert.equal(seasonByDate(D(2027, 1, 6)), 'winter'); assert.equal(seasonByDate(D(2027, 1, 7)), null);
  assert.equal(seasonByDate(D(2026, 10, 15)), 'halloween');
  assert.equal(effectiveSeason('winter', D(2026, 6, 1)), 'winter', 'the host (or a preview) can force it any day');
  assert.equal(effectiveSeason('off', D(2026, 12, 20)), null);
  assert.equal(seasonName('winter'), 'Winter Fair');
  assert.ok(SEASONS.some(s => s.id === 'winter'));
});

test('the preview flag: ?holiday=winter / any season / off, nothing else', () => {
  assert.equal(previewFromUrl('?holiday=winter'), 'winter'); assert.equal(previewFromUrl('?code=ABCD&holiday=halloween'), 'halloween');
  assert.equal(previewFromUrl('?holiday=off'), 'off'); assert.equal(previewFromUrl('?holiday=easter'), undefined); assert.equal(previewFromUrl(''), undefined);
});

const WINTER_GAMES = ['frost-giant', 'cocoa-pour', 'sled-bash', 'sleigh-loading', 'frosty-freeze-tag', 'snowman-styling', 'present-peek', 'twinkle-tree'];
test('eight winter-only minigames, offered only in winter, tagged holiday, with a card picture', () => {
  for (const id of WINTER_GAMES) {
    const m = GAMES[id]?.meta; assert.ok(m, `${id} is registered`);
    assert.equal(m.season, 'winter', id); assert.ok(m.tags.includes('holiday'), id);
    assert.ok(!eligible(2, [], null).includes(id) && !eligible(2, [], 'halloween').includes(id), `${id} out of season`);
    assert.ok(eligible(Math.max(m.min, Math.min(2, m.max)), [], 'winter').includes(id), `${id} in season`);
    assert.ok(m.min === 1 && m.max === 4, `${id} plays 1-4`);
  }
  assert.equal(Object.values(GAMES).filter(g => g.meta.season === 'winter').length, WINTER_GAMES.length);
});

test('twelve winter costumes: date-only, a few free, wearable from November, not in October', () => {
  const cos = read('../data/cosmetics.json'), win = cos.items.filter(c => c.season === 'winter');
  assert.ok(win.length >= 12); assert.ok(win.filter(c => !c.price).length >= 3);
  let t = D(2026, 10, 20).getTime();
  const P = createProfiles({ cosmetics: cos, cleanLook: l => ({ ok: true, look: l }), randomToken: () => 'tok', now: () => t });
  const p = P.create(); const tok = p.token ?? 'tok';
  const free = win.find(c => !c.price), paid = win.find(c => c.price);
  assert.equal(P.equip(tok, free.id), false, 'October: not wearable'); assert.equal(P.buy(tok, paid.id).ok, false, 'October: not for sale');
  t = D(2026, 12, 20).getTime(); assert.equal(P.equip(tok, free.id), true, 'December: wearable');
  t = D(2027, 1, 3).getTime(); assert.equal(P.equip(tok, free.id), true, 'early January: still wearable');
});

test('the board: winter wheel results and bulletins, winter wording, a winter board picture if one is named', () => {
  const ch = read('../data/chance.json');
  assert.ok(ch.events.filter(e => e.season === 'winter').length >= 6); assert.ok(ch.bulletins.filter(e => e.season === 'winter').length >= 3);
  for (const e of [...ch.events, ...ch.bulletins].filter(e => e.season === 'winter')) assert.ok(!/ember|veil|muster|santa|christmas/i.test(JSON.stringify(e)), e.id);
  assert.equal(winterWords('Splat. Pip loses 3 tickets'), 'Whumph! Into a snowdrift: Pip loses 3 tickets');
  assert.equal(winterWords('Bumper cart! Pip zooms 3 spaces ahead.'), 'Sled ride! Pip zooms 3 spaces ahead.');
  assert.equal(winterWords('Pip: +3 tickets'), 'Pip: +3 tickets', 'numbers and other lines are untouched');
  const fair = read('../data/boards/fairground.json');
  for (const [s, pic] of Object.entries(fair.seasonBackdrops || {})) assert.ok(existsSync(new URL(`../assets/art/${pic}.webp`, import.meta.url)), `${s}: ${pic}.webp exists`);
});

test('Memory Heist in winter: the Gift Vault, twelve wintry treasures, the same game underneath', () => {
  const players = [1, 2].map((pid, i) => ({ pid, seat: i, name: 'P' + i }));
  const mk = season => heist.create({ seed: 5, rng: makeRng(5), players, difficulty: 'normal', season });
  const plain = mk(null), wn = mk('winter');
  assert.equal(wn.init().treasures, heist.TREASURES_WN); assert.equal(wn.init().theme.id, 'winter');
  assert.equal(heist.TREASURES_WN.length, heist.TREASURES.length); assert.equal(new Set(heist.TREASURES_WN.map(t => t.id)).size, heist.TREASURES_WN.length);
  // the same vault layout by slot, the same questions by kind: only the names differ
  const strip = g => JSON.stringify(g.init().vault ?? null);
  assert.equal(strip(plain), strip(wn));
  for (let i = 0; i < 400 && !plain.over; i++) { plain.step(0.05); wn.step(0.05); }
  assert.deepEqual(plain.result(), wn.result());
});
