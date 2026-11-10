// The Rustwild (Wayfare County, seed 7) as the combat tests see it: the zone outline, the gate, the gate garage and
// the five raider camps, copied from generateWorld({ seed: 7, map: 'county' }).sites.rustwild so the tests need not
// build the world. The height grid is left out (the raiders then keep their camps' heights). Used by
// tests/combat.test.js and tests/combat-net.test.js.
export const RUST_SITES = {
  home: { x: -1010, z: 930, r: 20 }, flags: [], pads: [],
  rustwild: {
    name: 'Rustwild', poly: [[470, -260], [1536, -260], [1536, -1536], [860, -1536], [620, -1180], [470, -700]], gate: { x: 1060, z: -300 },
    garage: { x: 1029.98, z: -187.95, y: 32.1, yaw: 2.88, name: 'Rustwild Gate Garage', r: 10 },
    camps: [
      { id: 'camp_redcut', name: 'Redcut Camp', x: 780.18, z: -615.01, y: 30.7, r: 24 },
      { id: 'camp_scrapper', name: 'Scrapper Hollow', x: 1157.75, z: -544.68, y: 76.7, r: 24 },
      { id: 'camp_dustjaw', name: 'Dustjaw Camp', x: 1386.32, z: -905.11, y: 61, r: 24 },
      { id: 'camp_ironbluff', name: 'Ironbluff Camp', x: 939.13, z: -1183.08, y: 61.1, r: 24 },
      { id: 'camp_saltpan', name: 'Saltpan Camp', x: 1189.91, z: -1312.23, y: 30.8, r: 24 },
    ],
  },
};
