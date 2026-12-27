// Mine Town: the ground. Zones by depth with wavy edges, lenses of soft rock, ore bodies by depth, and pockets (water
// caves, gas beside coal, dry caverns, lava). The same seed always gives the same world. Pure.
import { W, H, N, G, YARD, ROCK, WATER, LAVA, fbm, vnoise, hash2 } from './defs.js';

const MID = (YARD.x0 + YARD.x1) / 2;

export function genWorld(D, seed) {
  const s = seed | 0;
  const tile = new Uint8Array(N), ore = new Uint8Array(N), rock0 = new Uint8Array(N), fluid = new Uint8Array(N), ftype = new Uint8Array(N), gas = new Uint8Array(N);
  const zones = D.zones, ores = D.goods.filter(g => g.ore).reverse();           // (rarest first: listed shallow to deep in the data)
  const coal = D.good.coal;
  const zoneAt = (x, d) => { let z = 0; for (let k = 1; k < zones.length; k++) { const edge = zones[k].from + (k < zones.length - 1 ? (fbm(x / 22, k * 7.3, s + 5) - 0.5) * 9 : 0); if (d >= edge) z = k; } return z; };
  const oreN = (g, x, d) => fbm(x / g.ore.sx, d / g.ore.sy, s + 100 + g.id * 17);
  const oreThr = (g, d) => { const o = g.ore, half = d < o.peak ? (o.peak - o.from) : (o.to - o.peak), far = Math.min(1, Math.abs(d - o.peak) / Math.max(1, half)); return o.thr + far * far * 0.1; };
  for (let y = G; y < H; y++) {
    const d = y - G;
    for (let x = 0; x < W; x++) {
      const c = y * W + x, z = zoneAt(x, d), key = zones[z].key;
      let r = zones[z].rock;
      const near = Math.abs(x - MID);
      if (x === 0 || x === W - 1) r = ROCK.BEDROCK;
      else if (key === 'topsoil') {
        if (d >= 2 && fbm(x / 7, d / 4, s + 11) > 0.565) r = ROCK.CLAY;
        if (d >= 4 && fbm(x / 14, d / 2.2, s + 12) > 0.57) r = ROCK.SANDSTONE;
        if (d >= 4 && vnoise(x / 5, d / 1.6, s + 13) > 0.82 && !(near < 9 && d < 9)) r = ROCK.GRAVEL;
      } else if (key === 'limestone') {
        if (fbm(x / 18, d / 2.5, s + 21) > 0.62) r = ROCK.SANDSTONE;
        if (fbm(x / 9, d / 3.5, s + 22) > 0.67) r = ROCK.SHALE;
        if (d < 46 && fbm(x / 6, d / 4, s + 24) > 0.665) r = ROCK.CLAY;
        if (vnoise(x / 4, d / 2, s + 23) > 0.87) r = ROCK.GRAVEL;
      } else if (key === 'granite') {
        if (fbm(x / 10, d / 4, s + 31) > 0.71) r = ROCK.SHALE;
        if (vnoise(x / 4, d / 2, s + 33) > 0.91) r = ROCK.GRAVEL;
      }
      rock0[c] = r; tile[c] = r;
      if (r === ROCK.BEDROCK) continue;
      // ore
      if (d >= 3) for (const g of ores) { const o = g.ore; if (d < o.from || d > o.to) continue; if (oreN(g, x, d) > oreThr(g, d)) { ore[c] = g.id + 1; break; } }
      // pockets (never in the first workings under the yard)
      const safe = near < 13 && d < 18;
      if (safe || d < 10 || x < 2 || x > W - 3) continue;
      const cv = fbm(x / 6, d / 4.5, s + 200);
      if (d >= 12 && d <= 108 && cv > 0.735) { tile[c] = 0; ore[c] = 0; fluid[c] = 8; ftype[c] = WATER; continue; }
      if (d >= 18 && d <= 150 && fbm(x / 5, d / 3.5, s + 202) > 0.7) { const cn = oreN(coal, x, d), ct = oreThr(coal, d); if (cn < ct && cn > ct - 0.09 && d <= coal.ore.to + 6) { tile[c] = 0; ore[c] = 0; gas[c] = 8; continue; } }
      if (d >= 24 && fbm(x / 9, d / 5, s + 201) > (d >= 100 && d <= 160 ? 0.7 : 0.77) && d < 190) { tile[c] = 0; ore[c] = 0; continue; }
      if (d >= 152 && d <= 226 && fbm(x / 6, d / 4, s + 203) > 0.725) { tile[c] = 0; ore[c] = 0; fluid[c] = 8; ftype[c] = LAVA; continue; }
    }
  }
  // the surface: grass over the yard, town ground everywhere else
  for (let x = 0; x < W; x++) { const c = G * W + x; const yard = x >= YARD.x0 && x <= YARD.x1; tile[c] = rock0[c] = yard ? ROCK.SOIL : ROCK.FOUNDATION; ore[c] = 0; }
  // the first workings: a sure start whatever the seed (stone, clay, copper and coal a few tiles under the yard)
  const stamp = (x0, x1, d0, d1, rock, good) => { for (let d = d0; d <= d1; d++) for (let x = x0; x <= x1; x++) { const c = (G + d) * W + x; if (hash2(x, d, s + 900) < 0.16) continue; if (rock) tile[c] = rock0[c] = rock; ore[c] = good ? D.good[good].id + 1 : ore[c]; fluid[c] = 0; ftype[c] = 0; gas[c] = 0; } };
  stamp(61, 66, 4, 6, ROCK.SANDSTONE, null); stamp(77, 82, 5, 7, ROCK.SANDSTONE, null);
  stamp(63, 65, 2, 3, ROCK.CLAY, null); stamp(78, 81, 2, 3, ROCK.CLAY, null);
  stamp(69, 71, 5, 6, null, 'copper'); stamp(75, 77, 8, 9, null, 'copper'); stamp(64, 66, 9, 10, null, 'copper');
  stamp(72, 76, 3, 3, null, 'coal'); stamp(66, 70, 11, 11, null, 'coal');
  // the bottom
  for (let y = H - 2; y < H; y++) for (let x = 0; x < W; x++) { const c = y * W + x; tile[c] = rock0[c] = ROCK.BEDROCK; ore[c] = 0; fluid[c] = 0; ftype[c] = 0; gas[c] = 0; }
  return { tile, ore, rock0, fluid, ftype, gas };
}

/** How much of each ore the world holds, in lumps (tests and the balance note). */
export function oreCensus(D, world) {
  const out = {}; for (const g of D.goods) if (g.ore) out[g.key] = 0;
  for (let c = 0; c < N; c++) if (world.ore[c] && world.tile[c]) out[D.goods[world.ore[c] - 1].key] += D.goods[world.ore[c] - 1].ore.lumps;
  return out;
}
