#!/usr/bin/env node
// The Fauna Kit's fal.ai animal set, from drawing to a walking model — the same route as the camel:
//   1. Codex reference picture (free)          avatar-3d/fal/ref/<id>.png        (faunakit/tools/draw-set.mjs)
//   2. Tripo P1, 4,000 faces, textured (US$0.50) avatar-3d/fal/models/<id>-tripo/ (logged in data/spend.json)
//   3. free Blender steps: turn to front, 4,000 triangles, head to the front, our four-leg rig (quad_rig.py --straighten)
//                                               avatar-3d/fal/models/final/<id>.glb + shots/check/<id>-rig.png
//   node faunakit/tools/make-set.mjs <id …>   (FAL_CAP = the hard cap for the whole ledger, US$; TURN default 90)
// Safe to run again: a submitted / finished Tripo job is resumed, not paid again (fal-job.mjs); finished files are kept.
// The key is read from D:/playground/secrets/.env at run time and never printed.
import { readFileSync, existsSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const FAL = fileURLToPath(new URL('../../avatar-3d/fal/', import.meta.url));
const T = fileURLToPath(new URL('./blender/', import.meta.url));
const BL = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 2.93/blender.exe';
const TURN = process.env.TURN || '90';
const env = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
if (!env) throw new Error('no FALAI_API_KEY in the secrets file');
const childEnv = { ...process.env, FALAI_API_KEY: env[1], FAL_CAP: process.env.FAL_CAP || '' };
const sh = (cmd, args, opts = {}) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { env: childEnv, cwd: FAL, ...opts }); let o = '';
  p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d);
  p.on('close', c => (c === 0 ? res(o) : rej(new Error(`${args.slice(0, 3).join(' ')} → ${c}\n${o.slice(-800)}`))));
});
// one heavy job at a time on the PC (tools/browser-guard.cjs lock), at most 4 CPU threads (owner 2026-12-01)
const GUARD = fileURLToPath(new URL('../../tools/browser-guard.cjs', import.meta.url));
const blender = (script, ...a) => sh(process.execPath, [GUARD, 'run', '--', BL, '-t', '4', '-b', '-Y', '-P', T + 'run_compat.py', '--', script, ...a]);
const ids = process.argv.slice(2);
mkdirSync(FAL + 'models/upright', { recursive: true }); mkdirSync(FAL + 'shots/check', { recursive: true });

async function tripo(id) {
  if (existsSync(FAL + `models/${id}-tripo`) && readdirSync(FAL + `models/${id}-tripo`).some(f => f.startsWith('model_mesh'))) return;
  if (!existsSync(FAL + `ref/${id}-front.png`)) copyFileSync(FAL + `ref/${id}.png`, FAL + `ref/${id}-front.png`);
  await sh(process.execPath, ['tools/fal-job.mjs', 'tripo3d/p1/image-to-3d', `${id}-tripo`, '--price', '0.50', '--tag', 'faunakit-set',
    '--input', JSON.stringify({ image_url: `@ref/${id}-front.png`, face_limit: 4000, texture: true }), '--note', `${id}: Tripo P1 textured, face_limit 4000 (Fauna Kit set, owner 2026-11-30)`]);
}
async function rig(id) {
  const up = FAL + 'models/upright/';
  await blender(FAL + 'tools/blender/face_front.py', FAL + `models/${id}-tripo/model_mesh-model.glb`, up + `${id}-tripo-hi.glb`, '-90');
  await blender(FAL + 'tools/blender/lowpoly.py', up + `${id}-tripo-hi.glb`, up + `${id}-tripo.glb`, '4000');
  await sh(BL, ['-b', '-Y', '-P', T + 'turnz.py', '--', up + `${id}-tripo.glb`, up + `${id}-turned.glb`, TURN]);
  const out = await blender(FAL + 'tools/blender/quad_rig.py', up + `${id}-turned.glb`, FAL + `models/final/${id}.glb`, '--straighten', '--shot', FAL + `shots/check/${id}-rig.png`);
  return (out.match(/QUADRIG (.*)/) || [])[1];
}
// paid steps a few at a time, then the Blender steps one after another
const queue = [...ids], done = [];
await Promise.all([0, 1, 2, 3].map(async () => {
  while (queue.length) { const id = queue.shift(); try { await tripo(id); done.push(id); console.log(id, 'tripo ok'); } catch (e) { console.log(id, 'TRIPO FAILED', e.message.split('\n')[0]); } }
}));
for (const id of done) {
  try { const q = await rig(id); console.log(id, 'rigged', q ? JSON.parse(q).triangles + ' tris' : ''); } catch (e) { console.log(id, 'RIG FAILED', e.message.slice(0, 300)); }
}
