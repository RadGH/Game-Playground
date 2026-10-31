// The small custom world, written by hand (PLAN §2): a 3,072 m square, two towns about 2.3 km apart, one road between
// them and one river under that road. Plain data, so the page, a Worker, a Node room and the tests all read the same
// thing with the same import. js/world/build-world.js turns it into the world contract.
//
// Coordinates: x east, z south, y up, metres, centre of the map at 0, 0. Offsets in a town are metres from its centre
// before `turn` (radians) is applied. Node and edge ids are names, never coordinates (PLAN §2 "Positions").
//
// styles[row][col] = what stands on a block: shops, houses, flats, civic (one big building), park.
// skip = street pieces left out, written `<col>,<row>-<col>,<row>` between two crossings.

export const FIRST_MAP = {
  id: 'first-county',
  zone: 'first-county',
  seed: 1907,
  size: 3072,
  cell: 4,
  lane: { halfW: 3.8, offset: 1.9, pavement: 2.4 },
  speed: { town: 11, country: 20, turn: 6.5 },
  river: {
    name: 'River Wend', level: 2, halfW: 16, bank: 14,
    pts: [[-40, -1560], [120, -1160], [-30, -760], [130, -420], [70, -170], [70, -20], [70, 130], [170, 420], [20, 820], [140, 1200], [60, 1560]],
  },
  bridge: { name: 'Wend Bridge', deck: 7.5 },
  towns: [
    {
      id: 'oddhaven', name: 'Oddhaven', x: -1165, z: 110, y: 12, turn: 0,
      xs: [-136, -46, 46, 136], zs: [-112, -36, 40, 118], skip: ['0,0-0,1'],
      styles: [['houses', 'shops', 'flats'], ['shops', 'park', 'shops'], ['houses', 'civic', 'houses']],
    },
    {
      id: 'brackenford', name: 'Brackenford', x: 1120, z: -130, y: 9, turn: 0.32,
      xs: [-126, -38, 58, 132], zs: [-118, -30, 52, 124], skip: ['3,0-3,1', '1,3-2,3'],
      styles: [['flats', 'houses', 'houses'], ['civic', 'shops', 'park'], ['shops', 'houses', 'flats']],
    },
  ],
  // the one road between the towns. `via` is the rough line; the straight run past the river is what the bridge sits on.
  links: [
    { id: 'county-road', name: 'County Road', from: 'oddhaven:3,1', to: 'brackenford:0,2',
      via: [[-850, 40], [-640, 170], [-340, 60], [-130, -20], [270, -20], [560, -170], [800, -60]] },
  ],
  trees: { count: 2400, street: 40 },
};
