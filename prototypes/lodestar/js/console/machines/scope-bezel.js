// The Tactical Scope: the only view of the world (PLAN §0.1). A CRT behind a brass-and-steel bezel with a grid
// reference stencilled round the glass, a readout strip (pen grid ref, range, filter), the DEGAUSS button, and the
// light pen. The picture comes from a renderer fed §1.2 frames: M1's WebGL scope when it is wired (`?renderer=m1`
// and a js/render/scope.js exporting createScopeRenderer), else the stand-in 2D renderer.

import { machinePanel } from './panel.js';
import { colName, GRID, gridRef } from '../view.js';
import { createPen } from '../pen.js';
import { createStubScope } from '../stub/scope2d.js';
import { drawGrid, drawHQ, drawRing, drawReticle, drawBlueprint, drawMarker, PHOSPHOR } from '../../render/sprites.js';

export async function pickRenderer(canvas, materials, link) {
  if (link?.kind === 'm1') {
    try { const { createM1Renderer } = await import('../m1-bridge.js'); return await createM1Renderer({ canvas, materials, size: link.size }); }
    catch (e) { console.warn('M1 scope renderer not usable; using the stand-in picture', e); }
  }
  const want = new URLSearchParams(location.search).get('renderer');
  if (want === 'm1') {
    try {
      const m = await import('../../render/scope.js');
      if (typeof m.createScopeRenderer === 'function') {
        const r = await m.createScopeRenderer({ canvas, materials });
        if (r && ['ingest', 'resize', 'render'].every(k => typeof r[k] === 'function')) return r;
      }
    } catch (e) { console.warn('M1 scope renderer not usable yet; using the stand-in', e); }
  }
  return createStubScope({ canvas, materials });
}

export async function mountScope(C) {
  const { el, body } = machinePanel({ id: 'scope', title: 'TACTICAL SCOPE', cls: 'machine-scope' });
  body.innerHTML = `
    <div class="bezel">
      <div class="grid-cols" aria-hidden="true"></div>
      <div class="grid-rows" aria-hidden="true"></div>
      <div class="glass" data-pad="scope" tabindex="-1" aria-label="Tactical scope picture">
        <canvas class="scope-world"></canvas>
        <canvas class="scope-over"></canvas>
        <div class="crt-lines"></div><div class="crt-shine"></div><div class="crt-vignette"></div>
        <div class="scope-stamp stamp-chart">CHART</div>
        <div class="scope-stamp stamp-filter"></div>
        <div class="scope-stamp stamp-paused">TIME STOPPED</div>
      </div>
    </div>
    <div class="scope-readout">
      <span class="ro ro-grid" title="Grid square under the pen">GRID <b>—</b></span>
      <span class="ro ro-cell"><b>—</b></span>
      <span class="ro ro-range">RANGE <b>—</b></span>
      <span class="ro ro-filter"><b>SIGHT</b></span>
      <button type="button" class="degauss" aria-label="Degauss">DEGAUSS</button>
    </div>`;
  const glass = body.querySelector('.glass');
  const world = body.querySelector('.scope-world'), over = body.querySelector('.scope-over');
  const octx = over.getContext('2d');
  const colsEl = body.querySelector('.grid-cols'), rowsEl = body.querySelector('.grid-rows');
  const ro = { grid: body.querySelector('.ro-grid b'), cell: body.querySelector('.ro-cell b'), range: body.querySelector('.ro-range b'), filter: body.querySelector('.ro-filter b') };
  const renderer = await pickRenderer(world, C.game.link.materials, C.game.link);
  const { view, state, data } = C;
  el.dataset.renderer = renderer.kind;
  let lastVk = '', dpr = 1, W = 1, H = 1, ents = new Map(), blueprints = [], markers = [], lastGridKey = '', lastPaint = 0, wobble = 0;

  const pen = createPen({
    glass, view, data,
    getTool: () => state.get('tool'),
    getSettings: () => C.settings,
    sound: (id, o) => C.room.play(id, o),
    onZoom: (d, sx, sy) => C.rangeStep(d, sx, sy),
    onStroke: (tool, pts) => {
      const cmd = { wall: 'drawWall', road: 'drawRoad', rail: 'drawRail', order: 'setOrder' }[tool];
      blueprints.push({ kind: tool, pts, state: 'placed', at: performance.now() });
      C.send(tool === 'order' ? { t: cmd, squad: null, order: { type: 'patrol', path: pts } } : { t: cmd, pts, closed: false });
    },
    onClick: (tool, [x, y]) => C.send(tool === 'build' ? { t: 'build', type: null, x, y, rot: 0 } : { t: 'demolish', id: null, x, y }),
    // things worth pointing at: buildings, and the surface outcrops the map was made with
    snapTargets: () => [...[...ents.values()].map(e => ({ x: e.x / 256, y: e.y / 256 })), ...(C.game.link.debug?.map?.outcrops || []).filter(o => o && o.x != null)],
  });

  function resize() {
    const r = glass.getBoundingClientRect();
    if (!r.width || !r.height) return;
    dpr = Math.min(2, window.devicePixelRatio || 1) * ([0.75, 1, 1][C.settings.quality] ?? 1);
    W = r.width; H = r.height;
    view.setScreen(W, H);
    renderer.resize(W, H, dpr);
    over.width = Math.round(W * dpr); over.height = Math.round(H * dpr);
    pen.follow(); lastGridKey = '';
  }
  new ResizeObserver(resize).observe(glass);

  function paintGrid() {
    const [x0, y0, x1, y1] = view.rect();
    const key = [Math.round(x0), Math.round(y0), view.ppc, W, H].join(',');
    if (key === lastGridKey) return; lastGridKey = key;
    // one stencil per 64-cell square; at long range only every second or fourth so the labels never collide
    const every = Math.max(1, Math.ceil(26 / (GRID * view.ppc)));
    const step = GRID * every, [N] = view.size;
    let ch = '', rh = '';
    for (let gx = Math.max(0, Math.floor(x0 / step) * step); gx < Math.min(N, x1); gx += step) {
      const [sx] = view.toScreen(gx + step / 2, 0); if (sx < 6 || sx > W - 6) continue;
      ch += `<span style="left:${sx.toFixed(0)}px">${colName(gx / GRID)}</span>`;
    }
    for (let gy = Math.max(0, Math.floor(y0 / step) * step); gy < Math.min(N, y1); gy += step) {
      const [, sy] = view.toScreen(0, gy + step / 2); if (sy < 6 || sy > H - 6) continue;
      rh += `<span style="top:${sy.toFixed(0)}px">${gy / GRID + 1}</span>`;
    }
    colsEl.innerHTML = ch; rowsEl.innerHTML = rh;
  }

  function overlay(t) {
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, W, H);
    const step = view.ppc >= 2 ? GRID : GRID * 4;
    drawGrid(octx, view, W, H, step);
    for (const e of ents.values()) {
      const [sx, sy] = view.toScreen(e.x / 256, e.y / 256);
      if (e.type === 'hq') {
        const sensors = C.hud?.sensors || [];
        for (const s of sensors) drawRing(octx, ...view.toScreen(s.x, s.y), s.r * view.ppc);
        drawHQ(octx, sx, sy, (e.w || 48) * view.ppc * 0.5, t);
      }
    }
    const now = performance.now();
    blueprints = blueprints.filter(b => now - b.at < (b.state === 'refused' ? 1600 : 2600));
    for (const b of blueprints) drawBlueprint(octx, b.pts.map(p => view.toScreen(p[0], p[1])), { kind: b.kind, state: b.state, alpha: Math.max(0, 1 - (now - b.at) / (b.state === 'refused' ? 1600 : 2600)) });
    const s = pen.stroke;
    if (s) drawBlueprint(octx, [...s.pts, [pen.pen.x, pen.pen.y]].map(p => view.toScreen(p[0], p[1])), { kind: s.tool, state: 'drawing' });
    markers = markers.filter(m => now - m.at < 2400);
    for (const m of markers) drawMarker(octx, ...view.toScreen(m.x, m.y), now - m.at, m.colour);
    const p = pen.pen;
    if (p.src !== 'none' && (p.over || p.src !== 'mouse' || s)) {
      const [sx, sy] = view.toScreen(p.x, p.y);
      drawReticle(octx, sx, sy, { tool: state.get('tool'), t, finger: p.finger });
    }
  }

  function readout() {
    const p = pen.pen;
    const has = p.src !== 'none';
    const x = Math.round(p.x), y = Math.round(p.y);
    ro.grid.textContent = has ? gridRef(x, y) : gridRef(view.cx, view.cy);
    ro.cell.textContent = has ? `${x},${y}` : `${Math.round(view.cx)},${Math.round(view.cy)}`;
  }

  const api = {
    el, glass, view, pen, renderer,
    get kind() { return renderer.kind; },
    ingest(frame) {
      renderer.ingest(frame);
      for (const e of frame.entMeta || []) ents.set(e.id, e);
    },
    frame(t) {
      const chartMode = view.ppc < data.range.chartBelow;
      el.classList.toggle('chart', chartMode);
      const vk = `${view.cx.toFixed(2)},${view.cy.toFixed(2)},${view.ppc},${state.get('filter')},${W},${H}`;
      const need = renderer.dirty || vk !== lastVk || t - lastPaint > 66 || wobble > 0;
      lastVk = vk;
      if (need) { renderer.render({ view, filter: state.get('filter'), chartMode, t }); lastPaint = t; }
      overlay(t); paintGrid(); readout();
    },
    resize,
    setRange(i) { ro.range.textContent = data.range.labels[i]; lastGridKey = ''; },
    setFilter(f) {
      const row = data.filters.find(x => x.id === f);
      ro.filter.textContent = row.label;
      const st = body.querySelector('.stamp-filter'); st.textContent = row.empty || ''; st.classList.toggle('on', !!row.empty);
      el.dataset.filter = f;
    },
    setPaused(p) { el.classList.toggle('paused', p); },
    centreOn(x, y, colour) { view.centre(x, y); pen.follow(); markers.push({ x, y, at: performance.now(), colour: colour || PHOSPHOR.amber }); },
    refused(cmd) { const b = [...blueprints].reverse().find(x => x.state === 'placed'); if (b) { b.state = 'refused'; b.at = performance.now(); } },
    degauss() {
      C.room.play('degauss');
      glass.classList.remove('degaussing'); void glass.offsetWidth; glass.classList.add('degaussing');
      wobble = 1; setTimeout(() => { wobble = 0; glass.classList.remove('degaussing'); }, 900);
    },
    /** Drawn == measured: the cell's fog state and the drawn pixel at its screen spot. */
    probe(x, y) {
      // the fog field is one value per 4×4 cells, drawn with soft edges: measure at the middle of the 4×4 square,
      // where the drawn picture is exactly that square's state
      const [sx, sy] = view.toScreen((x >> 2) * 4 + 2, (y >> 2) * 4 + 2);
      return { fog: renderer.fogAt(x, y), gas: renderer.gasAt?.(x, y), light: renderer.lightAt?.(x, y), cell: renderer.cellAt?.(x, y), sx, sy, px: (sx >= 0 && sy >= 0 && sx < W && sy < H) ? renderer.pixelAt(sx, sy) : null };
    },
  };
  body.querySelector('.degauss').addEventListener('click', () => api.degauss());
  return api;
}
