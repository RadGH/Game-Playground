// Girderfall — the jobs of chapters 2 to 6, written as code and merged into data/levels.json (which stays the file the
// game reads; chapter 1's ten jobs are kept as they are). Run it after changing a site here, then tools/tune-pars.mjs
// (budgets and star lines from what the test plans spend) and tools/render-cards.mjs (the pictures).
//   node prototypes/girderfall/tools/make-levels.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VEHICLES_ON } from '../js/rules/vehicles.js';
import { ACTS, CHAPTERS2, JOBS2 } from './act2.mjs';            // R5: Act 2 (tools/act2.mjs)
const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'levels.json');
const book = JSON.parse(readFileSync(FILE, 'utf8'));
const old = Object.fromEntries(book.jobs.map(j => [j.id, j]));

const CHAPTERS = [
  { id: 'first', name: 'First Jobs', blurb: 'Glass towers, chimneys, a cannon, cutters, ropes and a crane: the trade, one job at a time.', art: 'glasstower' },
  { id: 'glass', name: 'Glass Quarter', blurb: 'Six jobs made of glass. Showrooms, an atrium, a needle and a crystal crown: nothing here comes down quietly.', art: 'glass-crown', brings: 'The cannon, and a lot of glass' },
  { id: 'dock', name: 'Docklands', blurb: 'A customs house, silos and a gantry on the old quay. The machines arrive: drive them in, or use the charges.', art: 'dock-silos', brings: 'Excavator, bulldozer and dump truck', plain: { blurb: 'Sheds, silos and a steel gantry on the old quay: round shells and long trusses.', brings: 'Silos and steel trusses' } },
  { id: 'yard', name: 'Rail Yards', blurb: 'Bridges, a water tower, engine sheds. The high-reach excavator breaks and cuts from the ground.', art: 'yard-water', brings: 'Breaker and shears', plain: { blurb: 'Bridges, a water tower, an engine shed and a viaduct: spans that only rest on their piers.', brings: 'Bridges on piers' } },
  { id: 'stad', name: 'Stadium Quarter', blurb: 'A big stand under its cantilever roof, a car park, floodlight masts. The high-reach excavator\'s shears for the steel, and a ball crane on tracks.', art: 'stad-stand', brings: 'Ball crane, and the shears on a big stand', plain: { blurb: 'Stands, a car park, floodlight masts and a ring of concrete sixteen blocks round.', brings: 'Lattice masts' } },
  { id: 'power', name: 'Power Station', blurb: 'Cooling towers, chimneys and the turbine hall: the big shapes, the excavator\'s shears for the steel and a tower crane for the concrete.', art: 'power-cooling', brings: 'Shears and tower cranes', plain: { brings: 'Cooling towers' } },
  { id: 'sky', name: 'Skyline', blurb: 'High-rises, up to fifty storeys, with neighbours close by. Cut low and stand well back.', art: 'sky-crown', brings: 'Skyscrapers' },
  { id: 'mach', name: 'Machine Yard', blurb: 'Six jobs for the whole fleet: drive in and break it all with the machines, or blow it up the regular way.', art: 'mach-fleet', brings: 'The whole fleet' },
];
const brickHouse = (id, name, at, size, more = {}) => ({ id, name, role: 'target', strength: 0.8, ...more.def, modules: [{ kind: 'house', at, size, storeys: 1, height: 3, wall: 'brick', floor: 'wood', roof: 'wood', pitch: 1.6, panel: 2.2, ...more }] });
const stack = (id, name, at, height, more = {}) => ({ id, name, role: 'target', ...more.def, modules: [{ kind: 'stack', at, side: 2.7, thick: 0.6, course: 1.2, height, taper: 0.03, material: 'brick', ...more }] });
const tower = (id, name, at, size, storeys, more = {}) => ({ id, name, role: more.role || 'target', strength: 2, modules: [{ kind: 'tower', at, size, storeys, height: 3.4, detail: 3, segment: 4, ...more.mod }, ...(more.top || [])] });
const below = (building, line, allow = 0.12) => ({ type: 'below', building, line, allow });
const wreck = (building, allow = 0.3) => ({ type: 'wreck', building, allow });
const keep = (building, k = 0.85) => ({ type: 'protect', building, keep: k });

const CUSTOMS = { id: 'dock-shed', plain: { brief: 'Seven storeys of brick on a steel frame, and its clock tower. Cutters along the quay side of the ground floor fold it on to the quay; two charges at the foot of the tower.' }, chapter: 'dock', name: 'The Customs House', brief: 'Seven storeys of brick on a steel frame, and its clock tower. Drive the excavator round and cut the steel with the shears, or cut it with cutters and charge the foot of the tower.', look: 'golden', half: 40,
  site: { buildings: [
    { id: 'customs', name: 'the customs house', role: 'target', strength: 1.2, modules: [{ kind: 'frame', at: [-14, -5], bays: [5, 2], bay: [4.5, 5], storeys: 7, height: 3.4, skin: 'brick', columnWidth: 0.45, beamDepth: 0.36, bands: true, cornice: true },
      // the loading dock along the back: a concrete platform and its steps
      { kind: 'parts', parts: [{ m: 'concrete', at: [-2.75, 0.5, 6.1], size: [21.5, 1, 1.9], tag: 'dock' }, { m: 'concrete', at: [-14.1, 0.25, 6.1], size: [1.2, 0.5, 1.9], tag: 'dock' }] }] },
    { id: 'clock', name: 'the clock tower', role: 'target', modules: [{ kind: 'stack', at: [11.4, 0], side: 3.8, thick: 0.6, course: 1.2, height: 30, taper: 0.02, material: 'brick', clock: 0.84, cap: true }] }],
    vehicles: [{ id: 'digger', kind: 'excavator', at: [-24, -12], angle: 0 }] },
  goals: [below('customs', 6, 0.15), below('clock', 8, 0.15)], tools: { cutter: 12, charge: 4 }, camera: { yaw: 0.55, pitch: 0.2, cardZoom: 0.95, cardPitch: 0.12 },
  coach: [{ when: 'start', text: 'Tap the excavator to drive it: boom on a column, hold Work. Or place cutters instead.' }] };

// R3 (owner 12-25: "the vehicle can't really turn and that vehicle again seems like a poor choice for the building"):
// North Stand rebuilt as a real stand, for the high-reach excavator. Eight steel frames, 4 m apart, each a stepped raker
// (one steel segment per row of terracing, each overlapping the next) on a short column and the tall back column; seven
// rows of concrete terrace units between the frames with seats on them; a cantilever roof of steel girders on two rows of
// 14 m columns (front row under the terrace's top, back row behind it), purlins and sheeting, its lip 6.5 m out over the
// front rows. Two lattice floodlight pylons behind the corners, each with a lamp head. The pitch is to the south (-z).
const STAND = { lines: 8, gap: 4, rows: 7, x0: -14 };
function northStand() {
  const { lines, gap, rows, x0 } = STAND, parts = [], top = r => 0.6 + 0.85 * r, zc = r => -8 + 2 * r;
  for (let i = 0; i < lines; i++) {
    const x = x0 + i * gap;
    // the raker: one segment per row; the top one runs on back to the tall column
    for (let r = 0; r < rows; r++) {
      const y1 = top(r), y0 = r <= 1 ? 0 : y1 - 1.2, z0 = zc(r) - 1, z1 = r === rows - 1 ? 5.4 : zc(r) + 1;
      parts.push({ m: 'steel', at: [x, (y0 + y1) / 2, (z0 + z1) / 2], size: [0.4, y1 - y0, z1 - z0], tag: 'raker' });
    }
    // a short column under row 3: the upper tier (rows 4-6) hangs between it and the tall column, as the real ones do
    for (const r of [3]) { const h = top(r) - 1.2; parts.push({ m: 'steel', at: [x, h / 2, zc(r)], size: [0.45, h, 0.45], tag: 'column' }); }
    // the tall columns (front row through the terrace's back, back row behind it), each in two lengths
    for (const [z, w] of [[5.6, 0.5], [8.6, 0.45]]) for (const [y0, y1] of [[0, 7], [7, 14]]) parts.push({ m: 'steel', at: [x, (y0 + y1) / 2, z], size: [w, y1 - y0, w], tag: 'column' });
    // the roof girder in one length: the cantilever out over the seats, held down by its back span over the back column
    parts.push({ m: 'steel', at: [x, 14.4, (-6.5 + 8.85) / 2], size: [0.4, 0.8, 8.85 + 6.5], tag: 'girder', keep: 8 });
  }
  for (let j = 0; j < lines - 1; j++) {
    const x = x0 + j * gap + gap / 2;
    // terrace units (precast concrete), resting half on each raker
    for (let r = 0; r < rows; r++) parts.push({ m: 'concrete', at: [x, top(r) + 0.15, zc(r)], size: [gap - 0.02, 0.3, 1.9], tag: 'terrace', keep: 4,
      decor: [0, 1, 2, 3, 4, 5].map(k => ({ kind: (r === 2 || r === 5) && (k === 2 || k === 3) ? 'seatAlt' : 'seat', at: [x - 1.55 + k * 0.62, top(r) + 0.3 + 0.24, zc(r) + 0.35], size: [0.5, 0.48, 0.5] })) });
    // purlins across the girders, and the roof sheets on them
    for (const z of [-6.2, -2, 2, 6, 8.6]) parts.push({ m: 'steel', at: [x, 14.925, z], size: [gap, 0.25, 0.25], tag: 'purlin' });
    for (const [z0, z1] of [[-6.5, -2], [-2, 2], [2, 6], [6, 8.85]]) parts.push({ m: 'steel', at: [x, 15.08, (z0 + z1) / 2], size: [gap - 0.02, 0.06, z1 - z0 - 0.02], tag: 'roof', keep: 4 });
  }
  return parts;
}
// a lattice floodlight pylon (steel), with its lamp head facing the pitch
const pylon = (id, name, x) => ({ id, name, role: 'target', modules: [{ kind: 'frame', at: [x - 1.2, 8.6], bays: [1, 1], bay: [2.4, 2.4], storeys: 8, height: 3, columnWidth: 0.32, beamDepth: 0.24, beamWidth: 0.2, slab: 0.12, skin: null, dress: false },
  { kind: 'parts', parts: [{ m: 'steel', at: [x, 25.2, 8.6], size: [5.2, 2.6, 0.16], tag: 'lamps', decor: [0, 1, 2, 3].flatMap(c => [0, 1, 2].map(r => ({ kind: 'lamp', at: [x - 1.95 + c * 1.3, 24.35 + r * 0.85, 8.47], size: [1.05, 0.62, 0.1] }))) }] }] });
const STAND_JOB = { id: 'stad-stand', plain: { brief: 'A big raked stand on steel frames under a cantilever roof, and two floodlight pylons. Cut the tall columns behind it and the roof and the top rows fold on to the terraces.', coach: undefined }, chapter: 'stad', name: 'North Stand', brief: 'A big raked stand on steel frames under a cantilever roof, and two floodlight pylons. Drive the high-reach excavator round the back and cut the tall columns with the shears, or put cutters on them.', look: 'golden', half: 44,
  site: { buildings: [{ id: 'stand', name: 'the stand', role: 'target', strength: 1, modules: [{ kind: 'parts', parts: northStand() }] }, pylon('west', 'the west pylon', -19), pylon('east', 'the east pylon', 19)],
    vehicles: [{ id: 'digger', kind: 'excavator', at: [-26, 18], angle: 0 }] },
  goals: [wreck('stand', 0.45), below('west', 9, 0.15), below('east', 9, 0.15)], tools: { cutter: 24 }, camera: { yaw: 2.45, pitch: 0.22, cardZoom: 1, cardPitch: 0.16 },
  coach: [{ when: 'start', text: 'Tap the excavator, drive round the back: shears on a tall column, hold Work. Or use cutters.' }] };

const JOBS = [
  // ---------------------------------------------------------------- Docklands: the bulldozer, the dump truck
  // R2: the old one-storey Customs Shed (a bulldozer job) became the Customs House: six storeys of brick on a steel
  // frame and a clock tower, the high-reach excavator's shears for the steel (or cutters, and charges for the tower)
  CUSTOMS,
  { id: 'dock-row', plain: { brief: 'Three stores in a row, all to go. Each roof rests on every solid wall panel that reaches the ground.', tools: { charge: 21 } }, chapter: 'dock', name: 'Bonded Row', brief: 'Three stores in a row, all to go. Take the bulldozer through them, or charge the foot of every wall.', look: 'golden', half: 36,
    site: { buildings: [brickHouse('a', 'the first store', [-20, -4], [9, 8], { height: 3.6 }), brickHouse('b', 'the middle store', [-4.5, -4], [9, 8], { height: 4.2, pitch: 2 }), brickHouse('c', 'the last store', [11, -4], [9, 8], { height: 3.6 })], vehicles: [{ id: 'dozer', kind: 'dozer', at: [-30, -1.6], angle: 0 }] },
    goals: [wreck('a', 0.35), wreck('b', 0.35), wreck('c', 0.35)], tools: { charge: 21 }, camera: { yaw: 0.35, pitch: 0.34 },
    coach: [{ when: 'start', text: 'Tap the bulldozer to drive it through the walls. Or charge the foot of the walls.' }] },
  { id: 'dock-silos', chapter: 'dock', name: 'Grain Silos', brief: 'Three concrete silos. A shell stands on what is left of its foot: take out more than half of it, on the side it should fall.', look: 'golden', half: 36,
    site: { buildings: [-10, 0, 10].map((x, i) => ({ id: `silo${i + 1}`, name: ['the first silo', 'the middle silo', 'the last silo'][i], role: 'target', strength: 0.15, tough: 0.2, modules: [{ kind: 'ring', at: [x, 0], sides: 8, radius: 3.1, thick: 0.5, course: 2, height: 18, material: 'concrete', lid: true }] })) },
    goals: [below('silo1', 6, 0.15), below('silo2', 6, 0.15), below('silo3', 6, 0.15)], tools: { charge: 16, blast: 1 }, camera: { yaw: 0.55, pitch: 0.2 } },
  { id: 'dock-gantry', chapter: 'dock', name: 'The Gantry', brief: 'A loading bridge between two steel towers. Eight legs, eight cutters: a line across them does it in one go.', look: 'golden', half: 36,
    site: { buildings: [{ id: 'gantry', name: 'the gantry', role: 'target', strength: 1.6, modules: [
      { kind: 'frame', at: [-13, -2], bays: [1, 1], bay: [4, 4], storeys: 5, height: 3.2, skin: null, dress: false }, { kind: 'frame', at: [9, -2], bays: [1, 1], bay: [4, 4], storeys: 5, height: 3.2, skin: null, dress: false },
      { kind: 'truss', at: [-8.8, -2], length: 17.6, width: 4, depth: 3, panels: 4, base: 12.9 }] }] },
    goals: [wreck('gantry', 0.3)], tools: { cutter: 8 }, camera: { yaw: 0.3, pitch: 0.2 } },
  { id: 'dock-quay', machinesOnly: true, chapter: 'dock', name: 'Clear the Quay', brief: 'The stack must not touch the harbour office, and the quay road must be open again tonight. Fell it along the quay with the charges, or across the road and clear it with the truck and the bulldozer.', look: 'dusk', half: 38,
    site: { buildings: [stack('stack', 'the stack', [0, 5], 12), { ...brickHouse('office', 'the harbour office', [-5, 10], [10, 6], { storeys: 2 }), role: 'protect' }],
      zones: [{ id: 'road', name: 'the quay road', min: [-26, -9], max: [26, -1] }],
      vehicles: [{ id: 'truck', kind: 'truck', at: [-24, -5], angle: 0 }, { id: 'dozer', kind: 'dozer', at: [22, -5], angle: 180 }] },
    goals: [below('stack', 4, 0.1), keep('office', 0.9), { type: 'clear', building: 'road', allow: 12 }], tools: { charge: 4 }, camera: { yaw: 0.25, pitch: 0.42 } },
  { id: 'dock-cold', plain: { brief: 'Four floors of concrete and brick, and a tower crane with a ball. Swing low, at the columns.' }, chapter: 'dock', name: 'Cold Store', brief: 'Four floors of concrete and brick. Swing the tower crane\'s ball at the columns, or charge a whole floor of them.', look: 'golden', half: 38,
    site: { buildings: [{ id: 'store', name: 'the cold store', role: 'target', strength: 0.7, modules: [{ kind: 'frame', at: [-5, -4], bays: [3, 2], bay: [4.5, 4], storeys: 4, height: 3.4, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.4, dress: false }] }],
      cranes: [{ id: 'crane', at: [-15, -11], height: 25, reach: 16, maxReach: 26, angle: -50, rope: 20, ball: 2.2, mass: 9000 }] },
    goals: [below('store', 4.5, 0.15)], tools: { charge: 14 }, camera: { yaw: 0.5, pitch: 0.28 } },

  // ---------------------------------------------------------------- Rail Yards: the high-reach excavator
  { id: 'yard-works', plain: { brief: 'Concrete and brick, three floors. Charges on one floor of columns, and the floors above come down on it.', tools: { charge: 12 }, coach: undefined }, chapter: 'yard', name: 'Signal Works', brief: 'Concrete and brick, three floors. Hammer the columns with the excavator, or charge a whole floor of them.', look: 'day', half: 34,
    site: { buildings: [{ id: 'works', name: 'the works', role: 'target', strength: 0.8, modules: [{ kind: 'frame', at: [3, -4], bays: [2, 2], bay: [4.5, 4], storeys: 3, height: 3.4, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.4, dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-9, 0], angle: 0 }] },
    goals: [below('works', 4, 0.15)], tools: { charge: 12 }, camera: { yaw: 0.45, pitch: 0.28 },
    coach: [{ when: 'start', text: 'Tap the excavator to drive it. Put the end of the boom on a column and hold Work.' }] },
  { id: 'yard-water', plain: { brief: 'A concrete tank on four steel legs. Cut the two legs on one side and it tips that way.', tools: { cutter: 3 } }, chapter: 'yard', name: 'Water Tower', brief: 'A concrete tank on steel legs. Cut the two legs on one side, with the excavator\'s shears or two cutters.', look: 'golden', half: 34,
    site: { buildings: [{ id: 'tank', name: 'the water tower', role: 'target', modules: [{ kind: 'frame', at: [-2.5, -2.5], bays: [1, 1], bay: [5, 5], storeys: 4, height: 3.5, skin: null, dress: false }, { kind: 'ring', at: [0, 0], base: 14.4, sides: 8, radius: 3.3, thick: 0.4, course: 2.5, height: 5, material: 'concrete', floor: true, lid: true }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-14, 0], angle: 0 }] },
    goals: [below('tank', 7, 0.15)], tools: { cutter: 3 }, camera: { yaw: 0.6, pitch: 0.18 } },
  { id: 'yard-bridge', chapter: 'yard', name: 'Footbridge', brief: 'A steel footbridge over the tracks, resting on two concrete piers. Charge a pier and the span comes down, or cut the span in two with the excavator\'s shears.', look: 'day', half: 36,
    site: { buildings: [{ id: 'bridge', name: 'the footbridge', role: 'target', strength: 3, rests: true, modules: [{ kind: 'truss', at: [-12, -1.6], length: 24, width: 3.2, depth: 3, panels: 6, base: 7.2 }] },
      { id: 'piers', name: 'the piers', role: 'target', modules: [{ kind: 'parts', parts: [{ m: 'concrete', at: [-11.2, 3.5, 0], size: [1.6, 7, 4.4], tag: 'pier' }, { m: 'concrete', at: [11.2, 3.5, 0], size: [1.6, 7, 4.4], tag: 'pier' }] }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [0, -14], angle: 90 }] },
    goals: [wreck('bridge', 0.35)], tools: { charge: 4 }, camera: { yaw: 0.2, pitch: 0.24 } },
  { id: 'yard-shed', plain: { brief: 'A steel frame under brick. The brick holds it up as much as the steel: cutters for the columns, charges for the walls.', tools: { cutter: 12, charge: 8 } }, chapter: 'yard', name: 'Engine Shed', brief: 'A steel frame under brick. The excavator\'s shears for the columns and its breaker for the walls, or cutters and charges.', look: 'golden', half: 36,
    site: { buildings: [{ id: 'shed', name: 'the engine shed', role: 'target', strength: 2.4, modules: [{ kind: 'frame', at: [-2, -4], bays: [3, 2], bay: [4, 4], storeys: 2, height: 3.4, skin: 'brick', dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-14, 0], angle: 0 }] },
    goals: [wreck('shed', 0.3)], tools: { cutter: 12, charge: 8 }, camera: { yaw: 0.5, pitch: 0.3 } },
  { id: 'yard-box', chapter: 'yard', name: 'Signal Box', brief: 'One charge. The stack comes down; the signal box beside it stays.', look: 'dusk', half: 30,
    site: { buildings: [stack('stack', 'the stack', [0, 0], 19.2), { ...brickHouse('box', 'the signal box', [5.5, -2.5], [5, 5], { storeys: 2, height: 2.6 }), role: 'protect' }] },
    goals: [below('stack', 5, 0.1), keep('box', 0.9)], tools: { charge: 1 }, camera: { yaw: 0.4, pitch: 0.22 } },
  { id: 'yard-viaduct', chapter: 'yard', name: 'The Viaduct', brief: 'Two spans on three piers. Charge the piers and the deck follows, or cut both spans with the excavator\'s shears.', look: 'golden', half: 40,
    site: { buildings: [{ id: 'piers', name: 'the piers', role: 'target', modules: [{ kind: 'parts', parts: [-15, 0, 15].map(x => ({ m: 'concrete', at: [x, 4.5, 0], size: [1.8, 9, 5.4], tag: 'pier' })) }] },
      { id: 'deck', name: 'the deck', role: 'target', strength: 3, rests: true, modules: [{ kind: 'truss', at: [-15.6, -2.2], length: 15.5, width: 4.4, depth: 3.2, panels: 4, base: 9.2 }, { kind: 'truss', at: [0.1, -2.2], length: 15.5, width: 4.4, depth: 3.2, panels: 4, base: 9.2 }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-6, -15], angle: 90 }] },
    goals: [below('piers', 5, 0.35), wreck('deck', 0.3)], tools: { charge: 6, blast: 1 }, camera: { yaw: 0.25, pitch: 0.2 } },

  // ---------------------------------------------------------------- Stadium Quarter: the excavator's shears on a big stand, the ball crane on tracks
  STAND_JOB,
  { id: 'stad-park', chapter: 'stad', name: 'Car Park', brief: 'Four open decks of concrete. Charge a whole floor of columns and they stack up like plates, or hammer them one by one with the excavator.', look: 'day', half: 38,
    site: { buildings: [{ id: 'park', name: 'the car park', role: 'target', modules: [{ kind: 'frame', at: [-9, -6], bays: [3, 2], bay: [6, 6], storeys: 4, height: 3, column: 'concrete', beam: 'concrete', skin: null, open: [0, 1, 2, 3], columnWidth: 0.5, beamWidth: 0.34, beamDepth: 0.4, dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-21, 0], angle: 0 }] },
    goals: [wreck('park', 0.25)], tools: { charge: 14, blast: 1 }, camera: { yaw: 0.6, pitch: 0.24 } },
  { id: 'stad-masts', chapter: 'stad', name: 'Floodlight Masts', brief: 'Four lattice masts and a tight purse: two cutters each, no more.', look: 'dusk', half: 38,
    site: { buildings: [-18, -6, 6, 18].map((x, i) => ({ id: `mast${i + 1}`, name: `mast ${i + 1}`, role: 'target', modules: [{ kind: 'frame', at: [x - 1.3, -1.3], bays: [1, 1], bay: [2.6, 2.6], storeys: 9, height: 3, columnWidth: 0.3, beamDepth: 0.24, beamWidth: 0.2, slab: 0.12, skin: null, dress: false }] })) },
    goals: [1, 2, 3, 4].map(i => below(`mast${i}`, 9, 0.15)), tools: { cutter: 8 }, camera: { yaw: 0.25, pitch: 0.2 } },
  { id: 'stad-hall', plain: { brief: 'Two floors of brick. Charges low on the walls, all round.', tools: { charge: 8 }, coach: undefined }, chapter: 'stad', name: 'Ticket Hall', brief: 'Two floors of brick. Drive the ball crane up and swing it through, or charge the walls low all round.', look: 'golden', half: 36,
    site: { buildings: [brickHouse('hall', 'the ticket hall', [-2, -3.5], [9, 7], { storeys: 2 })], vehicles: [{ id: 'ball', kind: 'crawler', at: [-18, 0], angle: 0 }] },
    goals: [wreck('hall', 0.3)], tools: { charge: 8 }, camera: { yaw: 0.5, pitch: 0.3 },
    coach: [{ when: 'start', text: 'Tap the ball crane to drive it. Stop with the end of the boom over the wall, then Swing.' }] },
  { id: 'stad-gap', chapter: 'stad', name: 'Between the Stands', brief: 'The old press tower stands between two stands that stay. There is only one way for it to fall.', look: 'dusk', half: 36,
    site: { buildings: [{ id: 'press', name: 'the press tower', role: 'target', modules: [{ kind: 'frame', at: [-2.2, -2.2], bays: [1, 1], bay: [4.4, 4.4], storeys: 9, height: 3.2, skin: 'glass' }] },
      { ...brickHouse('west', 'the west stand', [-13, -5], [7, 10], { storeys: 2 }), role: 'protect' }, { ...brickHouse('east', 'the east stand', [6, -5], [7, 10], { storeys: 2 }), role: 'protect' }] },
    goals: [below('press', 8, 0.12), keep('west', 0.88), keep('east', 0.88)], tools: { cutter: 4 }, camera: { yaw: 0.7, pitch: 0.24 } },
  { id: 'stad-arena', chapter: 'stad', name: 'The Arena', brief: 'A ring of concrete sixteen blocks round. Swing the ball crane through the near side and charge what still stands, or charges round the foot.', look: 'dusk', half: 42,
    site: { buildings: [{ id: 'arena', name: 'the arena', role: 'target', strength: 0.15, tough: 0.2, modules: [{ kind: 'ring', at: [4, 0], sides: 16, radius: 11, thick: 0.6, course: 2.4, height: 9.6, material: 'concrete' }] }], vehicles: [{ id: 'ball', kind: 'crawler', at: [-26, 0], angle: 0 }] },
    goals: [wreck('arena', 0.3)], tools: { charge: 16, blast: 2 }, camera: { yaw: 0.5, pitch: 0.34 , cardZoom: 1 } },

  // ---------------------------------------------------------------- Power Station: the big shapes, every machine
  { id: 'power-cooling', chapter: 'power', name: 'Cooling Tower', brief: 'Thirty-three metres of concrete shell, narrow at the waist. Open one side at the foot.', look: 'golden', half: 44,
    site: { buildings: [{ id: 'cooling', name: 'the cooling tower', role: 'target', strength: 0.6, tough: 0.2, modules: [{ kind: 'ring', at: [0, 0], sides: 12, profile: [[0, 10], [0.7, 7.3], [1, 7.9]], thick: 0.9, course: 3, height: 33, material: 'concrete' }] }] },
    goals: [below('cooling', 10, 0.15)], tools: { charge: 8, blast: 2 }, camera: { yaw: 0.5, pitch: 0.16 } },
  { id: 'power-pair', chapter: 'power', name: 'Steam Sisters', brief: 'Two smaller towers side by side. Both go.', look: 'dusk', half: 44,
    site: { buildings: [-11, 11].map((x, i) => ({ id: `tower${i + 1}`, name: i ? 'the far tower' : 'the near tower', role: 'target', strength: 0.35, tough: 0.2, modules: [{ kind: 'ring', at: [x, 0], sides: 10, profile: [[0, 7.5], [0.7, 5.4], [1, 5.9]], thick: 0.8, course: 3, height: 24, material: 'concrete' }] })) },
    goals: [below('tower1', 8, 0.15), below('tower2', 8, 0.15)], tools: { charge: 12, blast: 2 }, camera: { yaw: 0.3, pitch: 0.18 } },
  { id: 'power-hall', plain: { brief: 'A long hall of steel and glass on two rows of columns. Cut one row and it folds over.', tools: { cutter: 10 } }, chapter: 'power', name: 'Turbine Hall', brief: 'A long hall of steel and glass on two rows of columns. Cut one row and it folds over: the excavator\'s shears or a row of cutters.', look: 'golden', half: 42,
    site: { buildings: [{ id: 'hall', name: 'the turbine hall', role: 'target', modules: [{ kind: 'frame', at: [-6, -5], bays: [4, 1], bay: [6, 10], storeys: 2, height: 5, skin: 'glass', dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-18, 0], angle: 0 }] },
    goals: [wreck('hall', 0.3)], tools: { cutter: 10 }, camera: { yaw: 0.45, pitch: 0.26 } },
  { id: 'power-four', chapter: 'power', name: 'Four Chimneys', brief: 'Four stacks in a line and two charges. Make them count.', look: 'dusk', half: 44,
    site: { buildings: [-18, -7, 4, 15].map((x, i) => stack(`s${i + 1}`, ['the first stack', 'the second stack', 'the third stack', 'the last stack'][i], [x, 0], 21.6)) },
    goals: [1, 2, 3, 4].map(i => below(`s${i}`, 5, 0.25)), tools: { charge: 2 }, camera: { yaw: 0.2, pitch: 0.2 } },
  { id: 'power-boiler', plain: { brief: 'Six floors of concrete, and its chimney. The crane and its ball, and a few charges.' }, chapter: 'power', name: 'Boiler House', brief: 'Six floors of concrete, and its chimney. Swing the tower crane\'s ball at the columns, or charges on a floor of them.', look: 'golden', half: 42,
    site: { buildings: [{ id: 'boiler', name: 'the boiler house', role: 'target', strength: 1.1, modules: [{ kind: 'frame', at: [-4, -4], bays: [2, 2], bay: [4.5, 4], storeys: 6, height: 3.3, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.6, beamWidth: 0.36, beamDepth: 0.4, dress: false }] }, stack('flue', 'the flue', [11, 0], 24)],
      cranes: [{ id: 'crane', at: [-14, -10], height: 32, reach: 16, maxReach: 24, angle: -50, rope: 26, ball: 2.2, mass: 9000 }] },
    goals: [below('boiler', 5, 0.15), below('flue', 5, 0.15)], tools: { charge: 14 }, camera: { yaw: 0.5, pitch: 0.24 } },
  { id: 'power-off', chapter: 'power', name: 'Switch Off', brief: 'The last of the station: a cooling tower, the switch house and the tall stack. Everything goes: the excavator\'s shears or cutters for the switch house.', look: 'dusk', half: 48,
    site: { buildings: [{ id: 'cooling', name: 'the cooling tower', role: 'target', strength: 0.4, tough: 0.2, modules: [{ kind: 'ring', at: [-13, 0], sides: 10, profile: [[0, 8], [0.7, 5.8], [1, 6.3]], thick: 0.8, course: 3, height: 27, material: 'concrete' }] },
      { id: 'switch', name: 'the switch house', role: 'target', modules: [{ kind: 'frame', at: [3, -4], bays: [2, 2], bay: [4, 4], storeys: 3, skin: 'glass' }] }, stack('stack', 'the tall stack', [18, 0], 27.6)], vehicles: [{ id: 'digger', kind: 'excavator', at: [6, -16], angle: 90 }] },
    goals: [below('cooling', 8, 0.15), wreck('switch', 0.3), below('stack', 6, 0.15)], tools: { charge: 12, cutter: 8, blast: 2 }, camera: { yaw: 0.35, pitch: 0.2 } },

  // ---------------------------------------------------------------- Skyline: high-rises
  { id: 'sky-harbour', chapter: 'sky', name: 'Harbour House', brief: 'Twenty-four storeys of glass on four columns and a core. Cut two columns, break the core, and give it room.', look: 'golden', half: 70, tall: 82,
    site: { buildings: [tower('harbour', 'Harbour House', [-7, -7], [14, 14], 24)] },
    goals: [below('harbour', 20, 0.12)], tools: { cutter: 4, charge: 4, blast: 1 }, camera: { yaw: 0.6, pitch: 0.12 , cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'sky-sisters', chapter: 'sky', name: 'The Sisters', brief: 'Two thirty-storey towers, fourteen metres apart. One can bring down the other.', look: 'dusk', half: 80, tall: 102,
    site: { buildings: [tower('north', 'the north sister', [-20, -6], [12, 12], 30), tower('south', 'the south sister', [6, -6], [12, 12], 30)] },
    goals: [below('north', 24, 0.12), below('south', 24, 0.12)], tools: { cutter: 6, charge: 6, blast: 1 }, camera: { yaw: 0.3, pitch: 0.1 , cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'sky-needle', chapter: 'sky', name: 'Needle Court', brief: 'Thirty-six storeys between two blocks that stay. It has to go down the avenue.', look: 'golden', half: 90, tall: 122,
    site: { buildings: [tower('needle', 'the Needle', [-6, -6], [12, 12], 36), tower('west', 'the west block', [-30, -7], [14, 14], 8, { role: 'protect', mod: { detail: 8 } }), tower('east', 'the east block', [16, -7], [14, 14], 8, { role: 'protect', mod: { detail: 8 } })] },
    goals: [below('needle', 26, 0.12), keep('west', 0.85), keep('east', 0.85)], tools: { cutter: 4, charge: 3 }, camera: { yaw: 0.75, pitch: 0.1 , cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'sky-crown', chapter: 'sky', name: 'Crown Tower', brief: 'Forty-eight storeys with a crown and a spire, and the old exchange in its shadow. The exchange is not your worry.', look: 'dusk', half: 100, tall: 175,
    site: { buildings: [tower('crown', 'Crown Tower', [-8, -8], [16, 16], 40, { mod: { crown: false }, top: [{ kind: 'tower', at: [-5, -5], size: [10, 10], storeys: 8, height: 3.4, base: 136, detail: 0, segment: 4, core: [3, 3] }, { kind: 'parts', parts: [{ m: 'steel', at: [0, 169.2, 0], size: [1.2, 12, 1.2], tag: 'spire' }] }] }),
      tower('exchange', 'the exchange', [18, -8], [16, 16], 10, { role: 'rig', mod: { detail: 2 } }), tower('annex', 'the annex', [-36, -6], [12, 12], 7, { role: 'rig', mod: { detail: 2 } })] },
    goals: [below('crown', 34, 0.12)], tools: { cutter: 6, charge: 6, blast: 2 }, camera: { yaw: 0.45, pitch: 0.08 , cardZoom: 1.02, cardPitch: 0.1 } },
  { id: 'sky-fall', chapter: 'sky', name: 'The Long Fall', brief: 'Fifty storeys at the head of the avenue and three more down it. Start at the top of the street.', look: 'dusk', half: 110, tall: 175,
    site: { buildings: [tower('grand', 'the Grand', [-62, -7], [14, 14], 50), tower('second', 'the second tower', [-22, -6], [12, 12], 22), tower('third', 'the third tower', [14, -6], [12, 12], 15), tower('fourth', 'the last tower', [44, -6], [12, 12], 10, { mod: { detail: 2 } })] },
    goals: [below('grand', 34, 0.12), below('second', 16, 0.15), below('third', 12, 0.15), below('fourth', 8, 0.2)], tools: { cutter: 6, charge: 16, blast: 2 }, camera: { yaw: 0.15, pitch: 0.1 , cardZoom: 1.02, cardPitch: 0.1 } },

  // ---------------------------------------------------------------- Machine Yard: plain destruction with the machines (R1 stage 5)
  { id: 'mach-sheds', machinesOnly: true, chapter: 'mach', name: 'Timber Row', brief: 'Three timber sheds on the yard. Take the bulldozer through them end to end, or charge the foot of their walls.', look: 'day', half: 36,
    site: { buildings: [brickHouse('a', 'the first shed', [-20, -4], [9, 8], { wall: 'wood', height: 3.4 }), brickHouse('b', 'the middle shed', [-4.5, -4], [9, 8], { wall: 'wood', height: 3.8, pitch: 2 }), brickHouse('c', 'the last shed', [11, -4], [9, 8], { wall: 'wood', height: 3.4 })], vehicles: [{ id: 'dozer', kind: 'dozer', at: [-30, 0], angle: 0 }] },
    goals: [wreck('a', 0.35), wreck('b', 0.35), wreck('c', 0.35)], tools: { charge: 24 }, camera: { yaw: 0.4, pitch: 0.32 } },
  { id: 'mach-depot', machinesOnly: true, chapter: 'mach', name: 'Bus Depot', brief: 'Two floors of concrete and glass. Hammer the columns with the excavator until the roof is down, or charge a whole floor.', look: 'golden', half: 36,
    site: { buildings: [{ id: 'depot', name: 'the depot', role: 'target', strength: 0.8, modules: [{ kind: 'frame', at: [0, -5], bays: [3, 2], bay: [5, 5], storeys: 2, height: 3.8, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'glass', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.42, dress: false }] }], vehicles: [{ id: 'digger', kind: 'excavator', at: [-10, 0], angle: 0 }] },
    goals: [below('depot', 3, 0.15)], tools: { charge: 14 }, camera: { yaw: 0.5, pitch: 0.26 } },
  { id: 'mach-deck', machinesOnly: true, chapter: 'mach', name: 'Loading Deck', brief: 'A low concrete deck on a forest of columns. Only the robot fits underneath, but charges reach the columns too.', look: 'dusk', half: 34,
    site: { buildings: [{ id: 'deck', name: 'the deck', role: 'target', strength: 0.8, modules: [{ kind: 'frame', at: [-8, -2], bays: [4, 1], bay: [4, 4], storeys: 1, height: 2.8, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: null, columnWidth: 0.45, dress: false }] }], vehicles: [{ id: 'robot', kind: 'robot', at: [-14, 5.4], angle: 0 }] },
    goals: [wreck('deck', 0.35)], tools: { charge: 12 }, camera: { yaw: 0.6, pitch: 0.3 } },
  { id: 'mach-mill', machinesOnly: true, chapter: 'mach', name: 'Brick Mill', brief: 'Three floors of old brick. Swing the ball crane through wall after wall, or charge the walls and set off a big blast inside.', look: 'golden', half: 38,
    site: { buildings: [brickHouse('mill', 'the mill', [-2, -4.5], [10, 9], { storeys: 3, def: { strength: 1.5 } })], vehicles: [{ id: 'ball', kind: 'crawler', at: [-20, 0], angle: 0 }] },
    goals: [wreck('mill', 0.4)], tools: { charge: 12, blast: 1 }, camera: { yaw: 0.5, pitch: 0.24 } },
  { id: 'mach-gate', machinesOnly: true, chapter: 'mach', name: 'Gate Crasher', brief: 'Three brick kiosks across the yard road, and the weighbridge office beside it stays. Push them over with the bulldozer, or charge them.', look: 'day', half: 40,
    site: { buildings: [brickHouse('k1', 'the first kiosk', [-12, -2], [3, 4], { height: 2.6, pitch: 1 }), brickHouse('k2', 'the second kiosk', [0, -2], [3, 4], { height: 2.6, pitch: 1 }), brickHouse('k3', 'the third kiosk', [12, -2], [3, 4], { height: 2.6, pitch: 1 }), { ...brickHouse('office', 'the weighbridge office', [-4, 8], [8, 5], { height: 3 }), role: 'protect' }], vehicles: [{ id: 'dozer', kind: 'dozer', at: [-30, 0], angle: 0 }] },
    goals: [wreck('k1', 0.4), wreck('k2', 0.4), wreck('k3', 0.4), keep('office', 0.9)], tools: { charge: 12 }, camera: { yaw: 0.3, pitch: 0.32 } },
  { id: 'mach-fleet', machinesOnly: true, chapter: 'mach', name: 'The Whole Fleet', brief: 'A works, a store and a boiler house, and every machine in the yard. Pick the right one for each, or charge any of them.', look: 'dusk', half: 44,
    site: { buildings: [{ id: 'works', name: 'the works', role: 'target', strength: 0.8, modules: [{ kind: 'frame', at: [8, -16], bays: [2, 2], bay: [4.5, 4], storeys: 3, height: 3.4, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'brick', columnWidth: 0.5, beamWidth: 0.36, beamDepth: 0.4, dress: false }] },
      brickHouse('store', 'the store', [-24, 8], [9, 8], { height: 3.6 }), brickHouse('boiler', 'the boiler house', [10, 8], [9, 7], { storeys: 2 })],
      vehicles: [{ id: 'digger', kind: 'excavator', at: [-6, -12], angle: 0 }, { id: 'dozer', kind: 'dozer', at: [-34, 12], angle: 0 }, { id: 'ball', kind: 'crawler', at: [-14, 2], angle: 0 }] },
    goals: [below('works', 4, 0.15), wreck('store', 0.35), wreck('boiler', 0.4)], tools: { charge: 30 }, camera: { yaw: 0.45, pitch: 0.3 } },
];

// while the machines are off (rules/vehicles.js VEHICLES_ON): no machine on any site, a job's plain version, and the
// jobs that only work with a machine left out; with them on, the machine versions as written
const strip = ({ plain, machinesOnly, ...j }) => (VEHICLES_ON ? j : { ...j, ...(plain || {}), ...(j.site ? { site: Object.fromEntries(Object.entries(j.site).filter(([k]) => k !== 'vehicles')) } : {}) });
const live = list => list.filter(j => VEHICLES_ON || !j.machinesOnly).map(strip);
// R7 (owner 2026-12-30: "The beginning missions are too basic. The first mission should be as small glass tower"): chapter 1
// starts on glass, the cannon comes with the cottage; `after` keeps open what was open in the old order (js/save.js)
const glassy = (id, name, at, bays, storeys, more = {}) => ({ id, name, role: more.role || 'target', ...(more.strength ? { strength: more.strength } : {}), modules: [{ kind: 'frame', at, bays, bay: [3.8, 3.8], storeys, height: 3.1, column: 'concrete', beam: 'concrete', floor: 'concrete', skin: 'glass', columnWidth: 0.42, beamWidth: 0.3, beamDepth: 0.34, open: [0], ...more.mod }] });
const FIRST = [
  { id: 'glasstower', chapter: 'first', name: 'Glass Tower', brief: 'Eight storeys of glass on nine columns. Blow three on one side and it goes over that way.', look: 'golden', half: 32,
    site: { buildings: [glassy('glass', 'the glass tower', [-3.8, -3.8], [2, 2], 8)] }, goals: [below('glass', 8, 0.12)], tools: { charge: 8 }, budget: 1200, par: [900, 450], camera: { yaw: 0.7, pitch: 0.14 },
    coach: [{ when: 'start', text: 'Pick the Charge below.' }, { when: 'tool', text: 'Tap a column at the foot of the tower to stick a charge on it.' }, { when: 'placed', text: 'Put one on every column along one side, then press Detonate.' }, { when: 'armed', text: 'Still standing? Blow the next row of columns.' }] },
  { id: 'glassrow', chapter: 'first', name: 'Glass Dominoes', brief: 'Three slim glass towers in a row and charges for one. Tip the tallest into the next.', look: 'golden', half: 38,
    site: { buildings: [glassy('g1', 'the tall tower', [-15, -3.8], [1, 2], 9), { ...glassy('g2', 'the middle tower', [-8.7, -3.8], [1, 2], 8, { mod: { columnWidth: 0.36 } }), strength: 0.8 }, { ...glassy('g3', 'the last tower', [-2.4, -3.8], [1, 2], 7, { mod: { columnWidth: 0.36 } }), strength: 0.8 }] },
    goals: [below('g1', 9, 0.15), below('g2', 8, 0.2), below('g3', 8, 0.3)], tools: { charge: 6, cannon: 3 }, budget: 1100, par: [750, 450], camera: { yaw: 0.25, pitch: 0.18 } },
];
const GLASS = [
  { id: 'glass-hothouse', name: 'The Showrooms', brief: 'Two empty car showrooms, all windows, and a cannon. Go wild.', look: 'day', half: 32,
    site: { buildings: [glassy('h1', 'the front showroom', [-8, -8], [4, 1], 1, { mod: { bay: [4, 6], height: 4.4, columnWidth: 0.28, beamWidth: 0.24, beamDepth: 0.26, floor: 'wood', open: [], dress: false } }), glassy('h2', 'the back showroom', [-8, 3], [4, 1], 1, { mod: { bay: [4, 6], height: 3.6, columnWidth: 0.28, beamWidth: 0.24, beamDepth: 0.26, floor: 'wood', open: [], dress: false } })] },
    goals: [wreck('h1', 0.35), wreck('h2', 0.35)], tools: { cannon: 14, charge: 6 }, camera: { yaw: 0.5, pitch: 0.3, cardZoom: 1.1, cardPitch: 0.22 } },
  { id: 'glass-atrium', name: 'The Atrium', brief: 'Four storeys of glass, four bays wide. A big blast in the middle blows every window out at once.', look: 'golden', half: 36,
    site: { buildings: [glassy('atrium', 'the atrium', [-8, -6], [4, 3], 4, { mod: { bay: [4, 4], height: 3.4 }, strength: 1.6 })] }, goals: [below('atrium', 5, 0.15)], tools: { blast: 4, charge: 6, cannon: 4 }, camera: { yaw: 0.6, pitch: 0.24 } },
  { id: 'glass-swing', name: 'Swing Through', brief: 'Six storeys of glass and an eight-tonne ball. Tap where it should hit, tap again to let it go.', look: 'day', half: 36,
    site: { buildings: [glassy('block', 'the glass block', [-4, -4], [2, 2], 5, { mod: { bay: [4.2, 4.2], height: 3.2, open: [] } })], cranes: [{ id: 'crane', at: [-13, -10], height: 25, reach: 15, maxReach: 22, angle: -62, rope: 20, ball: 2.1, mass: 8000 }] },
    goals: [below('block', 6, 0.15)], tools: { charge: 9, cannon: 3 }, budget: 2000, par: [1000, 450], camera: { yaw: 0.5, pitch: 0.26 } },
  { id: 'glass-keep', name: "Don't Crack It", brief: 'The glass tower goes. The glass pavilion beside it stays. Send it the other way.', look: 'golden', half: 38,
    site: { buildings: [glassy('tall', 'the glass tower', [-6, -3.8], [2, 2], 9), glassy('pavilion', 'the pavilion', [13, -4], [2, 2], 2, { role: 'protect', mod: { open: [] } })] },
    goals: [below('tall', 9, 0.12), keep('pavilion', 0.9)], tools: { charge: 9, rope: 1 }, camera: { yaw: 0.15, pitch: 0.2 } },
  { id: 'glass-needle', name: 'The Needle', brief: 'Fifteen storeys on four columns, and nothing but a cannon. Shoot its legs away.', look: 'dusk', half: 52, tall: 48,
    site: { buildings: [glassy('needle', 'the needle', [-2.6, -2.6], [1, 1], 15, { mod: { bay: [5.2, 5.2], height: 3, columnWidth: 0.5 } })] }, goals: [below('needle', 12, 0.12)], tools: { cannon: 8 }, camera: { yaw: 0.7, pitch: 0.12 } },
  { id: 'glass-crown', name: 'Crystal Crown', brief: 'Twenty-two storeys of mirror glass with two glass wings at its foot. All of it goes.', look: 'golden', half: 70, tall: 76,
    site: { buildings: [tower('crown', 'the crown', [-7, -7], [14, 14], 22), glassy('east', 'the east wing', [16, -4], [2, 2], 4, { mod: { bay: [4, 4] } }), glassy('west', 'the west wing', [-24, -4], [2, 2], 4, { mod: { bay: [4, 4] } })] },
    goals: [below('crown', 20, 0.12), below('east', 6, 0.2), below('west', 6, 0.2)], tools: { charge: 16, cutter: 4, blast: 2, cannon: 6 }, camera: { yaw: 0.6, pitch: 0.12, cardZoom: 1.02, cardPitch: 0.1 } },
].map(j => ({ ...j, chapter: 'glass', bonus: true }));
const ORDER = ['glasstower', 'chimney', 'cottage', 'glassrow', 'depot', 'stacks', 'office', 'pair', 'neighbour', 'swing', 'mill', 'tower'], AFTER = { chimney: 'cottage', office: 'chimney', depot: 'office', stacks: 'depot', pair: 'stacks' };
const COTTAGE = { brief: 'A brick cottage in the way of the new road, and a cannon to try on it.', tools: { cannon: 5, charge: 5 }, coach: [{ when: 'start', text: 'Pick the Cannon below.' }, { when: 'tool', text: 'Tap a wall. It fires from where you are looking: drag to turn the view.' }, { when: 'armed', text: 'Keep firing until it is flat. Charges work too.' }] };
const kept = book.jobs.filter(j => !j.chapter || j.chapter === 'first').map(j => ({ ...j, chapter: 'first', ...(j.id === 'cottage' ? COTTAGE : {}) }));
const first = () => ORDER.map(id => { const n = FIRST.find(j => j.id === id), j = n ? tuned(n) : kept.find(k => k.id === id); return AFTER[id] ? { ...j, after: AFTER[id] } : j; });
// (budgets and star lines already tuned are kept: tools/tune-pars.mjs sets them)
// (a job's tuned numbers are kept: budget and star lines from tools/tune-pars.mjs, par time, floor and the few-explosives
// line from tools/tune-times.mjs)
const tuned = j => ({ budget: old[j.id]?.budget ?? 20000, par: old[j.id]?.par ?? [20000, 20000], ...j, ...(j.budget ? { budget: j.budget, par: j.par } : {}), ...Object.fromEntries(['parTime', 'timeFloor', 'fewTools'].filter(k => old[j.id]?.[k] != null).map(k => [k, old[j.id][k]])) });
const jobs = [...first(), ...GLASS.map(tuned), ...live(JOBS).map(tuned), ...JOBS2.map(tuned)];
// sites only the sandbox offers (no goal, no money): free to try anything on
const SANDBOX = [
  { id: 'sb-towers', name: 'Skyscraper Yard', brief: 'Three glass towers, forty-eight, thirty and twenty storeys, with the whole fleet parked at their feet.', look: 'golden', half: 90, tall: 175,
    site: { buildings: [tower('big', 'the big tower', [-26, -8], [16, 16], 48), tower('mid', 'the middle tower', [6, -24], [14, 14], 30), tower('small', 'the small tower', [8, 14], [12, 12], 20)],
      vehicles: VEHICLES_ON ? [{ id: 'digger', kind: 'excavator', at: [-12, 26], angle: -90 }, { id: 'dozer', kind: 'dozer', at: [-30, 26], angle: -60 }, { id: 'ball', kind: 'crawler', at: [30, 0], angle: 180 }, { id: 'robot', kind: 'robot', at: [-6, 10], angle: 180 }, { id: 'truck', kind: 'truck', at: [30, 30], angle: 180 }] : undefined },
    goals: [], tools: {}, camera: { yaw: 0.6, pitch: 0.1 } },
];
book.acts = ACTS; book.chapters = [...live(CHAPTERS), ...CHAPTERS2]; book.jobs = jobs; book.sandbox = SANDBOX;
writeFileSync(FILE, JSON.stringify(book, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3]'));
console.log(`${jobs.length} jobs in ${CHAPTERS.length + CHAPTERS2.length} chapters`);
