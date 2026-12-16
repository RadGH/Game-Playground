// Crowd Kit review: every behaviour of shared/crowd.js seen from above, on a phone or a desktop.
//   herd      boars and deer graze in a wood, move on as one, steer round every trunk; tap = scare them (they run together)
//   crossing  four streams and head-on lines walking through each other's paths — switch the kit off to see the old way
//   doorway   thirty walkers queue through a gap in a wall
//   party     a hero and three companions: tap to walk; In front / Flanking / Behind / Free; shapes; a narrow pass; a fight
//   birds     a flock on the same core: swarm (boids, 7 nearest), V formation, soaring circles
import { createCrowd3D } from './view3d.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { createCrowd, SpatialHash3, boids3, vSlot, circleAt, FORMATION_SHAPES, FOLLOW_MODES, SHAPE_LABEL, MODE_LABEL, crowdRng } from '../../shared/crowd.js';

stopPageZoom();                         // (a 3D view: pinch zooms the view, never the page)
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const canvas = $('stage'), g = canvas.getContext('2d');
const TAU = Math.PI * 2;
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

// ------------------------------------------------------------------------------------------------ view
const view = { cx: 0, cz: 0, half: 20, scale: 10, w: 1, h: 1 };
function fit() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  view.w = canvas.width; view.h = canvas.height;
  view.scale = Math.min(view.w, view.h) / (view.half * 2);
}
const sx = x => view.w / 2 + (x - view.cx) * view.scale;
const sz = z => view.h / 2 + (z - view.cz) * view.scale;
const toWorld = (px, pz) => [view.cx + (px - view.w / 2) / view.scale, view.cz + (pz - view.h / 2) / view.scale];
function disc(x, z, r, fill, line = null, lw = 1) { g.beginPath(); g.arc(sx(x), sz(z), Math.max(1, r * view.scale), 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } }
function body(a, fill, line = 'rgba(0,0,0,.55)') {
  const x = a.rx ?? a.x, z = a.rz ?? a.z;
  disc(x + 0.08, z + 0.1, a.r, 'rgba(0,0,0,.22)');
  disc(x, z, a.r, fill, line, 1.5);
  // the facing: a nose wedge
  const h = a.heading ?? 0, fx = Math.sin(h), fz = Math.cos(h), rx = fz, rz = -fx;
  g.beginPath();
  g.moveTo(sx(x + fx * a.r * 1.35), sz(z + fz * a.r * 1.35));
  g.lineTo(sx(x + fx * a.r * 0.35 + rx * a.r * 0.55), sz(z + fz * a.r * 0.35 + rz * a.r * 0.55));
  g.lineTo(sx(x + fx * a.r * 0.35 - rx * a.r * 0.55), sz(z + fz * a.r * 0.35 - rz * a.r * 0.55));
  g.closePath(); g.fillStyle = line; g.fill();
}
function ground() {
  g.fillStyle = '#3c5530'; g.fillRect(0, 0, view.w, view.h);
  // a faint metre grid every 5 m
  g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1;
  const [x0, z0] = toWorld(0, 0), [x1, z1] = toWorld(view.w, view.h);
  for (let x = Math.ceil(x0 / 5) * 5; x < x1; x += 5) { g.beginPath(); g.moveTo(sx(x), 0); g.lineTo(sx(x), view.h); g.stroke(); }
  for (let z = Math.ceil(z0 / 5) * 5; z < z1; z += 5) { g.beginPath(); g.moveTo(0, sz(z)); g.lineTo(view.w, sz(z)); g.stroke(); }
}
function obstacles(list) {
  for (const o of list) {
    if (o.minX != null) { g.fillStyle = '#6d675c'; g.fillRect(sx(o.minX), sz(o.minZ), (o.maxX - o.minX) * view.scale, (o.maxZ - o.minZ) * view.scale); g.strokeStyle = '#3e3a33'; g.lineWidth = 2; g.strokeRect(sx(o.minX), sz(o.minZ), (o.maxX - o.minX) * view.scale, (o.maxZ - o.minZ) * view.scale); }
    else if (o.kind === 'rock') disc(o.x, o.z, o.r, '#7c7a72', '#4a4843', 2);
    else { disc(o.x, o.z, o.r * 2.6, 'rgba(24,52,22,.45)'); disc(o.x, o.z, o.r, '#5a3d24', '#2e1f12', 2); }
  }
}
function label(x, z, text, color = '#fff') { g.font = `${Math.round(12 * Math.min(2, devicePixelRatio || 1))}px system-ui`; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(text, sx(x) + 1, sz(z) + 1); g.fillStyle = color; g.fillText(text, sx(x), sz(z)); }
function overlaps(list) { let n = 0; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < (a.r + b.r) * 0.95) n++; } return n; }

// ------------------------------------------------------------------------------------------------ UI bits
function seg(parent, label, options, value, onPick) {
  const row = document.createElement('div'); row.className = 'ck-row';
  const l = document.createElement('span'); l.className = 'ck-lbl'; l.textContent = label; row.appendChild(l);
  const box = document.createElement('div'); box.className = 'ck-seg'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
  for (const [v, text] of options) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === value));
    b.onclick = () => { for (const o of box.children) o.setAttribute('aria-checked', 'false'); b.setAttribute('aria-checked', 'true'); onPick(v); };
    box.appendChild(b);
  }
  row.appendChild(box); parent.appendChild(row); return box;
}
function button(parent, text, onClick) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ck-btn'; b.textContent = text; b.onclick = onClick; parent.appendChild(b); return b; }

// ------------------------------------------------------------------------------------------------ demos
const DEMOS = {};

DEMOS.herd = {
  label: 'Herd', half: 24,
  about: 'Ten boars and eight deer in a wood. Each group grazes spread out, now and then moves on as one, and steers round every trunk and rock. Tap near them (or press Scare) and the whole group runs from that spot together, then calms down.',
  hint: 'Tap near a herd to scare it',
  code: `const crowd = createCrowd({ obstacles: plan.colliders });
const boars = spots.map(p => crowd.add({ x: p.x, z: p.z, r: 0.55, speed: 4.4 }));
crowd.herd(boars, { home: [x, z], radius: 14 });   // crowd.update(dt) each frame`,
  build() {
    const r = crowdRng(5), obs = [];
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = 6 + r() * 18; obs.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0.35 + r() * (i % 7 === 0 ? 1.6 : 0.5), kind: i % 5 === 0 ? 'rock' : 'tree' }); }
    obs.push({ x: 3, z: -2, r: 2.4, kind: 'tree' });   // one giant
    this.obs = obs;
    this.crowd = createCrowd({ seed: 3, obstacles: obs, bounds: { x: 0, z: 0, r: 26 } });
    const free = (x, z, rr) => this.crowd.isFree(x, z, rr) && !this.crowd.agents.some(o => Math.hypot(o.x - x, o.z - z) < o.r + rr + 0.1);
    const place = (cx, cz, n, spec) => { const out = []; for (let k = 0; out.length < n && k < 400; k++) { const a = k * 2.39996, d = 0.8 + Math.sqrt(k) * 0.9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (free(x, z, spec.r)) out.push(this.crowd.add({ x, z, ...spec })); } return out; };
    this.boars = place(-8, 6, 10, { r: 0.55, speed: 4.4, kind: 'boar' });
    this.deer = place(9, -9, 8, { r: 0.5, speed: 6, kind: 'deer' });
    this.h1 = this.crowd.herd(this.boars, { home: [-8, 6], radius: 12, roam: 0.7, graze: [3, 7] });
    this.h2 = this.crowd.herd(this.deer, { home: [9, -9], radius: 12, roam: 0.6, graze: [3, 8] });
    this.scareAt = null;
  },
  controls(box) { const a = document.createElement('div'); a.className = 'ck-actions'; button(a, 'Scare the boars', () => this.scare(this.h1)); button(a, 'Scare the deer', () => this.scare(this.h2)); box.appendChild(a); },
  scare(h, at = null) { const p = at || [h.cx - 4, h.cz - 3]; h.flee(p[0], p[1], 16); this.scareAt = { x: p[0], z: p[1], t: 1.2 }; },
  tap(x, z) { const d1 = Math.hypot(this.h1.cx - x, this.h1.cz - z), d2 = Math.hypot(this.h2.cx - x, this.h2.cz - z); this.scare(d1 < d2 ? this.h1 : this.h2, [x, z]); },
  tick(dt) { this.crowd.update(dt); if (this.scareAt) this.scareAt.t -= dt; },
  draw() {
    obstacles(this.obs);
    for (const a of this.boars) body(a, '#7a4a2a');
    for (const a of this.deer) body(a, '#c99a5a');
    for (const h of [this.h1, this.h2]) label(h.cx, h.cz - 3.2, { graze: 'grazing', move: 'moving on', flee: 'running!' }[h.state], h.state === 'flee' ? '#ffb0a0' : '#f2ead8');
    if (this.scareAt?.t > 0) disc(this.scareAt.x, this.scareAt.z, 1.2 + (1.2 - this.scareAt.t) * 4, null, `rgba(255,120,100,${this.scareAt.t})`, 3);
  },
  agents() { return this.crowd.agents; },
};

DEMOS.crossing = {
  label: 'Crossing', half: 18,
  about: 'Four streams walk straight through each other\'s paths, and two lines walk head-on. Each walker looks ahead for a coming bump and steps aside early (both to their own right, so they never dance), slows behind a slower one, and is pushed out if it ever touches. Switch the kit off to see what games did before.',
  hint: 'Kit off: count the overlaps in the corner',
  code: `// a game with its own brains: move them, then
steerMoves(creatures, dt);   // bend round each other + push apart`,
  build() {
    this.on = this.on ?? true;
    this.crowd = createCrowd({ seed: 9, bounds: { minX: -20, minZ: -20, maxX: 20, maxZ: 20 } });
    this.list = [];
    const lanes = [[-15, -3, 15, -3, '#5aa8e8'], [15, 3, -15, 3, '#e8925a'], [-3, -15, -3, 15, '#9ad46a'], [3, 15, 3, -15, '#d47ad0']];
    for (const [x0, z0, x1, z1, col] of lanes) for (let k = 0; k < 9; k++) {
      const t = k / 9, off = (k % 3 - 1) * 1.1, nx = z1 - z0, nz = -(x1 - x0), nl = Math.hypot(nx, nz);
      const x = x0 + (x1 - x0) * t * 0.9 + nx / nl * off, z = z0 + (z1 - z0) * t * 0.9 + nz / nl * off;
      const a = this.crowd.add({ x, z, r: 0.42, speed: 1.6 + (k % 4) * 0.25 }); a.col = col; a.lane = [x0 + nx / nl * off, z0 + nz / nl * off, x1 + nx / nl * off, z1 + nz / nl * off]; a.seek(a.lane[2], a.lane[3], { arrive: 0.5 }); this.list.push(a);
    }
  },
  controls(box) { seg(box, 'Crowd Kit', [[true, 'On'], [false, 'Off (old way)']], this.on, v => { this.on = v; this.build(); }); },
  tick(dt) {
    for (const a of this.list) if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1.2) { const [x0, z0, x1, z1] = a.lane; const back = a.tx === x1 && a.tz === z1; a.seek(back ? x0 : x1, back ? z0 : z1, { arrive: 0.5 }); }
    if (this.on) { this.crowd.update(dt); return; }
    // the old way: walk straight at the goal, nobody looks at anybody
    for (const a of this.list) { const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz) || 1; a.vx = dx / d * a.speed; a.vz = dz / d * a.speed; a.x += a.vx * dt; a.z += a.vz * dt; a.rx = a.x; a.rz = a.z; a.heading = Math.atan2(a.vx, a.vz); }
  },
  draw() { for (const a of this.list) body(a, a.col); },
  agents() { return this.list; },
};

DEMOS.doorway = {
  label: 'Doorway', half: 16,
  about: 'Thirty walkers squeeze through a 1.8 m gap in a wall. Nobody goes through the wall or through each other: they slow behind the one ahead and file through, then spread out to their places on the far side.',
  hint: 'Press Again to send them back the other way',
  code: `const crowd = createCrowd({ obstacles: [wallLeft, wallRight] });
walker.follow([[0, -1.5], [0, 1.5], [x, z]]);   // any A* path works too`,
  build() {
    this.walls = [{ minX: -18, minZ: -0.4, maxX: -0.9, maxZ: 0.4 }, { minX: 0.9, minZ: -0.4, maxX: 18, maxZ: 0.4 }];
    this.crowd = createCrowd({ seed: 4, obstacles: this.walls, bounds: { minX: -17, minZ: -17, maxX: 17, maxZ: 17 } });
    this.list = []; this.side = 1;
    for (let i = 0; i < 30; i++) { const a = this.crowd.add({ x: (i % 6) * 1.4 - 3.5, z: -4 - Math.floor(i / 6) * 1.4, r: 0.4, speed: 1.8 + (i % 3) * 0.2 }); a.col = `hsl(${200 + (i * 37) % 120}, 55%, 62%)`; a.home = [(i % 6) * 1.4 - 3.5, 4 + Math.floor(i / 6) * 1.4]; this.list.push(a); }
    this.go();
  },
  go() { for (const a of this.list) a.follow([[0, -1.6 * this.side], [0, 1.6 * this.side], [a.home[0], a.home[1] * this.side]]); this.side = -this.side; },
  controls(box) { const a = document.createElement('div'); a.className = 'ck-actions'; button(a, 'Again', () => this.go()); box.appendChild(a); },
  tick(dt) { this.crowd.update(dt); },
  draw() { obstacles(this.walls); for (const a of this.list) body(a, a.col); },
  agents() { return this.list; },
};

DEMOS.party = {
  label: 'Companions', half: 15,
  about: 'Tap to walk the hero (gold). Its three companions hold slots where the hero is GOING — in front by default — so they lead the way; far behind, they run to catch up; in the narrow pass they fall in behind on the hero\'s trail and spread out again after. Fight sends them off; they come back when it\'s over.',
  hint: 'Tap anywhere to walk the hero',
  code: `const f = crowd.formation(hero, [a, b, c], { shape: 'wedge', mode: 'front' });
f.setMode('flank');   // 'front' | 'flank' | 'behind' | 'free'
// a game with its own movement: createFormation().update(leader, dt, members) → member.slotX / slotZ`,
  build() {
    this.walls = [{ minX: -16, minZ: 8, maxX: -0.8, maxZ: 12 }, { minX: 0.8, minZ: 8, maxX: 16, maxZ: 12 }];
    this.crowd = createCrowd({ seed: 6, obstacles: this.walls, bounds: { minX: -20, minZ: -20, maxX: 20, maxZ: 20 } });
    this.hero = this.crowd.add({ x: 0, z: -8, r: 0.45, speed: 3, fixed: true, heading: Math.PI });
    this.comp = [0, 1, 2].map(i => this.crowd.add({ x: i * 1.2 - 1.2, z: -10, r: 0.45, speed: 3.6 }));
    this.f = this.crowd.formation(this.hero, this.comp, { shape: this.shape || 'wedge', mode: this.mode || 'front', spacing: 1.7 });
    this.dummy = null; this.fightT = 0; this.goal = null;
    this.walk([[0, 4], [0, 16], [10, 16], [10, -10], [-10, -10], [-10, 0]]);
  },
  walk(pts) { this.hero.follow(pts, { loop: false }); this.goal = pts[pts.length - 1]; },
  controls(box) {
    seg(box, 'Follow', FOLLOW_MODES.map(m => [m, MODE_LABEL[m]]), this.mode || 'front', v => { this.mode = v; this.f.setMode(v); });
    seg(box, 'Shape', FORMATION_SHAPES.map(s => [s, SHAPE_LABEL[s]]), this.shape || 'wedge', v => { this.shape = v; this.f.setShape(v); });
    const a = document.createElement('div'); a.className = 'ck-actions'; button(a, 'Fight!', () => this.fight()); button(a, 'Walk the loop', () => this.walk([[0, 4], [0, 16], [10, 16], [10, -10], [-10, -10], [-10, 0]])); box.appendChild(a);
  },
  fight() {
    this.dummy = { x: this.hero.x + Math.sin(this.f.f.heading) * 7 + 3, z: this.hero.z + Math.cos(this.f.f.heading) * 7 };
    this.comp.forEach((c, i) => { this.f.release(c); c.seek(this.dummy.x + Math.cos(i * 2.1) * 1.2, this.dummy.z + Math.sin(i * 2.1) * 1.2, { arrive: 0.6, run: true }); });
    this.fightT = 3;
  },
  tap(x, z) { this.walk([[x, z]]); },
  tick(dt) {
    if (this.fightT > 0) { this.fightT -= dt; if (this.fightT <= 0) { for (const c of this.comp) { c.busy = false; c.mode = 'slot'; } this.f.regroup(); this.dummy = null; } }
    this.crowd.update(dt);
  },
  draw() {
    obstacles(this.walls);
    if (this.goal) disc(this.goal[0], this.goal[1], 0.35, null, 'rgba(255,220,140,.8)', 2);
    for (const c of this.comp) if (c.slotX != null && !c.busy) { g.setLineDash([4, 4]); disc(c.slotX, c.slotZ, c.r, null, c.slotBack ? 'rgba(255,170,120,.9)' : 'rgba(160,230,255,.85)', 1.5); g.setLineDash([]); }
    if (this.dummy) { disc(this.dummy.x, this.dummy.z, 0.6, '#8a2f2f', '#2a0d0d', 2); label(this.dummy.x, this.dummy.z - 1.2, 'fight', '#ffb0a0'); }
    for (const c of this.comp) body(c, c.busy ? '#e07a5a' : '#4fc2b0');
    body(this.hero, '#e8b45a');
  },
  agents() { return this.crowd.agents; },
};

DEMOS.birds = {
  label: 'Birds', half: 22,
  about: 'Sixty birds on the same core, in 3D: a swarm where each bird watches its 7 nearest (so turns ripple through the flock), four Vs each behind its leader (gold) with every bird in the wake of the one ahead, or soaring circles. Shadows show how high they fly. The Fauna Kit\'s flocks can call these same pieces.',
  hint: 'Tap to send the flock somewhere',
  code: `const grid = new SpatialHash3(4).build(birds);
boids3(i, birds, grid, { view: 9, neighbours: 7, sepR: 2.4, sep: 16, align: 1.6, cohere: 0.6 }, acc);
vSlot(i, { angle: 0.6, spacing: 1.4 });   circleAt(cx, cy, cz, r, angle);`,
  build() {
    const r = crowdRng(8);
    this.style = this.style || 'swarm';
    this.birds = Array.from({ length: 60 }, (_, i) => ({ i, p: [(r() - 0.5) * 16, 8 + r() * 6, (r() - 0.5) * 16], v: [r() - 0.5, 0, r() - 0.5].map(v => v * 6), heading: 0 }));
    this.grid = new SpatialHash3(4); this.goal = [0, 10, 0]; this.t = 0; this.acc = [0, 0, 0]; this.slot = { back: 0, side: 0 }; this.pt = [0, 0, 0];
  },
  controls(box) { seg(box, 'Flight', [['swarm', 'Swarm'], ['v', 'V formation'], ['circle', 'Soaring']], this.style, v => { this.style = v; }); },
  tap(x, z) { this.goal = [x, 10, z]; },
  tick(dt) {
    dt = Math.min(dt, 0.05); this.t += dt;
    const B = this.birds, P = { view: 9, neighbours: 7, sepR: 2.4, sep: 16, align: 1.6, cohere: 0.6 }, acc = this.acc;
    this.grid.build(B);
    for (const b of B) {
      acc[0] = acc[1] = acc[2] = 0;
      let tx = this.goal[0], ty = this.goal[1], tz = this.goal[2], pull = 0.35;
      if (this.style === 'swarm') { boids3(b.i, B, this.grid, P, acc); tx += Math.sin(this.t * 0.4) * 8; tz += Math.cos(this.t * 0.31) * 8; pull = 0.12; }
      else if (this.style === 'v') {
        // four V's of fifteen, each behind its own leader on a wide loop
        const k = b.i % 15, lead = B[b.i - k], lsp = Math.hypot(lead.v[0], lead.v[2]) || 1, lfx = lead.v[0] / lsp, lfz = lead.v[2] / lsp;
        if (k === 0) { circleAt(this.goal[0], 12 + b.i / 15, this.goal[2], 10 + b.i / 3, this.t * 0.3 + b.i / 15 * 1.6, this.pt); [tx, ty, tz] = this.pt; pull = 1.2; }
        else { vSlot(k, { angle: 0.55, spacing: 1.6 }, this.slot); tx = lead.p[0] - lfx * this.slot.back + lfz * this.slot.side; ty = lead.p[1] - this.slot.back * 0.05; tz = lead.p[2] - lfz * this.slot.back - lfx * this.slot.side; pull = 3; }
      } else { circleAt(this.goal[0] + ((b.i % 3) - 1) * 9, 14 + (b.i % 5), this.goal[2], 5 + (b.i % 4) * 1.5, this.t * (0.5 + (b.i % 4) * 0.05) + b.i, this.pt); [tx, ty, tz] = this.pt; pull = 1.2; boids3(b.i, B, this.grid, { ...P, align: 0.2, cohere: 0 }, acc); }
      acc[0] += (tx - b.p[0]) * pull; acc[1] += (ty - b.p[1]) * pull; acc[2] += (tz - b.p[2]) * pull;
      for (let k = 0; k < 3; k++) b.v[k] += acc[k] * dt;
      const sp = Math.hypot(b.v[0], b.v[1], b.v[2]), max = this.style === 'v' && b.i % 15 ? 11 : 8.5, min = 4;
      const k = sp > max ? max / sp : sp < min ? min / Math.max(sp, 1e-3) : 1; for (let j = 0; j < 3; j++) b.v[j] *= k;
      for (let j = 0; j < 3; j++) b.p[j] += b.v[j] * dt;
      b.heading = Math.atan2(b.v[0], b.v[2]);
    }
  },
  draw() {
    disc(this.goal[0], this.goal[2], 0.6, null, 'rgba(255,255,255,.4)', 2);
    for (const b of this.birds) { const h = b.p[1]; disc(b.p[0] + h * 0.18, b.p[2] + h * 0.12, 0.35, 'rgba(0,0,0,.22)'); }
    for (const b of this.birds) {
      const x = b.p[0], z = b.p[2], fx = Math.sin(b.heading), fz = Math.cos(b.heading), s = 0.75 + b.p[1] * 0.03;
      g.beginPath(); g.moveTo(sx(x + fx * s), sz(z + fz * s)); g.lineTo(sx(x - fx * s * 0.6 + fz * s), sz(z - fz * s * 0.6 - fx * s)); g.lineTo(sx(x - fx * s * 0.3), sz(z - fz * s * 0.3)); g.lineTo(sx(x - fx * s * 0.6 - fz * s), sz(z - fz * s * 0.6 + fx * s)); g.closePath();
      g.fillStyle = b.i % 15 === 0 && this.style === 'v' ? '#ffe08a' : '#e9e4d6'; g.fill(); g.strokeStyle = 'rgba(30,30,30,.7)'; g.lineWidth = 1; g.stroke();
    }
  },
  agents() { return []; },
};

// ------------------------------------------------------------------------------------------------ page
let demo = null, name = DEMOS[q.get('demo')] ? q.get('demo') : 'herd', stepMs = 0;
window.__ck = { ready: false, demo: name };
function pick(n) {
  name = n; demo = DEMOS[n]; window.__ck.demo = n;
  view.half = demo.half; view.cx = 0; view.cz = 0; if (mode === 'top') fit();
  demo.build();
  $('about').textContent = demo.about; $('hint').textContent = demo.hint; $('code').textContent = demo.code;
  const box = $('controls'); box.innerHTML = ''; demo.controls ? demo.controls(box) : (box.textContent = '—');
  const u = new URL(location.href); u.searchParams.set('demo', n); history.replaceState(null, '', u);
  window.__ck.ready = true;
}
const demosBox = $('demos');
for (const [id, d] of Object.entries(DEMOS)) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = d.label; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === name));
  b.onclick = () => { for (const o of demosBox.children) o.setAttribute('aria-checked', 'false'); b.setAttribute('aria-checked', 'true'); pick(id); };
  demosBox.appendChild(b);
}
canvas.addEventListener('pointerdown', e => {
  const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
  const [x, z] = toWorld((e.clientX - r.left) * k, (e.clientY - r.top) * k);
  demo?.tap?.(x, z);
});
addEventListener('resize', () => { if (mode === 'top') fit(); });

// ------------------------------------------------------------------------------------------------ T4: the demos in 3D (js/view3d.js)
let mode = q.get('view') === 'top' ? 'top' : '3d', built3d = null;
const t3 = createCrowd3D({ host: canvas.parentElement, canvas: $('stage3d'), stats: $('hud'), onTap: (x, z) => demo?.tap?.(x, z) });
function setView(v) {
  mode = v === 'top' ? 'top' : '3d';
  for (const b of document.querySelectorAll('#views [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === mode));
  t3.active = mode === '3d'; canvas.hidden = mode === '3d';
  if (mode === 'top') fit();
  const u = new URL(location.href); if (mode === 'top') u.searchParams.set('view', 'top'); else u.searchParams.delete('view'); history.replaceState(null, '', u);
}
for (const b of document.querySelectorAll('#views [data-view]')) b.onclick = () => setView(b.dataset.view);
setView(mode);
window.__ck.setView = setView; Object.defineProperty(window.__ck, 'view', { get: () => mode }); window.__ck.view3d = t3;

function hud() {
  const list = demo.agents(), crowd = demo.crowd;
  const rows = [];
  if (list.length) {
    const gap = crowd && (demo.on ?? true) ? crowd.minGap() : null, over = overlaps(list);
    rows.push(['Creatures', String(list.length)], ['Overlapping', String(over), over ? 'bad' : 'ok']);
    if (gap != null) rows.push(['Closest pair', `${fmt(gap)} × touching`, gap >= 0.95 ? 'ok' : 'bad']);
    rows.push(['Step', `${fmt(crowd?.stats().stepMs || 0, 2)} ms`]);
  } else rows.push(['Birds', String(demo.birds?.length || 0)], ['Step', `${fmt(stepMs, 2)} ms`]);
  $('hud').innerHTML = rows.map(([k, v, c]) => `<dt>${k}</dt><dd class="${c || ''}">${v}</dd>`).join('');
}

let last = performance.now(), hudT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t0 = performance.now(); demo.tick(dt); stepMs = stepMs * 0.9 + (performance.now() - t0) * 0.1;
  if (mode === '3d') { const key = demo.crowd || demo.birds; if (built3d !== key) { built3d = key; t3.setDemo(name, demo).catch(e => console.warn('crowdkit 3D:', e.message)); } t3.frame(dt, demo); }
  else { ground(); demo.draw(); }
  if ((hudT -= dt) <= 0) { hudT = 0.25; hud(); }
  requestAnimationFrame(frame);
}
pick(name);
requestAnimationFrame(frame);

window.__ck.stats = () => { const list = demo.agents(); return { demo: name, agents: list.length, overlapping: overlaps(list), minGap: demo.crowd && list.length ? demo.crowd.minGap() : null, herds: demo.crowd?.groups.map(h => h.state) || [], birds: demo.birds?.length || 0 }; };
window.__ck.walk = pts => demo.walk?.(pts);
window.__ck.scare = () => demo.scare?.(demo.h1);
