// Planet Kit — the world plan view (M7): a map of what the generator decided for a seed — the terrain kinds (the
// provinces of js/worldplan.js), relief, the sea, rivers, roads by tier, towns and the landmarks with their names —
// and a "Fly to" link for each landmark. Not an editor: change the seed for another planet.
//   plan.html?seed=N
import { BODIES } from './data.js';
import { makePlanetGen } from './planetgen.js';
import { makePlanetPass } from './planetpass.js';
import { TERRAIN } from './worldplan.js';
import { nameLandmarks } from './landmarks.js';
import { roadReport } from './routes.js';
import { NameGen } from '../../namegen/js/namegen.js';

const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const body = { ...BODIES.planet, plan: true };
const seed = body.seed;
$('seed').value = seed;
$('seed-form').addEventListener('submit', e => { e.preventDefault(); const v = Number($('seed').value) >>> 0; location.search = '?seed=' + v; });
$('reroll').addEventListener('click', () => { location.search = '?seed=' + ((Math.random() * 4294967296) >>> 0); });   // lint-ok: a fresh seed for a new planet, not world generation
const ICON = { summit: ['▲', '#e9e3d6'], volcano: ['V', '#e0794a'], craterlake: ['L', '#7fd4e8'], spire: ['I', '#e3b071'], seastacks: ['S', '#9ec6d9'], arch: ['A', '#e8c27c'], waterfall: ['W', '#a5e0ff'], canyon: ['C', '#d98b52'] };
const KIND_WORD = { summit: 'Highest summit', volcano: 'Tallest volcano', craterlake: 'Crater lake', spire: 'Lone spire', seastacks: 'Sea stacks', arch: 'Great arch', waterfall: 'Waterfall off a plateau', canyon: 'Canyon' };
const layers = { terrain: true, relief: true, rivers: true, roads: true, towns: true, landmarks: true };

const W = 1440, H = 720;
const cv = $('map'), g = cv.getContext('2d');
let world = null;

async function build() {
  await new Promise(r => setTimeout(r, 30));
  const t0 = performance.now();
  const gen = makePlanetGen(body);
  const t1 = performance.now();
  const pass = makePlanetPass(gen); gen.setFeatures(pass);
  const t2 = performance.now();
  try {
    const [languages, concepts, patterns] = await Promise.all(['languages', 'concepts', 'patterns'].map(f => fetch('../namegen/data/' + f + '.json').then(r => r.json())));
    nameLandmarks(gen.plan, new NameGen({ languages, concepts, patterns }));
  } catch (e) { console.warn('names', e); }
  $('status').textContent = 'Drawing the map…';
  await new Promise(r => setTimeout(r, 30));
  // the raster: terrain kind + height per pixel (equirectangular: longitude across, latitude down)
  const MW = 720, MH = 360, kinds = new Uint8Array(MW * MH), hs = new Float32Array(MW * MH), h3 = [0, 0, 0];
  const kindIndex = Object.fromEntries(TERRAIN.map((t, i) => [t.id, i]));
  for (let j = 0; j < MH; j++) {
    const lat = (0.5 - (j + 0.5) / MH) * Math.PI, cy = Math.sin(lat), cr = Math.cos(lat);
    for (let i = 0; i < MW; i++) {
      const lon = ((i + 0.5) / MW - 0.5) * 2 * Math.PI, d = [Math.cos(lon) * cr, cy, Math.sin(lon) * cr];
      gen.heights(d[0], d[1], d[2], 3000, h3);
      hs[j * MW + i] = h3[0]; kinds[j * MW + i] = kindIndex[gen.plan.terrainAt(d)];
    }
  }
  const t3 = performance.now();
  world = { gen, pass, MW, MH, kinds, hs, ms: { plan: Math.round(t1 - t0), pass: Math.round(t2 - t1), map: Math.round(t3 - t2) } };
  draw(); lists();
  $('status').textContent = `Seed ${seed}: plan + landmarks ${world.ms.plan} ms, rivers / towns / roads ${world.ms.pass} ms, map ${world.ms.map} ms.`;
  window.planView = { ready: true, world, stats: statsOf() };
}

const toXY = d => { const lon = Math.atan2(d[2], d[0]), lat = Math.asin(Math.max(-1, Math.min(1, d[1]))); return [(lon / (2 * Math.PI) + 0.5) * W, (0.5 - lat / Math.PI) * H]; };
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function draw() {
  const { MW, MH, kinds, hs, pass, gen } = world;
  const img = g.createImageData(MW, MH), cols = TERRAIN.map(t => hex(t.color));
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const k = j * MW + i, h = hs[k];
    let c;
    if (h <= 0) { const dd = Math.min(1, -h / 3000); c = [28 - 18 * dd, 92 - 50 * dd, 128 - 50 * dd]; if (layers.terrain && (kinds[k] === 1)) c = [c[0] + 18, c[1] + 26, c[2] + 20]; }
    else c = layers.terrain ? cols[kinds[k]].slice() : [120 + Math.min(100, h / 40), 130 + Math.min(80, h / 60), 100];
    if (layers.relief && h > 0) {
      // hill shading from the west-north-west, and higher land lighter
      const hw = hs[j * MW + Math.max(0, i - 1)], hn = hs[Math.max(0, j - 1) * MW + i];
      const sh = Math.max(-0.45, Math.min(0.45, ((h - hw) + (h - hn)) / 900));
      const lift = Math.min(0.35, h / 9000);
      c = c.map(v => v * (1 + sh) + (255 - v) * lift);
    }
    img.data.set([c[0], c[1], c[2], 255], k * 4);
  }
  const off = document.createElement('canvas'); off.width = MW; off.height = MH; off.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(off, 0, 0, W, H);
  const line = (pts, style, width) => {
    g.strokeStyle = style; g.lineWidth = width; g.beginPath();
    let last = null;
    for (let k = 0; k < pts.length / 3; k++) { const [x, y] = toXY([pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]]); if (last && Math.abs(x - last[0]) > W / 2) g.moveTo(x, y); else if (last) g.lineTo(x, y); else g.moveTo(x, y); last = [x, y]; }
    g.stroke();
  };
  if (layers.rivers) for (const r of pass.rivers) line(r.pts, 'rgba(120,200,255,0.85)', r.kind === 'river' ? 1.6 : 0.8);
  if (layers.roads) for (const r of pass.roads) line(r.pts, r.tier === 'highway' ? '#ffd27a' : r.tier === 'road' ? '#f0c27a' : r.tier === 'track' ? 'rgba(240,210,170,0.8)' : 'rgba(240,220,200,0.55)', r.tier === 'path' ? 0.8 : 1.3);
  if (layers.towns) for (const t of pass.towns) { const [x, y] = toXY(t.dir); g.fillStyle = t.preset === 'market-town' ? '#fff3d0' : '#d9cdb6'; g.beginPath(); g.arc(x, y, t.preset === 'market-town' ? 3 : 2, 0, Math.PI * 2); g.fill(); }
  if (layers.landmarks) for (const l of gen.plan.landmarks) {
    const [x, y] = toXY(l.dir), [ch, col] = ICON[l.kind] || ['?', '#fff'];
    g.fillStyle = col; g.strokeStyle = '#10161d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#10161d'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y + 0.5);
    g.font = '600 13px system-ui'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(l.name || l.id, x + 12, y); g.fillStyle = '#fff'; g.fillText(l.name || l.id, x + 12, y);
  }
}

function statsOf() {
  const { MW, MH, kinds, hs, gen, pass } = world;
  // shares by area (each pixel row weighted by cos(latitude))
  const share = new Float64Array(TERRAIN.length); let land = 0, tot = 0, hmax = -1e9, hmin = 1e9;
  for (let j = 0; j < MH; j++) { const w = Math.cos((0.5 - (j + 0.5) / MH) * Math.PI); for (let i = 0; i < MW; i++) { const k = j * MW + i; tot += w; if (hs[k] > 0) { land += w; share[kinds[k]] += w; } hmax = Math.max(hmax, hs[k]); hmin = Math.min(hmin, hs[k]); } }
  const terrain = Object.fromEntries(TERRAIN.map((t, i) => [t.id, +(share[i] / Math.max(1e-9, land)).toFixed(3)]).filter(([, v]) => v > 0));
  return { seed, landShare: +(land / tot).toFixed(3), terrain, landmarks: gen.plan.landmarks.map(l => l.kind), maxRelief: Math.round(gen.plan.landmarks.find(l => l.kind === 'summit')?.h ?? hmax), deepest: Math.round(hmin), plates: gen.plan.plates.length, continental: gen.plan.plates.filter(p => p.cont).length, provinces: gen.plan.provinces.length, volcanoes: gen.plan.volcanoes.length, towns: pass.towns.length, roads: pass.roads.length, rivers: pass.rivers.length, lakes: pass.lakes.length, ms: world.ms };
}

function lists() {
  const { gen, pass } = world, s = statsOf();
  $('title').textContent = `The world plan · seed ${seed}`;
  $('landmarks').innerHTML = '';
  for (const l of gen.plan.landmarks) {
    const li = document.createElement('li'), [ch, col] = ICON[l.kind] || ['?', '#fff'];
    li.innerHTML = `<span class="ico" style="background:${col}">${ch}</span><span><span class="name"></span><br><span class="sub"></span></span><a class="fly" href="./?seed=${seed}&plan=1&fly=${encodeURIComponent(l.id)}">Fly to</a>`;
    li.querySelector('.name').textContent = l.name || l.id;
    li.querySelector('.sub').textContent = `${KIND_WORD[l.kind] || l.kind} · ${Math.round(l.h)} m · ${(TERRAIN.find(t => t.id === l.terrain)?.label || l.terrain).toLowerCase()}`;
    $('landmarks').appendChild(li);
  }
  $('legend').innerHTML = TERRAIN.filter(t => s.terrain[t.id] || t.id === 'ocean').map(t => `<li><i style="background:${t.color}"></i>${t.label}<span class="pc">${t.id === 'ocean' ? Math.round((1 - s.landShare) * 100) + ' % of all' : Math.round((s.terrain[t.id] || 0) * 100) + ' %'}</span></li>`).join('');
  const f = [['Land', Math.round(s.landShare * 100) + ' %'], ['Highest point', s.maxRelief.toLocaleString() + ' m'], ['Deepest sea', (-s.deepest).toLocaleString() + ' m'], ['Plates', `${s.plates} (${s.continental} continental)`], ['Regions', s.provinces], ['Volcanoes', s.volcanoes], ['Rivers / lakes', `${s.rivers} / ${s.lakes}`], ['Towns / roads', `${s.towns} / ${s.roads}`]];
  $('facts').innerHTML = f.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const rep = roadReport(gen, pass.roads, { summits: gen.plan.landmarks.filter(l => l.kind === 'summit').map(l => l.dir), pass });
  $('roads').innerHTML = '<tr><th>Tier</th><th>km</th><th>max grade</th><th>95 %</th><th>switchbacks</th><th>bridges</th></tr>' + Object.entries(rep).map(([k, v]) => `<tr><td>${k}</td><td>${v.km}</td><td>${Math.round(v.maxGrade * 100)} %</td><td>${Math.round(v.p95 * 100)} %</td><td>${v.switchbacks}</td><td>${v.bridges}</td></tr>`).join('');
  window.planView && (window.planView.roads = rep);
  world.roads = rep;
}

const LAYER_WORDS = { terrain: 'Terrain kinds', relief: 'Relief', rivers: 'Rivers', roads: 'Roads', towns: 'Towns', landmarks: 'Landmarks' };
for (const k of Object.keys(layers)) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = LAYER_WORDS[k]; b.setAttribute('aria-pressed', 'true');
  b.addEventListener('click', () => { layers[k] = !layers[k]; b.setAttribute('aria-pressed', String(layers[k])); if (world) draw(); });
  $('layers').appendChild(b);
}
build().catch(e => { $('status').textContent = 'The plan could not be built: ' + (e?.message || e); console.error(e); });
void q;
