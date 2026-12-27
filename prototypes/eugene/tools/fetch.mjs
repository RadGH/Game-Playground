// Eugene Drive — fetch the map data ONCE into a scratch folder that is not committed (prototypes/eugene/.scratch/).
//   node prototypes/eugene/tools/fetch.mjs [--force]
// OpenStreetMap through the public Overpass API (a few split queries, a pause between them, a generic User-Agent, no
// personal information) and the AWS Terrain Tiles (Terrarium PNGs, no key). Answers are cached: a second run fetches
// nothing. tools/bake.mjs turns the cache into the committed chunk files under data/.
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AREA, TERRAIN_ZOOM } from './area.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, '.scratch');
const UA = 'playground-map-bake/1.0 (one-time data bake)';
// the main public Overpass server first; when it refuses the connection (it did for hours on 2026-12-27 after one
// busy answer), the public mirrors of the same OpenStreetMap data (no key either)
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const force = process.argv.includes('--force');
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(join(RAW, 'osm'), { recursive: true });
mkdirSync(join(RAW, 'terrain'), { recursive: true });

/** The area split into nx × ny boxes (south, west, north, east). */
function boxes(nx, ny) {
  const out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const w = AREA.west + (AREA.east - AREA.west) * i / nx, e = AREA.west + (AREA.east - AREA.west) * (i + 1) / nx;
    const s = AREA.south + (AREA.north - AREA.south) * j / ny, n = AREA.south + (AREA.north - AREA.south) * (j + 1) / ny;
    out.push([s, w, n, e].map(v => +v.toFixed(5)).join(','));
  }
  return out;
}

const ROADS = b => `[out:json][timeout:240][maxsize:536870912];
way["highway"]["highway"!~"^(proposed|construction|abandoned|razed|platform|bus_stop|elevator|corridor|raceway|bridleway|via_ferrata|rest_area|services)$"]["footway"!~"^(sidewalk|crossing|traffic_island|access_aisle)$"]["service"!~"^(parking_aisle|driveway|drive-through|emergency_access)$"]["area"!="yes"]["access"!~"^(private|no)$"](${b});
out tags geom qt;`;
const NODES = b => `[out:json][timeout:180];
(node["highway"~"^(traffic_signals|stop|give_way|motorway_junction|mini_roundabout)$"](${b});
 node["railway"="level_crossing"](${b});
 node["place"](${b});
 node["natural"="peak"](${b});
 node["name"]["amenity"~"^(university|college|hospital|townhall|library|stadium)$"](${b});
 node["name"]["leisure"="stadium"](${b});
 node["name"]["shop"="mall"](${b}););
out qt;`;
const RAIL = b => `[out:json][timeout:180];
way["railway"~"^(rail|light_rail|spur|siding|yard)$"](${b});
out tags geom qt;`;
const WATER = b => `[out:json][timeout:240][maxsize:536870912];
(way["natural"="water"](${b}); relation["natural"="water"](${b});
 way["waterway"~"^(river|stream|canal|riverbank|ditch|drain)$"](${b}); relation["waterway"="riverbank"](${b});
 way["natural"="wetland"](${b}););
out geom qt;`;
const LAND = b => `[out:json][timeout:240][maxsize:536870912];
(way["leisure"~"^(park|golf_course|pitch|nature_reserve|playground|track|stadium)$"](${b});
 relation["leisure"~"^(park|golf_course|nature_reserve)$"](${b});
 way["landuse"](${b}); relation["landuse"](${b});
 way["natural"~"^(wood|scrub|grassland|heath|bare_rock)$"](${b}); relation["natural"~"^(wood|scrub|grassland)$"](${b});
 way["amenity"~"^(parking|university|college|school|hospital)$"](${b});
 way["aeroway"~"^(runway|taxiway|aerodrome|apron)$"](${b}););
out geom qt;`;
const BUILDINGS = b => `[out:json][timeout:240][maxsize:536870912];
way["building"](${b});
out tags geom qt;`;

const JOBS = [
  ...boxes(3, 2).map((b, i) => ({ name: `roads-${i}`, q: ROADS(b), box: b, make: ROADS })),
  { name: 'nodes', q: NODES(boxes(1, 1)[0]) },
  { name: 'rail', q: RAIL(boxes(1, 1)[0]) },
  ...boxes(2, 1).map((b, i) => ({ name: `water-${i}`, q: WATER(b), box: b, make: WATER })),
  ...boxes(2, 2).map((b, i) => ({ name: `land-${i}`, q: LAND(b), box: b, make: LAND })),
  ...boxes(4, 3).map((b, i) => ({ name: `buildings-${i}`, q: BUILDINGS(b), box: b, make: BUILDINGS })),
];

/** A box (s,w,n,e) cut in four. */
const quarter = b => { const [s, w, n, e] = b.split(',').map(Number), ms = (s + n) / 2, mw = (w + e) / 2; return [[s, w, ms, mw], [s, mw, ms, e], [ms, w, n, mw], [ms, mw, n, e]].map(q => q.map(v => +v.toFixed(5)).join(',')); };
async function overpass(job, depth = 0) {
  const file = join(RAW, 'osm', job.name + '.json');
  if (existsSync(file) && !force) { console.log('cached', job.name); return false; }
  // a box that was already fetched in quarters (an earlier run split it)
  if (job.box && existsSync(join(RAW, 'osm', job.name + '-q0.json')) && !force) { for (const [k, b] of quarter(job.box).entries()) await overpass({ name: job.name + '-q' + k, q: job.make(b), box: b, make: job.make }, depth + 1); return true; }
  for (let attempt = 1; attempt <= 4; attempt++) {
    const t0 = Date.now();
    try {
      const server = OVERPASS[(attempt - 1) % OVERPASS.length];
      const res = await fetch(server, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(job.q) });
      const text = await res.text();
      if (!res.ok || !text.startsWith('{')) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      const j = JSON.parse(text);
      if (j.remark && /error|timed out/i.test(j.remark)) throw new Error(j.remark);
      writeFileSync(file, text);
      console.log(job.name, new URL(server).host, j.elements.length, 'elements', (text.length / 1e6).toFixed(1), 'MB', ((Date.now() - t0) / 1000).toFixed(1), 's');
      return true;
    } catch (err) {
      console.warn(job.name, 'attempt', attempt, String(err.message).slice(0, 200));
      await sleep(8000 * attempt);
    }
  }
  // too big for the servers right now: the same query in four smaller boxes (once or twice deep)
  if (job.box && depth < 2) { console.warn(job.name, 'split in four'); for (const [k, b] of quarter(job.box).entries()) { await overpass({ name: job.name + '-q' + k, q: job.make(b), box: b, make: job.make }, depth + 1); await sleep(5000); } return true; }
  throw new Error('Overpass gave up on ' + job.name);
}

/** Terrarium tiles covering the area at TERRAIN_ZOOM. */
export function terrainTiles(z = TERRAIN_ZOOM) {
  const n = 2 ** z;
  const tx = lon => Math.floor((lon + 180) / 360 * n);
  const ty = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
  const out = [];
  for (let x = tx(AREA.west); x <= tx(AREA.east); x++) for (let y = ty(AREA.north); y <= ty(AREA.south); y++) out.push({ z, x, y });
  return out;
}
async function terrain() {
  const tiles = terrainTiles();
  let got = 0;
  for (const t of tiles) {
    const file = join(RAW, 'terrain', `${t.z}-${t.x}-${t.y}.png`);
    if (existsSync(file) && !force) continue;
    const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`terrain ${t.z}/${t.x}/${t.y}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    got++;
    await sleep(60);
  }
  console.log('terrain', tiles.length, 'tiles,', got, 'fetched');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await terrain();
  const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
  for (const job of JOBS) {
    if (only && !job.name.startsWith(only)) continue;
    const fetched = await overpass(job);
    if (fetched) await sleep(8000);      // polite: one query at a time with a pause between
  }
  console.log('done');
}
