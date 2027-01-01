// Skills of the heroes who fight from afar with wood, rope and cunning. Same shape as in skills.js, which takes them in.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const HUNT = {
  // ---------------------------------------------------------------- Ranger. proj = arrows at once, count = traps that may lie at once
  shoot: { cls: 'ranger', name: 'Quick Shot', pic: 'shoot', lvl: 1, kind: 'bolt', tags: ['physical', 'bolt', 'arrow', 'basic'], dmg: 'physical', cost: 0, gain: 5, cast: .4, mult: 1.25, per: .25, speed: 30, range: 17, r: .3, what: 'A quick arrow. Every hit gives mana back.', ups: [
    up('again', 'Two Fingers', 3, r => `${P(r * .12)} chance to send a second arrow after it`, r => [{ f: 'echoChance', v: r * .12 }]),
    up('pass', 'Thin Shafts', 2, r => `Passes through ${r} ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'pierce', op: 'add', v: r }]),
    up('barb', 'Barbs', 3, r => `${P(r * .15)} chance to make enemies bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .15 }]),
    up('sip', 'Steady Breath', 2, r => `${r * 3} more mana from every hit`, r => [{ s: 'gain', op: 'add', v: r * 3 }])] },
  volley: { cls: 'ranger', name: 'Fan of Arrows', pic: 'fan', lvl: 1, kind: 'bolt', tags: ['physical', 'bolt', 'arrow'], dmg: 'physical', cost: 11, cast: .5, mult: 1, per: .25, proj: 5, speed: 27, range: 13, r: .32, what: 'Five arrows at once, spread like a fan.', ups: [
    up('more', 'Full Quiver', 3, r => `${r * 2} more arrows`, r => [{ s: 'proj', op: 'add', v: r * 2 }]),
    up('pass', 'Through and Through', 2, r => `Every arrow passes through ${r} ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'pierce', op: 'add', v: r }]),
    up('venom', 'Nightshade', 3, r => `${P(r * .2)} chance to poison`, r => [{ s: 'ail.poison', op: 'add', v: r * .2 }]),
    up('push', 'Heavy Heads', 1, () => 'Pushes enemies back', () => [{ s: 'knock', op: 'add', v: 1.6 }])] },
  trap: { cls: 'ranger', name: 'Snare Trap', pic: 'trap', lvl: 2, kind: 'trap', tags: ['physical', 'area', 'trap'], dmg: 'physical', cost: 14, cast: .35, mult: 2.2, per: .28, range: 9, blast: 2.3, count: 3, dur: 2, what: 'Iron jaws under the leaves. Whoever steps near is hurt and held, with everybody beside them. 3 may lie at once.', ups: [
    up('more', 'Trapline', 2, r => `${r} more may lie at once`, r => [{ s: 'count', op: 'add', v: r }]),
    up('fire', 'Lamp Oil', 3, r => `The ground burns for 3 s: ${P(r * .2)} of the damage every second`, r => [{ f: 'scorch', v: r * .2 }]),
    up('hold', 'Strong Springs', 2, r => `Holds ${P(r * .4)} longer`, r => [{ s: 'dur', op: 'inc', v: r * .4 }]),
    up('wide', 'Long Ropes', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }])] },
  hawk: { cls: 'ranger', name: 'Hawk', pic: 'hawk', lvl: 3, kind: 'raise', tags: ['minion'], minion: 'hawk', max: 1, give: 1, cost: 20, cast: .5, mult: .9, per: .25, range: 12, flags: { prey: .15 }, what: 'A hawk hunts with you. Whoever it strikes takes 15% more damage for 6 s. Nothing can hurt it.', ups: [
    up('eye', 'Cruel Eye', 3, r => `They take ${P(.15 + r * .05)} more damage`, r => [{ f: 'prey', v: .15 + r * .05 }]),
    up('feed', 'Shared Kill', 2, r => `${P(r * .01)} of the damage you deal to them heals you`, r => [{ f: 'preyFeed', v: r * .01 }]),
    up('talons', 'Talons', 2, r => `${P(r * .4)} more hawk damage`, r => [{ s: 'minion.dmg', op: 'inc', v: r * .4 }]),
    up('two', 'The Mate', 1, () => 'A second hawk', () => [{ s: 'minion.max', op: 'add', v: 1 }])] },
  hop: { cls: 'ranger', name: 'Back Leap', pic: 'hop', lvl: 4, kind: 'hop', tags: ['physical', 'bolt', 'arrow'], dmg: 'physical', cost: 12, cast: .2, mult: .7, per: .25, proj: 3, speed: 27, range: 11, r: .32, what: 'You jump back 6 m, away from where you aim, and shoot three arrows on the way.', ups: [
    up('more', 'Parting Gift', 2, r => `${r * 2} more arrows`, r => [{ s: 'proj', op: 'add', v: r * 2 }]),
    up('fast', 'Light Landing', 2, r => `${P(r * .2)} faster for 3 s after it`, r => [{ f: 'hopHaste', v: r * .2 }]),
    up('cheap', 'Practice', 2, r => `Costs ${P(r * .3)} less`, r => [{ s: 'cost', op: 'inc', v: -r * .3 }]),
    up('slow', 'Mud in the Eyes', 1, () => 'Everybody where you stood is slowed for 3 s', () => [{ f: 'hopMud', v: 3 }])] },
  hail: { cls: 'ranger', name: 'Arrow Rain', pic: 'hail', lvl: 5, kind: 'hail', tags: ['physical', 'area', 'arrow'], dmg: 'physical', cost: 24, cast: .6, mult: .8, per: .25, range: 16, field: 3.4, blast: 1.5, count: 14, dur: 1.8, what: 'You shoot into the sky. What comes down covers the ground.', ups: [
    up('more', 'Dark Cloud', 3, r => `${r * 4} more volleys`, r => [{ s: 'count', op: 'add', v: r * 4 }]),
    up('pin', 'Pinned Down', 2, r => `Enemies it hits are slowed for ${r * 1.5} s`, r => [{ f: 'pin', v: r * 1.5 }]),
    up('barb', 'Barbed Rain', 2, r => `${P(r * .2)} chance to make enemies bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .2 }]),
    up('seek', 'Knows the Wind', 1, () => 'Every volley comes down on an enemy', () => [{ f: 'seek', v: 1 }])] },
  long: { cls: 'ranger', name: 'Long Shot', pic: 'long', lvl: 6, kind: 'bolt', tags: ['physical', 'bolt', 'arrow'], dmg: 'physical', cost: 20, cast: .85, mult: 3.6, per: .3, speed: 40, range: 24, r: .5, pierce: 99, flags: { farShot: .5 }, what: 'The string drawn back to the ear. It passes through everybody, and deals up to 50% more the further it flies.', ups: [
    up('far', 'Cold Patience', 3, r => `Up to ${P(.5 + r * .2)} more the further it flies`, r => [{ f: 'farShot', v: .5 + r * .2 }]),
    up('line', 'In a Row', 2, r => `${P(r * .12)} stronger with every enemy it passes through`, r => [{ f: 'ramp', v: r * .12 }]),
    up('edge', 'Between the Ribs', 2, r => `${P(r * .1)} more critical chance`, r => [{ s: 'crit', op: 'add', v: r * .1 }]),
    up('quick', 'Strong Arms', 2, r => `Drawn ${P(r * .15)} faster`, r => [{ s: 'cast', op: 'inc', v: r * .15 }])] },
  powder: { cls: 'ranger', name: 'Powder Arrow', pic: 'powder', lvl: 7, kind: 'bolt', tags: ['fire', 'bolt', 'arrow', 'area'], dmg: 'fire', cost: 22, cast: .55, mult: 2.5, per: .28, speed: 24, range: 17, r: .4, blast: 2.7, ail: { burn: .4 }, knock: 1, what: 'A pouch of powder tied to the shaft. It bursts where it hits.', ups: [
    up('wide', 'Bigger Pouch', 3, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('nails', 'Nails', 2, r => `${r * 3} nails fly on from the blast, for a third of the damage`, r => [{ f: 'nails', v: r * 3 }]),
    up('two', 'Two Pouches', 1, () => 'Two arrows, each 25% weaker', () => [{ s: 'proj', op: 'add', v: 1 }, { s: 'dmg', op: 'more', v: -.25 }]),
    up('burn', 'Pitch', 2, r => `The ground burns for 3 s: ${P(r * .2)} of the damage every second`, r => [{ f: 'scorch', v: r * .2 }])] },
  eye: { cls: 'ranger', name: 'Hunter’s Eye', pic: 'eye', lvl: 8, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, share: true, aura: r => [{ s: 'crit', op: 'add', v: .06 * r }, { s: 'critx', op: 'add', v: .2 * r }], what: 'Aura: you and all your friends see where it hurts.', auraWhat: r => `${P(.06 * r)} more critical chance and ${P(.2 * r)} more critical damage for the whole party`, ups: [
    up('quick', 'Quick Draw', 3, r => `${P(r * .05)} faster skills too`, none, r => [{ s: 'cast', op: 'inc', v: r * .05 }]),
    up('feet', 'Soft Ground', 2, r => `${P(r * .05)} faster walking too`, none, r => [{ s: 'move', op: 'inc', v: r * .05 }]),
    up('find', 'Reads the Tracks', 2, r => `${P(r * .1)} more magic find too`, none, r => [{ s: 'find', op: 'inc', v: r * .1 }]),
    up('light', 'Second Nature', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  sky: { cls: 'ranger', name: 'Black Sky', pic: 'sky', lvl: 10, kind: 'storm', ult: true, tags: ['physical', 'area', 'arrow'], dmg: 'physical', cost: 0, wait: 45, cast: .8, mult: .95, per: .3, blast: 11, strikes: 5, dur: 6, every: .25, what: 'For 6 s arrows come down on everybody within 11 m of you, wherever you go.', ups: [
    up('more', 'Every Archer', 3, r => `${r * 2} more enemies hit at once`, r => [{ s: 'strikes', op: 'add', v: r * 2 }]),
    up('long', 'Long Evening', 2, r => `${r * 2} s longer`, r => [{ s: 'dur', op: 'add', v: r * 2 }]),
    up('pin', 'Nailed Down', 1, () => 'Enemies it hits are slowed for 2 s', () => [{ f: 'pin', v: 2 }]),
    up('soon', 'Eager String', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
