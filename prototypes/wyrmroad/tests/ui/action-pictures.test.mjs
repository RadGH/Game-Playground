// R10 (owner: "All the placeholder art should be improved and replaced with real assets"): the Spell / Action button's
// picture when something is in reach — "Pick up" shows the road weapon at your feet (a picture baked from its Tabard prop
// by tools/item-icons.mjs), "Talk" the person's portrait when there is one; only an action with neither keeps a line icon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { actionPic, fillActionFace, setPortraitSource } from '../../js/ui/pictures.js';

const GAME = fileURLToPath(new URL('../../', import.meta.url));
const chapters = JSON.parse(readFileSync(GAME + 'data/chapters.json', 'utf8'));

test('every road weapon has its baked picture, and "Pick up" shows the one at your feet', () => {
  for (const [id, pk] of Object.entries(chapters.pickups)) {
    assert.ok(pk.tabard, `${id}: a road weapon is a Tabard prop`);
    assert.ok(existsSync(`${GAME}img/items/road-${id}.webp`), `img/items/road-${id}.webp (node tools/item-icons.mjs)`);
    const html = actionPic({ kind: 'pickup', label: 'Pick up', prop: { type: 'weapon', pickup: id } });
    assert.match(html, new RegExp(`<img[^>]+road-${id}\\.webp`), `${id}: the button shows the weapon`);
  }
});

test('"Talk" puts the person\'s portrait on the button once it is drawn (and never on a button that moved on)', async () => {
  const asked = [];
  setPortraitSource(spec => { asked.push(spec); return Promise.resolve('data:image/png;base64,AAAA'); });
  const box = (() => { let html = '<i class="wr-tb-ring"></i><svg class="ic"></svg><span>Talk</span>'; const icon = { set outerHTML(v) { html = html.replace('<svg class="ic"></svg>', v); } };
    return { isConnected: true, querySelector: () => icon, get html() { return html; }, insertAdjacentHTML() {} }; })();
  const A = { kind: 'use', label: 'Talk', prop: { type: 'spot', who: 'grell' } };
  assert.match(actionPic(A), /<svg/, 'a line icon until the face arrives');
  fillActionFace(A, box, () => true);
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked, [{ who: 'grell' }]);
  assert.match(box.html, /wr-pic-face/, 'the face replaced the icon');
  // a button that already shows something else keeps it
  const box2 = { isConnected: true, html: 'x', querySelector() { return { set outerHTML(v) { box2.html = v; } }; }, insertAdjacentHTML() {} };
  fillActionFace(A, box2, () => false);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(box2.html, 'x');
  // a shrine (nobody to show) asks for no portrait
  const n = asked.length;
  fillActionFace({ kind: 'use', label: 'Use', prop: { type: 'spot', who: null } }, box2, () => true);
  assert.equal(asked.length, n);
  setPortraitSource(null);
});
