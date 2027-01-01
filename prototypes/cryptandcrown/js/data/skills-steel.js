// Skills of the heroes who fight close up. Same shape as in skills.js, which takes them in.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods) => ({ id, name, max, what, mods });
export const STEEL = {
  // ---------------------------------------------------------------- Barbarian. blast = how far a blow reaches, arc = how wide (6.3 = all round)
  hack: { cls: 'barbarian', name: 'Hack', pic: 'hack', lvl: 1, kind: 'melee', tags: ['physical', 'melee', 'basic'], dmg: 'physical', cost: 0, gain: 5, cast: .4, mult: 1.15, per: .25, blast: 2.3, arc: 2.1, what: 'One axe, then the other, through everybody in front of you. Every enemy hit gives mana back.', ups: [
    up('both', 'Both Axes', 1, () => 'The other axe follows at once, for 40% of the damage', () => [{ f: 'second', v: .4 }]),
    up('sip', 'Warm Up', 3, r => `${r * 2} more mana from every enemy hit`, r => [{ s: 'gain', op: 'add', v: r * 2 }]),
    up('wide', 'Long Arms', 2, r => `${P(r * .15)} further and wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }, { s: 'arc', op: 'inc', v: r * .2 }]),
    up('gash', 'Gash', 3, r => `${P(r * .2)} chance to make enemies bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .2 }])] },
  whirl: { cls: 'barbarian', name: 'Whirlwind', pic: 'whirl', lvl: 1, kind: 'spin', tags: ['physical', 'melee', 'area'], dmg: 'physical', cost: 7, cast: .4, mult: .95, per: .25, blast: 2.5, what: 'Hold it and spin. You walk at full speed and cut everybody round you.', ups: [
    up('wide', 'Wider Circle', 3, r => `${P(r * .15)} wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }]),
    up('pull', 'Undertow', 2, r => `Draws enemies in, ${r > 1 ? 'strongly' : 'slowly'}`, r => [{ f: 'pullIn', v: r * .35 }]),
    up('axe', 'Loose Grip', 2, r => `Every ${r > 1 ? 'second' : 'third'} turn throws an axe at the nearest enemy`, r => [{ f: 'spinAxe', v: 4 - r }]),
    up('breath', 'Second Breath', 2, r => `Every enemy hit gives ${r} mana back, 5 enemies at most`, r => [{ f: 'spinMana', v: r }])] },
  slam: { cls: 'barbarian', name: 'Ground Slam', pic: 'slam', lvl: 2, kind: 'slam', tags: ['physical', 'melee', 'area'], dmg: 'physical', cost: 14, cast: .6, mult: 1.9, per: .28, blast: 6.5, arc: 1.1, stun: .8, what: 'The ground breaks open ahead of you. Who stands there is stunned for 0.8 s.', ups: [
    up('far', 'Long Crack', 2, r => `Reaches ${P(r * .25)} further`, r => [{ s: 'area', op: 'inc', v: r * .25 }]),
    up('daze', 'Ringing Ears', 3, r => `Stuns ${(r * .3).toFixed(1)} s longer`, r => [{ s: 'stun', op: 'add', v: r * .3 }]),
    up('after', 'Aftershock', 2, r => `Breaks open again after 1 s: ${P(r * .45)} of the damage`, r => [{ f: 'after', v: r * .45 }]),
    up('round', 'All Around', 1, () => 'Goes out in every direction, half as far', () => [{ f: 'round', v: 1 }])] },
  leap: { cls: 'barbarian', name: 'Leap', pic: 'leap', lvl: 3, kind: 'leap', tags: ['physical', 'melee', 'area', 'move'], dmg: 'physical', cost: 18, cast: .16, mult: 1.9, per: .28, range: 10, blast: 3, knock: 1, what: 'Jump up to 10 m, over anything, and land on somebody. Nothing hits you in the air.', ups: [
    up('far', 'Strong Legs', 2, r => `${r * 3} m further`, r => [{ s: 'range', op: 'add', v: r * 3 }]),
    up('wide', 'Heavy Landing', 2, r => `${P(r * .25)} wider`, r => [{ s: 'area', op: 'inc', v: r * .25 }]),
    up('hide', 'Good Footing', 3, r => `A barrier worth ${P(r * .05)} of your life for every enemy you land on, 4 at most`, r => [{ f: 'landWard', v: r * .05 }]),
    up('again', 'Once More', 1, () => 'Costs nothing when you land on four or more', () => [{ f: 'landFree', v: 4 }])] },
  roar: { cls: 'barbarian', name: 'War Roar', pic: 'roar', lvl: 4, kind: 'shout', tags: ['shout', 'area'], cost: 20, cast: .45, mult: 0, per: .2, blast: 8, dur: 10, boon: .25, what: 'You and everyone near you deal 25% more damage for 10 s. Enemies who hear it are slowed for 3 s.', perWhat: 'Stronger', ups: [
    up('long', 'Big Lungs', 2, r => `${r * 4} s longer`, r => [{ s: 'dur', op: 'add', v: r * 4 }]),
    up('guard', 'Stand With Me', 3, r => `Everyone gets a barrier worth ${P(r * .08)} of their life`, r => [{ f: 'roarWard', v: r * .08 }]),
    up('mana', 'It Feels Good', 2, r => `${r * 3} mana for every enemy who hears it, 8 at most`, r => [{ f: 'roarMana', v: r * 3 }]),
    up('fast', 'Blood Up', 2, r => `Everyone also strikes and walks ${P(r * .1)} faster`, r => [{ f: 'roarFast', v: r * .1 }])] },
  axe: { cls: 'barbarian', name: 'Thrown Axe', pic: 'axe', lvl: 5, kind: 'bolt', tags: ['physical', 'bolt'], dmg: 'physical', cost: 11, cast: .42, mult: 1.6, per: .26, speed: 19, range: 13, r: .55, pierce: 2, what: 'A spinning axe through up to 3 enemies. You have more.', ups: [
    up('back', 'Comes Back', 1, () => 'It flies back to you and cuts everybody again', () => [{ f: 'back', v: 1 }]),
    up('two', 'One for Each', 2, r => `${r} more ${r > 1 ? 'axes' : 'axe'}, each 20% weaker`, r => [{ s: 'proj', op: 'add', v: r }, { s: 'dmg', op: 'more', v: -.2 }]),
    up('deep', 'Deep Cut', 2, r => `${P(r * .3)} chance to make it bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .3 }]),
    up('ramp', 'Gathering Speed', 2, r => `${P(r * .15)} more damage for every enemy it went through`, r => [{ f: 'ramp', v: r * .15 }])] },
  temper: { cls: 'barbarian', name: 'Hot Blood', pic: 'temper', lvl: 6, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, aura: r => [{ f: 'rage', v: .5 * r }], what: 'Aura: the less life you have left, the harder you hit.', auraWhat: r => `Up to ${P(.5 * r)} more damage with almost no life left`, ups: [
    up('thick', 'Too Angry to Die', 3, r => `The same way, you take up to ${P(r * .1)} less damage`, r => [{ f: 'rageCut', v: r * .1 }]),
    up('quick', 'Red Mist', 2, r => `The same way, you strike up to ${P(r * .15)} faster`, r => [{ f: 'rageCast', v: r * .15 }]),
    up('light', 'Quiet Temper', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }]),
    up('last', 'Not Today', 1, () => 'Once a minute a deadly blow leaves you with a fifth of your life instead', () => [{ f: 'lastStand', v: 60 }])] },
  hew: { cls: 'barbarian', name: 'Hew', pic: 'hew', lvl: 7, kind: 'melee', tags: ['physical', 'melee'], dmg: 'physical', cost: 16, cast: .62, mult: 3.6, per: .3, blast: 2.6, arc: .9, flags: { execute: .5 }, what: 'Both axes at once, straight down. Enemies with less than a third of their life take 50% more.', ups: [
    up('end', 'Finish It', 3, r => `${P(r * .25)} more on top against those with less than a third of their life`, r => [{ f: 'finish', v: r * .25 }]),
    up('free', 'Next!', 1, () => 'Costs nothing if it kills', () => [{ f: 'refund', v: 1 }]),
    up('keen', 'Right Between', 2, r => `${P(r * .12)} more critical chance`, r => [{ s: 'crit', op: 'add', v: r * .12 }]),
    up('split', 'Split Logs', 2, r => `The enemies round the one you hit take ${P(r * .25)} of it`, r => [{ f: 'splash', v: r * .25 }])] },
  grit: { cls: 'barbarian', name: 'Stubborn', pic: 'grit', lvl: 8, kind: 'grit', tags: ['physical'], cost: 24, cast: .2, mult: 0, per: .1, dur: 5, cut: .4, what: 'For 5 s you take 40% less damage.', perWhat: 'Holds back more', ups: [
    up('mend', 'It Itches', 3, r => `${P(r * .1)} of the damage you take comes back as life over the next seconds`, r => [{ f: 'gritHeal', v: r * .1 }]),
    up('spite', 'Spite', 2, r => `Who strikes you takes ${P(r * .8)} weapon power`, r => [{ f: 'gritBack', v: r * .8 }]),
    up('long', 'Mule', 2, r => `${r * 1.5} s longer`, r => [{ s: 'dur', op: 'add', v: r * 1.5 }]),
    up('free', 'Out of My Way', 1, () => 'Nothing slows, stuns or freezes you meanwhile', () => [{ f: 'gritFree', v: 1 }])] },
  giant: { cls: 'barbarian', name: 'Giant', pic: 'giant', lvl: 10, kind: 'giant', ult: true, tags: ['physical', 'shout'], cost: 0, wait: 55, cast: .8, mult: 0, per: .3, dur: 12, boon: .4, what: 'For 12 s you are half as big again: 40% more damage, your blows reach 30% further, and nothing slows or stuns you.', perWhat: 'Stronger', ups: [
    up('long', 'Takes Its Time', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('quake', 'Heavy Steps', 3, r => `The ground shakes under you: ${P(r * .4)} weapon power to everyone within 4 m, every second`, r => [{ f: 'quake', v: r * .4 }]),
    up('thick', 'Thick Hide', 2, r => `A barrier worth ${P(r * .25)} of your life`, r => [{ f: 'giantWard', v: r * .25 }]),
    up('soon', 'Short Nap', 3, r => `Ready ${r * 6} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 6 }])] },
};
