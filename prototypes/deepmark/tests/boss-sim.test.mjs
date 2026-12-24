// Deepmark round D7 — the boss balance sim's bounds (tests/boss-sim.mjs; data/bosses.json `tune`). Every act-1 dungeon
// boss against a hero of every class at the level a player meets him, in the gear a player has by then, six fights each
// (a new dungeon, hero and gear per fight; the same seeds every run, so the numbers repeat):
//   * every class CAN win: at least 2 of 6 against every boss (the act boss is the hardest; a fragile class loses some);
//   * it is not trivial: most fights cost health (wins leave on average at most 85 %), somebody dies to every boss, and a
//     boss takes 25 s to 2.5 minutes to bring down on average;
//   * the act boss (Lord Hadric) is the hardest of them: the fewest wins of the four.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBossSim, BOSSES, BOSSES_ACT2 } from './boss-sim.mjs';

test('boss balance: every class can beat every act-1 dungeon boss at the expected level and gear, and none is a walkover', async () => {
  const r = await runBossSim({ fights: 6 });
  const share = {};
  for (const b of BOSSES) {
    const rows = r.filter(v => v.dungeon === b.id);
    assert.equal(rows.length, 8, `${b.id}: every class fought`);
    for (const v of rows) assert.ok(v.won >= 2, `${v.boss}: a ${v.cls} at level ${v.hero} won only ${v.won} of ${v.of}`);
    const won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    share[b.id] = won / of;
    assert.ok(share[b.id] >= 0.6, `${rows[0].boss}: only ${won} of ${of} fights won`);
    const ttk = rows.filter(v => v.ttk != null).map(v => v.ttk), mean = ttk.reduce((s, v) => s + v, 0) / ttk.length;
    assert.ok(mean >= 25 && mean <= 150, `${rows[0].boss}: ${Math.round(mean)} s to bring down on average`);
    const left = rows.filter(v => v.hpLeft != null).map(v => v.hpLeft);
    assert.ok(left.reduce((s, v) => s + v, 0) / left.length <= 85, `${rows[0].boss}: the winners keep almost all their health`);
    assert.ok(rows.some(v => v.deaths > 0), `${rows[0].boss}: nobody ever falls to him`);
  }
  const hardest = Object.entries(share).sort((a, b) => a[1] - b[1])[0][0];
  assert.equal(hardest, 'brokenkeep', `the act boss should be the hardest (${JSON.stringify(share)})`);
});

test('round D9: act 2\'s first half — every class can beat the Duskwater\'s three bosses at the expected level and gear, none is a walkover, the Drowned Abbot the hardest', async () => {
  const r = await runBossSim({ fights: 6, act: 2 });
  const share = {};
  for (const b of BOSSES_ACT2) {
    const rows = r.filter(v => v.dungeon === b.id);
    assert.equal(rows.length, 8, `${b.id}: every class fought`);
    for (const v of rows) assert.ok(v.won >= 2, `${v.boss}: a ${v.cls} at level ${v.hero} won only ${v.won} of ${v.of}`);
    const won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    share[b.id] = won / of;
    assert.ok(share[b.id] >= 0.6, `${rows[0].boss}: only ${won} of ${of} fights won`);
    const ttk = rows.filter(v => v.ttk != null).map(v => v.ttk), mean = ttk.reduce((s, v) => s + v, 0) / ttk.length;
    assert.ok(mean >= 25 && mean <= 150, `${rows[0].boss}: ${Math.round(mean)} s to bring down on average`);
    const left = rows.filter(v => v.hpLeft != null).map(v => v.hpLeft);
    assert.ok(left.reduce((s, v) => s + v, 0) / left.length <= 85, `${rows[0].boss}: the winners keep almost all their health`);
    assert.ok(rows.some(v => v.deaths > 0), `${rows[0].boss}: nobody ever falls to him`);
  }
  const hardest = Object.entries(share).sort((a, b) => a[1] - b[1])[0][0];
  assert.equal(hardest, 'drownedabbey', `the middle boss should be the hardest (${JSON.stringify(share)})`);
});

test('round D10: act 2\'s second half — every class can beat Captain Vell and Morrowmaw at the expected level and gear, none is a walkover, the act boss the harder', async () => {
  const { BOSSES_ACT2B } = await import('./boss-sim.mjs');
  const r = await runBossSim({ fights: 6, act: '2b' });
  const share = {};
  for (const b of BOSSES_ACT2B) {
    const rows = r.filter(v => v.dungeon === b.id);
    assert.equal(rows.length, 8, `${b.id}: every class fought`);
    for (const v of rows) assert.ok(v.won >= 2, `${v.boss}: a ${v.cls} at level ${v.hero} won only ${v.won} of ${v.of}`);
    const won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    share[b.id] = won / of;
    assert.ok(share[b.id] >= 0.6, `${rows[0].boss}: only ${won} of ${of} fights won`);
    const ttk = rows.filter(v => v.ttk != null).map(v => v.ttk), mean = ttk.reduce((s, v) => s + v, 0) / ttk.length;
    assert.ok(mean >= 25 && mean <= 150, `${rows[0].boss}: ${Math.round(mean)} s to bring down on average`);
    const left = rows.filter(v => v.hpLeft != null).map(v => v.hpLeft);
    assert.ok(left.reduce((s, v) => s + v, 0) / left.length <= 85, `${rows[0].boss}: the winners keep almost all their health`);
    assert.ok(rows.some(v => v.deaths > 0), `${rows[0].boss}: nobody ever falls to him`);
  }
  assert.ok(share.wyrmdeep < share.saltcaves, `the act boss should be the harder (${JSON.stringify(share)})`);
});

test('round D11: act 3\'s first half — every class can beat the High Barrens\' three bosses at the expected level and gear, none is a walkover, the Shardbound Colossus the hardest', async () => {
  const { BOSSES_ACT3 } = await import('./boss-sim.mjs');
  const r = await runBossSim({ fights: 6, act: '3' });
  const share = {};
  for (const b of BOSSES_ACT3) {
    const rows = r.filter(v => v.dungeon === b.id);
    assert.equal(rows.length, 8, `${b.id}: every class fought`);
    for (const v of rows) assert.ok(v.won >= 2, `${v.boss}: a ${v.cls} at level ${v.hero} won only ${v.won} of ${v.of}`);
    const won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    share[b.id] = won / of;
    assert.ok(share[b.id] >= 0.6, `${rows[0].boss}: only ${won} of ${of} fights won`);
    const ttk = rows.filter(v => v.ttk != null).map(v => v.ttk), mean = ttk.reduce((s, v) => s + v, 0) / ttk.length;
    assert.ok(mean >= 25 && mean <= 150, `${rows[0].boss}: ${Math.round(mean)} s to bring down on average`);
    const left = rows.filter(v => v.hpLeft != null).map(v => v.hpLeft);
    assert.ok(left.reduce((s, v) => s + v, 0) / left.length <= 85, `${rows[0].boss}: the winners keep almost all their health`);
    assert.ok(rows.some(v => v.deaths > 0), `${rows[0].boss}: nobody ever falls to him`);
  }
  const hardest = Object.entries(share).sort((a, b) => a[1] - b[1])[0][0];
  assert.equal(hardest, 'glassvault', `the middle boss should be the hardest (${JSON.stringify(share)})`);
});

test('round D12: act 3\'s second half — every class can beat Gorvash Cinderhand and the act boss Ordrun the Star-Called at the expected level and gear, neither a walkover, Ordrun the harder and the hardest of the whole act', async () => {
  const { BOSSES_ACT3B } = await import('./boss-sim.mjs');
  const r = await runBossSim({ fights: 6, act: '3b' });
  const share = {};
  for (const b of BOSSES_ACT3B) {
    const rows = r.filter(v => v.dungeon === b.id);
    assert.equal(rows.length, 8, `${b.id}: every class fought`);
    for (const v of rows) assert.ok(v.won >= 2, `${v.boss}: a ${v.cls} at level ${v.hero} won only ${v.won} of ${v.of}`);
    const won = rows.reduce((s, v) => s + v.won, 0), of = rows.reduce((s, v) => s + v.of, 0);
    share[b.id] = won / of;
    assert.ok(share[b.id] >= 0.6, `${rows[0].boss}: only ${won} of ${of} fights won`);
    const ttk = rows.filter(v => v.ttk != null).map(v => v.ttk), mean = ttk.reduce((s, v) => s + v, 0) / ttk.length;
    assert.ok(mean >= 25 && mean <= 150, `${rows[0].boss}: ${Math.round(mean)} s to bring down on average`);
    const left = rows.filter(v => v.hpLeft != null).map(v => v.hpLeft);
    assert.ok(left.reduce((s, v) => s + v, 0) / left.length <= 90, `${rows[0].boss}: the winners keep almost all their health`);
    assert.ok(rows.some(v => v.deaths > 0), `${rows[0].boss}: nobody ever falls to him`);
  }
  assert.ok(share.crownfire < share.stoneroot, `the act boss should be the harder (${JSON.stringify(share)})`);
  assert.ok(share.crownfire <= 41 / 48, `and harder than the middle boss, the colossus (42 of 48): ${JSON.stringify(share)}`);
});
