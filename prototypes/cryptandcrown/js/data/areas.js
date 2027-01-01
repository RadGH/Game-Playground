// The places of the campaign, in walking order. Fixed: the order, the town, the way-stones. By chance: side paths, rooms, who waits there.
export const AREAS = {
  camp: { name: 'The Camp', kind: 'camp', size: [48, 44], mood: 'camp', exits: [] },   // behind the title and the hero select; nobody plays here
  stonewell: { name: 'Stonewell', town: 1, way: 1, kind: 'town', size: [84, 64], mood: 'dusk', music: 'town', exits: ['oldroad'] },
  oldroad: { name: 'The Old Road', act: 1, lvl: [1, 4], way: .55, kind: 'moor', size: [270, 76], mood: 'evening', packs: 44, foes: { shambler: 5, graverat: 3, crow: 2, hound: 2, boneshot: 1 }, big: ['gravedigger'], rares: 3, magics: 8, chests: 7, shrines: 2, exits: ['stonewell', 'burialfield'], say: 'The road to the burial field. Nobody has come back along it for nine days.' },
  burialfield: { name: 'Burial Field', act: 1, lvl: [4, 7], way: .3, kind: 'graves', size: [190, 130], mood: 'night', packs: 56, foes: { bonewalker: 5, shambler: 3, boneshot: 2, graverat: 2, bloater: 1, candleman: 1, shade: 1 }, big: ['gravedigger', 'bonepriest'], rares: 5, magics: 10, chests: 8, shrines: 2, exits: ['oldroad', 'crypt1'], say: 'Every grave is open, and every one from the inside.' },
  crypt1: { name: 'The Lower Crypt', floor: 1, act: 1, lvl: [7, 8], kind: 'crypt', size: [116, 116], mood: 'crypt', packs: 42, foes: { bonewalker: 5, shield: 2, boneshot: 2, shade: 2, candleman: 2, graverat: 2 }, big: ['bonepriest'], rares: 3, magics: 6, chests: 6, shrines: 1, exits: ['burialfield', 'crypt2'], say: 'Somebody is ringing a bell down there.' },
  crypt2: { name: 'The Bell Hall', floor: 2, act: 1, lvl: [8, 9], kind: 'crypt', size: [100, 100], mood: 'crypt', packs: 26, foes: { bonewalker: 4, shield: 3, boneshot: 2, shade: 2, candleman: 2, bonepriest: 1 }, big: ['bonepriest'], rares: 3, magics: 5, chests: 5, shrines: 1, boss: 'bellwarden', exits: ['crypt1'], way: 0 },
};
for (const k in AREAS) AREAS[k].id = k;
export const ROUTE = ['stonewell', 'oldroad', 'burialfield', 'crypt1', 'crypt2'];
// The story of act 1, step by step: what it says on the right of the screen and what counts
export const QUESTS = [
  { id: 'road', name: 'Nine Days of Silence', giver: 'reeve', todo: 'Follow the Old Road to the Burial Field', done: { reach: 'burialfield' }, say: 'You have legs and something to hit with. Good. The gravekeepers went out nine days ago. Go and see why none of them came back.', give: { gold: 60, web: 1 } },
  { id: 'graves', name: 'From the Inside', giver: 'reeve', todo: 'Put the three diggers of the Burial Field to rest', done: { kill: 'marked', area: 'burialfield', n: 3 }, say: 'Open from the inside? Then the three who dug them are up as well. They were good men. Be quick about it.', give: { gold: 120, skill: 1 } },
  { id: 'bell', name: 'The Bell Below', giver: 'reeve', todo: 'Find who rings the bell under the crypt', done: { kill: 'bellwarden' }, say: 'We hear it at night. A bell, under the hill, where there is no tower. Make it stop.', give: { gold: 400, web: 2, skill: 1, item: 'rare' } },
  { id: 'crown', name: 'A Piece of Gold', giver: 'reeve', todo: 'Show the reeve what the Warden carried', done: { talk: 'reeve' }, say: 'That is the king’s crown. A piece of it. Somebody broke it and handed it round among the dead. If there is one piece, there are more.', give: { gold: 200 } },
];
