// A world where every saved field holds something other than its fresh value: the save round-trip test uses it, and
// tests/fixtures/save-v1.json was written from it once (2026-12-11, H1a) — never regenerate that file.
import { setup, loadData, flatGround } from '../helpers.mjs';
import { addContainer } from '../../js/sim/world.js';

const data = loadData();

export function busyWorld() {
  const run = setup({ seed: 77, name: 'Ridge Claim', settings: { dropGoodsOnDeath: true }, online: true, landing: [4, 1, -6], createdAt: 1765400000000, playerName: 'Rae', ground: flatGround(1) });
  run.now = 1000;
  run.do('join', { player: 'p2', name: 'Tam' });
  run.do('grant', { item: 'plank', n: 64 });
  run.do('grant', { item: 'repair_kit' });
  run.do('grant', { item: 'steel_axe' });
  run.do('move', { at: [1, 0, 1] });
  run.do('chop', { tree: 't-1', hp: 24, at: [2, 0, 1] });            // a tree part chopped
  run.now += 1000; run.do('chop', { tree: 't-sap', hp: 1, at: [1, 0, 2] }); // a felled sapling and its log
  run.now += 1300; run.do('mine', { pile: 'r-9', kind: 'iron', at: [0, 0, 2] });
  const crate = addContainer(run.state, data, { at: [1, 0, 0], size: 12 });
  run.do('bagQuickMove', { from: { c: 'bag', i: 0 }, to: crate });
  run.do('beltSelect', { slot: 'pick' });
  run.do('useBed', { bed: { id: 'bed-1', at: [9, 1, 9] } });
  run.do('die');                                                        // a sack (online, so it has an end time)
  run.wait(8000);                                                       // woken at the bed
  run.do('returnHome'); run.wait(3000);                                 // a cooldown running
  run.do('returnHome');                                                 // refused (cooldown)
  run.now += 200000; run.do('returnHome');                              // a wind-up in progress
  run.do('hurt', { amount: 15 });                                       // ... cancelled; health below full
  // H3: a base, placed things, a yard machine part-way through a batch, the workbench making something
  for (const [item, n] of [['plank', 80], ['log', 30], ['stone', 30], ['iron_ore', 4]]) run.do('grant', { item, n });
  run.do('build', { at: [14, 1.5, 14], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'] });
  run.do('build', { base: 'b' + (run.state.nextId - 1), row: [0, 0, 0, 0, 'wall', 'timber'] });
  run.do('place', { kind: 'crate', at: [6, 1, 9], yaw: 0 });
  run.do('place', { kind: 'sawmill', at: [6, 1, 12], yaw: 0.5 });
  run.do('place', { kind: 'workbench', at: [9, 1, 11], yaw: 0 });
  const crateId = Object.values(run.state.fixtures).find(f => f.kind === 'crate').id;
  run.do('bagQuickMove', { from: { c: 'bag', i: run.state.players.p1.bag.findIndex(x => x?.item === 'log') }, to: crateId });
  run.now += 100; run.do('tick');                                       // the sawmill takes a log
  run.do('grant', { item: 'log', n: 5 });
  run.do('craft', { bench: Object.values(run.state.fixtures).find(f => f.kind === 'workbench').id, recipe: 'planks', n: 3 });
  run.state.towns.landing.given = { log: 12 };
  // H10: towns — places from the realm, the Landing building tier 3 with a site up, a village with its day's stock and an
  // ask met at the Landing
  run.state.world.places = { landing: { kind: 'landing', name: 'The Landing', board: [0, 1, 0], services: { 'trading-post': [3, 1, 0] } }, town2: { kind: 'village', name: 'Pine Ford', board: [900, 1, 0], services: {} } };
  run.state.world.townLook = 'frontier-1';
  Object.assign(run.state.towns.landing, { tier: 2, build: { tier: 3, queue: ['home-9'], sites: { garage: { stage: 2, startedAt: 50, done: false } }, startedAt: 50 }, stock: { 'trading-post': { log: 40 } }, stockDay: 0, ask: { week: 0, needs: { plank: 120 }, given: { plank: 120 }, met: true, bonus: 200 }, bonusWeek: 1 });
  run.state.towns.town2 = { kind: 'village', tier: 2, given: { log: 3 }, build: null, stock: {}, stockDay: 0, ask: null, bonusWeek: null };
  // H5: a road (the foundation above laid a pad: both are state.edits)
  run.do('road', { surface: 'dirt', pts: [20, 30, 1, 40, 30, 1, 60, 30, 1] });
  // H8: a jeep with cargo, a module, a dent and a repair under way; credits spent
  run.do('grantCredits', { n: 40 });
  run.do('move', { at: [9, 1, 11] });
  const jeep = run.do('grantVehicle', { kind: 'jeep', at: [10, 1, 12], yaw: 0.5 }).find(e => e.type === 'vehicleAdded').vehicle;
  run.do('grant', { item: 'iron_bar', n: 20 }); run.do('grant', { item: 'gear_set', n: 4 });
  run.do('vehicleModule', { vehicle: jeep, module: 'tunedEngine', tier: 1 });
  run.do('bagQuickMove', { from: { c: 'bag', i: run.state.players.p1.bag.findIndex(x => x?.item === 'plank') }, to: jeep });
  run.do('vehicleHit', { vehicle: jeep, amount: 90 });
  run.do('vehicleName', { vehicle: jeep, name: 'Old Dusty' });
  run.do('repairStart', { vehicle: jeep });
  run.do('returnHome');                                                 // and one in progress again
  const p = run.state.players.p1;
  p.chips.push('backpack_frame'); p.level = 4; p.xp = 350; p.points = 3; p.blueprints.push('bicycle'); p.best = { pieces: 9, things: 3, road: 2 }; p.respecDay = 2; p.pins.push({ at: [100, 0, 100], shape: 'star', color: 2, label: 'Iron' }); p.mapHidden = ['spawns'];
  p.scanner = { tier: 2, readyAt: run.now + 4000 }; p.found.push('n-hstone-n0'); p.filling = { node: 'n-moil-n0', item: 'crude', at: [9, 1, 11], startedAt: run.now, doneAt: run.now + 5000 };   // H12
  p.weapons.ranged = 'bolt_driver'; p.outfit = 'ranger_rig';
  run.state.players.p2.dead = true; run.state.players.p2.respawnAt = run.now + 5000;
  return run;
}

