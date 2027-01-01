// The Druid: claws make him the wolf, the slam makes him the bear, storm and thorn make him a man again (S.shape in sim/wild.js). Same shape as in skills.js, which takes them in.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const WILD = {
  claws: { cls: 'druid', name: 'Wolf Claws', pic: 'claws', lvl: 1, kind: 'melee', shape: 'wolf', tags: ['physical', 'melee', 'basic', 'beast'], dmg: 'physical', cost: 0, gain: 4, cast: .32, mult: 1, per: .25, blast: 2.5, arc: 1.9, what: 'You become the wolf and claw everybody in front of you. Every enemy hit gives mana back. The wolf is 15% faster on its feet.', ups: [
    up('both', 'Both Paws', 2, r => `The other paw follows at once, for ${P(r * .2)} of the damage`, r => [{ f: 'second', v: r * .2 }]),
    up('deep', 'Deep Cuts', 2, r => `${P(r * .25)} chance to make them bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .25 }]),
    up('feed', 'Hungry Winter', 2, r => `Heals ${P(r * .006, 1)} of your life for every enemy hit`, r => [{ f: 'hackHeal', v: r * .006 }]),
    up('sip', 'Keen Nose', 2, r => `${r * 2} more mana from every enemy hit`, r => [{ s: 'gain', op: 'add', v: r * 2 }])] },
  thorns: { cls: 'druid', name: 'Thorn Burst', pic: 'thorns', lvl: 1, kind: 'bolt', shape: 'man', tags: ['physical', 'bolt', 'wild'], dmg: 'physical', cost: 10, cast: .42, mult: 1, per: .25, proj: 3, speed: 19, range: 11, r: .3, pierce: 1, what: 'Three long thorns fly out side by side, each through one enemy and into the next.', ups: [
    up('more', 'Blackthorn', 3, r => `${r} more ${r > 1 ? 'thorns' : 'thorn'}`, r => [{ s: 'proj', op: 'add', v: r }]),
    up('through', 'Long Spines', 2, r => `Goes through ${r} more`, r => [{ s: 'pierce', op: 'add', v: r }]),
    up('sap', 'Bitter Sap', 2, r => `${P(r * .25)} chance to poison`, r => [{ s: 'ail.poison', op: 'add', v: r * .25 }]),
    up('quick', 'Green Wood', 2, r => `Cast ${P(r * .12)} faster`, r => [{ s: 'cast', op: 'inc', v: r * .12 }])] },
  pounce: { cls: 'druid', name: 'Pounce', pic: 'pounce', lvl: 2, kind: 'charge', shape: 'wolf', tags: ['physical', 'melee', 'move', 'beast'], dmg: 'physical', cost: 13, cast: .14, mult: 2, per: .28, range: 9, blast: 2.3, what: 'The wolf leaps into the middle of them. Nothing hits you on the way.', ups: [
    up('free', 'Full Plate', 1, () => 'Costs nothing if it hits 3 enemies or more', () => [{ f: 'landFree', v: 3 }]),
    up('deep', 'By the Throat', 2, r => `${P(r * .35)} chance to make them bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .35 }]),
    up('wide', 'Big Wolf', 2, r => `Lands ${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('far', 'Long Legs', 2, r => `${r * 1.5} m further`, r => [{ s: 'range', op: 'add', v: r * 1.5 }])] },
  roots: { cls: 'druid', name: 'Grasping Roots', pic: 'roots', lvl: 3, kind: 'ground', shape: 'man', tags: ['physical', 'area', 'lasting', 'wild'], dmg: 'physical', cost: 18, cast: .45, mult: .34, per: .25, range: 12, blast: 3.3, dur: 3.5, every: .5, flags: { root: 1 }, what: 'Roots come up where you point, hold everybody in them and squeeze.', ups: [
    up('wide', 'Old Oak', 2, r => `${P(r * .18)} wider`, r => [{ s: 'area', op: 'inc', v: r * .18 }]),
    up('long', 'Deep Down', 2, r => `${r} s longer`, r => [{ s: 'dur', op: 'add', v: r }]),
    up('drink', 'They Drink', 2, r => `${P(r * .05)} of the damage heals you`, r => [{ s: 'leech', op: 'add', v: r * .05 }]),
    up('hard', 'Briar', 2, r => `${P(r * .3)} more damage`, r => [{ s: 'dmg', op: 'inc', v: r * .3 }])] },
  maul: { cls: 'druid', name: 'Bear Slam', pic: 'bearslam', lvl: 4, kind: 'maul', shape: 'bear', tags: ['physical', 'melee', 'area', 'beast'], dmg: 'physical', cost: 17, cast: .55, mult: 2.5, per: .27, blast: 3.8, arc: 2.5, knock: .5, stun: .6, what: 'You become the bear and bring both paws down: everybody in front of you is hit and stunned for 0.6 s. The bear takes 20% less damage.', ups: [
    up('ward', 'Winter Fat', 2, r => `A barrier of ${P(r * .02)} of your life for every enemy hit, six at most`, r => [{ f: 'maulWard', v: r * .02 }]),
    up('again', 'And Again', 2, r => `Slams a second time, for ${P(r * .3)} of the damage`, r => [{ f: 'maulAgain', v: r * .3 }]),
    up('wide', 'Long Arms', 2, r => `${P(r * .15)} further`, r => [{ s: 'area', op: 'inc', v: r * .15 }]),
    up('daze', 'Heavy Paws', 2, r => `Stuns ${(r * .4).toFixed(1)} s longer`, r => [{ s: 'stun', op: 'add', v: r * .4 }])] },
  pack: { cls: 'druid', name: 'The Pack', pic: 'wolves', lvl: 5, kind: 'raise', tags: ['minion'], minion: 'packwolf', max: 2, give: 2, cost: 24, cast: .5, mult: 1, per: .25, range: 12, what: 'Two wolves come and hunt beside you until they fall.', ups: [
    up('more', 'Litter', 2, r => `${r} more ${r > 1 ? 'wolves' : 'wolf'} at most`, r => [{ s: 'minion.max', op: 'add', v: r }]),
    up('thick', 'Winter Coats', 2, r => `${P(r * .35)} more life, and they draw the enemy`, r => [{ s: 'minion.life', op: 'inc', v: r * .35 }, { f: 'taunt', v: r }]),
    up('teeth', 'Long Teeth', 2, r => `${P(r * .25)} more damage`, r => [{ s: 'minion.dmg', op: 'inc', v: r * .25 }]),
    up('tear', 'They Hold On', 2, r => `${P(r * .25)} chance to make them bleed`, r => [{ f: 'packBleed', v: r * .25 }])] },
  pelts: { cls: 'druid', name: 'Three Skins', pic: 'pelts', lvl: 6, kind: 'aura', tags: ['aura'], hold: .25, cast: .5, mult: 0, per: .25, aura: r => [{ f: 'shiftMight', v: .18 * r }, { f: 'shiftHeal', v: .03 * r }], what: 'Aura: every change of shape makes you stronger for 5 s and heals you.', auraWhat: r => `After a change of shape ${P(.18 * r)} more damage for 5 s, and ${P(.03 * r, 1)} of your life back`, ups: [
    up('quick', 'Mid-stride', 2, r => `${P(r * .1)} faster strikes and skills after a change as well`, none, r => [{ f: 'shiftCast', v: r * .1 }]),
    up('hide', 'Thick Hide', 2, r => `A barrier of ${P(r * .05)} of your life with every change`, none, r => [{ f: 'shiftWard', v: r * .05 }]),
    up('own', 'Deeper In', 2, r => `The wolf is ${P(r * .08)} faster still, the bear takes ${P(r * .06)} less damage still`, none, r => [{ f: 'shapeMore', v: r }]),
    up('light', 'Old Friends', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  ice: { cls: 'druid', name: 'Hailstorm', pic: 'hailstones', lvl: 7, kind: 'ice', shape: 'man', tags: ['cold', 'area', 'lasting', 'spell', 'wild'], dmg: 'cold', cost: 28, cast: .5, mult: 1, per: .26, range: 13, field: 4.2, blast: 1.7, dur: 4, count: 18, ail: { chill: .5 }, what: 'Hail as big as fists comes down where you point for 4 s and chills whoever it hits.', ups: [
    up('more', 'Bad Weather', 3, r => `${r * 5} more hailstones`, r => [{ s: 'count', op: 'add', v: r * 5 }]),
    up('freeze', 'Black Frost', 2, r => `${P(r * .08)} chance to freeze`, r => [{ s: 'ail.freeze', op: 'add', v: r * .08 }]),
    up('with', 'It Likes You', 1, () => 'The storm stays over you and goes where you go', () => [{ f: 'iceWith', v: 1 }]),
    up('big', 'Bigger Than Fists', 2, r => `${P(r * .15)} wider, every stone too`, r => [{ s: 'area', op: 'inc', v: r * .15 }])] },
  thunder: { cls: 'druid', name: 'Thunder', pic: 'thunder', lvl: 8, kind: 'thunder', shape: 'man', tags: ['lightning', 'area', 'spell', 'wild'], dmg: 'lightning', cost: 26, cast: .5, mult: 2.1, per: .27, reach: 9, blast: 1.5, strikes: 5, ail: { shock: .5 }, what: 'Lightning comes down on five enemies within 9 m, and on whoever stands beside them.', ups: [
    up('more', 'Dark Clouds', 3, r => `${r} more ${r > 1 ? 'bolts' : 'bolt'}`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('daze', 'Close By', 2, r => `${P(r * .2)} chance to stun`, r => [{ f: 'daze', v: r * .2 }]),
    up('again', 'Same Place Twice', 2, r => `${P(r * .25)} chance that a bolt strikes again`, r => [{ f: 'thunderAgain', v: r * .25 }]),
    up('wide', 'Rolling', 2, r => `${P(r * .15)} wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }])] },
  hunt: { cls: 'druid', name: 'Wild Hunt', pic: 'hunt', lvl: 10, kind: 'hunt', ult: true, tags: ['minion', 'lightning', 'wild'], minion: 'packwolf', max: 6, dmg: 'lightning', cost: 0, wait: 50, cast: .6, mult: 1, per: .28, reach: 10, blast: 1.5, strikes: 2, dur: 12, boon: .2, what: 'For 12 s six more wolves run with you, lightning strikes two enemies near you every second, and you are 20% stronger.', ups: [
    up('more', 'Every Wolf There Is', 2, r => `${r * 2} more wolves`, r => [{ s: 'minion.max', op: 'add', v: r * 2 }]),
    up('sky', 'The Sky Runs Too', 2, r => `${r} more ${r > 1 ? 'enemies' : 'enemy'} struck every second`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('long', 'All Night', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('soon', 'Full Moon', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
