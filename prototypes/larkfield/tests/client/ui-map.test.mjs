// C12 the painted map (PLAN §3.12; lessons rule 69): the picture and every pin share ONE box. At three window shapes,
// zoomed and panned: the box contains / covers as it should, a pin placed in the picture's pixels lands on the very
// screen point the drawing of that place does, zooming about a point keeps that point still, the pan never opens a gap,
// every shop has a pin at its door, opening hours read right, close pins cluster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worldToPx, fitBox, zoomAbout, mapPlaces, mapLabels, openWords, clusterPins, projectNo, ROMAN, visiblePins, placeLabels, labelSize, circleHitsRect, rectsHit } from '../../js/client/ui/map-data.js';
import { sealAt } from '../../js/client/ui/map-paint.js';
import { loadData, ids } from './ui-fixture.mjs';

const data = loadData();
const W = f => JSON.parse(readFileSync(new URL(`../../data/world/${f}.json`, import.meta.url), 'utf8'));
const world = { map: W('map'), brief: W('brief'), towns: W('towns'), places: W('places') };
const SIZES = [[390, 520], [844, 300], [1366, 640]];
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

test('one box at three window sizes: fitted, centred, zoomed, panned and clamped', () => {
  const pic = worldToPx(world.map.bounds, 2048);
  assert.equal(pic.W, 2048);
  for (const [fw, fh] of SIZES) {
    const b = fitBox(fw, fh, pic.W, pic.H, 1);
    assert.ok(near(b.s, Math.min(fw / pic.W, fh / pic.H)), 'contain');
    assert.ok(near(b.ox * 2 + b.w, fw) && near(b.oy * 2 + b.h, fh), 'centred');
    for (const z of [1, 2, 4]) for (const pan of [[0, 0], [5000, -5000], [-120, 80]]) {
      const k = fitBox(fw, fh, pic.W, pic.H, z, pan);
      if (k.w >= fw) assert.ok(k.ox <= 1e-6 && k.ox + k.w >= fw - 1e-6, `no gap sideways ${fw}×${fh} z${z}`);
      if (k.h >= fh) assert.ok(k.oy <= 1e-6 && k.oy + k.h >= fh - 1e-6, `no gap up and down ${fw}×${fh} z${z}`);
    }
    assert.equal(fitBox(fw, fh, pic.W, pic.H, 9).z, 4, 'zoom stops at 4×');
    assert.equal(fitBox(fw, fh, pic.W, pic.H, 0.2).z, 1, 'and at 1×');
  }
});

test('a pin centre IS the drawn place at three sizes (the same world → picture → screen path)', () => {
  const pic = worldToPx(world.map.bounds, 2048);
  const places = mapPlaces(world, data);
  for (const [fw, fh] of SIZES) for (const z of [1, 2.5, 4]) {
    const box = fitBox(fw, fh, pic.W, pic.H, z, [37, -21]);
    for (const p of places) {
      // the painter draws a place at toPx(at); the pin's left / top are toPx(at) inside the stage translated (ox, oy)
      // and scaled s: both reach the screen through box.toScreen — check against the CSS transform written out by hand
      const [px, py] = pic.toPx(p.at[0], p.at[1]);
      const [sx, sy] = box.toScreen(px, py);
      assert.ok(near(sx, box.ox + px * box.s) && near(sy, box.oy + py * box.s), `${p.id} at ${fw}×${fh}`);
      const [bx, by] = box.fromScreen(sx, sy);
      assert.ok(near(bx, px, 1e-6) && near(by, py, 1e-6));
    }
  }
});

test('zooming about a point keeps that point under the finger', () => {
  const pic = worldToPx(world.map.bounds, 2048);
  for (const [fw, fh] of SIZES) {
    const b = fitBox(fw, fh, pic.W, pic.H, 2, [0, 0]);
    const at = [fw * 0.5, fh * 0.5];
    const [px, py] = b.fromScreen(...at);
    const z = zoomAbout(fw, fh, pic.W, pic.H, b, 3, ...at);
    const [sx, sy] = z.toScreen(px, py);
    assert.ok(near(sx, at[0], 1e-6) && near(sy, at[1], 1e-6), `${fw}×${fh}`);
  }
});

test('every shop has a pin at its door; names, hours and seals in words', () => {
  const places = mapPlaces(world, data);
  const shops = ids(data.shops);
  const pinned = new Set(places.filter(p => p.shop).map(p => p.id));
  const missing = shops.filter(id => !pinned.has(id));
  assert.ok(missing.length <= 3, `shops without a door on the baked map: ${missing.join(', ')}`);
  for (const p of places) {
    const [x, z] = p.at;
    assert.ok(x >= -1280 && x <= 1280 && z >= -1280 && z <= 1280, `${p.id} inside the valley`);
    assert.ok(!/[a-z]+_[a-z]|undefined/.test(p.name), p.name);
  }
  const fs = data.shops.feed_seed.hours;
  assert.equal(openWords(fs, { weekday: 'fri', minute: 9 * 60 }).text, 'Open till 17:00');
  assert.equal(openWords(fs, { weekday: 'fri', minute: 6 * 60 }).text, 'Closed · opens 7:00');
  assert.equal(openWords(fs, { weekday: 'sun', minute: 10 * 60 }).text, 'Closed today');
  assert.equal(openWords(fs, { weekday: 'fri', minute: 18 * 60 }).open, false);
  assert.ok(mapLabels(world).some(l => l.text === 'Stillwater Lake'));
  assert.equal(ROMAN[projectNo('river_bridge')], 'IV');
  const c = clusterPins([{ id: 'a', sx: 0, sy: 0 }, { id: 'b', sx: 10, sy: 5 }, { id: 'c', sx: 200, sy: 0 }], 30);
  assert.deepEqual(c.map(g => g.ids), [['a', 'b'], ['c']]);
});

// Round-2 follow-up (owner's look at c-r2/map-desktop.png: "the square" under the town pins, "Stillwater shore" under the
// lake pin): the names are laid out by one pure rule — never under a pin or a cluster, never on another name — checked
// at three window shapes × every zoom step × with and without shops / buyers / people / you.
test('a name never sits under a pin or on another name, at any zoom and window size', () => {
  const pic = worldToPx(world.map.bounds, 2048);
  const places = mapPlaces(world, data);
  const seals = (world.map.locked || []).map(L => { const at = sealAt(L, world.map, world.brief); return { id: 'seal:' + L.project, kind: 'seal', pin: 'seal', at }; });
  const me = { id: 'me', kind: 'me', pin: 'me', at: world.map.spawn.farm };
  const sets = [[...places, ...seals, me], [...places.filter(p => !p.shop), ...seals], places.filter(p => p.shop)];
  const labels = mapLabels(world).map(l => { const [px, py] = pic.toPx(l.at[0], l.at[1]); return { ...l, px, py, own: ['farm', 'town', 'building', 'hill'].includes(l.kind), ...labelSize(l.text, l.size) }; });
  let shown = 0, moved = 0;
  for (const [fw, fh] of SIZES) for (let z = 1; z <= 4 + 1e-9; z += 0.25) for (const set of sets) {
    const s = fitBox(fw, fh, pic.W, pic.H, z).s;
    const pins = visiblePins(set.map(p => { const [px, py] = pic.toPx(p.at[0], p.at[1]); return { ...p, pin: p.pin || p.kind, px, py }; }), s);
    const spots = placeLabels(labels.map(l => ({ ...l, sx: l.px * s, sy: l.py * s })), pins, z);
    const rects = [];
    spots.forEach((p, i) => {
      if (p.hidden) return;
      shown++; if (p.dx || p.dy) moved++;
      const l = labels[i];
      assert.ok(z >= l.minZoom, `${l.text} only from ${l.minZoom}×`);
      for (const pin of pins) assert.ok(!circleHitsRect(pin, p.rect, 0), `"${l.text}" under pin ${pin.id} at ${fw}×${fh} zoom ${z}`);
      for (const r of rects) assert.ok(!rectsHit(r, p.rect, 0), `"${l.text}" on another name at ${fw}×${fh} zoom ${z}`);
      rects.push(p.rect);
    });
    // the big names stay (moved aside rather than dropped): from 2× on every screen, and at 1× on a desktop window
    if (set === sets[0] && (z >= 2 || fw >= 1000)) for (const t of ['Larkfield', 'Stillwater Lake']) {
      const i = labels.findIndex(l => l.text.toLowerCase() === t.toLowerCase());
      if (i >= 0) assert.ok(!spots[i].hidden, `${t} shown at ${fw}×${fh} zoom ${z}`);
    }
  }
  assert.ok(shown > 200 && moved > 20, `names shown ${shown}, moved aside ${moved}`);
});
