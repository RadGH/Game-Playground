// R9.10 the insights log (game-standards §5): the room server's tally (server/admin.js createTally) and the device's
// own history (js/ui/insights.js), read back by tools/insights-report.mjs and the My games page.
// node --test prototypes/wyrmroad/tests/net/insights.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTally } from '../../server/admin.js';
import { logEvent, history, cleanProps, myStats, tallyUrl } from '../../js/ui/insights.js';
import { parseLines, summarize } from '../../tools/insights-report.mjs';
import { loadData } from '../../tools/botrun.mjs';

test('the tally counts per day, keeps only plain short values, logs one line per event and never stores the address', () => {
  const lines = [];
  const T = createTally({ log: (what, d) => lines.push(`2026-12-17T10:00:00.000Z ${what} ${JSON.stringify(d)}`), now: () => Date.parse('2026-12-17T10:00:00Z'), salt: 's' });
  assert.equal(T.take([{ e: 'start', p: { chapter: 'millbrook', cls: 'warden', name: { evil: 1 } } }, { e: 'clear', p: { chapter: 'millbrook', time: 180 } }, { e: 'BAD NAME' }, null], '1.2.3.4'), 2);
  assert.equal(T.take('not a list', '1.2.3.4'), 0);
  T.take([{ e: 'screen', p: { name: 'map' } }], '5.6.7.8');
  const c = T.counts();
  assert.equal(c.days.length, 1);
  assert.equal(c.days[0].visitors, 2);
  assert.deepEqual(c.totals.events, { start: 1, clear: 1, screen: 1 });
  assert.deepEqual(c.days[0].chapters.millbrook, { start: 1, clear: 1, lost: 0, leave: 0, secs: 180 });
  assert.ok(!JSON.stringify(c).includes('1.2.3.4') && !lines.join().includes('1.2.3.4'));
  assert.ok(!lines.join().includes('evil'), 'an object value is dropped');
  const S = summarize(parseLines(lines.join('\n')));
  assert.equal(S.chapters[0].id, 'millbrook'); assert.equal(S.chapters[0].median, 180);
});

test('the device history: kept (last 400), read back, and the My games numbers come from it and the save', () => {
  const m = new Map(), store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  for (let i = 0; i < 405; i++) logEvent('screen', { name: 'map' }, { store, now: i });
  logEvent('clear', { chapter: 'millbrook', time: 171, kos: 60 }, { store, now: 999 });
  logEvent('choice', { choice: 'grell_fate', pick: 'spare' }, { store, now: 1000 });
  const h = history(store);
  assert.equal(h.length, 400);
  assert.equal(h.at(-1).e, 'choice');
  assert.deepEqual(cleanProps({ a: 1.23456, b: 'x'.repeat(40), c: { no: 1 }, 'Bad key': 1 }), { a: 1.23, b: 'x'.repeat(32) });
  const data = loadData();
  const S = myStats(data, { heroes: [{ name: 'A', level: 4, playTime: 600, best: { millbrook: 171, nowhere: 5 }, story: { done: ['millbrook', 'tidecaves'], endings: [] } }] }, h);
  assert.equal(S.clears, 1); assert.equal(S.kos, 60); assert.equal(S.chaptersDone, 1); assert.equal(S.sidesDone, 1);
  assert.deepEqual(S.best.map(b => b.id), ['millbrook'], 'only real chapters are listed');
  assert.equal(S.picks['grell_fate|spare'], 1);
});

test('the tally goes to the room server beside its WebSocket', () => {
  assert.equal(tallyUrl({ hostname: 'games.radgh.com', host: 'games.radgh.com', protocol: 'https:', port: '', search: '' }), 'https://games.radgh.com/ws/wyrmroad/tally');
  assert.equal(tallyUrl({ hostname: '192.168.1.5', host: '192.168.1.5:8401', protocol: 'http:', port: '8401', search: '' }), 'http://192.168.1.5:8641/tally');
});
