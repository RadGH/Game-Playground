// The World map — the Map window's first tab (owner 2026-11-30: "I'm not sure where to go to get to the next zone …
// Can we have a region map too. Stylized as always, nothing placeholder or mvp"). The whole road of the story on one
// parchment: Brightwater Vale painted from its own terrain with its chapters (I-VII) as wax seals joined by a red ink
// route, the East Road on to Ashfield (VIII) and down into the Catacombs (IX), the Grand Arena by Larkford, closed land
// under hatched fog, and where you are. Beside it, the chapters in order: done, where you are now and what to do next,
// and what opens each closed one.
//
//   worldTab(app, body, win)
import { esc } from './kit.js';
import { glyph } from './icons.js';
import { range } from '../../../../../shared/format.js';
import { createTerrain } from '../../world/terrain.js';
import { chapterLocks } from '../../world/chapters.js';
import { paintRegion, paper, seal, inkLabel, drawFrame, ROMAN } from './map-paint.js';
import { nextStepWords } from './chapter-card.js';

const MAPS = { vale: '../../../data/map.json', ashfield: '../../../data/regions/ashfield-map.json' };
/** The Vale's chapters (data/chapters.json): the region you stand in may be Ashfield, the arena or a dungeon. */
let chaptersP = null;
const loadChapters = app => app.W?.data?.chapters ? Promise.resolve(app.W.data.chapters) : (chaptersP ||= fetch(new URL('../../../data/chapters.json', import.meta.url)).then(r => r.json()));
const terrains = new Map();     // region → Promise<{ T, map }>
function terrainOf(app, id) {
  if (app.W?.region === id || (id === 'vale' && (!app.W?.region || app.W.region === 'vale') && !app.W?.dungeon && app.W?.data?.map?.areas?.some(a => a.id === 'larkford_safe'))) return Promise.resolve({ T: app.W.terrain, map: app.W.data.map });
  if (!terrains.has(id)) terrains.set(id, fetch(new URL(MAPS[id], import.meta.url)).then(r => r.json()).then(map => ({ T: createTerrain(map), map })));
  return terrains.get(id);
}
const painted = new Map();     // key → canvas
const S = 0.78;                // map pixels per metre for both regions (one scale: Ashfield is drawn at its true size beside the Vale)

async function paintWorld(app) {
  const ws = app.ws || { quests: {} };
  const chapters = await loadChapters(app);
  const [vale, ash] = await Promise.all([terrainOf(app, 'vale'), terrainOf(app, 'ashfield')]);
  const C = chapters || null;
  const locks = chapterLocks(C, vale.map);
  const open = locks.openSet(ws);
  const valeDone = !!ws.quests?.the_barrow_king?.done;
  const key = [...open].sort().join(',') + '|' + valeDone + '|' + (app.W?.region || 'vale');
  if (painted.has(key)) return painted.get(key);
  await document.fonts?.load?.('700 20px Cinzel').catch(() => {});
  const V = paintRegion(vale.T, { locks, open, areas: vale.map.areas, scale: S, frame: false, drawSeals: false });   // seals drawn below, at the World map's size
  const A = paintRegion(ash.T, { scale: S, frame: false, fogAll: !valeDone });   // under the fog until the Vale's story is done
  const PAD = 70, GAP = 150, TOP = 200;
  const W = PAD + V.w + GAP + A.w + PAD, H = TOP + Math.max(V.h, A.h + 220) + PAD;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  paper(x, W, H, 11);
  // each region laid on the sheet with feathered edges (painted onto the parchment, not pasted)
  const lay = (P, ox, oy) => {
    // a soft mask: solid in the middle, fading over the outer 9 % on every side (destination-out the edges, then mask once)
    const f = Math.min(P.w, P.h) * 0.09;
    const mask = document.createElement('canvas'); mask.width = P.w; mask.height = P.h; const mx = mask.getContext('2d');
    mx.fillStyle = '#000'; mx.fillRect(0, 0, P.w, P.h);
    mx.globalCompositeOperation = 'destination-out';
    for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of [[0, 0, f, 0, 0, 0, f, P.h], [P.w, 0, P.w - f, 0, P.w - f, 0, f, P.h], [0, 0, 0, f, 0, 0, P.w, f], [0, P.h, 0, P.h - f, 0, P.h - f, P.w, f]]) {
      const g = mx.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      mx.fillStyle = g; mx.fillRect(rx, ry, rw, rh);
    }
    const t = document.createElement('canvas'); t.width = P.w; t.height = P.h; const tx = t.getContext('2d');
    tx.drawImage(P.canvas, 0, 0); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(mask, 0, 0);
    x.drawImage(t, ox, oy);
  };
  const vx = PAD, vy = TOP, ax = PAD + V.w + GAP, ay = TOP + Math.max(0, (V.h - A.h) / 2) - 40;
  lay(V, vx, vy); lay(A, ax, ay);
  const vP = (wx, wz) => { const [px, py] = V.toPx(wx, wz); return [vx + px, vy + py]; };
  const aP = (wx, wz) => { const [px, py] = A.toPx(wx, wz); return [ax + px, ay + py]; };
  // region names
  inkLabel(x, 'Brightwater Vale', vP(-250, -400)[0], TOP - 40, { size: 50 });
  inkLabel(x, 'Thornmere', vP(330, -400)[0], TOP - 40, { size: 44, colour: '#2f3a24' });
  inkLabel(x, 'Ashfield', ax + A.w / 2, ay - 44, { size: 48, colour: '#3a3030' });
  // the story's route: red ink dashes from seal to seal, then out along the East Road
  const seals = V.chapterSeals.map(sl => ({ ...sl, X: vx + sl.px, Y: vy + sl.py }));
  const east = vP(488, 20), ashIn = [ax + 6, aP(170, 31)[1]], ashMid = aP(-20, -20), crypt = aP(-116, -70);
  const cat = [crypt[0] - 40, ay + A.h + 120];
  const route = [...seals.map(sl => [sl.X, sl.Y]), east, ashIn, ashMid, cat];
  x.save(); x.strokeStyle = 'rgba(138,44,28,.85)'; x.lineWidth = 3.2; x.setLineDash([9, 7]); x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); route.forEach(([px, py], i) => { if (!i) { x.moveTo(px, py); return; } const [qx, qy] = route[i - 1]; x.quadraticCurveTo((qx + px) / 2 + (py - qy) * 0.06, (qy + py) / 2 - (px - qx) * 0.06, px, py); }); x.stroke();
  x.restore();
  // the chapter seals, big enough to read on the whole sheet
  for (const sl of seals) {
    seal(x, sl.X, sl.Y, 24, ROMAN[sl.ch.n] || String(sl.ch.n), sl.state);
    inkLabel(x, sl.ch.title, sl.X, sl.Y + 42, { size: 21, colour: sl.state === 'closed' ? '#45454d' : '#3b2a1a' });
    if (sl.state === 'closed') inkLabel(x, 'Closed', sl.X, sl.Y + 62, { size: 15, colour: '#8a2c1c', italic: true, font: 'Alegreya Sans' });
  }
  // the East Road across the gap, as a road
  x.save(); x.strokeStyle = 'rgba(86,58,32,.85)'; x.lineWidth = 4; x.beginPath(); x.moveTo(...east); x.bezierCurveTo(east[0] + GAP * 0.45, east[1] - 30, ashIn[0] - GAP * 0.45, ashIn[1] + 30, ashIn[0], ashIn[1]); x.stroke();
  x.strokeStyle = 'rgba(236,214,164,.95)'; x.lineWidth = 2; x.stroke(); x.restore();
  inkLabel(x, 'The East Road', (east[0] + ashIn[0]) / 2 + 20, Math.min(east[1], ashIn[1]) - 76, { size: 20, italic: true, font: 'Alegreya Sans' });
  // the Grand Arena in Larkford
  const ar = vP(-272, 150);   // (#296: the arena itself, south of Larkford by the Ford Road)
  x.save(); x.translate(ar[0], ar[1]);
  x.fillStyle = '#d8c39a'; x.strokeStyle = '#3b2a1a'; x.lineWidth = 1.6;
  x.beginPath(); x.ellipse(0, 0, 22, 13, 0, 0, 6.283); x.fill(); x.stroke();
  x.beginPath(); x.ellipse(0, -2, 13, 7, 0, 0, 6.283); x.fillStyle = '#c4a46e'; x.fill(); x.stroke();
  for (let i = -3; i <= 3; i++) { x.beginPath(); x.arc(i * 6, 9, 2.2, Math.PI, 0); x.stroke(); }
  x.restore();
  inkLabel(x, 'The Grand Arena', ar[0], ar[1] + 30, { size: 19, italic: true, font: 'Alegreya Sans' });
  inkLabel(x, 'always open', ar[0], ar[1] + 50, { size: 15, italic: true, font: 'Alegreya Sans', colour: '#2f5a2a' });
  // the Catacombs: a crypt door under Ashfield's hill
  x.save(); x.translate(cat[0], cat[1]);
  x.fillStyle = '#b7ad9c'; x.strokeStyle = '#3b2a1a'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(-34, 26); x.lineTo(-34, -6); x.quadraticCurveTo(0, -46, 34, -6); x.lineTo(34, 26); x.closePath(); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(-18, 26); x.lineTo(-18, 0); x.quadraticCurveTo(0, -24, 18, 0); x.lineTo(18, 26); x.closePath(); x.fillStyle = '#231a14'; x.fill(); x.stroke();
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-30 + i * 2, 26 + i * 4); x.lineTo(30 - i * 2, 26 + i * 4); x.strokeStyle = 'rgba(59,42,26,.7)'; x.lineWidth = 1.2; x.stroke(); }
  x.restore();
  inkLabel(x, 'The Catacombs', cat[0], cat[1] + 62, { size: 26, colour: '#3a3030' });
  // the seals beyond the Vale (VIII Ashfield, IX the Catacombs) — open with the end of the Vale's story
  const after = valeDone ? 'current' : 'closed';
  seal(x, ashMid[0], ashMid[1], 24, 'VIII', after);
  seal(x, cat[0] + 62, cat[1] - 20, 24, 'IX', after);
  if (!valeDone) {   // fog over the lands beyond until the Vale's story is done
    inkLabel(x, 'Closed', ashMid[0], ashMid[1] + 40, { size: 17, italic: true, font: 'Alegreya Sans', colour: '#8a2c1c' });
  }
  // you are here
  const me = app.play?.positions?.()?.find(p => p.me);
  if (me) {
    const here = app.W?.region === 'ashfield' ? aP(me.x, me.z) : !app.W?.region || app.W.region === 'vale' ? vP(me.x, me.z) : app.W.region === 'arena' ? ar : app.W.region === 'glowroot' ? vP(509, 98) : app.W.dungeon ? cat : null;
    if (here) {
      x.save(); x.translate(here[0], here[1]);
      x.fillStyle = 'rgba(255,240,180,.5)'; x.scale(1.5, 1.5); x.beginPath(); x.arc(0, 0, 16, 0, 6.283); x.fill();
      x.beginPath(); x.moveTo(0, 6); x.bezierCurveTo(-11, -6, -9, -20, 0, -20); x.bezierCurveTo(9, -20, 11, -6, 0, 6); x.fillStyle = '#2e6a9a'; x.fill(); x.strokeStyle = '#13283a'; x.lineWidth = 1.5; x.stroke();
      x.beginPath(); x.arc(0, -11, 3.5, 0, 6.283); x.fillStyle = '#f4ecd2'; x.fill();
      x.restore();
      inkLabel(x, 'You are here', here[0], here[1] + 22, { size: 18, italic: true, font: 'Alegreya Sans', colour: '#1f4566' });
    }
  }
  drawFrame(x, W, H, 'The Road Ahead');
  painted.set(key, c);
  return c;
}

/** The chapters in order, for the side panel: done / now / closed, with what opens each. */
function chapterRows(app, C, valeMap) {
  const ws = app.ws || { quests: {} }, book = app.W?.book;
  const L = chapterLocks(C, valeMap);
  const list = L.list(ws), cur = L.current(ws);
  const title = id => book?.quests?.[id]?.title || 'the story so far';
  const rows = list.map(ch => ({ n: ROMAN[ch.n], title: ch.title, levels: ch.levels, line: ch.line, state: !ch.open ? 'closed' : cur?.id === ch.id ? 'now' : 'done', opens: ch.opensAfter ? `Opens after “${title(ch.opensAfter)}”` : '' }));
  const valeDone = !!ws.quests?.the_barrow_king?.done;
  const R = app.regionIndex?.regions || {};
  rows.push({ n: 'VIII', title: 'Ashfield', levels: R.ashfield?.levels || [3, 8], line: 'The hamlet at the crossing and the old graveyard on the hill.', state: valeDone ? (app.W?.region === 'ashfield' ? 'now' : 'open') : 'closed', opens: 'Opens when the Barrow King is dealt with (the East Road)' });
  // the Glowroot Caverns (Dungeon Kit, K1): a side dungeon under Ogre Hill, open with chapter VII's land
  const ogreOpen = !!ws.quests?.words_of_the_grove?.done;
  rows.push({ n: 'VII', title: 'Glowroot Caverns', levels: R.glowroot?.levels || [5, 7], line: "A side dungeon: the goblin diggers' caves under Ogre Hill, and the troll in the drowned deep.", state: ogreOpen ? (app.W?.region === 'glowroot' ? 'now' : 'open') : 'closed', opens: "The cave mouth on Ogre Hill's south side (the herbalist at the Mire Shrine knows it)" });
  rows.push({ n: 'IX', title: 'The Catacombs', levels: R.catacombs?.levels || [6, 8], line: 'Below the Mausoleum Hill, through the Crypt Gate.', state: valeDone ? 'open' : 'closed', opens: 'Through the Crypt Gate in Ashfield' });
  return rows;
}

/**
 * Zoom and pan on the World map (owner #223, 2026-12-01: "Allow to zoom in on the world map"): the mouse wheel zooms at
 * the pointer, two fingers pinch, a drag pans, the +, − and whole-map buttons, and the controller's triggers zoom and
 * right stick pans (win-map.js padLoop reads win.data.pan). From the whole map up to 6 × closer; the map never leaves
 * the view.
 */
function panZoom(vp, stage, c, win, body) {
  if (!vp) return;
  const view = { z: 1, x: 0, y: 0, min: 1 };
  const box = () => vp.getBoundingClientRect();
  const clamp = () => {
    const r = box(), w = c.width * view.z, h = c.height * view.z;
    view.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, view.x));
    view.y = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, view.y));
  };
  const apply = () => { clamp(); stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`; vp.classList.toggle('is-zoomed', view.z > view.min * 1.02); };
  const fit = () => { const r = box(); view.min = Math.min(r.width / c.width, r.height / c.height) || 1; view.z = view.min; apply(); };
  const zoomAt = (k, cx, cy) => {
    const r = box(), ox = cx ?? r.width / 2, oy = cy ?? r.height / 2;
    const nz = Math.max(view.min, Math.min(view.min * 6, view.z * k));
    view.x = ox - (ox - view.x) * (nz / view.z); view.y = oy - (oy - view.y) * (nz / view.z); view.z = nz;
    apply();
  };
  stage.classList.add('ow-wm-stage'); stage.style.width = `${c.width}px`; stage.style.height = `${c.height}px`;
  c.style.width = `${c.width}px`; c.style.height = `${c.height}px`;
  requestAnimationFrame(fit);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const was = view.z <= view.min * 1.02; const r = box(); view.min = Math.min(r.width / c.width, r.height / c.height) || 1; if (was) view.z = view.min; apply(); }) : null;
  ro?.observe(vp);
  body.querySelectorAll('[data-wmzoom]').forEach(b => { b.onclick = () => { const d = +b.dataset.wmzoom; if (d) zoomAt(d > 0 ? 1.5 : 1 / 1.5); else fit(); }; });
  vp.addEventListener('wheel', e => { e.preventDefault(); const r = box(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const ptrs = new Map(); let pinch = null, moved = 0;
  vp.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; } });
  vp.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const r = box(); zoomAt(d / (pinch.d || d), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch.d = d; return; }
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) { try { vp.setPointerCapture?.(e.pointerId); } catch { /* lifted */ } view.x += dx; view.y += dy; apply(); }
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; };
  vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
  // the controller (win-map.js padLoop): right stick pans, triggers zoom
  win.data.pan = { view, apply: () => { view.z = Math.max(view.min, Math.min(view.min * 6, view.z)); apply(); } };
}

export async function worldTab(app, body, win) {
  win.data.pan = null;
  body.innerHTML = '<p class="ow-wm-wait">Unrolling the map…</p>';
  const [C, vale] = await Promise.all([loadChapters(app), terrainOf(app, 'vale')]);
  if (!body.isConnected || win.tab !== 'world') return;
  const rows = chapterRows(app, C, vale.map), next = nextStepWords(app);
  const ICON = { done: glyph('check', 16), now: '<i class="ow-wm-dia"></i>', open: glyph('door', 16), closed: glyph('lock', 16) };
  body.innerHTML = `<div class="ow-map-wrap ow-wm">
    <div class="ow-wm-view" data-wmview><div class="ow-wm-paint" data-wm><p class="ow-wm-wait">Inking the map…</p></div>
      <div class="ow-map-zoom"><button type="button" class="ow-btn ow-small" data-wmzoom="1" aria-label="Zoom in">${glyph('plus', 18)}</button><button type="button" class="ow-btn ow-small" data-wmzoom="-1" aria-label="Zoom out">${glyph('minus', 18)}</button><button type="button" class="ow-btn ow-small" data-wmzoom="0" aria-label="Whole map">${glyph('globe', 18)}</button></div></div>
    <aside class="ow-map-side ow-wm-side">
      ${next ? `<div class="ow-wm-next"><span>Your way forward</span><p>${esc(next)}</p></div>` : ''}
      <ol class="ow-wm-list">${rows.map(r => `<li class="ow-wm-ch ow-wm-${r.state}">
        <span class="ow-wm-n">${r.n}</span><div><div class="ow-wm-top"><b>${esc(r.title)}</b><span class="ow-wm-ic">${ICON[r.state]}</span></div>
        <small>Levels ${esc(range(r.levels[0], r.levels[1]))}${r.state === 'now' ? ' · <span class="ow-gold">you are here</span>' : ''}</small>
        <p>${esc(r.state === 'closed' ? r.opens : r.line)}</p></div></li>`).join('')}</ol>
      <p class="ow-dim ow-wm-foot">${glyph('door', 14)} The Grand Arena, south of Larkford on the Ford Road, is open at any time.</p>
    </aside></div>`;
  const host = body.querySelector('[data-wm]');
  paintWorld(app).then(c => {
    if (!host.isConnected) return;
    host.textContent = '';
    c.classList.add('ow-wm-canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Map of the Vale, Ashfield and the Catacombs with the chapters of the story');
    host.appendChild(c);
    panZoom(body.querySelector('[data-wmview]'), host, c, win, body);
  }).catch(e => { if (host.isConnected) host.innerHTML = `<p class="ow-empty">The map could not be drawn (${esc(e.message)}).</p>`; });
}
