// C3 HUD layout (PLAN §3.6): at 360 / 390 / 414 portrait, two landscape phones and a desktop, nothing overlaps, every
// HUD button is ≥ 48 px, everything stays on screen (with notch safe areas too), and the tool strip never covers the
// clock, ☰, the chip or the context button. Also the clock words and the energy-bar rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hudLayout, overlaps, clockLine, energyShows } from '../../js/client/ui/hud.js';
import { loadData } from './ui-fixture.mjs';

loadData();
const SIZES = [['phone 360', 360, 640, true], ['phone 390', 390, 780, true], ['phone 414', 414, 896, true], ['landscape 844', 844, 390, true], ['landscape 667', 667, 375, true], ['desktop', 1280, 800, false]];
const ALWAYS = ['clock', 'menu', 'money', 'toast', 'chip', 'act', 'energy'];
const inside = (r, w, h) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

for (const [name, w, h, touch] of SIZES) {
  for (const leftHanded of [false, true]) for (const safe of [{}, { top: 47, bottom: 34, left: touch && w > h ? 47 : 0, right: touch && w > h ? 47 : 0 }]) {
    test(`${name}${leftHanded ? ' left-handed' : ''}${safe.top ? ' notch' : ''}: no overlap, ≥ 48 px, on screen`, () => {
      for (const strip of [false, true]) {
        const L = hudLayout(w, h, { touch, leftHanded, safe, strip, hotbar: !touch && strip });
        const parts = ALWAYS.filter(k => L[k]);
        for (const k of parts) assert.ok(inside(L[k], w, h), `${k} on screen: ${JSON.stringify(L[k])}`);
        for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
          if ((parts[i] === 'money' && parts[j] === 'toast')) continue;
          assert.ok(!overlaps(L[parts[i]], L[parts[j]]), `${parts[i]} × ${parts[j]}`);
        }
        for (const k of ['clock', 'menu', 'chip', 'act']) if (L[k]) assert.ok(L[k].w >= 48 && L[k].h >= 48, `${k} ≥ 48: ${L[k].w}×${L[k].h}`);
        if (touch) assert.equal(L.act.w, 72);
        else assert.equal(L.act, undefined, 'no context button on desktop');
        if (L.strip) {
          assert.ok(inside(L.strip, w, h), 'strip on screen');
          for (const k of ['clock', 'menu', 'chip', 'act', 'energy']) assert.ok(!overlaps(L.strip, L[k]), `strip × ${k}`);
        }
        if (touch) assert.ok(!overlaps(L.stickZone, L.act), 'the stick half never takes the context button');
      }
    });
  }
}

test('clock words and the energy rule', () => {
  assert.equal(clockLine({ weekday: 'tue', day: 14, minute: 580 }), 'Tue 14 · 9:40');
  const me = { energy: 74, max: 100 };
  assert.equal(energyShows(me, -1e9, 10000), false);
  assert.equal(energyShows(me, 9000, 10000), true);
  assert.equal(energyShows({ energy: 20, max: 100 }, -1e9, 10000), true);
});
