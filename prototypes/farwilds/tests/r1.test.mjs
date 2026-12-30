// Far Wilds R1 (the reports of 2026-12-29): casting without waits (#354), Jump and Dodge apart (#360), the stable (#361),
// rising air worked out in slices (#350/#351), what the crafting window says about wearing (#357).
//   node --test prototypes/farwilds/tests/r1.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootFarWilds } from '../js/rules/boot.js';
import { castingLayer, keepsCooldown, letWalk, manaBack, castState } from '../js/rules/casting.js';
import { createUpdrafts, updraftAt, updraftScan, travelState, mountPet, stableRefusal, buyHorse } from '../js/rules/travel.js';
import { numbersOf, defaultRecipe } from '../js/rules/spellcraft.js';
import { spellRow } from '../../oathwild/js/rules/spells.js';

const { rules, D } = await bootFarWilds({ seed: 1 });
const src = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const L = D.loadouts.classes || D.loadouts;

test('#354: no class waits for its quick or big damage spell; mana and cast time hold it back', () => {
  let n = 0;
  for (const [cls, l] of Object.entries(L)) for (const k of ['tap', 'hold']) {
    if (!l?.[k]) continue;
    const raw = spellRow(rules, l[k], { rank: 1 }), row = castingLayer(D, rules, { level: 10 }, raw);
    if (!(raw.cooldown > 0)) continue;
    if (keepsCooldown(D, row)) { assert.equal(row.cooldown, raw.cooldown, `${cls} ${l[k]} keeps its wait`); continue; }
    n++;
    assert.ok(row.cooldown <= D.casting.recast, `${cls} ${l[k]} waits ${row.cooldown}`);
    assert.ok(row.mp >= (raw.mp || 0), `${cls} ${l[k]} costs no less mana`);
    assert.ok((row.cast || 0) <= Math.max(raw.cast || 0, D.casting.castMost));
  }
  assert.ok(n > 25, `${n} spells lost their wait`);
});

test('#354: a hero walks while casting; blows and kills give mana back', () => {
  const h = { id: 'hero', alive: true, mp: 10, maxMp: 100, sheet: { castMovePct: 0 } };
  letWalk(D, h); assert.equal(h.sheet.castMovePct, D.casting.walk);
  h.sheet.castMovePct = 90; letWalk(D, h); assert.equal(h.sheet.castMovePct, 90);
  manaBack(D, h, [{ t: 'hit', from: 'hero' }, { t: 'hit', from: 'hero' }]); assert.equal(h.mp, 10 + 100 * D.casting.perHit, 'one swing counts once');
  manaBack(D, h, [{ t: 'hit', from: 'hero', spell: 'fire_bolt' }]); assert.equal(h.mp, 10 + 100 * D.casting.perHit, 'a spell gives none');
  manaBack(D, h, [{ t: 'death', by: 'hero' }]); assert.ok(h.mp > 10 + 100 * D.casting.perHit);
  h.mp = 99; manaBack(D, h, [{ t: 'death', by: 'hero' }]); assert.equal(h.mp, 100);
  assert.equal(castState({}), null);
  assert.equal(castState({ casting: { spell: 'x', steps: 5, total: 20 } }).k, 0.75);
});

test('#354: a shaped spell shows the numbers it is cast with', () => {
  const N = numbersOf(rules, D, defaultRecipe(D), { level: 10 });
  assert.ok(N.cooldown <= D.casting.recast || keepsCooldown(D, N.row));
});

test('#360: Jump and Dodge are two buttons, and no key does two things', () => {
  const s = src('../js/client/controls.js');
  const rows = [...s.matchAll(/id: '(\w+)', name: [^\n]*?keys: \[([^\]]*)\], pad: \[([^\]]*)\]/g)].map(m => ({ id: m[1], keys: m[2].match(/\w+/g) || [], pad: m[3].match(/\d+/g) || [] }));
  assert.ok(rows.find(r => r.id === 'jump').keys.includes('Space')); assert.ok(!rows.find(r => r.id === 'dodge').keys.includes('Space'));
  for (const f of ['keys', 'pad']) { const seen = new Map(); for (const r of rows) for (const k of r[f]) { assert.ok(!seen.has(k), `${k} is both ${seen.get(k)} and ${r.id}`); seen.set(k, r.id); } }
  assert.match(s, /data-a="jump"/); assert.match(s, /data-a="dodge"/);
});

test('#361: the stable master sells one horse early, for gold; it comes when called', () => {
  const S = D.travel.stable, fw = {}, char = { level: 1, gold: 9999 };
  assert.ok(S.level <= 5);
  assert.match(stableRefusal(D, fw, char), /level/);
  char.level = S.level; char.gold = S.gold - 1; assert.match(stableRefusal(D, fw, char), /gold/);
  char.gold = S.gold + 5; assert.equal(mountPet(D, fw), null);
  const r = buyHorse(D, fw, char); assert.ok(r.ok); assert.equal(char.gold, 5);
  assert.equal(mountPet(D, fw).id, r.pet.id); assert.equal(buyHorse(D, fw, char).ok, false);
  // a wolf at your side: the horse still comes when called
  const t = travelState(fw); t.pets.push({ id: 'w', kind: D.travel.animals.find(a => !a.mount).id, name: 'x' }); t.active = 'w';
  assert.equal(mountPet(D, fw).id, 'pet-stable');
  assert.ok(D.towns.posts.some(p => p.kind === 'stable')); assert.ok(D.talk.roles.stable);
});

test('#350/#351: rising air is worked out in slices, and finds what one long look finds', () => {
  const ground = (x, z) => 40 + 30 * Math.sin(x / 90) * Math.cos(z / 70) + (Math.sin(x / 260) > 0.2 ? 45 : 0);
  const C = D.travel.move.updraftCell, all = []; let most = 0;
  for (let i = Math.floor(-1200 / C); i <= Math.floor(1200 / C); i++) for (let j = Math.floor(-1200 / C); j <= Math.floor(1200 / C); j++) {
    const it = updraftScan(D, 7, i, j, ground); let n = 0, s; do { s = it.next(); n++; } while (!s.done); most = Math.max(most, n);
    const u = updraftAt(D, 7, i, j, ground); if (u) all.push(u);
  }
  assert.ok(most >= 5, `${most} slices`); assert.ok(all.length > 0, 'some rising air here');
  const air = createUpdrafts(D, 7, ground); let got = [];
  for (let i = 0; i < 20000; i++) { got = air.near(0, 0, 1200); if (i > 2 && !air.pending) break; }
  const ids = l => l.map(u => u.id).sort();
  assert.deepEqual(ids(got), ids(all));
});

test('#353: the grass keeps one height round the hero', () => {
  assert.equal(D.T?.grassHeroRadius ?? 0, 0); assert.match(src('../js/client/play.js'), /setCoverHeight/);
});
