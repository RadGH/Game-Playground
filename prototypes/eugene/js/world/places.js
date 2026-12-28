// Eugene Drive — where you are and where you start. Pure enough for node (the chunks object is the only dependency).
//
//   placeName(app, x, z) → { street, area }     the road under you (or the nearest within 60 m) and the nearest named
//                                                place (neighbourhood, town, park, campus) from the map data
//   spawnPose(chunks, spawn) → { car: { x, z, yaw }, walker: { x, y, z }, face, camYaw }
//     the car parked at the kerb on Pearl Street just south of 5th Avenue, facing the way the traffic goes; you on the
//     sidewalk beside its driver's door
const AREA_KINDS = new Set(['city', 'town', 'village', 'suburb', 'neighbourhood', 'quarter', 'hamlet', 'park', 'university', 'golf_course', 'stadium', 'peak', 'retail', 'mall']);

export function placeName(app, x, z) {
  const W = app.chunks, world = app.world;
  // a named road first (crossing stubs and service lanes in the map often have no name), then anything
  const road = W.nearestRoad(x, z, 30, e => !!e.name) || W.nearestRoad(x, z, 40, () => true);
  let area = null, bd = Infinity;
  for (const p of world.places) {
    if (!p.name || !AREA_KINDS.has(p.kind)) continue;
    const reach = p.kind === 'city' ? 9000 : p.kind === 'town' ? 3500 : p.kind === 'village' ? 1800 : p.kind === 'suburb' ? 2200 : p.kind === 'park' || p.kind === 'university' || p.kind === 'golf_course' || p.kind === 'stadium' || p.kind === 'retail' || p.kind === 'mall' ? 500 : p.kind === 'peak' ? 400 : 1200;
    const d = Math.hypot(p.x - x, p.z - z);
    // the more particular place wins when you are within its reach
    const score = d / reach;
    if (d < reach && score < bd) { bd = score; area = p.name; }
  }
  return { street: road?.name || (road?.kind === 'path' ? 'Path' : ''), area: area || 'Lane County' };
}

export function spawnPose(chunks, sp) {
  // walk along Pearl Street from the junction to a kerb spot ~28 m south of 5th
  const probe = chunks.nearestRoad(sp.x + Math.cos(sp.along) * 28, sp.z + Math.sin(sp.along) * 28, 40, e => e.name === 'Pearl Street') || chunks.nearestRoad(sp.x, sp.z + 28, 60);
  const h = probe ? probe.heading : sp.along, sec = probe?.sec;
  const x0 = probe ? probe.x : sp.x, z0 = probe ? probe.z : sp.z + 28;
  const right = [-Math.sin(h), Math.cos(h)];
  const park = sec?.bands.filter(b => b.type === 'parking' && b.dir > 0).slice(-1)[0] || sec?.bands.filter(b => b.type === 'lane' && b.dir > 0).slice(-1)[0];
  const walk = sec?.bands.filter(b => b.type === 'sidewalk' && b.mid > 0).slice(-1)[0];
  const co = park ? park.mid : 3, wo = walk ? walk.mid : co + 3;
  const car = { x: x0 + right[0] * co, z: z0 + right[1] * co, yaw: Math.atan2(Math.cos(h), Math.sin(h)) };
  // the driver's door is on the car's left; you stand on the sidewalk to its right, a little behind the front wheel
  const wx = x0 + right[0] * wo - Math.cos(h) * 1.2, wz = z0 + right[1] * wo - Math.sin(h) * 1.2;
  const wy = chunks.surfaceAt(wx, wz, null).y;
  return { car, walker: { x: wx, y: wy, z: wz }, face: { x: -right[0], z: -right[1] }, camYaw: Math.atan2(right[0] * 0.6 - Math.cos(h), right[1] * 0.6 - Math.sin(h)), heading: h };
}
