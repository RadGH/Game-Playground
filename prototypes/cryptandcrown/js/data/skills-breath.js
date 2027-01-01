// The Monk: a staff, a kick, and breath. Strikes fill the breath (S.breath, 7), two skills spend it. Same shape as in skills.js, which takes them in.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const BREATH = {
  fists: { cls: 'monk', name: 'Seven Strikes', pic: 'fists', lvl: 1, kind: 'melee', tags: ['physical', 'melee', 'basic'], dmg: 'physical', cost: 0, gain: 4, cast: .3, mult: .98, per: .25, blast: 2.5, arc: 1.9, what: 'Quick strikes with both ends of the staff. Every strike that hits gives a breath, seven at most, and mana back.', ups: [
    up('deep', 'Deep Breath', 2, r => `${P(r * .3)} chance for a second breath`, r => [{ f: 'breathMore', v: r * .3 }]),
    up('both', 'Other End', 2, r => `The other end of the staff follows at once, for ${P(r * .2)} of the damage`, r => [{ f: 'second', v: r * .2 }]),
    up('sip', 'Steady Hands', 2, r => `${r * 2} more mana from every enemy hit`, r => [{ s: 'gain', op: 'add', v: r * 2 }]),
    up('wide', 'Long Staff', 2, r => `${P(r * .15)} further and wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }, { s: 'arc', op: 'inc', v: r * .2 }])] },
  palm: { cls: 'monk', name: 'Air Palm', pic: 'palm', lvl: 1, kind: 'bolt', tags: ['physical', 'wave'], dmg: 'physical', cost: 11, cast: .42, mult: 1.6, per: .25, speed: 17, range: 10, r: 1, pierce: 99, knock: .7, what: 'A wave of air goes through everybody in its way and pushes them back.', ups: [
    up('more', 'Two Palms', 2, r => `${r} more ${r > 1 ? 'waves' : 'wave'}, side by side`, r => [{ s: 'proj', op: 'add', v: r }]),
    up('far', 'Down the Valley', 2, r => `Goes ${P(r * .25)} further`, r => [{ s: 'range', op: 'inc', v: r * .25 }]),
    up('wide', 'Open Gate', 2, r => `${P(r * .2)} wider`, r => [{ s: 'width', op: 'inc', v: r * .2 }]),
    up('cold', 'Mountain Air', 2, r => `${P(r * .35)} chance to chill`, r => [{ s: 'ail.chill', op: 'add', v: r * .35 }])] },
  kick: { cls: 'monk', name: 'Flying Kick', pic: 'kick', lvl: 2, kind: 'charge', tags: ['physical', 'melee', 'move'], dmg: 'physical', cost: 13, cast: .14, mult: 2.1, per: .28, range: 9, blast: 2.3, what: 'Through the air, foot first, into the middle of them. Nothing hits you on the way.', ups: [
    up('breath', 'Landing Light', 2, r => `${r + 1} breaths if it hits anybody`, r => [{ f: 'kickBreath', v: r + 1 }]),
    up('stun', 'Between the Eyes', 2, r => `Stuns for ${(r * .5).toFixed(1)} s`, r => [{ f: 'kickStun', v: r * .5 }]),
    up('wide', 'Big Landing', 2, r => `Lands ${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('far', 'Long Jump', 2, r => `${r * 1.5} m further`, r => [{ s: 'range', op: 'add', v: r * 1.5 }])] },
  sweep: { cls: 'monk', name: 'Staff Sweep', pic: 'sweep', lvl: 3, kind: 'spin', tags: ['physical', 'melee', 'area'], dmg: 'physical', cost: 14, cast: .42, mult: 1.7, per: .26, blast: 3.2, knock: .6, what: 'Once round with the whole staff. Everybody near you is hit and goes back a step.', ups: [
    up('breath', 'Full Circle', 1, () => 'A breath for every 2 enemies hit', () => [{ f: 'sweepBreath', v: 2 }]),
    up('again', 'And Back', 2, r => `Turns a second time, for ${P(r * .3)} of the damage`, r => [{ f: 'sweepAgain', v: r * .3 }]),
    up('wide', 'Wide Hem', 2, r => `${P(r * .15)} wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }]),
    up('daze', 'Off Their Feet', 3, r => `${P(r * .15)} chance to stun`, r => [{ f: 'daze', v: r * .15 }])] },
  seven: { cls: 'monk', name: 'Seven Palms', pic: 'seven', lvl: 4, kind: 'seven', tags: ['physical', 'melee'], dmg: 'physical', cost: 16, cast: .24, mult: 1.15, per: .27, blast: 3.2, arc: 1.9, what: 'Spends all your breath: one blow, and one more for every breath, on everybody in front of you. The last one stuns for 1 s.', ups: [
    up('more', 'Eight, Then', 2, r => `${r} more ${r > 1 ? 'blows' : 'blow'}`, r => [{ f: 'sevenMore', v: r }]),
    up('keep', 'Slow Breath', 2, r => `Keeps ${r} ${r > 1 ? 'breaths' : 'breath'}`, r => [{ f: 'keepBreath', v: r }]),
    up('rise', 'Every One Harder', 2, r => `Every blow is ${P(r * .06)} stronger than the last`, r => [{ f: 'ramp', v: r * .06 }]),
    up('sure', 'The Last Word', 1, () => 'The last blow is always critical', () => [{ f: 'lastCrit', v: 1 }])] },
  calm: { cls: 'monk', name: 'Calm', pic: 'calm', lvl: 5, kind: 'calm', tags: ['holy'], cost: 20, cast: .5, mult: 0, per: .12, heal: .1, blast: 8, what: 'Spends all your breath to heal you and your friends within 8 m. Every breath makes it half as strong again.', perWhat: 'Stronger healing', ups: [
    up('after', 'Stay a While', 2, r => `Heals ${P(r * .06)} of life more over 4 s`, r => [{ f: 'healOver', v: r * .06 }]),
    up('skin', 'More Than Enough', 2, r => `${P(r * .5)} of what is too much becomes a barrier`, r => [{ f: 'healWard', v: r * .5 }]),
    up('keep', 'Slowly Out', 2, r => `Keeps ${r} ${r > 1 ? 'breaths' : 'breath'}`, r => [{ f: 'keepBreath', v: r }]),
    up('clean', 'Let It Go', 1, () => 'Ends slowness, cold and everything that holds you', () => [{ f: 'calmClean', v: 1 }])] },
  open: { cls: 'monk', name: 'Open Hand', pic: 'open', lvl: 6, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, aura: r => [{ s: 'cast', op: 'inc', v: .1 * r }, { s: 'block', op: 'add', v: .1 * r }], what: 'Aura: you strike faster and turn blows aside.', auraWhat: r => `${P(.1 * r)} faster strikes and skills, ${P(.1 * r)} chance to turn a blow aside and take 60% less`, ups: [
    up('feet', 'Light Sandals', 3, r => `${P(r * .05)} faster on your feet`, none, r => [{ s: 'move', op: 'inc', v: r * .05 }]),
    up('back', 'Return to Sender', 2, r => `A blow turned aside goes back as a wave of air, for ${P(r * .6)} weapon damage`, none, r => [{ f: 'blockPalm', v: r * .6 }]),
    up('flow', 'Still Mind', 2, r => `${P(r * .2)} faster mana recovery`, none, r => [{ s: 'manaRegen', op: 'inc', v: r * .2 }]),
    up('light', 'Second Nature', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  bell: { cls: 'monk', name: 'Bronze Bell', pic: 'bell', lvl: 7, kind: 'bell', tags: ['holy', 'area', 'lasting'], dmg: 'holy', cost: 24, cast: .45, mult: 1, per: .25, range: 9, blast: 4.4, dur: 9, every: .25, count: 1, what: 'A bell stands where you point for 9 s. Every strike of yours inside its ring makes it sound and hits everybody in the ring, four times a second at most.', ups: [
    up('wide', 'Across the Valley', 2, r => `${P(r * .15)} wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }]),
    up('long', 'Good Bronze', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('deep', 'Deep Note', 3, r => `${P(r * .08)} chance to stun`, r => [{ f: 'daze', v: r * .08 }]),
    up('two', 'Two Bells', 1, () => 'Two can stand at once', () => [{ s: 'count', op: 'add', v: 1 }])] },
  still: { cls: 'monk', name: 'Still Water', pic: 'still', lvl: 8, kind: 'grit', tags: ['physical'], cost: 16, cast: .25, mult: 0, per: .1, cut: .5, dur: 3, flags: { gritBack: 1 }, what: 'For 3 s you take half the damage, and whoever strikes you is struck back for 100% weapon damage.', perWhat: 'Less damage taken', ups: [
    up('back', 'Deep Water', 3, r => `Strikes back for ${P(1 + r * .5)} weapon damage`, r => [{ f: 'gritBack', v: 1 + r * .5 }]),
    up('breath', 'Breathe Through It', 1, () => 'Every blow you take gives a breath', () => [{ f: 'stillBreath', v: 1 }]),
    up('long', 'Long Pause', 2, r => `${r} s longer`, r => [{ s: 'dur', op: 'add', v: r }]),
    up('heal', 'It Passes', 2, r => `${P(r * .2)} of the damage you still take heals back`, r => [{ f: 'gritHeal', v: r * .2 }])] },
  winds: { cls: 'monk', name: 'Nine Winds', pic: 'winds', lvl: 10, kind: 'storm', ult: true, tags: ['physical', 'area'], dmg: 'physical', cost: 0, wait: 48, cast: .6, mult: 1.15, per: .3, blast: 8, strikes: 5, dur: 6, every: .25, what: 'For 6 s the wind circles you. It pulls enemies in from 8 m, strikes five of them four times a second, and gives you two breaths a second.', ups: [
    up('more', 'Ten, Eleven', 3, r => `${r} more enemies struck at once`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('long', 'Weather', 2, r => `${r * 1.5} s longer`, r => [{ s: 'dur', op: 'add', v: r * 1.5 }]),
    up('eye', 'Eye of the Storm', 2, r => `You take ${P(r * .2)} less damage inside it`, r => [{ f: 'windCover', v: r * .2 }]),
    up('soon', 'Open Window', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
