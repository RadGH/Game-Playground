// Crownmarch — placing buildings (R2): the build menu's cards (a picture of each building drawn by the House Kit, its
// price, why it is locked), and the placement session — the ghost on the 4 m grid (the building itself, see-through,
// green when it can go there, red when not; every cell of its footprint lit), its price and, when refused, the reason in
// words (the sim's own rule, asked of the page's mirror of the town), the comfort reach of a comfort building, walls and
// roads dragged as lines. Every device: mouse (hover, click, drag a line, right click cancels), touch (tap to put the
// ghost there, drag to draw a line, Build to confirm), controller (the ghost at the crosshair, A places or starts / ends a
// line, B cancels).
//
//   const B = createBuilder({ app, scene, M, hk, tv, town, data, ages, renderer })
//   await B.pictures()                     the cards' pictures (once, behind the build menu's first opening)
//   B.start(kind) · B.cancel() · B.active · B.kind
//   B.hover(px, py) · B.down(px, py) · B.move(px, py) · B.up(px, py) · B.tap(px, py) · B.confirm()   (input.js calls these)
//   B.update()                             the ghost follows the camera when aimed at the screen's centre (touch / pad)
//   B.state() → { kind, ok, reason, cost, count, cells }
import * as THREE from 'three';
import { fmt } from '../../../../shared/format.js';

export function createBuilder({ app, scene, M, hk, tv, town, data, ages, renderer }) {
  const K = data.kinds, g = M.grid, cell = g.cell;
  const group = new THREE.Group(); group.name = 'build ghost'; group.visible = false; scene.add(group);
  const okCol = new THREE.Color('#6fe08a'), noCol = new THREE.Color('#ff6a5e');
  const ghostMat = new THREE.MeshBasicMaterial({ color: okCol, transparent: true, opacity: 0.45, depthWrite: false });
  const tileMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const tileGeo = new THREE.PlaneGeometry(cell - 0.3, cell - 0.3).rotateX(-Math.PI / 2);
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, 400); tiles.count = 0; tiles.frustumCulled = false; tiles.renderOrder = 6; group.add(tiles);
  const wallGeo = new THREE.BoxGeometry(0.6, 4, cell * 0.9);
  const posts = new THREE.InstancedMesh(wallGeo, ghostMat, 400); posts.count = 0; posts.frustumCulled = false; posts.renderOrder = 6; group.add(posts);
  const previews = new Map();       // kind → group (the building, see-through)
  const _m = new THREE.Matrix4(), _c = new THREE.Color(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  let S = null;                     // the session: { kind, at: [ci, cj], from: [ci, cj] | null, cells, check, line }
  let pics = null;

  const E = () => app.empire || { gold: 0, wood: 0, age: 1 };
  const seat = () => app.seat;
  const isLine = kind => !!K[kind]?.drag;
  const cellAtScreen = (px, py) => { const p = app.groundAtScreen(px, py); if (!p) return null; const c = g.cellAt(p[0], p[1]); return c < 0 ? null : g.ij(c); };

  // ---------------------------------------------------------------- the picture of each building (rendered once)
  // (L1, lag report #326: a picture a frame — all of them in one go froze the page 0.8 s; { first: true } draws only the first,
  // behind the loading card, so its shaders are built there)
  let picsDone = null;
  async function pictures({ first = false } = {}) {
    if (picsDone) return picsDone;
    if (!first) return (picsDone = drawPictures(false));
    await drawPictures(true);
    return pics;
  }
  async function drawPictures(firstOnly) {
    pics ||= {};
    const size = 160, rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#f4f0ff', '#6a5a44', 1.6));
    const sun = new THREE.DirectionalLight('#fff2dc', 2.4); sun.position.set(-20, 40, -14); sc.add(sun);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
    const buf = new Uint8Array(size * size * 4), canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const cx = canvas.getContext('2d'), img = cx.createImageData(size, size);
    const kinds = [...data.order, ...Object.keys(K).filter(k => K[k].from), ...Object.keys(K).filter(k => K[k].camp && !(K[k].campTower > 1))];     // (R6: the hero's camp too)
    for (const kind of firstOnly ? kinds.slice(0, 1) : kinds) {
      if (pics[kind]) continue;
      const obj = previewOf(kind, false); if (!obj) continue;
      sc.add(obj);
      const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), r = Math.max(2.5, box.getSize(new THREE.Vector3()).length() / 2);
      cam.position.set(c.x + r * 1.7, c.y + r * 1.55, c.z + r * 2.1); cam.lookAt(c); cam.updateMatrixWorld();
      const was = renderer.getRenderTarget(), bg = sc.background;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      renderer.setRenderTarget(was); sc.background = bg;
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      cx.putImageData(img, 0, 0);
      pics[kind] = canvas.toDataURL('image/webp', 0.85);
      sc.remove(obj);
      await new Promise(r => { let d = false; const go = () => { if (!d) { d = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 100); });
    }
    renderer.setClearColor(0x000000, 1);
    rt.dispose();
    return pics;
  }

  /** The building drawn by the House Kit (flat ground, at the origin): the ghost (see-through) or a card's picture. */
  function previewOf(kind, ghost = true) {
    const key = kind + (ghost ? '|g' : '');
    if (previews.has(key)) return previews.get(key);
    const k = K[kind]; if (!k) return null;
    const [w, d] = k.size;
    const b = { id: 0, kind, i0: 0, j0: 0, w, d, x: 0, z: 0, site: false, house: k.house ? { tier: 0 } : null, gate: k.gate ? { axis: 'z' } : null };
    let desc = tv.descFor(b);
    if (kind === 'wall' || kind === 'gate' || kind === 'tower' || kind === 'road' || k.campTower) {
      // a short piece of it on its own grid round the origin
      const G = { cell, origin: [-cell * 2.5, -cell * 0.5], style: 'palisade', walls: [], gates: [], towers: [], roads: [], surface: 'earth' };
      if (kind === 'wall') G.walls.push([0, 0], [1, 0], [2, 0], [3, 0], [4, 0]);
      if (kind === 'gate') { G.walls.push([0, 0], [1, 0], [3, 0], [4, 0]); G.gates.push({ i: 2, j: 0, axis: 'z' }); }
      if (kind === 'tower') { G.walls.push([0, 0], [1, 0], [3, 0], [4, 0]); G.towers.push([2, 0]); }
      if (k.campTower) G.towers.push([2, 0]);
      if (kind === 'road') G.roads.push([0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [2, 1], [2, -1]);
      desc = { seed: 3, culture: 'timber-village', grid: G };
      if (ghost) { previews.set(key, null); return null; }
    }
    const res = hk.build(desc, { shadows: false });
    const obj = res.group;
    if (ghost) obj.traverse(o => { if (o.isMesh) { o.material = ghostMat; o.renderOrder = 6; } });
    obj.name = 'preview ' + kind;
    previews.set(key, obj);
    return obj;
  }

  // ---------------------------------------------------------------- the session
  function start(kind) {
    cancel();
    S = { kind, at: null, from: null, cells: null, check: null, line: null, pending: false };
    const pv = previewOf(kind);
    if (pv) group.add(pv);
    S.preview = pv;
    group.visible = true;
    app.toggleGrid(true, true);
    // touch / pad: the ghost starts at the middle of the screen
    if (app.device !== 'keys') aim(...app.screenCentre());
    app.onBuild?.();
  }
  function cancel() {
    if (!S) return;
    if (S.preview) group.remove(S.preview);
    S = null; group.visible = false; tiles.count = 0; posts.count = 0;
    tv.ring(null);
    app.toggleGrid(false, true);
    app.onBuild?.();
  }
  /** Put the ghost (or the line's far end) on the cell under a screen point. */
  function aim(px, py) {
    if (!S) return;
    const ij = cellAtScreen(px, py); if (!ij) return;
    if (S.from) S.line = town.lineCells(S.kind, S.from, ij);
    S.at = ij;
    refresh();
  }
  function refresh() {
    if (!S?.at) return;
    const k = K[S.kind];
    if (S.line || isLine(S.kind)) {
      const cells = S.line || [S.at];
      const L = town.checkLine(E(), seat(), S.kind, cells);
      S.check = { ok: L.ok, reason: L.reason, cost: L.cost, count: L.count, rows: L.rows, total: cells.length };
    } else {
      const r = town.check(E(), seat(), S.kind, S.at[0], S.at[1]);
      S.check = { ok: r.ok, reason: r.ok ? null : r.reason, cost: r.cost, count: r.ok ? 1 : 0, rows: r.cells?.map(c => { const [i, j] = g.ij(c); return { i, j, c, ok: r.ok }; }) || [], fp: r };
    }
    draw();
    // a comfort building shows how far it reaches
    if (k.comfort && S.check.fp) tv.ring(S.check.fp.x, S.check.fp.z, k.comfort.reach, S.check.ok ? '#ffd35a' : '#ff8a70');
    else tv.ring(null);
    app.onBuild?.();
  }
  function draw() {
    const C = S.check, rows = C.rows || [];
    let n = 0, w = 0;
    for (const r of rows) {
      if (n >= 400) break;
      const [x, z] = g.centre(g.idx(r.i, r.j)), y = M.walkY(x, z);
      _m.makeTranslation(x, y + 0.3, z); tiles.setMatrixAt(n, _m); tiles.setColorAt(n, _c.copy(r.ok ? okCol : noCol)); n++;
      if (S.kind === 'wall' || S.kind === 'gate') { _m.makeTranslation(x, y + 2, z); posts.setMatrixAt(w++, _m); }
    }
    tiles.count = n; tiles.instanceMatrix.needsUpdate = true; if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    posts.count = w; posts.instanceMatrix.needsUpdate = true;
    ghostMat.color.copy(C.ok ? okCol : noCol);
    if (S.preview && C.fp) { const y = M.heightAt(C.fp.x, C.fp.z); S.preview.position.set(C.fp.x, y, C.fp.z); S.preview.visible = true; }
    else if (S.preview) S.preview.visible = false;
  }
  /** Send it to the sim (the chosen workers build it). */
  async function commit({ keep = false } = {}) {
    if (!S?.check || S.pending) return false;
    if (!S.check.ok) { app.toast(S.check.reason || 'It cannot go there.', 'bad'); return false; }
    const kind = S.kind, ids = [...app.units.selected].filter(id => app.units.byId.get(id)?.kind === 'worker');
    S.pending = true;
    const mine = S;                 // (a new session may start while the sim answers: only this one is closed)
    // the chosen workers take it on after what they are already building (laid sites wait in their list)
    const msg = S.line ? { t: 'line', kind, cells: S.line, ids, queue: true } : { t: 'build', kind, ci: S.at[0], cj: S.at[1], ids, queue: true };
    const res = await app.units.cmd(seat(), msg);
    mine.pending = false;
    if (!res?.ok) { app.toast(res?.reason || 'It cannot go there.', 'bad'); return false; }
    if (res.note) app.toast(res.note, 'info');
    if (!ids.length) app.toast(`${K[kind].name} laid out: choose workers and send them to build it.`, 'info');
    if (S !== mine) return true;
    if (keep) { S.from = null; S.line = null; refresh(); }
    else cancel();
    return true;
  }

  return {
    pictures, start, cancel, confirm: commit, previewOf,
    get active() { return !!S; }, get kind() { return S?.kind || null; }, get line() { return !!S?.from; },
    isLine: () => !!S && isLine(S.kind),
    /** mouse moving with no button: the ghost follows */
    hover(px, py) { if (S && !S.from) aim(px, py); },
    /** mouse / touch press: a line starts here (a single building just aims) */
    down(px, py) { if (!S) return; aim(px, py); if (isLine(S.kind) && S.at) { S.from = [...S.at]; S.line = [S.at]; refresh(); } },
    move(px, py) { aim(px, py); },
    /** release: a mouse places at once (Shift keeps the tool); touch waits for Build */
    up(px, py, { place = true, keep = false } = {}) { if (!S) return; aim(px, py); if (place) commit({ keep }); },
    tap(px, py) { if (S) aim(px, py); },
    /** the controller's A: a single building places; a line starts, then ends */
    padPress() {
      if (!S) return;
      const [cx, cy] = app.screenCentre();
      if (isLine(S.kind) && !S.from) { this.down(cx, cy); return; }
      aim(cx, cy); commit();
    },
    /** touch / pad: the ghost (or a line's end) stays under the screen's middle as the map moves */
    update() { if (S && app.device === 'pad') aim(...app.screenCentre()); },
    state: () => (S ? { kind: S.kind, ok: !!S.check?.ok, reason: S.check?.reason || null, cost: S.check?.cost || null, count: S.check?.count || 0, total: S.check?.total || 1, line: !!S.from, at: S.at } : null),
    costText(k) { const c = typeof k === 'string' ? K[k] : k; return [c.gold ? `${fmt(c.gold)} gold` : '', c.wood ? `${fmt(c.wood)} wood` : ''].filter(Boolean).join(' · ') || 'free'; },
  };
}
