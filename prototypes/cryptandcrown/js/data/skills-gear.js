// The Engineer: machines that stand where she puts them, powder that goes off, and a brass golem. Same shape as in skills.js, which takes them in.
// tags: machine = turrets, coils, the golem, the great gun; bomb = everything that goes off. sim/gear.js plays them.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const GEAR = {
  wrench: { cls: 'engineer', name: 'Wrench', pic: 'wrench', lvl: 1, kind: 'melee', tags: ['physical', 'melee', 'basic'], dmg: 'physical', cost: 0, gain: 5, cast: .42, mult: 1.3, per: .25, blast: 2.7, arc: 2.2, knock: .2, flags: { fix: .08 }, what: 'A swing of the big wrench. Every hit gives mana back, and every machine of yours it reaches gets 8% of its life back.', ups: [
    up('fix', 'Good as New', 2, r => `Machines get ${P(.08 + r * .06)} of their life back`, r => [{ f: 'fix', v: .08 + r * .06 }]),
    up('wind', 'Wind It Up', 3, r => `A machine it reaches works ${P(r * .15)} faster for 4 s`, r => [{ f: 'wind', v: r * .15 }]),
    up('sip', 'Loose Change', 2, r => `${r * 2} more mana from every enemy hit`, r => [{ s: 'gain', op: 'add', v: r * 2 }]),
    up('jolt', 'Bare Wires', 2, r => `${P(r * .25)} chance to shock`, r => [{ s: 'ail.shock', op: 'add', v: r * .25 }])] },
  turret: { cls: 'engineer', name: 'Turret', pic: 'turret', lvl: 1, kind: 'raise', tags: ['minion', 'machine', 'physical'], dmg: 'physical', minion: 'turret', max: 2, give: 1, cost: 16, cast: .4, mult: .72, per: .25, range: 9, what: 'Puts down a turret that shoots rivets at whoever comes near. Two may stand at once. Leave one far behind and it packs itself up.', ups: [
    up('more', 'One More Crate', 2, r => `${r} more ${r > 1 ? 'turrets' : 'turret'} at once`, r => [{ s: 'minion.max', op: 'add', v: r }]),
    up('fan', 'Side Barrels', 2, r => `Shoots ${r + 1} rivets at once, each ${P(r * .12)} weaker`, r => [{ f: 'barrels', v: r }, { s: 'minion.dmg', op: 'more', v: -r * .12 }]),
    up('hot', 'Hot Rivets', 2, r => `${P(r * .2)} chance to set enemies on fire`, r => [{ s: 'ail.burn', op: 'add', v: r * .2 }]),
    up('plate', 'Thicker Plates', 2, r => `${P(r * .4)} more life, and it draws the enemy`, r => [{ s: 'minion.life', op: 'inc', v: r * .4 }, { f: 'taunt', v: r }])] },
  flask: { cls: 'engineer', name: 'Powder Flask', pic: 'flask', lvl: 2, kind: 'flask', tags: ['fire', 'area', 'bomb'], dmg: 'fire', cost: 13, cast: .42, mult: 2, per: .28, range: 13, blast: 2.5, knock: .6, ail: { burn: .25 }, what: 'Thrown over the heads of the front row. Goes off where it lands.', ups: [
    up('small', 'Smaller Ones', 3, r => `Throws ${r + 1} small flasks out when it goes off, each for 40% of the damage`, r => [{ f: 'cluster', v: r + 1 }]),
    up('wide', 'Double Measure', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }]),
    up('burn', 'Lamp Oil', 2, r => `The ground burns for 3 s: ${P(r * .2)} of the damage every second`, r => [{ f: 'scorch', v: r * .2 }]),
    up('loud', 'Very Loud', 2, r => `${P(r * .25)} chance to stun`, r => [{ f: 'daze', v: r * .25 }])] },
  scrap: { cls: 'engineer', name: 'Scrap Shot', pic: 'scrap', lvl: 3, kind: 'bolt', tags: ['physical', 'bolt', 'rivet'], dmg: 'physical', cost: 12, cast: .45, mult: .85, per: .25, proj: 6, speed: 25, range: 9.5, r: .32, knock: .8, what: 'A whole box of rivets in one blast. Deadly up close, and it pushes them back.', ups: [
    up('more', 'Bigger Box', 3, r => `${r * 2} more rivets`, r => [{ s: 'proj', op: 'add', v: r * 2 }]),
    up('through', 'Sharpened', 2, r => `Every rivet goes through ${r}`, r => [{ s: 'pierce', op: 'add', v: r }]),
    up('rust', 'Rusty Nails', 2, r => `${P(r * .2)} chance to make them bleed`, r => [{ s: 'ail.bleed', op: 'add', v: r * .2 }]),
    up('quick', 'Quick Hands', 2, r => `Thrown ${P(r * .12)} faster`, r => [{ s: 'cast', op: 'inc', v: r * .12 }])] },
  mines: { cls: 'engineer', name: 'Wind-up Mines', pic: 'mines', lvl: 4, kind: 'trap', tags: ['fire', 'area', 'trap', 'bomb'], dmg: 'fire', cost: 18, cast: .4, mult: 1.9, per: .28, range: 9, blast: 2.3, count: 6, knock: .5, flags: { lay: 3 }, ail: { burn: .2 }, what: 'Three mines on small brass legs. They run at the first enemy that comes near. 6 may wait at once.', ups: [
    up('more', 'Whole Tray', 2, r => `${r} more every time, and ${r * 2} more may wait`, r => [{ f: 'lay', v: 3 + r }, { s: 'count', op: 'add', v: r * 2 }]),
    up('legs', 'Longer Legs', 2, r => `They notice enemies ${r * 2} m further away and run faster`, r => [{ f: 'legs', v: r }]),
    up('bits', 'Flying Bits', 2, r => `${r * 3} splinters fly out of every one`, r => [{ f: 'nails', v: r * 3 }]),
    up('wide', 'More Powder', 2, r => `${P(r * .18)} wider`, r => [{ s: 'area', op: 'inc', v: r * .18 }])] },
  coil: { cls: 'engineer', name: 'Storm Coil', pic: 'coil', lvl: 5, kind: 'raise', tags: ['minion', 'machine', 'lightning'], dmg: 'lightning', minion: 'coil', max: 1, give: 1, cost: 24, cast: .5, mult: 1.15, per: .25, range: 9, hop: 6, chains: 3, fade: .08, ail: { shock: .2 }, what: 'A copper tower full of lightning. Every strike leaps on to 3 more enemies.', ups: [
    up('long', 'More Windings', 3, r => `${r} more ${r > 1 ? 'leaps' : 'leap'}`, r => [{ s: 'chains', op: 'add', v: r }]),
    up('fork', 'Loose Ends', 2, r => `Every leap has ${P(r * .25)} chance to split in two`, r => [{ s: 'forks', op: 'add', v: r * .25 }]),
    up('two', 'Second Coil', 1, () => 'Two may stand at once', () => [{ s: 'minion.max', op: 'add', v: 1 }]),
    up('field', 'Humming', 2, r => `Enemies within 4 m of it are slowed, and it shocks ${P(r * .25)} more often`, r => [{ f: 'hum', v: r }, { s: 'ail.shock', op: 'add', v: r * .25 }])] },
  brass: { cls: 'engineer', name: 'Brass Golem', pic: 'brass', lvl: 6, kind: 'raise', tags: ['minion', 'machine', 'physical'], dmg: 'physical', minion: 'brassgolem', max: 1, give: 1, cost: 34, cast: .8, mult: 2, per: .25, range: 9, flags: { taunt: 1 }, what: 'A boiler that learned to walk. It goes in first, and the enemy turns to it.', ups: [
    up('slam', 'Both Fists', 2, r => `Its blows hit everybody within ${1.5 + r} m`, r => [{ f: 'golemSlam', v: 1.5 + r }]),
    up('steam', 'Let Off Steam', 2, r => `Every fourth blow sets off hot steam all around it: ${P(r * .6)} of a blow, and it burns`, r => [{ f: 'steam', v: r * .6 }]),
    up('plate', 'Double Boiler', 2, r => `${P(r * .4)} more life`, r => [{ s: 'minion.life', op: 'inc', v: r * .4 }]),
    up('parts', 'Spare Parts', 2, r => `When it falls, ${r * 3} Wind-up Mines run out of it`, r => [{ f: 'spares', v: r * 3 }])] },
  oil: { cls: 'engineer', name: 'Well Oiled', pic: 'oil', lvl: 7, kind: 'aura', tags: ['aura', 'machine'], cost: 0, cast: .3, mult: 0, per: .25, hold: .3, aura: r => [{ f: 'gears', v: .25 * r }], auraWhat: r => `Your machines work ${P(.25 * r)} faster.`, what: 'Your machines work 25% faster for as long as it is on.', perWhat: 'Faster still', ups: [
    up('mend', 'Self-Mending', 2, r => `Machines get ${P(r * .01)} of their life back every second, in a fight too`, none, r => [{ f: 'selfFix', v: r * .01 }]),
    up('hands', 'Hands Free', 2, r => `You are ${P(r * .03)} faster for every machine that stands, 6 at most`, none, r => [{ f: 'handsFree', v: r * .03 }]),
    up('hard', 'Brass Skin', 2, r => `Machines take ${P(r * .1)} less damage`, none, r => [{ f: 'brassSkin', v: r * .1 }]),
    up('light', 'Less Oil', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  jump: { cls: 'engineer', name: 'Powder Jump', pic: 'jump', lvl: 8, kind: 'leap', tags: ['fire', 'area', 'bomb', 'move'], dmg: 'fire', cost: 20, cast: .22, mult: 1.7, per: .28, range: 11, blast: 2.7, knock: 1, ail: { burn: .3 }, flags: { boomUp: 1 }, what: 'Lights a keg under her own boots. It goes off where she stood, and again where she lands.', ups: [
    up('far', 'Bigger Keg', 2, r => `${r * 2} m further`, r => [{ s: 'range', op: 'add', v: r * 2 }]),
    up('ward', 'Hard Hat', 2, r => `A barrier of ${P(r * .05)} of your life for every enemy you land on, four at most`, r => [{ f: 'landWard', v: r * .05 }]),
    up('mines', 'Left Behind', 2, r => `Leaves ${r + 1} Wind-up Mines where you stood`, r => [{ f: 'jumpMines', v: r + 1 }]),
    up('daze', 'Knocked Flat', 2, r => `Stuns for ${(r * .5).toFixed(1)} s`, r => [{ f: 'landStun', v: r * .5 }])] },
  gun: { cls: 'engineer', name: 'The Great Gun', pic: 'gun', lvl: 10, kind: 'gun', ult: true, tags: ['minion', 'machine', 'fire', 'area', 'bomb'], dmg: 'fire', minion: 'greatgun', max: 1, cost: 40, cast: .8, wait: 55, mult: 3.4, per: .28, range: 7, blast: 3.2, dur: 13, knock: .8, ail: { burn: .5 }, what: 'It took her eleven years and most of a church roof. Shells the thick of the enemy for 13 s, from wall to wall.', ups: [
    up('long', 'More Shells', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('two', 'Two at a Time', 2, r => `${P(r * .35)} chance to fire a second shell at somebody else`, r => [{ f: 'twoShells', v: r * .35 }]),
    up('wide', 'Bigger Bore', 2, r => `${P(r * .15)} wider`, r => [{ s: 'area', op: 'inc', v: r * .15 }]),
    up('soon', 'Always Loaded', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
