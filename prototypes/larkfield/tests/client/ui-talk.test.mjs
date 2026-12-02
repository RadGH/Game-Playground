// C6 dialog layout (PLAN §3.13): for every phone size × orientation and desktops, with 0–3 choices, the portrait never
// overlaps the text, the name plate or a choice; everything sits inside the sheet and the screen; choices are ≥ 48 px;
// the text holds 3 lines at ≥ 17 px; the speaker's spot (the top half of the screen) stays uncovered. Plus the
// typewriter's pacing, the choices a talk offers, and the TV layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { talkLayout, typeSchedule, typeSpeed, talkChoices, tvLayout, PAUSES } from '../../js/client/ui/talk.js';
import { loadData } from './ui-fixture.mjs';

const data = loadData();
const PHONES = [[360, 640], [375, 667], [390, 664], [390, 844], [414, 896], [430, 932], [412, 915]];
const SIZES = [...PHONES, ...PHONES.map(([w, h]) => [h, w]), [1280, 800], [1366, 768], [1920, 1080], [1024, 768], [768, 1024]];
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

for (const [w, h] of SIZES) {
  test(`talk layout ${w}×${h}`, () => {
    for (let n = 0; n <= 3; n++) for (const safe of [{}, w > h ? { left: 47, right: 47, bottom: 21 } : { top: 47, bottom: 34 }]) {
      const L = talkLayout(w, h, { dpr: 2, choices: n, safe });
      const screen = { x: 0, y: 0, w, h };
      assert.ok(inside(L.sheet, screen), `sheet on screen ${JSON.stringify(L.sheet)}`);
      for (const k of ['portrait', 'name', 'text']) assert.ok(inside(L[k], L.sheet), `${k} inside the sheet (${n} choices)`);
      for (const c of L.choices) { assert.ok(inside(c, L.sheet), `choice inside (${n})`); assert.ok(c.h >= 48 && c.w >= 120, 'choice ≥ 48'); }
      assert.equal(L.choices.length, n);
      for (const k of ['name', 'text', ...L.choices.map((_, i) => i)]) {
        const box = typeof k === 'number' ? L.choices[k] : L[k];
        assert.ok(!overlaps(L.portrait, box), `portrait × ${k} (${n} choices)`);
      }
      for (const c of L.choices) assert.ok(!overlaps(c, L.text) && !overlaps(c, L.name), 'choice × text');
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(!overlaps(L.choices[i], L.choices[j]), 'choices apart');
      assert.ok(L.text.h >= 3 * L.lineH && L.font >= 17, 'three lines at 17 px');
      assert.ok(L.portrait.w >= 88 && L.portrait.h >= 88, `portrait big enough ${L.portrait.w}×${L.portrait.h}`);
      const H = h - (safe.top || 0) - (safe.bottom || 0);
      assert.ok(L.sheet.h <= Math.round(H * (w > h ? 0.62 : 0.52)), 'the sheet stays low');
      assert.ok(L.speakerZone.h >= H * 0.36, `speaker zone ${L.speakerZone.h} of ${H}`);
      assert.ok(!overlaps(L.speakerZone, L.sheet), 'nothing covers the speaker');
      const p = L.px('portrait'); assert.equal(p.w, L.portrait.w * 2, 'canvas pixels = css × dpr');
    }
  });
}

test('typewriter: steady letters, pauses after punctuation, Instant shows all at once', () => {
  const s = typeSchedule('Well. Welcome, friend…', 50);
  assert.equal(s.length, [...'Well. Welcome, friend…'].length);
  assert.equal(s[1] - s[0], 20);
  assert.equal(s[5] - s[4], 20 + PAUSES['.']);
  assert.equal(s[14] - s[13], 20 + PAUSES[',']);
  assert.ok(typeSchedule('abc', 0).every(t => t === 0));
  assert.equal(typeSpeed('normal', data.tuning), 50);
  assert.equal(typeSpeed('slow', data.tuning), 30);
  assert.equal(typeSpeed('fast', data.tuning), 90);
  assert.equal(typeSpeed('instant', data.tuning), 0);
});

test('talk choices: a question waits for its answer; otherwise shop, gift, goodbye; never more than 3', () => {
  assert.deepEqual(talkChoices({ choices: [{ id: 'a', text: 'Storms are the best' }, { id: 'b', text: 'I hid' }] }).map(c => c.id), ['a', 'b']);
  assert.deepEqual(talkChoices({ canGift: true, shop: 'feed_seed' }).map(c => c.id), ['shop', 'gift', 'bye']);
  assert.deepEqual(talkChoices({ canGift: false }).map(c => c.id), ['bye']);
  assert.deepEqual(talkChoices({ done: true, canGift: true }).map(c => c.id), ['bye']);
  assert.ok(talkChoices({ choices: [1, 2, 3, 4, 5].map(i => ({ id: 'c' + i, text: 'x' })) }).length <= 3);
});

test('TV layout: presenter, map, captions and the channel bar inside the frame, apart', () => {
  for (const [w, h] of SIZES) {
    const L = tvLayout(w, h);
    for (const k of ['screen', 'caption', 'bar']) assert.ok(inside(L[k], L.frame), `${k} ${w}×${h}`);
    assert.ok(!overlaps(L.presenter, L.map) && !overlaps(L.caption, L.bar) && !overlaps(L.screen, L.caption), `${w}×${h}`);
    assert.ok(L.bar.h >= 48 && L.presenter.h >= 80, `${w}×${h} presenter ${L.presenter.h}`);
  }
});
