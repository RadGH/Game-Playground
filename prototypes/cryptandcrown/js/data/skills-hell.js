// The Warlock: fire that burns black, demons on a short leash, cracks in the ground, and power paid for with his own life. Same shape as in skills.js, which takes them in.
// tags: demon = imps, the bound demon, what comes through the gate; rift = everything that opens the ground. sim/hell.js plays them.
const P = (v, d = 0) => (v * 100).toFixed(d) + '%', up = (id, name, max, what, mods, gift) => ({ id, name, max, what, mods, gift }), none = () => [];
export const HELL = {
  black: { cls: 'warlock', name: 'Black Fire', pic: 'black', lvl: 1, kind: 'bolt', tags: ['shadow', 'spell', 'bolt', 'basic'], dmg: 'shadow', cost: 0, gain: 5, cast: .46, mult: 1.32, per: .25, speed: 20, range: 16, r: .36, ail: { burn: .2 }, what: 'A bolt of fire that gives no light. Every hit gives mana back.', ups: [
    up('two', 'Two Tongues', 2, r => `${r} more ${r > 1 ? 'bolts' : 'bolt'}, each ${P(.15)} weaker`, r => [{ s: 'proj', op: 'add', v: r }, { s: 'dmg', op: 'more', v: -.15 }]),
    up('sip', 'A Small Fee', 2, r => `${P(r * .015, 1)} of the damage heals you`, r => [{ s: 'leech', op: 'add', v: r * .015 }]),
    up('burn', 'Slow Burn', 2, r => `${P(r * .2)} more chance to set enemies on fire`, r => [{ s: 'ail.burn', op: 'add', v: r * .2 }]),
    up('through', 'Burns Through', 2, r => `Passes through ${r} ${r > 1 ? 'enemies' : 'enemy'}`, r => [{ s: 'pierce', op: 'add', v: r }])] },
  imps: { cls: 'warlock', name: 'Imps', pic: 'imps', lvl: 1, kind: 'raise', tags: ['minion', 'demon', 'fire', 'spell'], dmg: 'fire', minion: 'imp', max: 3, give: 1, cost: 13, cast: .45, mult: .86, per: .25, range: 10, ail: { burn: .1 }, what: 'Calls an imp that stays behind you and throws fire, 3 at most. They signed too.', ups: [
    up('more', 'Plus One', 2, r => `${r} more ${r > 1 ? 'imps' : 'imp'} at once`, r => [{ s: 'minion.max', op: 'add', v: r }]),
    up('pop', 'Bad Temper', 2, r => `An imp that falls blows up for ${P(r * 1.2)} of a throw`, r => [{ f: 'fireBones', v: r * .8 }]),
    up('fee', 'Finder’s Fee', 2, r => `Every hit of an imp gives you ${r} mana`, r => [{ f: 'impMana', v: r }]),
    up('hide', 'Thick Skin', 2, r => `${P(r * .35)} more life, and ${P(r * .1)} more damage`, r => [{ s: 'minion.life', op: 'inc', v: r * .35 }, { s: 'minion.dmg', op: 'inc', v: r * .1 }])] },
  rift: { cls: 'warlock', name: 'Rift', pic: 'rift', lvl: 2, kind: 'rift', tags: ['fire', 'spell', 'area', 'rift'], dmg: 'fire', cost: 15, cast: .5, mult: 1.75, per: .28, length: 10, blast: 1.6, range: 10, knock: .2, ail: { burn: .25 }, what: 'The ground splits open in a line in front of you, and what is under it comes up.', ups: [
    up('long', 'Runs Deeper', 2, r => `${r * 3} m longer`, r => [{ s: 'length', op: 'add', v: r * 3 }]),
    up('fan', 'Forked', 2, r => `${r + 1} cracks at once, each ${P(.2)} weaker`, r => [{ f: 'riftFan', v: r }, { s: 'dmg', op: 'more', v: -.2 }]),
    up('open', 'Stays Open', 2, r => `Burns on for 3 s: ${P(r * .25)} of the damage every second`, r => [{ f: 'riftOpen', v: r * .25 }]),
    up('wide', 'Gapes', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }])] },
  brand: { cls: 'warlock', name: 'Brand', pic: 'brand', lvl: 3, kind: 'brand', tags: ['shadow', 'spell', 'area'], dmg: 'shadow', cost: 15, cast: .4, mult: 1.5, per: .28, strikes: 2, range: 15, hop: 5, blast: 2.8, dur: 4, flags: { keep: .3 }, what: 'Marks 2 enemies. After 4 s, or when they fall, the mark goes off, with 30% of all the damage they took on top. Cast it on someone already marked to set the mark off at once.', ups: [
    up('more', 'More Names', 3, r => `Marks ${r} more`, r => [{ s: 'strikes', op: 'add', v: r }]),
    up('debt', 'Interest', 2, r => `${P(r * .15)} more of the damage they took`, r => [{ f: 'keep', v: .3 + r * .15 }]),
    up('pass', 'Passed On', 2, r => `${P(r * .3)} chance to mark one more enemy when it goes off`, r => [{ f: 'brandPass', v: r * .3 }]),
    up('wide', 'Written Large', 2, r => `${P(r * .2)} wider`, r => [{ s: 'area', op: 'inc', v: r * .2 }])] },
  price: { cls: 'warlock', name: 'Blood Price', pic: 'price', lvl: 4, kind: 'price', tags: ['shadow', 'pact'], cost: 0, cast: .3, mult: 0, per: .2, dur: 8, boon: .25, flags: { price: .15 }, what: 'Costs 15% of your life. Gives 40% of your mana, and for 8 s you and your demons hit 25% harder.', perWhat: 'Hits harder still', ups: [
    up('ward', 'Advance Payment', 2, r => `A barrier worth ${P(r * .08)} of your life`, r => [{ f: 'priceWard', v: r * .08 }]),
    up('long', 'Long Term', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('feed', 'Shared Table', 2, r => `Your demons get ${P(r * .25)} of their life back`, r => [{ f: 'priceFeed', v: r * .25 }]),
    up('cheap', 'Good Terms', 2, r => `Costs ${P(r * .04)} less of your life`, r => [{ f: 'priceLess', v: r * .04 }])] },
  hooks: { cls: 'warlock', name: 'Dragging Chains', pic: 'hooks', lvl: 5, kind: 'hooks', tags: ['shadow', 'spell', 'area', 'rift'], dmg: 'shadow', cost: 20, cast: .5, mult: 1.3, per: .25, strikes: 6, range: 13, blast: 6.5, hold: 0, dur: 1.2, what: 'Chains come out of the ground, take 6 enemies and drag them to one spot. They are held there for 1.2 s.', ups: [
    up('more', 'More Chains', 2, r => `Takes ${r * 3} more`, r => [{ s: 'strikes', op: 'add', v: r * 3 }]),
    up('tight', 'Pulled Tight', 2, r => `Holds them ${(r * .5).toFixed(1)} s longer`, r => [{ s: 'dur', op: 'add', v: r * .5 }]),
    up('hot', 'Red Hot', 2, r => `${P(r * .3)} chance to set them on fire`, r => [{ s: 'ail.burn', op: 'add', v: r * .3 }]),
    up('soft', 'Held Still', 2, r => `They take ${P(r * .12)} more damage for 4 s`, r => [{ f: 'hookSoft', v: r * .12 }])] },
  fiend: { cls: 'warlock', name: 'Bound Demon', pic: 'fiend', lvl: 6, kind: 'raise', tags: ['minion', 'demon', 'physical', 'spell'], dmg: 'physical', minion: 'fiend', max: 1, give: 1, cost: 36, cast: .8, mult: 2.3, per: .28, range: 8, flags: { taunt: 1 }, what: 'Twice the size of a man, and he has read the small print. He goes in first, and the enemy turns to him.', ups: [
    up('breath', 'Opens His Mouth', 2, r => `Every third blow he breathes fire: ${P(r * .6)} of a blow for everybody in front of him`, r => [{ f: 'fiendBreath', v: r * .6 }]),
    up('fists', 'Broken Chains', 2, r => `His blows hit everybody within ${1.5 + r} m`, r => [{ f: 'golemSlam', v: 1.5 + r }]),
    up('hide', 'Old Scars', 2, r => `${P(r * .4)} more life`, r => [{ s: 'minion.life', op: 'inc', v: r * .4 }]),
    up('feed', 'His Share', 2, r => `Every blow heals him for ${P(r * .02)} of his life and you for ${P(r * .01)} of yours`, r => [{ f: 'fiendFeed', v: r * .01 }])] },
  deal: { cls: 'warlock', name: 'The Deal', pic: 'deal', lvl: 7, kind: 'aura', tags: ['aura', 'pact'], cost: 0, cast: .3, mult: 0, per: .2, hold: .2, aura: r => [{ s: 'dmg', op: 'inc', v: .3 * r }, { s: 'minion.dmg', op: 'inc', v: .3 * r }, { f: 'tithe', v: .02 }], auraWhat: r => `You and your demons deal ${P(.3 * r)} more damage. Every skill that costs mana also takes 2% of your life.`, what: 'More damage for you and your demons. Every skill that costs mana also takes 2% of your life.', perWhat: 'More damage', ups: [
    up('kill', 'Paid in Full', 2, r => `Every kill gives back ${P(r * .01)} of your life`, none, r => [{ s: 'killHeal', op: 'add', v: r * .01 }]),
    up('print', 'The Small Print', 1, () => 'While a demon of yours stands, it pays with its life instead of you', none, () => [{ f: 'smallPrint', v: 1 }]),
    up('last', 'Escape Clause', 2, r => `Below a third of your life you take ${P(r * .12)} less damage`, none, r => [{ f: 'lastClause', v: r * .12 }]),
    up('light', 'Better Terms', 2, r => `Holds back ${P(r * .05)} less mana`, r => [{ s: 'hold', op: 'add', v: -r * .05 }])] },
  door: { cls: 'warlock', name: 'Side Door', pic: 'door', lvl: 8, kind: 'door', tags: ['shadow', 'spell', 'area', 'move', 'rift'], dmg: 'shadow', cost: 20, cast: .14, mult: 1.5, per: .28, range: 10, blast: 2.6, knock: .5, what: 'In through one crack, out through another up to 10 m away. Black fire comes out of both.', ups: [
    up('far', 'Long Way Round', 2, r => `${r * 2} m further`, r => [{ s: 'range', op: 'add', v: r * 2 }]),
    up('ward', 'Leave It Outside', 2, r => `A barrier worth ${P(r * .1)} of your life`, r => [{ f: 'blinkWard', v: r * .1 }]),
    up('all', 'Everybody Out', 1, () => 'Your demons come with you and get a fifth of their life back', () => [{ f: 'doorAll', v: 1 }]),
    up('open', 'Left Ajar', 2, r => `Both cracks burn on for 3 s: ${P(r * .25)} of the damage every second`, r => [{ f: 'riftOpen', v: r * .25 }])] },
  gate: { cls: 'warlock', name: 'Open the Gate', pic: 'gate', lvl: 10, kind: 'gate', ult: true, tags: ['minion', 'demon', 'fire', 'spell', 'area', 'rift'], dmg: 'fire', minion: 'imp', max: 12, cost: 0, cast: .9, wait: 55, mult: 1, per: .28, range: 11, blast: 3.6, dur: 12, every: .5, ail: { burn: .3 }, what: 'For 12 s the gate stands open. Everything near it burns, and every second one more imp climbs out.', ups: [
    up('long', 'Propped Open', 2, r => `${r * 3} s longer`, r => [{ s: 'dur', op: 'add', v: r * 3 }]),
    up('crowd', 'A Long Queue', 2, r => `${r * 40}% more imps climb out`, r => [{ f: 'gateFast', v: r * .4 }]),
    up('boss', 'And Their Boss', 1, () => 'A Bound Demon comes out first and stays until the gate shuts', () => [{ f: 'gateFiend', v: 1 }]),
    up('soon', 'Old Friends', 3, r => `Ready ${r * 5} s sooner`, r => [{ s: 'wait', op: 'add', v: -r * 5 }])] },
};
