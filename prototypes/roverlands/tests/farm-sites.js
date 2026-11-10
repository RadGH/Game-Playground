// The Wayfare County farm belt (seed 7) as the farming tests see it: the plots, the yard, the market and the depots,
// copied from generateWorld({ seed: 7, map: 'county' }).sites so the tests need not build the world. Shared by
// tests/farming.test.js and tests/farming-net.test.js.
export const FARM_SITES = {
  home: { x: -1010, z: 930, r: 20 }, flags: [], pads: [],
  farms: { plots: [
    { id: 'plot_1', x: -1328.07, z: 770.34, w: 98, h: 60, y: 28.1 }, { id: 'plot_2', x: -1199.15, z: 770.5, w: 103, h: 65, y: 28 },
    { id: 'plot_3', x: -1067.44, z: 771.95, w: 99, h: 62, y: 28.4 }, { id: 'plot_4', x: -938.5, z: 768.06, w: 102, h: 63, y: 29.2 },
    { id: 'plot_5', x: -1327.99, z: 866.21, w: 98, h: 63, y: 28.3 }, { id: 'plot_6', x: -1200.97, z: 869.57, w: 99, h: 60, y: 28.1 },
    { id: 'plot_7', x: -1068.37, z: 871.03, w: 102, h: 60, y: 28.4 }, { id: 'plot_8', x: -942.24, z: 866.2, w: 103, h: 61, y: 29.1 },
    { id: 'plot_9', x: -769.64, z: 1155.54, w: 99, h: 62, y: 28 }, { id: 'plot_10', x: -643.03, z: 1148.64, w: 101, h: 64, y: 27.9 }],
  yard: { x: -1010, z: 960, hx: 40, hz: 30, y: 28.7 }, barn: { x: -1022, z: 952, y: 28.7 } },
  places: [
    { id: 'marrow_flats_market', kind: 'market', city: 'marrow_flats', name: 'Marrow Flats Produce Market', x: -666, z: 910.44, yard: { x0: -694, z0: 892.88, x1: -638, z1: 928 } },
    { id: 'port_lindell_depot', kind: 'depot', city: 'port_lindell', name: 'Port Lindell Freight Depot', x: -338, z: -28.04, yard: { x0: -365, z0: -46.08, x1: -311, z1: -10 } },
    { id: 'highgate_depot', kind: 'depot', city: 'highgate', name: 'Highgate Freight Depot', x: 271, z: -860.36 }],
};
