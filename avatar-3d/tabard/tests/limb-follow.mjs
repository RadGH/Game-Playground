// R9b (2026-12-22): where along a limb a RIGID band can sit. A band rides its bone; the skin near a joint is blended with the
// next bone and moves away from that ride when the limb bends (the gun arm's forearm skin at t <= 0.1 folds 13-25 mm in at
// idle / shoot). Per slice of the bone (t = fraction from its head): how far the posed skin moved INWARD (toward the bone
// line) and in all compared with riding the bone rigidly from the bind pose. Straps go where both stay ~0.
//   node avatar-3d/tabard/tests/limb-follow.mjs [body=male] [clips=idle,shoot,walk] [limb=arm_r|arm_l|shin_l|shin_r] [set=strikeline]
// (dev server 8401; takes the heavy lock like every browser)
import { chromium } from 'playwright';
const [BODY = 'male', CLIPS = 'idle,shoot,walk', LIMB = 'arm_r', SET = 'strikeline', port = '8401'] = process.argv.slice(2);
const [kind, side] = LIMB.split('_');
const BONES = kind === 'arm' ? [`lowerarm_${side}`, `hand_${side}`] : [`calf_${side}`, `foot_${side}`];
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${BODY}&set=${SET}&wip=1`);
await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors[0], null, { timeout: 120000 });
for (const clip of CLIPS.split(',')) {
  const rows = await page.evaluate(async ([clip, B0]) => {
    const THREE = await import('three'); const a = window.__tabard.actors[0]; const upd = a._upd || a.update.bind(a); a._upd = upd; a.update = () => {};
    let body; a.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'Body') body = o; });
    const bone = a.bones[B0[0]], end = a.bones[B0[1]];
    body.skeleton.pose(); a.group.updateMatrixWorld(true);   // bind: each skin point in the bone's frame
    const inv0 = bone.matrixWorld.clone().invert(); const o0 = bone.getWorldPosition(new THREE.Vector3()), e0 = end.getWorldPosition(new THREE.Vector3());
    const L = o0.distanceTo(e0), ax0 = e0.clone().sub(o0).normalize();
    const P = body.geometry.attributes.position, v = new THREE.Vector3(); const pick = [];
    for (let i = 0; i < P.count; i++) {
      body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld); const d = v.clone().sub(o0); const t = d.dot(ax0) / L;
      const rr = d.clone().sub(ax0.clone().multiplyScalar(d.dot(ax0))).length();
      if (t > -0.15 && t < 1.05 && rr < 0.09) pick.push([i, t, v.clone().applyMatrix4(inv0)]);
    }
    await a._extra?.preload?.([clip]).catch(() => {}); a.play(clip, 0); upd(0.001); for (let i = 0; i < 27; i++) upd(1 / 60); a.group.updateMatrixWorld(true);
    const o1 = bone.getWorldPosition(new THREE.Vector3()), ax1 = end.getWorldPosition(new THREE.Vector3()).sub(o1).normalize();
    const rad = p => { const d = p.clone().sub(o1); return d.sub(ax1.clone().multiplyScalar(d.dot(ax1))).length(); };
    const sl = {};
    for (const [i, t, loc] of pick) {
      const exp = loc.clone().applyMatrix4(bone.matrixWorld); body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld);
      (sl[Math.round(t * 10) / 10] ||= []).push([rad(exp) - rad(v), exp.distanceTo(v)]);
    }
    const mm = x => +(x * 1000).toFixed(1);
    return Object.keys(sl).map(Number).sort((x, y) => x - y).map(k => {
      const inw = sl[k].map(x => x[0]).sort((x, y) => x - y), mv = sl[k].map(x => x[1]).sort((x, y) => x - y);
      return { t: k, points: inw.length, inwardMedian_mm: mm(inw[inw.length >> 1]), inwardMost_mm: mm(inw[inw.length - 1]), movedMedian_mm: mm(mv[mv.length >> 1]) };
    });
  }, [clip, BONES]);
  console.log(`${BODY} ${LIMB} ${clip}`); console.table(rows);
}
await browser.close();
