// Larkfield — interiors, cutaway in place (PLAN §5.2 "Interiors", G9). PURE. The House Kit building stays where it is;
// when someone goes in, its roof and front sink (housekit setCutaway) and the rooms behind its door are walked and drawn
// from data/interiors/<id>.json. (Oddhaven's planInterior generates rooms from a footprint; Larkfield's few interiors are
// laid out by hand as data instead, in the House Kit lot's front frame, and this module turns them into the world.)
//
//   const I = planInterior(interior, house)     interior = data/interiors/<id>.json; house = a towns.json house
//                                               ({ id, at, w, d, facing, door, … }) + y (its settlement's floor height)
//   I.walls        collider boxes { kind: 'interior wall', at, w, d, yaw } — the outer walls with the door gap, inner walls with theirs
//   I.furniture    collider boxes (kind = the furniture kind) and the drawn pieces { id, kind, at, size, h, yaw }
//   I.spots        { id → { at: [x, y, z], facing (radians, house-style), kind, use } }
//   I.door         { at: [x, z] (the gap's middle on the front wall), outside: [x, z] (a step out), width }
//   I.inside(x, z) inside the footprint
//   checkInterior(I) → { ok, issues }   every spot reachable from the door on a 0.25 m grid (walls / furniture grown by a person)
export const WALL_T = 0.2, DOOR_GAP = 1.4, PERSON = 0.35;

const r3 = v => Math.round(v * 1000) / 1000;

export function planInterior(interior, house) {
  const [W, D] = interior.size, f = house.facing, c = Math.cos(f), s = Math.sin(f), y = house.y ?? 0;
  if (Math.abs(W - house.w) > 0.01 || Math.abs(D - house.d) > 0.01) throw new Error(`interior ${interior.id}: size ${W} × ${D} ≠ building ${house.w} × ${house.d}`);
  // front frame (x along the front, z in from the front wall) → world
  const F = (x, z) => { const lz = -D / 2 + z; return [r3(house.at[0] + x * c + lz * s), r3(house.at[1] - x * s + lz * c)]; };
  const boxAt = (x0, z0, x1, z1, kind) => ({ kind, at: F((x0 + x1) / 2, (z0 + z1) / 2), w: r3(Math.abs(x1 - x0)), d: r3(Math.abs(z1 - z0)), yaw: r3(f) });
  const walls = [], t = WALL_T / 2, dx = interior.door ?? 0, g = DOOR_GAP / 2;
  // outer walls (inside the footprint's edge), the front one with the door gap
  walls.push(boxAt(-W / 2, -t, dx - g, t, 'interior wall'), boxAt(dx + g, -t, W / 2, t, 'interior wall'));
  walls.push(boxAt(-W / 2, D - t, W / 2, D + t, 'interior wall'), boxAt(-W / 2 - t, 0, -W / 2 + t, D, 'interior wall'), boxAt(W / 2 - t, 0, W / 2 + t, D, 'interior wall'));
  for (const w of interior.walls || []) {
    const [ax, az] = w.a, [bx, bz] = w.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const cuts = [0, ...(w.gaps || []).flat(), L];
    for (let q = 0; q < cuts.length; q += 2) {
      const u0 = cuts[q], u1 = cuts[q + 1]; if (u1 - u0 < 0.05) continue;
      const p0 = [ax + ux * u0, az + uz * u0], p1 = [ax + ux * u1, az + uz * u1];
      walls.push(Math.abs(ux) > Math.abs(uz) ? boxAt(p0[0], p0[1] - t, p1[0], p1[1] + t, 'interior wall') : boxAt(p0[0] - t, p0[1], p1[0] + t, p1[1], 'interior wall'));
    }
  }
  const furniture = (interior.furniture || []).map(p => ({ ...boxAt(p.at[0] - p.size[0] / 2, p.at[1] - p.size[1] / 2, p.at[0] + p.size[0] / 2, p.at[1] + p.size[1] / 2, p.kind), id: p.id, h: p.h, y0: y, y1: r3(y + p.h) }));
  const spots = {};
  for (const [id, sp] of Object.entries(interior.spots || {})) { const [x, z] = F(...sp.at); spots[id] = { at: [x, r3(y), z], facing: r3(f + (sp.facing || 0) * Math.PI / 180), kind: sp.kind, use: sp.use || [] }; }
  const door = { at: F(dx, 0), outside: F(dx, -1.2), inside: F(dx, 1.0), width: DOOR_GAP };
  const inside = (x, z) => { const ox = x - house.at[0], oz = z - house.at[1], lx = ox * c - oz * s, lz = ox * s + oz * c; return Math.abs(lx) <= W / 2 && Math.abs(lz) <= D / 2; };
  return { id: interior.id, house: house.id, at: house.at, w: W, d: D, facing: f, y, walls, furniture, spots, door, inside, frame: F };
}

/** Every spot can be reached from the door: a 0.25 m flood inside the footprint, walls and furniture grown by a person. */
export function checkInterior(I) {
  const step = 0.25, W = I.w, D = I.d, nx = Math.ceil(W / step), nz = Math.ceil(D / step), issues = [];
  const solid = [...I.walls, ...I.furniture].map(b => ({ ...b, cs: Math.cos(b.yaw), sn: Math.sin(b.yaw) }));
  const hit = (x, z) => solid.some(b => { const ox = x - b.at[0], oz = z - b.at[1], lx = ox * b.cs - oz * b.sn, lz = ox * b.sn + oz * b.cs; return Math.abs(lx) < b.w / 2 + PERSON && Math.abs(lz) < b.d / 2 + PERSON; });
  const cellXZ = (i, k) => I.frame(-W / 2 + (i + 0.5) * step, (k + 0.5) * step);
  const reach = new Uint8Array(nx * nz), q = [];
  // seed: the cells just inside the door
  for (let i = 0; i < nx; i++) for (let k = 0; k < Math.ceil(1.2 / step); k++) { const [x, z] = cellXZ(i, k); if (Math.hypot(x - I.door.inside[0], z - I.door.inside[1]) < 0.6 && !hit(x, z)) { reach[k * nx + i] = 1; q.push(k * nx + i); } }
  if (!q.length) issues.push({ what: 'door blocked inside', interior: I.id });
  while (q.length) {
    const j = q.pop(), i = j % nx, k = (j - i) / nx;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue; const n = kk * nx + ii; if (reach[n]) continue; const [x, z] = cellXZ(ii, kk); if (hit(x, z)) continue; reach[n] = 1; q.push(n); }
  }
  for (const [id, sp] of Object.entries(I.spots)) {
    const ox = sp.at[0] - I.at[0], oz = sp.at[2] - I.at[1], c = Math.cos(I.facing), s = Math.sin(I.facing), lx = ox * c - oz * s, lz = ox * s + oz * c;
    const i = Math.floor((lx + W / 2) / step), k = Math.floor((lz + D / 2) / step);
    let ok = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (reach[(k + b) * nx + i + a]) ok = true;
    if (!ok) issues.push({ what: 'spot not reachable from the door', interior: I.id, spot: id });
    if (hit(sp.at[0], sp.at[2])) issues.push({ what: 'spot inside furniture or a wall', interior: I.id, spot: id });
  }
  return { ok: !issues.length, issues };
}
