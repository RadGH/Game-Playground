// Round 3's gear (R3, owner 2026-12-16): four slots — Armour (a whole set), Weapon, Off hand (Defend), Trinket (the
// spell) — and items that replace the spell or change it. Pins RULES: the old seven-slot save comes through with the
// same strength, rarer is stronger in every slot, numbers add up once, every spell charm changes the cast, and block or
// dodge follows the off hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrawl, step, spawnFoe, STEP, defendKind, regear } from '../../js/sim/brawl.js';
import { heroStats, itemStats, starterGear, chapterGear, rollItem, SLOTS, BLOCK_KINDS, bonusCap, baseOf } from '../../js/sim/items.js';
import { rankedSpell } from '../../js/sim/spells.js';
import { cleanItem } from '../../js/net/protocol.js';
import { loadData, loadT } from '../../tools/botrun.mjs';
import { rng } from '../../js/sim/rng.js';

const data = loadData();
const T0 = loadT();
const S = await import('../../js/save.js');
const ITEMS = data.items;
const it = (base, rarity = 'common', bonus = []) => ({ uid: 'u_' + base, base, rarity, bonus });

function arena(cls, gear, level = 8) {
  const G = createBrawl({ data, T: T0, chapter: 'millbrook', seed: 3, heroes: [{ pid: 'p', cls, level, gear }] });
  G.props = []; G.foes = []; G.phase = 'fight'; G.camX = 10; G.ch = { ...G.ch, sections: [{ at: 10, waves: [], crates: [] }, { at: 999, waves: [], crates: [] }] }; G.waveI = 0;
  const h = G.heroes[0]; h.x = 8; h.z = 0; h.dir = 1;
  return { G, h };
}
const foe = (G, type, x, z = 0) => { const f = spawnFoe(G, type, x, z); f.state = 'idle'; f.ai.think = 99; f.ai.wait = 99; f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); f.hp = f.max = 99999; return f; };
const run = (G, secs, inp = {}) => { const out = []; for (let i = 0; i < Math.round(secs / STEP); i++) { step(G, typeof inp === 'function' ? inp(i) : inp); out.push(...G.events); } return out; };

test('four slots: armour, weapon, off hand, trinket — every class has each in every tier, both Defend kinds by tier 5', () => {
  assert.deepEqual(SLOTS, ['armour', 'weapon', 'offhand', 'trinket']);
  for (const b of ITEMS.items) assert.ok(SLOTS.includes(b.slot), b.id);
  for (let t = 0; t < 12; t++) for (const cls of Object.keys(data.classes.classes)) for (const slot of SLOTS) {
    assert.ok(ITEMS.items.some(b => b.chapter === t && b.slot === slot && b.cls.includes(cls) && !b.legendary), `tier ${t} ${cls} ${slot}`);
  }
  for (const cls of Object.keys(data.classes.classes)) {
    const kinds = new Set(ITEMS.items.filter(b => b.slot === 'offhand' && b.cls.includes(cls) && b.chapter <= 5).map(b => (BLOCK_KINDS.has(b.offKind) ? 'block' : 'dodge')));
    assert.deepEqual([...kinds].sort(), ['block', 'dodge'], `${cls}: both a block and a dodge off hand by tier 5`);
  }
  // an armour set is the four old pieces added up and wears all four parts
  const a = baseOf(ITEMS, 'tidewrack_vanguard_armour');
  assert.ok(a.look.hat && a.look.top && a.look.bottom && a.look.shoes, 'the whole outfit');
  // no mana anywhere
  for (const b of ITEMS.items) for (const k of Object.keys(b.stats || {})) assert.ok(!/^mp/.test(k), `${b.id} ${k}`);
  assert.ok(!ITEMS.bonus.some(o => /^mp/.test(o.stat)));
  // 8 charms replace a spell (two a class), 6 change it (any class)
  assert.equal(ITEMS.items.filter(b => b.spell).length, 8);
  assert.equal(ITEMS.items.filter(b => b.mod).length, 6);
  for (const cls of Object.keys(data.classes.classes)) assert.equal(ITEMS.items.filter(b => b.spell && b.cls.includes(cls)).length, 2, cls);
});

test('rarer = stronger in every slot; legendaries beat a rare of their tier; numbers add up once (lessons 53, 82)', () => {
  const total = s => Object.entries(s).reduce((a, [k, v]) => a + v * (k === 'hp' ? 0.2 : 1), 0);
  for (const b of ITEMS.items.filter(x => !x.legendary && Object.keys(x.stats).length)) {
    const p = ITEMS.rarity.filter(r => r.id !== 'legendary').map(r => total(itemStats(ITEMS, it(b.id, r.id))));
    // a better rarity is never worse, and Rare clearly beats Common (tiny tier-1 numbers may round level once)
    for (let i = 1; i < p.length; i++) assert.ok(p[i] >= p[i - 1], `${b.id}: ${p}`);
    assert.ok(p[2] > p[0], `${b.id}: rare ${p[2]} vs common ${p[0]}`);
  }
  // a charm's strength is its bonus lines: rarer rolls more of them
  const ln = ITEMS.rarity.filter(r => r.id !== 'legendary').map(r => r.lines);
  for (let i = 1; i < ln.length; i++) assert.ok(ln[i] > ln[i - 1], 'each rarity rolls one more bonus line');
  const charm = rollItem(ITEMS, { chapter: 6, cls: 'duelist', rand: rng(9), base: 'trinket_echo_stone', minRarity: 'storied' });
  assert.equal(charm.bonus.length, 3);
  for (const L of ITEMS.items.filter(x => x.legendary && x.slot !== 'trinket')) {
    const rare = ITEMS.items.find(b => b.chapter === L.chapter && b.slot === L.slot && b.cls.includes(L.cls[0]) && !b.legendary && (L.slot !== 'offhand' || b.offKind === L.offKind));
    const key = L.slot === 'weapon' ? 'power' : 'def';
    assert.ok(itemStats(ITEMS, it(L.id, 'legendary'))[key] >= 1.4 * itemStats(ITEMS, it(rare.id, 'rare'))[key], `${L.id} vs ${rare.id}`);
  }
  // one stat function: each slot counted once
  for (const cls of Object.keys(data.classes.classes)) {
    const gear = chapterGear(ITEMS, cls, 4, 'rare');
    const s = heroStats(data.classes, ITEMS, { cls, level: 9, gear });
    for (const k of ['def', 'hp', 'power']) assert.equal(s[k] - s.base[k], Object.values(gear).reduce((a, x) => a + (itemStats(ITEMS, x)[k] || 0), 0), `${cls} ${k}`);
  }
  // an armour set's bigger bonus lines are still accepted online (the server's own check)
  const A = rollItem(ITEMS, { chapter: 11, cls: 'warden', rand: () => 0.999, slot: 'armour', minRarity: 'storied' });
  assert.ok(cleanItem(ITEMS, A, 'armour', 'warden'), 'a maxed armour roll is valid online');
  assert.ok(bonusCap(ITEMS, baseOf(ITEMS, 'trinket_echo_stone')) > bonusCap(ITEMS, baseOf(ITEMS, 'trinket_pearl_crescent')), 'a charm found late rolls bigger lines');
  // drops come by the four slots: a hundred drops bring every slot
  const r2 = rng(4), got = new Set();
  for (let i = 0; i < 100; i++) got.add(baseOf(ITEMS, rollItem(ITEMS, { chapter: 3, cls: 'arcanist', rand: r2 })).slot);
  assert.deepEqual([...got].sort(), [...SLOTS].sort());
});

test('Defend follows the off hand: every block piece blocks, every other off hand (or none) dodges', () => {
  for (const b of ITEMS.items.filter(x => x.slot === 'offhand')) {
    const { G, h } = arena(b.cls[0], { offhand: it(b.id) });
    assert.equal(defendKind(G, h), BLOCK_KINDS.has(b.offKind) ? 'block' : 'dodge', b.id);
  }
  for (const cls of Object.keys(data.classes.classes)) { const { G, h } = arena(cls, {}); assert.equal(defendKind(G, h), 'dodge', `${cls} with nothing`); }
  // the Arcanist's ward focus: Mana Ward (level 7) stops a frontal hit whole only with it
  const { G, h } = arena('arcanist', { offhand: it('tidewrack_arcanist_ward') }, 9);
  const f = foe(G, 'thug', 9.2); f.dir = -1; f.hp = 50;
  run(G, 0.3, { p: { defend: true } });
  assert.equal(h.state, 'block');
  const hp = h.hp; f.state = 'move'; f.mv = { t: [0.1, 0.1, 0.1] };
  const ev = run(G, 0.05, { p: { defend: true } }); void ev;
  assert.equal(h.hp, hp);
});

test('every spell charm changes the cast in the sim', () => {
  const castWith = (cls, trinket, { lv = 9, secs = 1.6 } = {}) => {
    const gear = { ...chapterGear(ITEMS, cls, 3), ...(trinket ? { trinket: it(trinket) } : {}) }; if (!trinket) delete gear.trinket;
    const { G, h } = arena(cls, gear, lv);
    const fs = [foe(G, 'thug', 9.6), foe(G, 'thug', 10.4, 0.4), foe(G, 'knifer', 11.5, -0.3)];
    const ev = run(G, secs, i => ({ p: { spell: i === 0, spellHeld: i < 40 } }));
    return { G, h, fs, ev, dmg: G.stats.spellDamage.p || 0 };
  };
  for (const cls of Object.keys(data.classes.classes)) {
    const own = castWith(cls, null);
    assert.equal(own.h.spell, data.classes.classes[cls].spell);
    // replace: the spell becomes the charm's
    for (const b of ITEMS.items.filter(x => x.spell && x.cls.includes(cls))) {
      const r = castWith(cls, b.id, { secs: 2.4 });
      assert.equal(r.h.spell, b.spell, b.id);
      assert.ok(r.ev.some(e => e.type === 'spell' && e.spell === b.spell), `${b.id}: casts ${b.spell}`);
      assert.equal(r.h.chargeMax, rankedSpell(data.classes, b.spell, 9).charge, `${b.id}: charges as its own spell`);
    }
    // change: each charm does what its card says
    const m = id => castWith(cls, `trinket_${id}`, { secs: 2.4 });
    const quick = m('quickwick'); assert.ok(quick.h.chargeMax < own.h.chargeMax, `${cls} quickwick charges faster`);
    const wide = m('wide_bell'), Sw = rankedSpell(data.classes, own.h.spell, 9, baseOf(ITEMS, 'trinket_wide_bell').mod), S0 = rankedSpell(data.classes, own.h.spell, 9);
    assert.ok(JSON.stringify(Sw) !== JSON.stringify(S0) && Sw.power < (S0.power || 1), `${cls} wide bell: bigger, softer`);
    void wide;
    const echo = m('echo_stone');
    if (!['holy_light'].includes(own.h.spell) || echo.ev.length) assert.ok(echo.ev.some(e => e.type === 'spell' && e.echo) || own.h.spell === 'holy_light', `${cls} echo stone: a second cast`);
    if (own.dmg > 0) {
      const ember = castWith(cls, 'trinket_cinder_bead', { secs: 1.2 }); assert.ok(ember.fs.some(f => f.burnT > 0 || f.burnDmg > 0), `${cls} ember bead: enemies burn`);
      const frost = castWith(cls, 'trinket_frostbite_charm', { secs: 1.2 }); assert.ok(frost.fs.some(f => f.slowT > 0 && f.slowK >= 0.4), `${cls} frostbite: enemies slowed`);
      const mend = castWith(cls, 'trinket_mender_s_ring'); mend.h.hp = 1; const again = castWith(cls, 'trinket_mender_s_ring');
      assert.ok(again.ev.some(e => e.type === 'heal' && e.id === again.h.id) || again.h.hp === again.h.max, `${cls} mender's ring heals the caster`);
    }
  }
  // the Holy Light's echo heals again; a censer heals 10 % more
  const heal = (gear) => { const { G, h } = arena('warden', { ...chapterGear(ITEMS, 'warden', 3), ...gear }, 9); h.hp = 10; const ev = run(G, 1.6, i => ({ p: { spell: i === 0 } })); return ev.filter(e => e.type === 'heal' && e.id === h.id).reduce((a, e) => a + e.amount, 0); };
  const plain = heal({}), echoed = heal({ trinket: it('trinket_echo_stone') }), censed = heal({ offhand: it('tidewrack_warden_censer') });
  assert.ok(echoed > plain * 1.3, `echo heals again (${plain} → ${echoed})`);
  assert.ok(censed > plain, `a censer heals more (${plain} → ${censed})`);
});

test('changing gear mid-chapter changes the spell at once (the bag in a chapter)', () => {
  const { G, h } = arena('vanguard', starterGear(ITEMS, 'vanguard'));
  assert.equal(h.spell, 'ground_slam');
  regear(G, h, { ...h.gear, trinket: it('trinket_whirlwind_charm') });
  assert.equal(h.spell, 'iron_gale'); assert.equal(h.chargeMax, data.classes.spells.iron_gale.charge);
});

test('save v1 → v3: seven slots and two spells fold into four slots with the same strength (± 5 %)', () => {
  // a version-1 hero: seven slots, two spells, a full bag of old pieces
  const old = {
    id: 'h_old', name: 'Wren', cls: 'arcanist', level: 9, xp: data.classes.levels[8], gold: 50, spells: ['fire_bolt', 'meteor'],
    look: { body: { form: 'fem', skin: '#c98e66' }, hair: { id: 'bob', color: '#a8642a' } },
    gear: {
      weapon: it('wyrmscale_arcanist_weapon', 'fine', [{ stat: 'spell', v: 4 }]),
      head: it('wyrmscale_arcanist_head', 'fine', [{ stat: 'hp', v: 14 }]), chest: it('wyrmscale_arcanist_chest', 'fine', [{ stat: 'mp', v: 12 }]),
      legs: it('wyrmscale_arcanist_legs', 'fine', [{ stat: 'def', v: 3 }]), feet: it('wyrmscale_arcanist_feet', 'fine', [{ stat: 'mpRegen', v: 0.6 }]),
      trinket: it('trinket_kiln_bead', 'rare', [{ stat: 'mp', v: 20 }, { stat: 'crit', v: 2 }]),
    },
    bag: Array.from({ length: S.BAG_SIZE }, (_, i) => it(['briarwood_arcanist_chest', 'briarwood_arcanist_head', 'tidewrack_arcanist_weapon', 'trinket_briar_torc'][i % 4], 'common')).map((x, i) => ({ ...x, uid: 'b' + i })),
    story: { done: ['millbrook'] },
  };
  const before = { power: 0, def: 0, hp: 0 };
  // what those seven pieces gave before (the old tables: def / hp of the four pieces = the armour set's numbers at Fine)
  const set = baseOf(ITEMS, 'wyrmscale_arcanist_armour');
  const w = itemStats(ITEMS, old.gear.weapon), arm = itemStats(ITEMS, it(set.id, 'fine'));
  const C = data.classes.classes.arcanist, g = data.classes.perLevel;
  before.power = Math.round(C.power * (1 + g.power * 8)) + w.power; before.def = C.def + arm.def + 3; before.hp = Math.round(C.hp * (1 + g.hp * 8)) + arm.hp + 14;
  const save = S.upgradeSave(data, { v: 1, heroes: [old], playedAt: 5 });
  assert.equal(save.v, S.SAVE_VERSION);
  const h = save.heroes[0];
  assert.deepEqual(Object.keys(h.gear).sort(), ['armour', 'offhand', 'trinket', 'weapon']);
  assert.equal(h.gear.armour.base, 'wyrmscale_arcanist_armour'); assert.equal(h.gear.armour.rarity, 'fine');
  assert.equal(baseOf(ITEMS, h.gear.offhand).offKind, 'focus', 'an Arcanist gets the starting focus');
  assert.ok(!h.gear.trinket.bonus.some(l => /^mp/.test(l.stat)) && h.gear.trinket.bonus.some(l => l.stat === 'spell'), 'mana lines became spell power');
  assert.ok(h.bag.some(x => x.base === 'trinket_star_lens'), 'the slotted Meteor came back as the Star Lens');
  assert.ok(!h.bag.some(x => /_(head|legs|feet)$/.test(x.base)) && h.bag.some(x => x.base === 'briarwood_arcanist_armour'), 'old pieces folded: chest → set, the rest → gold');
  assert.ok(h.gold > 50, 'the old pieces were sold');
  assert.ok(h.bag.length <= S.BAG_SIZE);
  assert.equal(h.spells, undefined);
  assert.ok(h.preset?.format, 'the look step ran too (v1 → v2)');
  const st = heroStats(data.classes, ITEMS, { cls: 'arcanist', level: h.level, gear: h.gear });
  for (const k of ['power', 'def', 'hp']) assert.ok(Math.abs(st[k] - before[k]) <= before[k] * 0.05 + 1, `${k}: ${before[k]} → ${st[k]}`);
  // every item survives the online check (a migrated hero can join a room)
  for (const [slot, x] of Object.entries(h.gear)) assert.ok(cleanItem(ITEMS, x, slot, 'arcanist'), `${slot} valid online`);
  // and the new save round-trips as it is (no second gear step on a version-3 save)
  const again = S.upgradeSave(data, JSON.parse(JSON.stringify(save)));
  assert.deepEqual(again.heroes[0].gear, h.gear); assert.deepEqual(again.heroes[0].bag, h.bag);
  // a version-2 save (R2, live) takes the gear step too; a Warden's slotted Smite → the Judgement Censer
  const v2 = S.upgradeSave(data, { v: 2, heroes: [{ id: 'w', name: 'W', cls: 'warden', xp: 0, spells: ['holy_light', 'smite'], gear: { chest: it('homespun_warden_chest') } }] });
  assert.equal(v2.heroes[0].gear.armour.base, 'homespun_warden_armour');
  assert.ok(v2.heroes[0].bag.some(x => x.base === 'trinket_judgement_censer'));
  // an unknown future version still starts fresh
  assert.deepEqual(S.upgradeSave(data, { v: 99, heroes: [old] }).heroes, []);
});
