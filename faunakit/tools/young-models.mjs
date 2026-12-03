#!/usr/bin/env node
// Young farm animals as their OWN fal.ai models (Larkfield F3 fal fix, owner-approved 2026-12-03, US$1.62): bone scale
// can't take the horns off a calf or a kid or the heavy mane off a foal, so each one is redrawn from its adult's own
// picture and modelled again — the same route as plain-variant.sh (the camel without its saddle):
//   1. FLUX Kontext edits the adult's reference picture into its young (US$0.04)  → avatar-3d/fal/ref/fa-<young>-front.png
//   2. Tripo P1 makes the model from it, 4,000 faces, textured (US$0.50)          → avatar-3d/fal/models/fa-<young>-tripo/
//   3. free Blender steps (one at a time through tools/browser-guard.cjs): turn to front, 4,000 triangles, head to the
//      front, our four-leg rig (quad_rig.py --straighten)                         → avatar-3d/fal/models/final/fa-<young>.glb
//
//   node faunakit/tools/young-models.mjs edit calf kid foal     # step 1 only — LOOK at the pictures before paying for 2
//   node faunakit/tools/young-models.mjs model calf kid foal    # steps 2 + 3
//   node faunakit/tools/young-models.mjs rig calf               # step 3 only (free; TURN=-90 if the head ends up behind)
// FAL_CAP (US$, the all-time ledger cap) stops it before it could spend more. Safe to run again: a submitted job is
// resumed, not paid again (fal-job.mjs). The key is read from D:/playground/secrets/.env at run time and never printed.
import { readFileSync, existsSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const FAL = fileURLToPath(new URL('../../avatar-3d/fal/', import.meta.url));
const T = fileURLToPath(new URL('./blender/', import.meta.url));
const GUARD = fileURLToPath(new URL('../../tools/browser-guard.cjs', import.meta.url));
const BL = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 2.93/blender.exe';
const KEEP = 'Keep everything else the same: the same side three-quarter view facing left with the whole animal in the picture, all four legs clearly apart and fully visible down to the hooves, the same colours and markings, the same low-poly hand-painted game-art style, the same plain light-grey background.';
export const YOUNG_EDITS = {
  calf: { adult: 'fa-cow', turn: '90', prompt: `Turn this adult cow into a young calf only a few weeks old. Remove the horns completely so the head is smooth and hornless with a small tuft of cream fur on top, and remove the udder completely. Give it a calf's proportions: a big head for its body with large soft ears and big eyes, a short small body with a straight back, and long thin knobbly legs. ${KEEP}` },
  kid: { adult: 'fa-goat', turn: '90', prompt: `Turn this adult goat into a young baby goat (a kid) only a few weeks old. Remove the horns completely so the head is smooth and hornless, and remove the beard. Give it long soft floppy ears that hang down beside its head, a big head for its body with big eyes, a short small body and long thin legs. ${KEEP}` },
  foal: { adult: 'fa-pony', turn: '90', prompt: `Turn this adult pony into a young foal only a few weeks old. Replace the long heavy mane and forelock with a short upright fuzzy mane along the top of the neck, remove all the long hair from the lower legs so the legs are slim and bare down to small hooves, and make the tail short and fluffy. Give it a foal's proportions: very long thin legs, a short small body, a slim neck and a big head for its body with big eyes. ${KEEP}` },
};

const env = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
if (!env) throw new Error('no FALAI_API_KEY in the secrets file');
const childEnv = { ...process.env, FALAI_API_KEY: env[1], FAL_CAP: process.env.FAL_CAP || '' };
const sh = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { env: childEnv, cwd: FAL }); let o = '';
  p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d);
  p.on('close', c => (c === 0 ? res(o) : rej(new Error(`${args.slice(0, 3).join(' ')} → ${c}\n${o.slice(-800)}`))));
});
const blender = (...a) => sh(process.execPath, [GUARD, 'run', '--', BL, '-t', '4', '-b', '-Y', '-P', T + 'run_compat.py', '--', ...a]);
const blenderRaw = (...a) => sh(process.execPath, [GUARD, 'run', '--', BL, '-t', '4', '-b', '-Y', '-P', ...a]);
const job = (endpoint, name, price, input, note) => sh(process.execPath, ['tools/fal-job.mjs', endpoint, name, '--price', String(price), '--tag', 'faunakit-young', '--input', JSON.stringify(input), '--note', note]);

async function edit(y) {
  const E = YOUNG_EDITS[y], id = 'fa-' + y;
  const out = await job('fal-ai/flux-pro/kontext', `${id}-edit`, 0.04, { image_url: `@ref/${E.adult}.png`, prompt: E.prompt, output_format: 'png' }, `${id}: the ${E.adult} reference turned into its young (FLUX Kontext edit, Larkfield F3)`);
  const dir = FAL + `models/${id}-edit/`, img = readdirSync(dir).find(f => /^images\.0-.*\.png$/.test(f));
  copyFileSync(dir + img, FAL + `ref/${id}-front.png`);
  return out.trim().split('\n').pop();
}
async function model(y) {
  const id = 'fa-' + y;
  if (!existsSync(FAL + `ref/${id}-front.png`)) throw new Error(`run "edit ${y}" first`);
  const has = existsSync(FAL + `models/${id}-tripo`) && readdirSync(FAL + `models/${id}-tripo`).some(f => f.startsWith('model_mesh'));
  if (!has) await job('tripo3d/p1/image-to-3d', `${id}-tripo`, 0.5, { image_url: `@ref/${id}-front.png`, face_limit: 4000, texture: true }, `${id}: Tripo P1 textured, face_limit 4000 (young farm animal from the edited picture, Larkfield F3)`);
  return rig(y);
}
async function rig(y) {
  const id = 'fa-' + y, up = FAL + 'models/upright/';
  await blender(FAL + 'tools/blender/face_front.py', FAL + `models/${id}-tripo/model_mesh-model.glb`, up + `${id}-tripo-hi.glb`, '-90');
  await blender(FAL + 'tools/blender/lowpoly.py', up + `${id}-tripo-hi.glb`, up + `${id}-tripo.glb`, '4000');
  await blenderRaw(T + 'turnz.py', '--', up + `${id}-tripo.glb`, up + `${id}-turned.glb`, process.env.TURN || YOUNG_EDITS[y].turn);
  const out = await blender(FAL + 'tools/blender/quad_rig.py', up + `${id}-turned.glb`, FAL + `models/final/${id}.glb`, '--straighten', '--shot', FAL + `shots/check/${id}-rig.png`);
  return (out.match(/QUADRIG (.*)/) || [])[1] || 'rigged';
}

const [step, ...names] = process.argv.slice(2);
const run = { edit, model, rig }[step];
if (!run || !names.length || names.some(n => !YOUNG_EDITS[n])) { console.error('usage: young-models.mjs edit|model|rig calf|kid|foal …'); process.exit(2); }
mkdirSync(FAL + 'models/upright', { recursive: true }); mkdirSync(FAL + 'shots/check', { recursive: true });
for (const y of names) {   // one after another: paid steps are cheap to wait for, Blender must not run twice at once
  try { console.log(y, step, 'ok', await run(y)); } catch (e) { console.log(y, step, 'FAILED', e.message.slice(0, 600)); process.exitCode = 1; }
}
