import test from 'node:test';
import assert from 'node:assert/strict';
// registers the three.js loader itself, so it runs under plain `npm run test:unit` too
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { createChibi26Character } = await import('../js/chibi26.js');

// 2026-11-03 (owner): "the shoulder looks like a ball on a stump" and "the upper and lower leg do not connect at the knee".
// The root cause of both short-sleeve faults was ringAt() reading the arm's TOP-DOWN rings: it returned the closed dome
// apex (1.5 mm) for every height, so the sleeve hem and the skin under it were pinched to a peg.
const ringsOf = (positions, cx, cz) => {
  const rows = new Map();
  for (let i = 0; i < positions.length; i += 3) {
    const y = Math.round(positions[i + 1] * 1e5) / 1e5, r = Math.hypot(positions[i] - cx, positions[i + 2] - cz);
    rows.set(y, Math.max(rows.get(y) || 0, r));
  }
  return [...rows].sort((a, b) => b[0] - a[0]);          // top down: [y, widest radius]
};
test('2.6 shoulders: a closed dome, full arm width, no ball on top, sleeve hem not pinched', async () => {
  for (const id of ['doublet', 'strapped_leather', 'sequin_top', 'tshirt', 'tank', 'robe']) {
    const trace = [];
    const actor = await createChibi26Character({ body: { v: 2.6, race: 'human', form: 'masc' }, top: { id, color: '#bf2337' } }, { trace });
    try {
      const arm = actor.skeleton.bones.find(b => b.name === 'armL');
      actor.group.updateMatrixWorld(true);
      const o = arm.getWorldPosition(new THREE.Vector3());
      const onArm = trace.filter(p => p.tag === 'body' && p.bone === 'armL' && p.positions.length > 60);
      // no extra sphere (SphereGeometry(1, 10, 6) = 77 vertices): the old 2.6 "ball" sat on the arm pivot
      const ball = trace.find(p => p.tag === 'body' && p.bone === 'armL' && (() => { let low = Infinity; for (let i = 1; i < p.positions.length; i += 3) low = Math.min(low, p.positions[i]); return low > o.y - 0.06; })());
      assert.ok(!ball, `${id}: a ball sits on the shoulder`);
      const all = onArm.flatMap(p => ringsOf(p.positions, o.x, o.z));
      const top = Math.max(...all.map(r => r[0]));
      assert.ok(top - o.y <= 0.085, `${id}: shoulder dome too high: ${top - o.y}`);
      assert.ok(Math.min(...all.filter(r => r[0] === top).map(r => r[1])) <= 0.01, `${id}: the dome is open at the top`);
      assert.ok(Math.max(...all.map(r => r[1])) >= 0.09, `${id}: the arm never reaches full width`);
      // every ring of the upper arm between 3 cm under the pivot and the elbow is at least 5.5 cm round: no peg
      const elbowY = actor.skeleton.bones.find(b => b.name === 'elbowL').getWorldPosition(new THREE.Vector3()).y;
      const e = actor.skeleton.bones.find(b => b.name === 'elbowL').getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster();
      for (let t = 0.12; t < 0.9; t += 0.06) {
        const c = o.clone().lerp(e, t);                  // a point on the upper arm's middle line
        ray.set(new THREE.Vector3(c.x - 1, c.y, c.z), new THREE.Vector3(1, 0, 0));
        const hit = ray.intersectObjects(actor.group.children, true)[0], widest = hit ? c.x - hit.point.x : 0;
        assert.ok(widest >= 0.05, `${id}: the upper arm pinches to ${widest.toFixed(3)} m at ${(t * 100).toFixed(0)}% down the upper arm`);
      }
    } finally { actor.dispose(); }
  }
});

test('2.6 knees: thigh and shin meet at the same width', async () => {
  for (const bottom of ['shorts', 'pants', 'leggings', 'breeches', 'baggy', 'jeans']) {
    const actor = await createChibi26Character({ body: { v: 2.6, race: 'human' }, bottom: { id: bottom }, shoes: { id: 'sandals' } });
    try {
      actor.group.updateMatrixWorld(true);
      const knee = actor.skeleton.bones.find(b => b.name === 'kneeL').getWorldPosition(new THREE.Vector3());
      const ray = new THREE.Raycaster();
      // from outside the leg toward its middle; the first hit is the outer surface
      const halfWidth = y => { ray.set(new THREE.Vector3(knee.x - 1, y, knee.z), new THREE.Vector3(1, 0, 0)); const h = ray.intersectObjects(actor.group.children, true)[0]; return h ? knee.x - h.point.x : 0; };
      const above = halfWidth(knee.y + 0.03), below = halfWidth(knee.y - 0.03), at = halfWidth(knee.y);
      assert.ok(above > 0.04 && below > 0.04, `${bottom}: the leg is missing around the knee (${above}, ${below})`);
      assert.ok(Math.abs(above - below) < 0.008, `${bottom}: thigh ${above.toFixed(3)} vs shin ${below.toFixed(3)} at the knee`);
      assert.ok(at >= Math.min(above, below) - 0.004, `${bottom}: the knee dips in (${at.toFixed(3)})`);
    } finally { actor.dispose(); }
  }
});

test('2.6 hands have no knuckle lines', async () => {
  const trace = [];
  const actor = await createChibi26Character({ body: { v: 2.6, race: 'human' } }, { trace });
  try { assert.equal(trace.filter(p => p.tag === 'body' && p.bone === 'handL').length, 2, 'palm and thumb only'); }
  finally { actor.dispose(); }
});

test('2.6 lute strings stop before the two hand contact zones', async () => {
  const trace = [];
  const actor = await createChibi26Character({
    body: { v: 2.6, race: 'human' }, held: { id: 'lute' },
  }, { trace });
  try {
    const strings = trace.filter(p => p.tag === 'gear' && p.bone === 'handR' && p.color === '#efe6cc' && p.positions.length === 30);
    assert.equal(strings.length, 9, 'three strings should each have three visible sections around the hands');
  } finally {
    actor.dispose();
  }
});

test('2.6 trouser and greave surfaces cover the knee seam during standing and walking poses', async () => {
  const actor = await createChibi26Character({
    body: { v: 2.6, race: 'human', form: 'masc' },
    bottom: { id: 'greaves', color: '#775533' },
    shoes: { id: 'boots', color: '#473522' },
  }, { anims: ['idle', 'walk', 'run'] });
  const ray = new THREE.Raycaster(), direction = new THREE.Vector3(0, 0, -1);
  try {
    for (const clip of ['idle', 'walk', 'run']) {
      actor.setAnim(clip, 0, true);
      actor.update(0.08);
      actor.group.updateMatrixWorld(true);
      for (const side of ['L', 'R']) {
        const knee = actor.skeleton.bones.find(b => b.name === 'knee' + side);
        const center = knee.getWorldPosition(new THREE.Vector3());
        let hits = 0;
        for (const dx of [-0.035, 0, 0.035]) for (const dy of [-0.025, 0, 0.025]) {
          ray.set(new THREE.Vector3(center.x + dx, center.y + dy, 1.2), direction);
          if (ray.intersectObjects(actor.group.children, true).length) hits++;
        }
        assert.ok(hits >= 8, `${clip} ${side}: only ${hits}/9 knee seam rays hit the leg surface`);
      }
    }
  } finally {
    actor.dispose();
  }
});
