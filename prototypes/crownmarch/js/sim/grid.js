// Crownmarch — the 4 m grid every unit walks and (from R2) everything is built on. Pure: the sim worker, node tests and
// the room server use it; the page reads the same arrays to draw the overlay and the corner map.
//
//   const g = createGrid({ nx, nz, cell, minX, minZ, kind, block })
//   g.idx(i, j) / g.cellAt(x, z) → cell index (-1 off the map)   g.centre(c) → [x, z]   g.ij(c) → [i, j]
//   g.walkable(c)              nothing blocks it (terrain, a tree trunk, a building or wall, a shut gate)
//   g.setBlock(c, bit, on)     add / clear one blocker (BLOCK.BUILD for a wall, BLOCK.TREE when a tree falls…)
//   g.addGate(c, open) / g.setGate(c, open)   a gate cell: shut = blocking, open = walkable; g.gateOpen(c)
//   g.version                  bumps whenever walkability changes (flow fields made before are rebuilt)
//   g.sight(ax, az, bx, bz, r) can a body of radius r walk the straight line? (cell walk along the line + both edges)
//   g.nearestWalkable(c, maxCells) → the closest walkable cell (breadth first), -1 if none
//   g.blockedAt(x, z, r)       is a body of radius r at (x, z) touching a blocked cell? (Crowd Kit's `blocked`)

/** What a cell is (drawing, costs). Walking is decided by `block` alone. */
export const KIND = { OPEN: 0, WOOD: 1, RIDGE: 2, WATER: 3, SHALLOW: 4, BRIDGE: 5, KEEP: 6, TOWN: 7, CLIFF: 8, BURNT: 9, CROSSING: 10 };
export const KIND_NAME = ['Open land', 'Wood', 'Ridge', 'Deep water', 'Shallow water', 'Bridge', 'The Black Keep', 'Town', 'Cliff', 'Burnt Fields', 'The Crossing'];
/** Why a cell is blocked (bits; any bit blocks). GATE = a gate that is shut right now. */
export const BLOCK = { TERRAIN: 1, TREE: 2, BUILD: 4, GATE: 8 };
/** Step cost per kind (10 = open ground): wading is slow, woods a little slow. */
export const COST = [10, 11, 255, 255, 16, 10, 10, 10, 255, 10, 10];      // (R3: the Keep's own ground walks like open land — it was 255, which no unit walked)

export function createGrid({ nx, nz, cell = 4, minX, minZ, kind, block }) {
  const N = nx * nz;
  kind = kind || new Uint8Array(N);
  block = block || new Uint8Array(N);
  const gates = new Map();          // cell → open?
  const gatePass = new Uint8Array(N);  // 1 = a gate the players' side walks through (theirs, not locked): it opens for them
  const inv = 1 / cell;
  const g = {
    nx, nz, cell, minX, minZ, N, kind, block, gates, gatePass, version: 1, gateVersion: 1, openVersion: 1,
    idx: (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i),
    ij: c => [c % nx, (c - (c % nx)) / nx],
    cellAt(x, z) { const i = Math.floor((x - minX) * inv), j = Math.floor((z - minZ) * inv); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; },
    centre(c) { const i = c % nx, j = (c - i) / nx; return [minX + (i + 0.5) * cell, minZ + (j + 0.5) * cell]; },
    walkable: c => c >= 0 && block[c] === 0,
    cost: c => COST[kind[c]] ?? 10,
    setBlock(c, bit, on) {
      if (c < 0) return false;
      const was = block[c];
      block[c] = on ? was | bit : was & ~bit;
      // (R3: a tree falling only opens ground — every flow field made before stays right, if not the shortest — so it bumps
      // openVersion, not version: choppers felling trees no longer rebuild every army's whole-map field)
      if ((was === 0) !== (block[c] === 0)) { if (bit === BLOCK.TREE && !on) g.openVersion++; else g.version++; }
      return block[c] !== was;
    },
    addGate(c, open = true, pass = 1) { if (c < 0) return; gates.set(c, !!open); gatePass[c] = pass; g.setBlock(c, BLOCK.GATE, !open); g.version++; },
    /** Open / shut a gate. A players' gate moves only gateVersion: their fields already treat it as a way through. */
    setGate(c, open) {
      if (!gates.has(c)) return false;
      gates.set(c, !!open);
      const was = block[c];
      block[c] = open ? was & ~BLOCK.GATE : was | BLOCK.GATE;
      if (block[c] !== was) { if (gatePass[c]) g.gateVersion++; else g.version++; }      // a locked / hand gate matters to everyone
      return block[c] !== was;
    },
    /** Lock (pass 0: shut to everyone, its own side too) or unlock (pass 1). */
    setGatePass(c, pass) { if (!gates.has(c) || gatePass[c] === pass) return; gatePass[c] = pass; g.version++; },
    removeGate(c) { if (!gates.has(c)) return; gates.delete(c); gatePass[c] = 0; g.setBlock(c, BLOCK.GATE, false); g.version++; },
    /** May this side walk the cell? The players' side walks its own unlocked gates, shut or open (they open as it comes). */
    passable: (c, side = 'players') => c >= 0 && (block[c] === 0 || (side === 'players' && block[c] === BLOCK.GATE && gatePass[c] === 1)),
    gateOpen: c => gates.get(c) === true,
    isGate: c => gates.has(c),
    blockedAt(x, z, r = 0) {
      const c = g.cellAt(x, z); if (c < 0 || block[c]) return true;
      if (r <= 0) return false;
      // the corners of the body's square: a body may not lean into a blocked cell beside it
      const a = g.cellAt(x - r, z - r), b = g.cellAt(x + r, z - r), d = g.cellAt(x - r, z + r), e = g.cellAt(x + r, z + r);
      return a < 0 || b < 0 || d < 0 || e < 0 || block[a] !== 0 || block[b] !== 0 || block[d] !== 0 || block[e] !== 0;
    },
    /** Every cell the segment (ax, az) → (bx, bz) passes through is walkable (an exact grid walk). */
    line(ax, az, bx, bz) {
      let i = Math.floor((ax - minX) * inv), j = Math.floor((az - minZ) * inv);
      const i1 = Math.floor((bx - minX) * inv), j1 = Math.floor((bz - minZ) * inv);
      const dx = bx - ax, dz = bz - az;
      const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
      const tdx = dx !== 0 ? Math.abs(cell / dx) : Infinity, tdz = dz !== 0 ? Math.abs(cell / dz) : Infinity;
      let tx = dx !== 0 ? ((si > 0 ? (minX + (i + 1) * cell - ax) : (ax - (minX + i * cell))) / Math.abs(dx)) : Infinity;
      let tz = dz !== 0 ? ((sj > 0 ? (minZ + (j + 1) * cell - az) : (az - (minZ + j * cell))) / Math.abs(dz)) : Infinity;
      for (let guard = 0; guard < 4096; guard++) {
        const c = g.idx(i, j); if (c < 0 || block[c]) return false;
        if (i === i1 && j === j1) return true;
        if (tx < tz) { tx += tdx; i += si; } else { tz += tdz; j += sj; }
      }
      return false;
    },
    /** A body of radius r can walk straight from a to b: the centre line and both side lines are clear. */
    sight(ax, az, bx, bz, r = 0.45) {
      if (!g.line(ax, az, bx, bz)) return false;
      if (r <= 0) return true;
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, ox = -dz / L * r, oz = dx / L * r;
      return g.line(ax + ox, az + oz, bx + ox, bz + oz) && g.line(ax - ox, az - oz, bx - ox, bz - oz);
    },
    nearestWalkable(c, maxCells = 64) {
      if (c < 0) return -1;
      if (block[c] === 0) return c;
      const [ci, cj] = g.ij(c);
      for (let rad = 1; rad <= maxCells; rad++) {
        let best = -1, bd = Infinity;
        for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue;
          const k = g.idx(ci + di, cj + dj); if (k < 0 || block[k]) continue;
          const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; }
        }
        if (best >= 0) return best;
      }
      return -1;
    },
    /** Share of cells that block (for the map checks). */
    blockedShare() { let b = 0; for (let k = 0; k < N; k++) if (block[k]) b++; return b / N; },
  };
  return g;
}
