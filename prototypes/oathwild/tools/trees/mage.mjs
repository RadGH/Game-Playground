// Mage — reference caster tree (owner 2026-11-26 rebuild). Rules: tools/trees/_dsl.mjs.
// Fire, frost and arcane as AREAS: a fireball that explodes and throws people, ice spikes bursting along a line, a
// frost nova that freezes everything round you, a blast of force in a cone. No bolts: wands are the only bullets.
import { spell, rank, prof, mastery, passive, ranked, mod, capstone, ranks } from './_dsl.mjs';

export default {
  role: 'Fire, frost and lightning',
  blurb: 'Fireballs that blow enemies off their feet, ice that bursts from the ground, lightning from the sky. Fragile, and devastating from range.',
  power: 0.7,   // balance factor on every damage number (lead pass 2026-11-26, tools/sim-fights.mjs)
  starter: ['staff', 'cloth_chest', 'cloth_legs'],
  spells: {
    fireball: {
      // THE one exception to "no plain projectiles" (owner 2026-11-26): "massive, twice the size of your head, spinning
      // with trailing embers falling and a huge explosion. Not just a dink on the enemies little toe." An aimed ball
      // that bursts on the first enemy (or at the end of its range) and hits everything in `explode.radius`.
      name: 'Fireball', cast: 0.8, shape: 'bolt', element: 'fire', mult: 2.4,   // 1.8 -> 2.4 x combat.json abilityPower 1.5 = Fireball twice as hard (owner #225 'double fireball dmg', 2026-12-01)
      range: 30, explode: { radius: 4 }, cooldown: 2.5, mp: 7,
      knock: { push: 2.5 }, statuses: [{ id: 'burn', seconds: 4 }],
      ranks: ranks({ explode: { radius: 5 } }, { knock: { push: 4, down: 1.2 } }),
    },
    ice_spikes: {
      name: 'Ice Spikes', cast: 0.6, shape: 'beam', element: 'ice', mult: 1.5, range: 15, width: 2.6, cooldown: 3, mp: 6,
      statuses: [{ id: 'chill', seconds: 3 }],
      ranks: ranks({ range: 5 }, { statuses: [{ id: 'root', seconds: 1.5 }] }),
    },
    frost_nova: {
      name: 'Frost Nova', shape: 'around', element: 'ice', mult: 1.3, radius: 7, cooldown: 11, mp: 12,
      statuses: [{ id: 'root', seconds: 2.5 }], knock: { push: 1.5 },
      ranks: ranks({ radius: 2 }, { seconds: 1.5 }),
    },
    arcane_blast: {
      name: 'Arcane Blast', shape: 'melee', element: 'arcane', mult: 1.9, reach: 9, arc: 1.4, cooldown: 7, mp: 9,
      knock: { push: 6, down: 1.2 },
      ranks: ranks({ reach: 3 }, { arc: 0.6 }),
    },
    blizzard: {
      // D3: a short wind-up, then channelled — the ice keeps falling only while you stand and channel (0.35 → 0.42 a pulse)
      name: 'Blizzard', cast: 0.5, channel: true, shape: 'ground', element: 'ice', mult: 0.42, range: 28, radius: 7, repeats: 8, repeatEvery: 0.5,
      cooldown: 16, mp: 18, statuses: [{ id: 'chill', seconds: 2 }],
      ranks: ranks({ radius: 2 }, { repeats: 4 }),
    },
    lightning_strike: {
      // report #242 (owner 2026-12-04, instead of #237): no wind-up — it goes off the moment you press and the bolt
      // strikes 0.25 s later. Losing the 1 s cast's x2 power (casting.js castPower) is half paid back: mult 2.1 -> 2.8
      name: 'Lightning Strike', shape: 'ground', element: 'lightning', mult: 2.8, range: 30, radius: 3, delay: 0.25,
      cooldown: 8, mp: 10, knock: { push: 1.5, down: 1.5 },
      ranks: ranks({ radius: 1 }, { repeats: 2, repeatEvery: 0.4 }),
    },
    teleport: {
      // gone and there in an instant (report #153: a blink, not a jump), a burst of force where you appear
      name: 'Teleport', shape: 'leap', blink: true, element: 'arcane', mult: 0.9, range: 14, radius: 4, cooldown: 10, mp: 8,
      knock: { push: 4 },
    },
    meteor: {
      name: 'Meteor', cast: 2.0, shape: 'ground', element: 'fire', mult: 4.2, range: 32, radius: 8, delay: 1.1, cooldown: 26, mp: 30,
      knock: { push: 6, down: 2.5 }, statuses: [{ id: 'burn', seconds: 6 }],
    },
    deep_freeze: {
      name: 'Deep Freeze', cast: 1.5, shape: 'around', element: 'ice', mult: 3, radius: 11, cooldown: 30, mp: 30,
      statuses: [{ id: 'root', seconds: 4 }, { id: 'chill', seconds: 8 }], knock: { push: 2 },
    },
  },
  nodes: [
    // level 1
    ranked('arcane_mind', 'Arcane Mind', 1, { spellPct: 6 }), ranked('mana_well', 'Mana Well', 1, { maxMpPct: 10 }),   // D8 ranked passives (one point a rank)
    spell('fireball', 1, { free: true }), prof('staff', 1, { free: true }),
    spell('ice_spikes', 1), prof('wand', 1), prof('dagger', 1),
    // level 2
    ranked('spell_focus', 'Spell Focus', 2, { critDamage: 12 }),   // D8
    spell('frost_nova', 2), spell('teleport', 2), prof('orb', 2), prof('tome', 2),
    // level 3
    spell('arcane_blast', 3), ranked('fire_study', 'Fire Study', 3, { firePct: 6 }), ranked('frost_study', 'Frost Study', 3, { icePct: 6 }),
    ranked('arcane_study', 'Arcane Study', 3, { arcanePct: 6 }), mastery('wand', 3), mastery('staff', 3),
    passive('walking_cast', 'Walking Cast', 3, { castMovePct: 50 }),
    // level 4
    rank('fireball', 2, 4), rank('ice_spikes', 2, 4), spell('blizzard', 4), ranked('deep_mana', 'Deep Mana', 4, { maxMpPct: 10, mpRegen: 0.5 }),
    // level 5
    spell('lightning_strike', 5), rank('frost_nova', 2, 5), ranked('lightning_study', 'Lightning Study', 5, { lightningPct: 6 }),
    mod('big_bang', 'Big Fireball', 'fireball', 5, { mult: 1.25, add: { explode: { radius: 6.5 } } }),
    // level 6
    rank('arcane_blast', 2, 6), rank('blizzard', 2, 6), ranked('spell_power', 'Spell Power', 6, { spellPct: 6 }),
    mod('frozen_ground', 'Frozen Ground', 'frost_nova', 6, { add: { place: { kind: 'zone', seconds: 6, radius: 7, every: 1, strike: { mult: 0.4 } } } }),
    passive('walking_cast_2', 'Walking Cast II', 6, { castMovePct: 20 }, { needs: ['walking_cast'] }),
    // level 7
    rank('lightning_strike', 2, 7), rank('ice_spikes', 3, 7), rank('fireball', 3, 7), ranked('sharp_mind', 'Sharp Mind', 7, { critChance: 4 }),
    // level 8
    rank('frost_nova', 3, 8), mod('forked_lightning', 'Forked Lightning', 'lightning_strike', 8, { add: { repeats: 2, repeatEvery: 0.35 } }),
    ranked('quick_casting', 'Quick Casting', 8, { cooldownPct: 6 }), passive('glass_cannon', 'Glass Cannon', 8, { spellPct: 40, maxHpPct: -20 }),
    // level 9
    rank('arcane_blast', 3, 9), rank('blizzard', 3, 9), rank('lightning_strike', 3, 9), ranked('overload', 'Overload', 9, { critDamage: 15 }),
    passive('walking_cast_3', 'Walking Cast III', 9, { castMovePct: 20 }, { needs: ['walking_cast_2'] }),
    // level 10: pick one
    capstone(spell('meteor', 10)), capstone(spell('deep_freeze', 10)),
  ],
};
