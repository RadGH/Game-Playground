// Dungeon Kit — the plan view: a crisp 2D drawing of the grid with every anchor on it. Browser only.
//
//   const map = createPlanView(canvas, { onPick(roomId) })
//   map.setPlan(plan)  map.setLevel(n | 'all')  map.setLayers({ monsters, loot, traps, lights, events, objectives, props, route })
//   map.select(roomId)  map.draw()  map.fit()
// Drag to pan, wheel or pinch to zoom, tap a room to select it. Marker symbols match the legend (MARKS, used by the
// page to draw the legend chips), so the legend and the drawing can never disagree (lessons rule 69).
import { CODE, TILE, regionMap, tileOf } from './grid.js';

export const PURPOSE_HUE = {
  entrance: '#5c7d6a', guard: '#7a5f4e', barracks: '#6e624c', storeroom: '#6c6450', armory: '#66605e', kitchen: '#74604a',
  hall: '#6a6058', shrine: '#5e5a7a', crypt: '#555a66', ossuary: '#5f5a52', prison: '#5a5050', library: '#5e6450',
  vault: '#7a6a3a', well: '#4a6270', boss: '#7a4448', cavern: '#4f5a5c', grotto: '#5a4f78', fungus: '#3f6656', pool: '#3f5a6a',
  roost: '#55524e', nest: '#5a5448', den: '#6a5a44', mine: '#5e5648', approach: '#6a6450', camp: '#6e5e48', ledge: '#646058',
  mouth: '#5a5650', hoard: '#7a6a3a', eggs: '#6e4a3a', bonepit: '#625a4e', arena: '#7a3e36', barrow: '#5a6274', icefall: '#4f6a86',
};
export const MARKS = {
  monsters: { label: 'Monsters', color: '#ff6b6b' },
  boss: { label: 'Boss', color: '#ff4d5e' },
  loot: { label: 'Loot', color: '#ffd36b' },
  traps: { label: 'Traps', color: '#ff9a3c' },
  lights: { label: 'Lights', color: '#ffe3a3' },
  events: { label: 'Boss events', color: '#c98cff' },
  objectives: { label: 'Keys and levers', color: '#7fe0ff' },
  secrets: { label: 'Secrets', color: '#a78bfa' },
  props: { label: 'Props', color: '#9aa39a' },
  route: { label: 'Main route', color: '#79e5c6' },
};

/** Draw one legend symbol at (x, y) with size s (shared by the map and the legend chips). */
export function drawMark(ctx, kind, x, y, s) {
  const color = MARKS[kind]?.color ?? '#fff';
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = '#14110f'; ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.beginPath();
  if (kind === 'monsters') ctx.arc(x, y, s * 0.42, 0, Math.PI * 2);
  else if (kind === 'boss') { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? s * 0.26 : s * 0.55; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); }
  else if (kind === 'loot') ctx.rect(x - s * 0.34, y - s * 0.28, s * 0.68, s * 0.56);
  else if (kind === 'traps') { ctx.moveTo(x, y - s * 0.45); ctx.lineTo(x + s * 0.45, y + s * 0.35); ctx.lineTo(x - s * 0.45, y + s * 0.35); ctx.closePath(); }
  else if (kind === 'lights') ctx.arc(x, y, s * 0.24, 0, Math.PI * 2);
  else if (kind === 'events') { ctx.arc(x, y, s * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.fillStyle = '#14110f'; ctx.arc(x, y, s * 0.17, 0, Math.PI * 2); }
  else if (kind === 'objectives') { ctx.moveTo(x, y - s * 0.45); ctx.lineTo(x + s * 0.4, y); ctx.lineTo(x, y + s * 0.45); ctx.lineTo(x - s * 0.4, y); ctx.closePath(); }
  else if (kind === 'secrets') { ctx.setLineDash([s * 0.18, s * 0.12]); ctx.strokeStyle = color; ctx.lineWidth = s * 0.16; ctx.arc(x, y, s * 0.36, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); return; }
  else if (kind === 'props') ctx.rect(x - s * 0.18, y - s * 0.18, s * 0.36, s * 0.36);
  else if (kind === 'route') { ctx.setLineDash([s * 0.2, s * 0.14]); ctx.strokeStyle = color; ctx.lineWidth = s * 0.16; ctx.moveTo(x - s * 0.45, y + s * 0.2); ctx.lineTo(x + s * 0.45, y - s * 0.2); ctx.stroke(); ctx.restore(); return; }
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function createPlanView(canvas, { onPick = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  let plan = null, region = null, level = 'all', selected = null, base = null, routeAreas = [];
  let layers = { monsters: true, loot: true, traps: true, lights: false, events: true, objectives: true, secrets: true, props: false, route: true };
  const view = { x: 0, z: 0, scale: 4 };     // world point at the canvas centre, pixels per metre

  function setPlan(next, mainRoute = []) {
    plan = next;
    region = plan.grid ? regionMap(plan.grid) : null;
    routeAreas = mainRoute;
    selected = null;
    base = null;
    fit();
  }
  const visibleLevel = n => level === 'all' || String(n) === String(level);
  const levelOfTile = t => {
    const v = region[t];
    if (v < 0) return null;
    return v < plan.grid.rooms.length ? plan.grid.rooms[v].level : plan.grid.corridors[v - plan.grid.rooms.length].level;
  };

  /** The floor drawn once per plan + level into an offscreen canvas, 4 px a tile, then scaled. */
  function bake() {
    const grid = plan.grid, { cols, rows } = grid, px = 6;
    const off = document.createElement('canvas');
    off.width = cols * px; off.height = rows * px;
    const o = off.getContext('2d');
    const pit = new Map();
    for (const f of grid.features.filter(f => f.kind === 'pit')) for (const t of f.cells) pit.set(t, f.fluid);
    for (let t = 0; t < cols * rows; t++) {
      const c = grid.cells[t];
      if (c === CODE.ROCK) continue;
      const v = region[t], room = v >= 0 && v < grid.rooms.length ? grid.rooms[v] : null;
      const dim = !visibleLevel(levelOfTile(t));
      let fill = room ? PURPOSE_HUE[room.purpose] ?? '#5c5a56' : '#4a4844';
      if (room?.shape === 'outdoor') fill = '#5f6a4a';
      if (c === CODE.CHASM) fill = pit.get(t) === 'lava' ? '#e2561f' : pit.get(t) === 'water' ? '#2c5a72' : '#0b0a0a';
      if (c === CODE.GATE) fill = '#b84a3a';
      if (c === CODE.SECRET) fill = '#7c5cc4';
      o.globalAlpha = dim ? 0.18 : 1;
      o.fillStyle = fill;
      o.fillRect((t % cols) * px, Math.floor(t / cols) * px, px, px);
    }
    // ramps: hatching down the slope
    o.globalAlpha = 1;
    for (const s of grid.stairs) {
      if (!visibleLevel(s.from) && !visibleLevel(s.to)) o.globalAlpha = 0.18;
      o.strokeStyle = 'rgba(255,240,210,0.35)'; o.lineWidth = 1;
      const T = s.tiles;
      for (let a = 0; a < (s.axis === 'x' ? T.w : T.h); a++) {
        o.beginPath();
        if (s.axis === 'x') { o.moveTo((T.x + a) * px + px / 2, T.z * px); o.lineTo((T.x + a) * px + px / 2, (T.z + T.h) * px); }
        else { o.moveTo(T.x * px, (T.z + a) * px + px / 2); o.lineTo((T.x + T.w) * px, (T.z + a) * px + px / 2); }
        o.stroke();
      }
      o.globalAlpha = 1;
    }
    // walls: a light line wherever floor meets rock
    o.fillStyle = '#d9d0bd';
    for (let k = 0; k < rows; k++) for (let i = 0; i < cols; i++) {
      const t = k * cols + i;
      if (grid.cells[t] === CODE.ROCK) continue;
      o.globalAlpha = visibleLevel(levelOfTile(t)) ? 0.9 : 0.15;
      if (k === 0 || grid.cells[t - cols] === CODE.ROCK) o.fillRect(i * px, k * px, px, 1.4);
      if (k === rows - 1 || grid.cells[t + cols] === CODE.ROCK) o.fillRect(i * px, (k + 1) * px - 1.4, px, 1.4);
      if (i === 0 || grid.cells[t - 1] === CODE.ROCK) o.fillRect(i * px, k * px, 1.4, px);
      if (i === cols - 1 || grid.cells[t + 1] === CODE.ROCK) o.fillRect((i + 1) * px - 1.4, k * px, 1.4, px);
    }
    o.globalAlpha = 1;
    base = { canvas: off, px };
  }

  const toScreen = (x, z) => [canvas.width / 2 + (x - view.x) * view.scale, canvas.height / 2 + (z - view.z) * view.scale];
  const toWorld = (sx, sy) => [view.x + (sx - canvas.width / 2) / view.scale, view.z + (sy - canvas.height / 2) / view.scale];

  function fit() {
    if (!plan?.grid) return;
    const rooms = plan.grid.rooms.filter(r => visibleLevel(r.level));
    if (!rooms.length) return;
    const x0 = Math.min(...rooms.map(r => r.rect[0])), z0 = Math.min(...rooms.map(r => r.rect[1]));
    const x1 = Math.max(...rooms.map(r => r.rect[2])), z1 = Math.max(...rooms.map(r => r.rect[3]));
    resize();
    view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2;
    view.scale = Math.min(canvas.width / (x1 - x0 + 16), canvas.height / (z1 - z0 + 16));
    draw();
  }
  function resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return dpr;
  }

  function draw() {
    if (!plan?.grid) return;
    const dpr = resize();
    const grid = plan.grid;
    if (!base) bake();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#121513';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const [ox, oy] = toScreen(0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base.canvas, ox, oy, grid.cols * TILE * view.scale, grid.rows * TILE * view.scale);
    const s = Math.max(7, Math.min(18, view.scale * 1.2)) * dpr / 1.4;
    const shown = at => { const t = tileOf(grid, at[0], at.length === 3 ? at[2] : at[1]); return t >= 0 && visibleLevel(levelOfTile(t)); };
    const mark = (kind, at) => { if (!shown(at)) return; const [x, y] = toScreen(at[0], at.length === 3 ? at[2] : at[1]); drawMark(ctx, kind, x, y, s); };
    // selection outline
    if (selected) {
      const room = grid.rooms.find(r => r.id === selected);
      const [x0, y0] = toScreen(room.rect[0], room.rect[1]), [x1, y1] = toScreen(room.rect[2], room.rect[3]);
      ctx.strokeStyle = '#f6c277'; ctx.lineWidth = 2.5 * dpr; ctx.setLineDash([8 * dpr, 5 * dpr]);
      ctx.strokeRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6); ctx.setLineDash([]);
    }
    if (layers.route && routeAreas.length > 1) {
      ctx.strokeStyle = MARKS.route.color; ctx.lineWidth = 2.5 * dpr; ctx.setLineDash([7 * dpr, 6 * dpr]); ctx.globalAlpha = 0.9;
      ctx.beginPath();
      for (const id of routeAreas) { const a = plan.areas.find(item => item.id === id); const [x, y] = toScreen(a.at[0], a.at[2]); ctx.lineTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    if (layers.props) for (const a of plan.assets ?? []) if (a.solid) mark('props', a.at);
    for (const c of grid.columns) if (shown([c.x, c.z])) { const [x, y] = toScreen(c.x, c.z); ctx.fillStyle = '#c8c2b4'; ctx.beginPath(); ctx.arc(x, y, Math.max(2, c.r * view.scale), 0, Math.PI * 2); ctx.fill(); }
    if (layers.lights) for (const l of plan.lights ?? []) if (l.kind !== 'sun') mark('lights', l.at);
    if (layers.traps) for (const h of (plan.hazards ?? []).filter(h => !h.pit)) mark('traps', h.at);
    if (layers.loot) for (const l of plan.loot ?? []) mark('loot', l.at);
    if (layers.secrets) for (const sec of plan.secrets ?? []) mark('secrets', sec.at);
    if (layers.objectives) for (const f of grid.features.filter(f => f.kind === 'lever' || f.kind === 'key')) mark('objectives', f.at);
    if (layers.events) for (const e of plan.events ?? []) mark('events', e.at);
    if (layers.monsters) {
      for (const pack of plan.encounters ?? []) {
        if (pack.route && shown(pack.route[0])) {
          ctx.strokeStyle = 'rgba(255,120,110,0.8)'; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([4 * dpr, 4 * dpr]);
          ctx.beginPath(); for (const p of pack.route) ctx.lineTo(...toScreen(p[0], p[2])); ctx.stroke(); ctx.setLineDash([]);
        }
        for (const m of pack.members) mark(m.boss ? 'boss' : 'monsters', m.at);
      }
    }
    // entrances and exits
    for (const e of [...grid.entrances, ...grid.exits]) {
      if (!shown(e.at)) continue;
      const [x, y] = toScreen(e.at[0], e.at[1]);
      ctx.strokeStyle = '#79e5c6'; ctx.lineWidth = 2.5 * dpr; ctx.beginPath(); ctx.arc(x, y, s * 0.8, 0, Math.PI * 2); ctx.stroke();
    }
    // room names when there is room for them
    if (view.scale * 20 > 70 * dpr / 1.4) {
      ctx.font = `600 ${Math.round(11 * dpr)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const room of grid.rooms) {
        if (!visibleLevel(room.level)) continue;
        const name = plan.areas.find(a => a.id === room.id)?.name ?? room.id;
        const [x, y] = toScreen(room.heart?.[0] ?? (room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2 + (room.rect[3] - room.rect[1]) * 0.36);
        const w = ctx.measureText(name).width + 10 * dpr;
        ctx.fillStyle = 'rgba(12,14,13,0.78)'; ctx.fillRect(x - w / 2, y - 9 * dpr, w, 18 * dpr);
        ctx.fillStyle = room.id === selected ? '#f6c277' : '#efe6d2'; ctx.fillText(name, x, y);
      }
    }
  }

  // pan, zoom, pinch, tap
  const pointers = new Map();
  let moved = 0, pinch = null;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pointers.size === 2) pinch = null; });
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const dpr = Math.min(devicePixelRatio, 2), [px, py] = pointers.get(e.pointerId);
    if (pointers.size === 1) {
      view.x -= (e.clientX - px) * dpr / view.scale; view.z -= (e.clientY - py) * dpr / view.scale;
      moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py);
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) view.scale = Math.max(0.5, Math.min(40, view.scale * d / pinch));
      pinch = d; moved = 99;
    }
    draw();
  });
  const up = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (moved > 6 || !plan?.grid) return;
    const rect = canvas.getBoundingClientRect(), dpr = canvas.width / rect.width;
    const [x, z] = toWorld((e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr);
    const t = tileOf(plan.grid, x, z), v = t >= 0 ? region[t] : -1;
    if (v >= 0 && v < plan.grid.rooms.length && visibleLevel(plan.grid.rooms[v].level)) onPick(plan.grid.rooms[v].id);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect(), dpr = canvas.width / rect.width;
    const before = toWorld((e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr);
    view.scale = Math.max(0.5, Math.min(40, view.scale * Math.exp(-e.deltaY * 0.0015)));
    const after = toWorld((e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr);
    view.x += before[0] - after[0]; view.z += before[1] - after[1];
    draw();
  }, { passive: false });

  return {
    setPlan, draw, fit,
    /** Where a world point is drawn, in CSS pixels from the canvas's top left (tests tap rooms with it). */
    screenOf(x, z) { const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width, [sx, sy] = toScreen(x, z); return [sx / dpr, sy / dpr]; },
    setLevel(value) { level = value; base = null; fit(); },
    setLayers(value) { Object.assign(layers, value); draw(); },
    layers: () => ({ ...layers }),
    select(id) {
      selected = id;
      const room = plan?.grid?.rooms.find(r => r.id === id);
      if (room && !visibleLevel(room.level)) { level = 'all'; base = null; }
      if (room) { view.x = room.heart?.[0] ?? (room.rect[0] + room.rect[2]) / 2; view.z = room.heart?.[1] ?? (room.rect[1] + room.rect[3]) / 2; }
      draw();
    },
  };
}
