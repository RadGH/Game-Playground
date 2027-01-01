// Skills of the heroes who fight close up. Same shape as in skills.js, which takes them in.
// gift: what an upgrade of an aura gives to whoever has the aura
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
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
  // ---------------------------------------------------------------- Paladin. heal = share of life; share: an aura friends have too
  mace: { cls: 'paladin', name: 'Mace Blow', pic: 'mace', lvl: 1, kind: 'melee', tags: ['physical', 'melee', 'basic'], dmg: 'physical', cost: 0, gain: 5, cast: .44, mult: 1.25, per: .25, blast: 2.3, arc: 1.8, what: 'A heavy swing at everybody in front of you. Every enemy hit gives mana back.', ups: [
    up('light', 'Bright Iron', 3, r => `Deals ${P(r * .15)} more as holy damage`, r => [{ f: 'also', v: ['holy', r * .15] }]),
    up('daze', 'Bell Ringer', 3, r => `${P(r * .1)} chance to stun for 0.8 s`, r => [{ f: 'daze', v: r * .1 }]),
    up('mend', 'Good Work', 2, r => `Every enemy hit heals you for ${P(r * .005, 1)} of your life`, r => [{ f: 'hackHeal', v: r * .005 }]),
    up('wide', 'Full Turn', 2, r => `${P(r * .15)} further and wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }, { s: 'arc', op: 'inc', v: r * .2 }])] },
  shield: { cls: 'paladin', name: 'Shield Throw', pic: 'shieldthrow', lvl: 1, kind: 'chain', tags: ['holy', 'leap'], dmg: 'holy', cost: 10, cast: .46, mult: 1.35, per: .25, range: 12, hop: 6.5, chains: 3, fade: .1, what: 'Your shield flies from enemy to enemy, 4 in all, and comes back to your arm.', ups: [
    up('more', 'Well Thrown', 3, r => `${r} more ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'chains', op: 'add', v: r }]),
    up('daze', 'Flat Side', 2, r => `${P(r * .25)} chance to stun for 0.8 s`, r => [{ f: 'daze', v: r * .25 }]),
    up('guard', 'Catch', 2, r => `A barrier worth ${P(r * .02)} of your life for every enemy hit`, r => [{ f: 'chainWard', v: r * .02 }]),
    up('gather', 'Gathers Speed', 2, r => `${P(r * .1)} stronger with every leap`, r => [{ f: 'gather', v: .1 + r * .1 }])] },
  hallow: { cls: 'paladin', name: 'Holy Ground', pic: 'hallow', lvl: 2, kind: 'hallow', tags: ['holy', 'area', 'heal'], dmg: 'holy', cost: 18, cast: .5, mult: .42, per: .25, blast: 3.6, dur: 6, every: .5, heal: .008, what: 'The ground round you lights up for 6 s. It burns enemies and heals friends who stand in it.', ups: [
    up('wide', 'Wide Circle', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('long', 'Long Light', 2, r => `${r * 2} s longer`, r => [{ s: 'dur', op: 'add', v: r * 2 }]),
    up('safe', 'Safe Here', 2, r => `Friends inside take ${P(r * .1)} less damage`, r => [{ f: 'safeGround', v: r * .1 }]),
    up('walk', 'Walks With You', 1, () => 'It moves along with you', () => [{ f: 'follow', v: 1 }])] },
  mend: { cls: 'paladin', name: 'Healing Light', pic: 'mend', lvl: 3, kind: 'heal', tags: ['holy', 'area', 'heal'], cost: 26, cast: .5, mult: 0, per: .2, blast: 9, heal: .16, what: 'Heals you and every friend within 9 m, minions and hired help too.', ups: [
    up('after', 'Afterglow', 3, r => `${P(r * .04)} more over the next 4 s`, r => [{ f: 'healOver', v: r * .04 }]),
    up('burn', 'Too Bright', 2, r => `Enemies in the light take ${P(r * .7)} weapon power as holy damage`, r => [{ f: 'healBurn', v: r * .7 }]),
    up('over', 'Brimming', 2, r => `${P(r * .4)} of the healing that is too much becomes a barrier`, r => [{ f: 'healWard', v: r * .4 }]),
    up('lift', 'On Your Feet', 1, () => 'Fallen friends in the light get up at once', () => [{ f: 'lift', v: 1 }])] },
  charge: { cls: 'paladin', name: 'Shield Charge', pic: 'charge', lvl: 4, kind: 'charge', tags: ['physical', 'melee', 'area', 'move'], dmg: 'physical', cost: 16, cast: .14, mult: 1.7, per: .27, range: 9, blast: 2.4, stun: .7, knock: .8, what: 'Run up to 9 m behind your shield, through everybody, and stun them where you stop.', ups: [
    up('far', 'Long Run', 2, r => `${r * 2.5} m further`, r => [{ s: 'range', op: 'add', v: r * 2.5 }]),
    up('hard', 'Full Weight', 2, r => `${P(r * .25)} more damage`, r => [{ s: 'dmg', op: 'more', v: r * .25 }]),
    up('daze', 'Seeing Stars', 2, r => `Stuns ${(r * .4).toFixed(1)} s longer`, r => [{ s: 'stun', op: 'add', v: r * .4 }]),
    up('guard', 'Head Down', 2, r => `A barrier worth ${P(r * .05)} of your life for every enemy at the end, 4 at most`, r => [{ f: 'landWard', v: r * .05 }])] },
  hammer: { cls: 'paladin', name: 'Falling Hammer', pic: 'hammer', lvl: 5, kind: 'hammer', tags: ['holy', 'area'], dmg: 'holy', cost: 20, cast: .55, mult: 2.5, per: .28, range: 13, blast: 2.6, knock: .4, what: 'A hammer of light as big as a door comes down on a place.', ups: [
    up('more', 'Again', 2, r => `${r} more ${r > 1 ? 'hammers' : 'hammer'} right after, at ${r > 1 ? '60%' : '60%'} of the damage`, r => [{ f: 'moreHammers', v: r }]),
    up('wide', 'Big as a Barn', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('daze', 'Flattened', 2, r => `${P(r * .3)} chance to stun for 0.8 s`, r => [{ f: 'daze', v: r * .3 }]),
    up('ground', 'Leaves a Light', 2, r => `Leaves Holy Ground for 3 s, ${P(r * .5)} as strong`, r => [{ f: 'hammerGround', v: r * .5 }])] },
  valor: { cls: 'paladin', name: 'Brave Hearts', pic: 'valor', lvl: 6, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, share: true, aura: r => [{ s: 'dmg', op: 'inc', v: .2 * r }], what: 'Aura: you and all your friends deal more damage.', auraWhat: r => `${P(.2 * r)} more damage for the whole party`, ups: [
    up('quick', 'Drumbeat', 2, r => `${P(r * .06)} faster skills too`, none, r => [{ s: 'cast', op: 'inc', v: r * .06 }]),
    up('sharp', 'Clear Eyes', 3, r => `${P(r * .03)} more critical chance too`, none, r => [{ s: 'crit', op: 'add', v: r * .03 }]),
    up('feet', 'Forward', 2, r => `${P(r * .05)} faster walking too`, none, r => [{ s: 'move', op: 'inc', v: r * .05 }]),
    up('light', 'Light Burden', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  steady: { cls: 'paladin', name: 'Steady Hearts', pic: 'steady', lvl: 7, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .2, share: true, aura: r => [{ s: 'take', op: 'more', v: -.1 * r }, { s: 'res.all', op: 'add', v: .08 * r }], what: 'Aura: you and all your friends are harder to hurt.', auraWhat: r => `${P(.1 * r)} less damage taken and ${P(.08 * r)} to all resistances for the whole party`, ups: [
    up('mend', 'Warm Hands', 3, r => `${(r * .4).toFixed(1)}% of life back every second too`, none, r => [{ f: 'auraMend', v: r * .004 }]),
    up('block', 'Side by Side', 2, r => `${P(r * .04)} more chance to block too`, none, r => [{ s: 'block', op: 'add', v: r * .04 }]),
    up('spite', 'Do Not Touch', 2, r => `Who strikes one of you takes ${P(r * .4)} weapon power as holy damage`, none, r => [{ f: 'holyThorns', v: r * .4 }]),
    up('light', 'Light Burden', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  bulwark: { cls: 'paladin', name: 'Shield Wall', pic: 'bulwark', lvl: 8, kind: 'grit', tags: ['holy'], cost: 24, cast: .2, mult: 0, per: .08, dur: 4, cut: .5, flags: { cover: .25 }, what: 'For 4 s you take half the damage, and friends within 6 m a quarter less.', perWhat: 'Holds back more', ups: [
    up('back', 'Give It Back', 3, r => `Who strikes you takes ${P(r * .7)} weapon power`, r => [{ f: 'gritBack', v: r * .7 }]),
    up('mend', 'Worth It', 2, r => `${P(r * .15)} of the damage you take comes back as life`, r => [{ f: 'gritHeal', v: r * .15 }]),
    up('cover', 'Behind Me', 2, r => `Friends near you take ${P(r * .1)} less on top`, r => [{ f: 'coverMore', v: r * .1 }]),
    up('long', 'Hold the Line', 2, r => `${r} s longer`, r => [{ s: 'dur', op: 'add', v: r }])] },
  dawn: { cls: 'paladin', name: 'Dawn', pic: 'dawn', lvl: 10, kind: 'dawn', ult: true, tags: ['holy', 'area', 'heal'], dmg: 'holy', cost: 0, wait: 55, cast: .8, mult: 1.3, per: .28, blast: 9, dur: 9, every: .45, strikes: 4, heal: .02, what: 'For 9 s the morning follows you: light comes down on 4 enemies at a time, and every friend near you heals.', ups: [
    up('more', 'Bright Day', 2, r => `${r} more ${r > 1 ? 'enemies' : 'enemy'} at a time`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('long', 'Long Day', 2, r => `${r * 2} s longer`, r => [{ s: 'dur', op: 'add', v: r * 2 }]),
    up('none', 'Nobody Falls', 1, () => 'While it lasts, nobody near you can fall', () => [{ f: 'nobodyFalls', v: 1 }]),
    up('soon', 'Early Riser', 3, r => `Ready ${r * 6} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 6 }])] },
};
