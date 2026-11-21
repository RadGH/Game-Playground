// Two-handed grips and weapon lengths (js/render/hands.js), measured on real Chibi 2.6 bodies in node:
//   node --test prototypes/wyrmroad/tests/render/hands.test.mjs
// For every two-handed weapon the heroes and foes carry, in every clip the game plays (at five moments of each), the
// LEFT fist is on the same handle as the right one — within 4 cm of the line through the handle, between the fist and
// the pommel/butt — unless the clip frees the left hand (a cast, an emote, a fall). Weapons are drawn at least as long
// as their kind says (the flamberge the tallest sword). Measured from the bones the renderer draws with, after the
// clip, not from the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { buildChibi } = await import('../../js/render/actors.js');
const { WEAPON_LENGTH, weaponKind, measureGrip } = await import('../../js/render/hands.js');
const { CHIBI2_CLIP_SECONDS } = await import('../../../../avatar-3d/js/chibi2-motion.js');

const items = JSON.parse(readFileSync(new URL('../../data/items.json', import.meta.url))).items;
const classes = JSON.parse(readFileSync(new URL('../../data/classes.json', import.meta.url)));
const twoHanded = [...new Set(items.filter(i => i.slot === 'weapon' && i.hand === 'two').map(i => i.look.held.id))];
// every clip a two-hander plays in the game: Vanguard / Arcanist moves + spells, the loops, hurt and jump
const C = classes.classes, moveClips = cls => [...C[cls].combo.map(m => m.anim), C[cls].heavy.anim, C[cls].air.anim, C[cls].dash.anim, C[cls].grabHit.anim, ...C[cls].spells.map(s => classes.spells[s].anim)];
const LOOPS = ['idle', 'walk', 'run', 'ready', 'guard', 'block', 'jump', 'hit'];
const LEFT_FREE = new Set(['cast', 'castPoint', 'throw', 'dead', 'cheer', 'pray', 'kick', 'punch', 'talk']);

const v = new THREE.Vector3(), r = new THREE.Vector3(), y = new THREE.Vector3();
async function body(id) {
  const b = await buildChibi({ body: { build: 'broad' }, held: { id, color: '#a0a4a8' } }, { low: true, outline: false });
  b.obj.updateMatrixWorld(true);
  return b;
}
/** How far the left fist is from the handle line, and where along it (metres toward the pommel from the right fist). */
function gap(b) {
  const P = b.chibi.parts;
  b.obj.updateMatrixWorld(true);
  P.gripR.getWorldPosition(r); P.gripL.getWorldPosition(v);
  const m = P.gripR.matrixWorld.elements; y.set(m[4], m[5], m[6]).normalize();
  const along = v.clone().sub(r).dot(y), off = v.clone().sub(r).addScaledVector(y, -along).length();
  return { off, along };
}

test('every two-hander is held in both hands in every clip that does not free the left hand', async () => {
  const fails = [];
  for (const id of twoHanded) {
    const b = await body(id);
    const kind = b.hands?.kind;
    assert.ok(kind, `${id}: has a two-handed grip`);
    const cls = kind === 'staff' ? 'arcanist' : 'vanguard';
    const clips = [...new Set([...LOOPS, ...moveClips(cls)])];
    for (const name of clips) {
      if (LEFT_FREE.has(name)) continue;
      const len = CHIBI2_CLIP_SECONDS[name] || 1;
      b.play(name, { dur: 0, fade: 0 });
      let t = 0;
      for (const u of [0.2, 0.35, 0.5, 0.65, 0.85]) {          // from 0.2: the hold eases in over the first ~0.15 s of a clip
        while (t < u * len) { b.update(1 / 60); t += 1 / 60; }
        for (let k = 0; k < 8; k++) b.update(0);       // let the reach settle (it eases in over ~0.1 s)
        const g = gap(b);
        if (g.off > 0.04 || g.along < -0.06 || g.along > 0.5) fails.push(`${id} ${name}@${u}: left fist ${(g.off * 100).toFixed(1)} cm off the handle, ${(g.along * 100).toFixed(0)} cm along it`);
      }
    }
    b.dispose();
  }
  assert.equal(fails.length, 0, `left hand off the handle in ${fails.length} samples:\n` + fails.join('\n'));
});

test('weapons are drawn at least as long as their kind, and the flamberge is the tallest sword', async () => {
  const drawn = {};
  for (const id of [...new Set(items.filter(i => i.slot === 'weapon').map(i => i.look.held.id))]) {
    const b = await body(id); b.update(1 / 60);
    const e = measureGrip(b.chibi, 'R'), k = b.hands?.scale || 1, total = (e.hi - e.lo) * k * (1.75 / b.h);
    drawn[id] = total;
    const kind = weaponKind(id);
    if (kind) assert.ok(total >= WEAPON_LENGTH[kind] - 0.03, `${id} (${kind}) is drawn ${total.toFixed(2)} m, at least ${WEAPON_LENGTH[kind]} m`);
    // the grip bone the renderer draws with carries the same stretch
    assert.ok(Math.abs(b.chibi.parts.gripR.scale.y - k) < 1e-6, `${id}: drawn stretch ${b.chibi.parts.gripR.scale.y} = ${k}`);
    b.dispose();
  }
  const swords = Object.entries(drawn).filter(([id]) => ['greatsword', 'flamberge'].includes(weaponKind(id)));
  const tallest = swords.sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(tallest, 'g5_flamberge', `the tallest sword is the flamberge (${swords.map(([i, t]) => `${i} ${t.toFixed(2)}`).join(', ')})`);
  assert.ok(drawn.g5_flamberge >= 1.65, 'the flamberge stands about as tall as its hero');
});
