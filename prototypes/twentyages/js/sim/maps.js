// The maps to choose from. A made one has its land in data/maps/<id>.json; the random one is made by js/sim/land.js from a few choices and a seed.
// The choice of map and the choice of rules are separate.
export const MAPS = {
  'first-land': { name: 'The First Land', what: 'The original land: the fortress in the south-west, two camps, 86 wild places' },
  random: { name: 'Random land', what: 'A new land each time: choose its shape, size, climate and fortress', random: true },
};
