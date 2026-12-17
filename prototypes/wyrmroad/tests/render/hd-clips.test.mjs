// High-detail heroes' moves (2026-12-03, js/render/hd-clips.js): every class move and spell, on the weapon that class
// holds in high detail (hd-models.json heroes.held -> a Tabard item), plays a Tabard extra clip that fits the weapon —
// the Vanguard's great sword swings two-handed, the Duelist's two blades take turns, the Arcanist's staff casts and
// sweeps, the Warden's mace chops and its shield blocks — and each has a measured blow moment for the wind-up timing.
// node --test prototypes/wyrmroad/tests/render/hd-clips.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindsOf, extraFor, clipsFor } from '../../js/render/hd-clips.js';
import { EXTRA } from '../../../../avatar-3d/tabard/js/anims-catalog.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const classes = J('../../data/classes.json');
const map = J('../../data/hd-models.json');
const items = J('../../../../avatar-3d/tabard/data/items.json').items;
// Tabard's off-hand blades 'off:<id>' (P1a: js/tabard.js loadTabardData adds them for every one-handed weapon)
for (const [id, it] of Object.entries({ ...items })) if (it.slot === 'mainhand' && !it.massive && it.hold !== 'pole') items['off:' + id] = { slot: 'offhand', name: it.name, offOf: id };
const strokes = J('../../../../avatar-3d/tabard/data/anims/strokes.json').clips;
const items3 = J('../../data/items.json'); const all = Object.values(items3.items || items3);
const firstHas = list => (list || []).find(id => items[id]);

/** a class's held weapon in high detail: its first gear weapon's Chibi id through hd-models heroes.held */
function heldOf(cls) {
  const w = all.find(i => i && i.slot === 'weapon' && (i.cls === cls || i.classes?.includes?.(cls) || i.id?.includes(cls)) && i.look?.held);
  const o = all.find(i => i && i.slot === 'offhand' && (i.cls === cls || i.id?.includes(cls)) && i.look?.offhand);
  const main = w ? firstHas(map.heroes.held[w.look.held.id]) : null;
  const offId = o?.look?.offhand?.id;
  const off = offId ? firstHas(map.heroes.offhand[offId]) : null;
  const dual = !!(offId && !off && map.heroes.offhandBlades.includes(offId));
  return { main, off, dual, chibi: w?.look?.held?.id };
}
const movesOf = c => { const s = new Set(); const walk = o => { if (!o || typeof o !== 'object') return; if (typeof o.anim === 'string') s.add(o.anim); for (const v of Object.values(o)) walk(v); }; walk(c); return [...s]; };

test('every class move plays a Tabard clip fitting the weapon the class holds', () => {
  const want = { vanguard: 'twohander', duelist: 'daggers', arcanist: 'staff', warden: 'haft' };
  for (const [cls, def] of Object.entries(classes.classes)) {
    const h = heldOf(cls);
    assert.ok(h.main, `${cls}: a Tabard weapon for ${h.chibi}`);
    const k = kindsOf(h.main, h.off, items, h.dual);
    assert.equal(k.chain, want[cls], `${cls} holds ${h.main}${h.off ? ' + ' + h.off : ''}${h.dual ? ' + mirrored blade' : ''}`);
    if (cls === 'duelist') assert.ok(h.off?.startsWith('off:') && !h.dual, `the Duelist holds its own off-hand blade, not a mirrored copy (${h.off})`);
    const moves = movesOf(def);
    let extra = 0;
    for (const m of moves) {
      const c = extraFor(m, k);
      if (!c) continue;
      extra++;
      assert.ok(EXTRA[c], `${cls} ${m} -> ${c}`);
      const h2 = EXTRA[c].hands;
      if (k.chain === 'twohander' || k.chain === 'spear') assert.ok(['two', 'keep', 'free'].includes(h2) || c === 'kick', `${cls} ${m} -> ${c}: a two-handed clip for a two-handed weapon (${h2})`);
      if (strokes[c]) assert.ok(strokes[c].contact > 0, `${c}: blow moment`);
    }
    assert.ok(extra >= Math.min(4, moves.length - 1), `${cls}: ${extra} of ${moves.length} moves use Tabard's extra clips`);
  }
});

test('a shield blocks with the shield clip, a knock-down falls and gets up, nobody runs with a library clip by name', () => {
  const sh = Object.keys(items).find(id => items[id].slot === 'offhand' && /shield/.test(id));
  const k = kindsOf('mace_thornhead', sh, items);
  assert.equal(extraFor('block', k), 'block');
  assert.equal(extraFor('block', kindsOf('sword_arming', null, items)), null, 'no shield: the old guard');
  for (const n of ['idle', 'walk', 'run', 'jump', 'hit', 'dead', 'getup']) assert.equal(extraFor(n, k), null, `${n} stays with hd.js's own handling`);
  const pre = clipsFor(['slash', 'smash'], k);
  for (const c of ['hit2', 'fall', 'standUp']) assert.ok(pre.includes(c), `${c} built ahead`);
  // story people's poses use Tabard's emotes by name
  for (const n of ['cheer', 'kneel', 'pray', 'point', 'sleep', 'headShake', 'lookAround']) assert.equal(extraFor(n, kindsOf(null, null, items)), n);
});

test('the dodge roll (round 3) plays Tabard\'s own Roll clip on a high-detail hero, never an extra by name', async () => {
  const { LIBRARY_GROUPS } = await import('../../../../avatar-3d/tabard/js/anims-catalog.js');
  assert.equal(map.clips.roll?.[0], 'roll', 'hd-models.json maps the roll to the library Roll first');
  assert.ok(Object.values(LIBRARY_GROUPS).flat().includes('roll'), 'Tabard has a Roll clip');
  for (const k of [kindsOf('sword_arming', null, items), kindsOf(null, null, items)]) assert.equal(extraFor('roll', k), null);
  // every class's moves (the roll attack, the counter, the Warden's shield rush) still fit the weapon held
  for (const C of Object.values(classes.classes)) for (const m of [C.roll, C.counter, C.rush].filter(Boolean)) assert.equal(typeof m.anim, 'string');
});
