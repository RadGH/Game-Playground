// The Rogue: knives, poison, steps through enemies. Same shape as in skills.js, which takes them in.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const SHADE = {
  // strikes = enemies a dance goes through. mult of a dance counts for every one of them
  cuts: { cls: 'rogue', name: 'Quick Cuts', pic: 'cuts', lvl: 1, kind: 'melee', tags: ['physical', 'melee', 'basic'], dmg: 'physical', cost: 0, gain: 4, cast: .3, mult: .95, per: .25, blast: 2.2, arc: 1.7, what: 'One dagger, then the other, faster than anybody. Every enemy hit gives mana back.', ups: [
    up('both', 'Both Hands', 2, r => `The other dagger follows at once, for ${P(r * .25)} of the damage`, r => [{ f: 'second', v: r * .25 }]),
    up('venom', 'Wet Blades', 3, r => `${P(r * .2)} chance to poison`, r => [{ s: 'ail.poison', op: 'add', v: r * .2 }]),
    up('sip', 'Light Touch', 2, r => `${r * 2} more mana from every enemy hit`, r => [{ s: 'gain', op: 'add', v: r * 2 }]),
    up('keen', 'Soft Spots', 2, r => `${P(r * .1)} more critical chance`, r => [{ s: 'crit', op: 'add', v: r * .1 }])] },
  knives: { cls: 'rogue', name: 'Knife Fan', pic: 'knives', lvl: 1, kind: 'bolt', tags: ['physical', 'bolt', 'knife'], dmg: 'physical', cost: 11, cast: .4, mult: .85, per: .25, proj: 6, speed: 23, range: 9, r: .32, pierce: 1, what: 'Six knives at once. Each passes through one enemy.', ups: [
    up('more', 'Deep Pockets', 3, r => `${r * 2} more knives`, r => [{ s: 'proj', op: 'add', v: r * 2 }]),
    up('round', 'All Round', 1, () => 'Half as many again, thrown in every direction', () => [{ f: 'ringShot', v: 1 }, { s: 'proj', op: 'inc', v: .5 }]),
    up('venom', 'Dipped', 3, r => `${P(r * .2)} chance to poison`, r => [{ s: 'ail.poison', op: 'add', v: r * .2 }]),
    up('far', 'Long Throw', 2, r => `Fly ${P(r * .2)} further and pass through ${r} more`, r => [{ s: 'range', op: 'inc', v: r * .2 }, { s: 'pierce', op: 'add', v: r }])] },
  step: { cls: 'rogue', name: 'Shadow Step', pic: 'step', lvl: 2, kind: 'dance', tags: ['physical', 'melee', 'move'], dmg: 'physical', cost: 13, cast: .12, mult: 2.4, per: .28, crit: .25, strikes: 1, hop: 7, range: 11, what: 'You are behind them before they know. The stab has 25% more critical chance. With nobody there, you step to the place.', ups: [
    up('more', 'And You', 2, r => `Goes on to ${r} more ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('free', 'Clean Work', 1, () => 'Costs nothing if it kills', () => [{ f: 'refund', v: 1 }]),
    up('fast', 'Already Gone', 2, r => `${P(r * .2)} faster for 3 s after it`, r => [{ f: 'hopHaste', v: r * .2 }]),
    up('far', 'Long Shadow', 2, r => `${r * 2} m further`, r => [{ s: 'range', op: 'add', v: r * 2 }])] },
  vial: { cls: 'rogue', name: 'Poison Flask', pic: 'vial', lvl: 3, kind: 'vial', tags: ['poison', 'area', 'lasting'], dmg: 'poison', cost: 17, cast: .35, mult: .42, per: .26, range: 12, blast: 2.9, dur: 5, every: .5, ail: { poison: .6 }, what: 'Breaks where it lands. The cloud poisons everybody inside it for 5 s.', ups: [
    up('wide', 'Big Bottle', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('long', 'Heavy Air', 2, r => `${r * 2} s longer`, r => [{ s: 'dur', op: 'add', v: r * 2 }]),
    up('spread', 'Catching', 3, r => `Whoever it kills leaves a small cloud: ${P(r * .25)} chance`, r => [{ f: 'spread', v: r * .25 }]),
    up('slow', 'Bad Knees', 1, () => 'Slows everybody inside', () => [{ f: 'slowGround', v: 1 }])] },
  vanish: { cls: 'rogue', name: 'Vanish', pic: 'vanish', lvl: 4, kind: 'vanish', tags: ['physical'], cost: 18, cast: .15, mult: 0, per: .12, dur: 3, boon: 1, flags: { hideFast: .3 }, what: 'For 3 s nobody sees you and you walk 30% faster. Your next strike ends it and deals 100% more damage. Bosses are not fooled.', perWhat: 'Stronger strike', ups: [
    up('long', 'Longer Night', 2, r => `${r} s longer`, r => [{ s: 'dur', op: 'add', v: r }]),
    up('heal', 'Breathe', 3, r => `Heals ${P(r * .06)} of your life at once`, r => [{ f: 'hideHeal', v: r * .06 }]),
    up('smoke', 'Smoke', 2, r => `Enemies within 4 m are slowed for ${r * 2} s`, r => [{ f: 'hopMud', v: r * 2 }]),
    up('sure', 'Never Saw It', 1, () => 'The strike that ends it is always critical', () => [{ f: 'hideCrit', v: 1 }])] },
  dance: { cls: 'rogue', name: 'Blade Dance', pic: 'dance', lvl: 5, kind: 'dance', tags: ['physical', 'melee', 'move'], dmg: 'physical', cost: 26, cast: .2, mult: 1.45, per: .28, strikes: 7, hop: 6.5, range: 10, what: 'From one enemy to the next, seven strikes. Nothing hits you meanwhile.', ups: [
    up('more', 'Round the Room', 3, r => `${r * 2} more strikes`, r => [{ s: 'strikes', op: 'add', v: r * 2 }]),
    up('gash', 'Long Cuts', 2, r => `${P(r * .3)} chance to make enemies bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .3 }]),
    up('sip', 'Enjoying It', 2, r => `Every strike heals you for ${P(r * .01)} of your life`, r => [{ f: 'danceHeal', v: r * .01 }]),
    up('ramp', 'Faster, Faster', 2, r => `Every strike is ${P(r * .06)} stronger than the last`, r => [{ f: 'ramp', v: r * .06 }])] },
  coat: { cls: 'rogue', name: 'Nightshade Coat', pic: 'coat', lvl: 6, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, aura: r => [{ s: 'ail.poison', op: 'add', v: .2 * r }, { s: 'aildmg', op: 'inc', v: .25 * r }], what: 'Aura: everything you do can poison, and your poison is stronger.', auraWhat: r => `${P(.2 * r)} chance to poison with everything, ${P(.25 * r)} more damage from poison, fire and bleeding`, ups: [
    up('long', 'Patience', 2, r => `They last ${P(r * .2)} longer`, none, r => [{ s: 'ailtime', op: 'inc', v: r * .2 }]),
    up('weak', 'Shaking Hands', 3, r => `Poisoned enemies deal ${P(r * .06)} less damage to you`, none, r => [{ f: 'poisonWeak', v: r * .06 }]),
    up('feast', 'Nothing Wasted', 2, r => `Every kill heals you for ${P(r * .01)} of your life`, none, r => [{ s: 'killHeal', op: 'add', v: r * .01 }]),
    up('light', 'Habit', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  pop: { cls: 'rogue', name: 'Bad Blood', pic: 'pop', lvl: 7, kind: 'pop', tags: ['poison', 'area'], dmg: 'poison', cost: 20, cast: .4, mult: 1.1, per: .22, range: 13, blast: 4, flags: { popShare: 1 }, what: 'All the poison, fire and bleeding still to come happens now, to everybody there at once.', ups: [
    up('wide', 'Everybody Here', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('more', 'With Interest', 3, r => `${P(r * .2)} more than what was still to come`, r => [{ f: 'popShare', v: 1 + r * .2 }]),
    up('keep', 'Not All of It', 2, r => `${P(r * .25)} of it stays in them as well`, r => [{ f: 'popKeep', v: r * .25 }]),
    up('spread', 'Splashes', 1, () => 'Everybody within 3 m of a poisoned enemy is poisoned too', () => [{ f: 'popSpread', v: 1 }])] },
  twin: { cls: 'rogue', name: 'Shadow Twin', pic: 'twin', lvl: 8, kind: 'twin', tags: ['minion'], minion: 'twin', max: 1, cost: 28, cast: .45, mult: .8, per: .28, range: 8, dur: 14, what: 'Your shadow gets up and fights beside you for 14 s, with your daggers. Nothing can hurt it.', ups: [
    up('long', 'Evening Light', 2, r => `${r * 4} s longer`, r => [{ s: 'dur', op: 'add', v: r * 4 }]),
    up('sharp', 'Sharp Shadow', 3, r => `${P(r * .25)} more damage`, r => [{ s: 'minion.dmg', op: 'inc', v: r * .25 }]),
    up('venom', 'Same Habits', 2, r => `${P(r * .4)} chance to poison`, r => [{ f: 'twinPoison', v: r * .4 }]),
    up('two', 'Two Lamps', 1, () => 'Two shadows', () => [{ s: 'minion.max', op: 'add', v: 1 }])] },
  night: { cls: 'rogue', name: 'Long Night', pic: 'night', lvl: 10, kind: 'storm', ult: true, tags: ['physical', 'area', 'melee'], dmg: 'physical', cost: 0, wait: 45, cast: .6, mult: 1.2, per: .3, blast: 8, strikes: 4, dur: 5, every: .2, what: 'For 5 s nobody sees you, and everybody within 8 m is cut from the dark, five times a second, four at a time.', ups: [
    up('more', 'More Hands', 3, r => `${r} more enemies cut at once`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('long', 'No Morning', 2, r => `${r * 1.5} s longer`, r => [{ s: 'dur', op: 'add', v: r * 1.5 }]),
    up('venom', 'Every Blade', 1, () => '30% chance to poison with every cut', () => [{ s: 'ail.poison', op: 'add', v: .3 }]),
    up('soon', 'Dusk Comes Early', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
