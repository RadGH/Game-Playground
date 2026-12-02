// Quick numbers in node (no browser): bake every test clip on both bodies, play each through a three.js mixer at 120 Hz
// and print grip / foot / wrist numbers. The reported numbers (result.json) come from tools/measure.mjs, which runs the
// real Tabard runtime in a browser; this is the fast loop while tuning.
//   node --import ./tools/three-hook.mjs tools/node-check.mjs [clip,clip] [male,female]
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { loadGlb } from './node-gltf.mjs';
import { restSkeleton, bakeClip, CLIP_LIST, RUN } from '../retarget.js';

const T = new URL('../../../', import.meta.url);
const sockets = JSON.parse(readFileSync(new URL('models/props/sockets.json', T), 'utf8'));
const [clipsArg, bodiesArg] = process.argv.slice(2);
const clips = clipsArg ? clipsArg.split(',') : CLIP_LIST, bodies = (bodiesArg || 'male,female').split(',');
const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
for (const body of bodies) {
  const g = await loadGlb(new URL(`models/${body}.glb`, T).pathname.slice(1));
  const S = restSkeleton(g.scene);
  const bones = {}; g.scene.traverse(o => { if (o.isBone) bones[o.name] = o; });
  for (const name of clips) {
    const t0 = performance.now();
    const { clip, frames, weapons } = bakeClip(S, sockets[body], name);
    const ms = performance.now() - t0;
    const info = frames.map(f => f.info);
    const mx = (k, s) => Math.max(...info.map(i => i[k]?.[s] ?? 0));
    let line = `${body.padEnd(6)} ${name.padEnd(11)} ${clip.duration.toFixed(2)}s bake ${ms.toFixed(0)}ms`;
    if (weapons.main) line += ` | aim err r max ${f1(mx('err', 'r'))}° twist r max ${f1(Math.max(...info.map(i => Math.abs(i.twist?.r || 0))))}°`;
    if (weapons.off) line += ` | aim err l max ${f1(mx('err', 'l'))}° twist l max ${f1(Math.max(...info.map(i => Math.abs(i.twist?.l || 0))))}°`;
    if (weapons.twoHand || weapons.bow) line += ` | IK miss l max ${f1(mx('miss', 'l') * 100)} cm` + (weapons.bow ? ` r max ${f1(mx('miss', 'r') * 100)} cm` : '');
    if (name === 'xh_run') line += ` | speed ${RUN.speed.toFixed(2)} m/s, leg miss max ${f1(Math.max(...info.flatMap(i => [i.plan.l.miss, i.plan.r.miss])) * 100)} cm`;
    console.log(line);
    // play the baked clip through a mixer (keys interpolated) and measure what a viewer sees
    for (const b of Object.values(bones)) { b.quaternion.copy(S.by[b.name].lq); b.position.copy(S.by[b.name].lp); }
    const mixer = new THREE.AnimationMixer(g.scene), act = mixer.clipAction(clip); act.play();
    const N = Math.round(clip.duration * 120), P = n => bones[n].getWorldPosition(new THREE.Vector3());
    const rows = [];
    for (let i = 0; i <= N; i++) { mixer.setTime(i / N * clip.duration * 0.99999); g.scene.updateMatrixWorld(true); rows.push({ t: i / N * clip.duration, b: { l: P('ball_l'), r: P('ball_r') }, a: { l: P('foot_l'), r: P('foot_r') }, pel: P('pelvis'), hl: P('hand_l'), hr: P('hand_r'), knee: { l: P('calf_l'), r: P('calf_r') }, hip: { l: P('thigh_l'), r: P('thigh_r') } }); }
    const kneeAng = (r, s) => { const a = r.hip[s].clone().sub(r.knee[s]), b = r.a[s].clone().sub(r.knee[s]); return 180 - a.angleTo(b) / Math.PI * 180; };
    if (name === 'xh_run') {
      const v = RUN.speed, dt = clip.duration / N;
      let slide = { l: 0, r: 0 }, strides = 0;
      const ys = rows.map(r => r.pel.y);
      for (const s of ['l', 'r']) {
        // planted = ball within 1.5 cm of the ground; slip = how far the ball moves in a frame that runs forward at v
        for (let i = 1; i < rows.length; i++) {
          const a = rows[i - 1].b[s], b = rows[i].b[s];
          if (a.y < 0.015 + 0.015 && b.y < 0.03) slide[s] += Math.hypot(b.x - a.x, b.z + v * dt - a.z);
        }
      }
      const maxAnk = Math.max(...rows.map(r => Math.max(r.a.l.y, r.a.r.y))) - S.ankleY;
      const knees = rows.map(r => Math.min(kneeAng(r, 'l'), kneeAng(r, 'r')));
      console.log(`   run: slide while planted l ${f1(slide.l * 100)} cm, r ${f1(slide.r * 100)} cm per cycle (one stride each); hips ${f1((Math.max(...ys) - Math.min(...ys)) * 100)} cm bob; ankle up to ${f1(maxAnk * 100)} cm; straightest knee ${f1(Math.min(...knees))}°`);
    }
  }
}
