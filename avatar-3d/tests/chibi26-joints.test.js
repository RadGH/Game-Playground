import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createChibi26Character } from '../js/chibi26.js';

test('2.6 shoulder caps are rounded, meet full arm width, and sleeves have no gap', async () => {
  for (const id of ['doublet', 'strapped_leather', 'sequin_top', 'tshirt', 'robe']) {
    const trace = [];
    const actor = await createChibi26Character({
      body: { v: 2.6, race: 'human', form: 'masc' },
      top: { id, color: '#bf2337' },
    }, { trace });
    try {
      const arm = actor.skeleton.bones.find(b => b.name === 'armL');
      actor.group.updateMatrixWorld(true);
      const origin = arm.getWorldPosition(new THREE.Vector3());
      const profiles = trace.filter(p => {
        if (p.tag !== 'body' || p.bone !== 'armL' || p.color !== '#bf2337') return false;
        const ys = Array.from({ length: p.positions.length / 3 }, (_, i) => p.positions[i * 3 + 1]);
        const maxY = Math.max(...ys);
        return maxY > origin.y + 0.02 && maxY <= origin.y + 0.04 && p.positions.length > 150;
      });
      assert.ok(profiles.length, `${id}: expected a shoulder/sleeve profile`);
      const sleeve = profiles.sort((a, b) => b.positions.length - a.positions.length)[0];
      const sleeveYs = Array.from({ length: sleeve.positions.length / 3 }, (_, i) => sleeve.positions[i * 3 + 1]);
      const topY = Math.max(...sleeveYs);
      let topRadius = 0, widest = 0;
      for (let i = 0; i < sleeve.positions.length; i += 3) {
        const x = sleeve.positions[i], y = sleeve.positions[i + 1], z = sleeve.positions[i + 2];
        const radius = Math.hypot(x - origin.x, z - origin.z);
        widest = Math.max(widest, radius);
        if (Math.abs(y - topY) < 1e-4) topRadius = Math.max(topRadius, radius);
      }
      assert.ok(topY - origin.y <= 0.04, `${id}: shoulder cap extends too high: ${topY - origin.y}`);
      assert.ok(topRadius <= 0.003, `${id}: shoulder cap has an open/wide top ring: ${topRadius}`);
      assert.ok(widest >= 0.09, `${id}: shoulder fails to reach the arm width: ${widest}`);
      const under = trace.find(p => p.tag === 'body' && p.bone === 'armL' && p.positions.length === 99 && (p.color === '#bf2337' || p.surface === 'skin'));
      if (['doublet', 'strapped_leather', 'sequin_top', 'tshirt'].includes(id)) {
        assert.ok(under, `${id}: expected a filled upper-arm underlayer`);
        const underYs = Array.from({ length: under.positions.length / 3 }, (_, i) => under.positions[i * 3 + 1]);
        assert.ok(Math.abs(Math.max(...underYs) - Math.min(...sleeveYs)) < 1e-4, `${id}: sleeve and underarm surfaces leave a gap`);
      }
    } finally {
      actor.dispose();
    }
  }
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
