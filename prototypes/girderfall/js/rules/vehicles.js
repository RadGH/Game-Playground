// Girderfall — the machines that are driven on a site. Pure data (the sim moves them, the page draws and prices them).
// VEHICLES_ON: the switch for the whole machine stage. Off until the machines are finished (R1 stage 5): while it is off,
// tools/make-levels.mjs writes each job's plain version (no machines on site; jobs that only work with a machine are
// left out of data/levels.json) and the page never shows a machine. The sim and its node tests still know them.
export const VEHICLES_ON = false;
// size [length, height, width] of the body that collides (m); mass (kg); speed forward / reverse (m/s); turn (rad/s);
// accel (m/s2: how quickly it picks up speed); push (N: the most it shoves with, so a wall it cannot move stops it); perSecond: hire while it is working.
// arm: a boom with a tool on its end. base [ahead, up] of the boom's foot on the body, min / max reach (m), the lowest and
//   highest it points (rad), how fast the head travels (m/s), heads: the tools it carries, rate: seconds between blows.
// crane: a boom with a ball on a rope (reach ahead of the body, height of the boom's tip, ball diameter and mass).
// bed: how many pieces of rubble a truck carries away.
export const VEHICLES = {
  dozer: { name: 'Bulldozer', short: 'Dozer', says: 'Pushes walls over and shoves rubble out of the way.', size: [6.4, 2.5, 4.2], mass: 21000, speed: 4.6, reverse: 3, turn: 0.95, accel: 4.5, push: 520000, perSecond: 12 },
  excavator: { name: 'High-reach excavator', short: 'Excavator', says: 'A long boom with a breaker for concrete and brick, and shears that cut steel.', size: [5.2, 2.9, 3.4], mass: 32000, speed: 2.6, reverse: 2.2, turn: 0.7, accel: 2.5, push: 320000, perSecond: 20,
    arm: { base: [0.9, 2.5], min: 5, max: 24, low: -0.3, high: 1.38, speed: 5, heads: ['breaker', 'shears'], rate: 0.24, head: 0.8, start: [9, 0.6] } },
  robot: { name: 'Demolition robot', short: 'Robot', says: 'Small enough to drive in under a floor. A breaker on a short arm.', size: [2.3, 1.2, 1.4], mass: 2600, speed: 3.2, reverse: 3, turn: 1.7, accel: 5, push: 60000, perSecond: 6,
    arm: { base: [0.5, 1.1], min: 1.6, max: 5.2, low: -0.45, high: 1.3, speed: 3.5, heads: ['breaker'], rate: 0.3, head: 0.45, start: [2.6, 0.3] } },
  crawler: { name: 'Ball-and-chain crane', short: 'Ball crane', says: 'A wrecking ball on tracks: drive up, pull the ball back, let it go.', size: [6, 2.8, 3.8], mass: 42000, speed: 2.1, reverse: 2, turn: 0.6, accel: 2, push: 380000, perSecond: 14,
    crane: { reach: 10.5, height: 15, ball: 2.4, mass: 9000, rope: 12.2 } },
  truck: { name: 'Dump truck', short: 'Truck', says: 'Fast and heavy: rams light walls, and carries rubble away.', size: [7.6, 2.9, 3], mass: 17000, speed: 9, reverse: 4, turn: 0.85, accel: 4, push: 240000, perSecond: 8, bed: 90, wheels: true },
};
export const VEHICLE_ORDER = ['dozer', 'excavator', 'robot', 'crawler', 'truck'];
/** Where the head of an arm is: body position [x, y, z] (its middle), heading (rad), reach and how high it points. */
export function headAt(def, pos, heading, ext, elev) {
  const a = def.arm, c = Math.cos(heading), s = Math.sin(heading), out = a.base[0] + ext * Math.cos(elev);
  return [pos[0] + c * out, pos[1] - def.size[1] / 2 + a.base[1] + ext * Math.sin(elev), pos[2] + s * out];
}
