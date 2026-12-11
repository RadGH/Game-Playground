// Drive Kit — seats: who sits where, which seat to take, where to step out. Pure (no physics, no three.js).
//
//   const S = createSeats(def, spec)    def = preset (seat roles), spec = Vehicle Kit modelSpec (seat sockets, size)
//   S.list                              [{ i, role, label, at, yaw, pose, feet: [[x, y, z] left, right] (soles), side: 'left' | 'right', door: [x, y, z], who }]
//   S.pick(localXZ)                     the seat to take from a spot beside the vehicle (model frame): the free seat
//                                       whose door is nearest; the driver's seat when it is free and nearly as near
//   S.next(from)                        the next free seat after `from` (wraps), or -1
//   S.exits(i)                          where seat i steps out, in order of preference (model frame, ground level):
//                                       its own side, the other side, behind, in front
//   S.sit(i, who) / S.leave(i) / S.of(who) → seat index or -1
// Model frame: +z front, +x the vehicle's LEFT (Vehicle Kit), y up from the ground under the footprint.
export function createSeats(def, spec) {
  const sockets = spec.sockets.seats || [];
  const halfW = spec.dims.width / 2, halfL = spec.dims.length / 2;
  // R6 (owner: "Feet stick out of the jeep"): where each rider's feet rest (model frame, the soles). Seats with Vehicle
  // Kit `feet` (the driver's pedals) use them; the others take the same floor and leg reach as the seat that has them
  // (these vehicles' seats sit only 10–15 cm over the floor: legs reach forward, knees up, never through the floor).
  const withFeet = sockets.find(s => s.feet?.length === 2);
  const floorY = withFeet ? Math.min(withFeet.feet[0][1], withFeet.feet[1][1]) : null;
  const reach = withFeet ? (withFeet.feet[0][2] + withFeet.feet[1][2]) / 2 - withFeet.at[2] : 0.5;
  const feetOf = s => s.feet?.length === 2 ? s.feet.map(f => [...f])
    : [[s.at[0] + 0.11, floorY ?? s.at[1] - 0.45, s.at[2] + reach], [s.at[0] - 0.11, floorY ?? s.at[1] - 0.45, s.at[2] + reach]];
  const list = sockets.map((s, i) => {
    const role = def.seats?.[i]?.role || (i === 0 ? 'driver' : 'passenger');
    const side = s.at[0] >= 0 ? 'left' : 'right';
    const sx = side === 'left' ? 1 : -1;
    return { i, role, label: def.seats?.[i]?.label || (i === 0 ? 'Driver' : 'Seat ' + (i + 1)), at: s.at, yaw: s.yaw || 0, pose: s.pose, feet: feetOf(s), side, door: [sx * (halfW + 0.6), 0, s.at[2]], who: null };
  });
  const S = {
    list,
    pick([x, z]) {
      let best = -1, bd = Infinity;
      for (const s of list) { if (s.who != null) continue; const d = Math.hypot(x - s.door[0], z - s.door[2]); if (d < bd) { bd = d; best = s.i; } }
      const drv = list.find(s => s.role === 'driver');
      if (drv && drv.who == null && Math.hypot(x - drv.door[0], z - drv.door[2]) < bd + 1.6) return drv.i;
      return best;
    },
    next(from) {
      for (let k = 1; k <= list.length; k++) { const i = (from + k) % list.length; if (list[i].who == null) return i; }
      return -1;
    },
    exits(i) {
      const s = list[i]; if (!s) return [];
      const sx = s.side === 'left' ? 1 : -1, z = Math.max(-halfL + 0.4, Math.min(halfL - 0.4, s.at[2]));
      return [
        [sx * (halfW + 0.75), 0, z], [sx * (halfW + 0.75), 0, z + 1.0], [sx * (halfW + 0.75), 0, z - 1.0],
        [-sx * (halfW + 0.75), 0, z], [-sx * (halfW + 0.75), 0, z + 1.0],
        [0, 0, -halfL - 0.9], [sx * halfW * 0.5, 0, -halfL - 0.9], [0, 0, halfL + 0.9],
      ];
    },
    sit(i, who) { if (!list[i] || list[i].who != null) return false; list[i].who = who; return true; },
    leave(i) { if (list[i]) list[i].who = null; },
    of(who) { const s = list.find(o => o.who === who); return s ? s.i : -1; },
    get driver() { return list.find(s => s.role === 'driver')?.who ?? null; },
  };
  return S;
}
