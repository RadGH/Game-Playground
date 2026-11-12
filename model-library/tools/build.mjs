#!/usr/bin/env node
// One Model Library creature through Meshy, the Kestrel way (avatar-3d/kestrel/meshy/README.md):
//   node model-library/tools/build.mjs <id>
// 1. multi-image-to-3d from ref/<id>/{front,left,back,right}.png (meshy-7.1, PBR 2K, remeshed to 8,000 triangles, A-pose)
// 2. auto-rig at the row's height (gives walk + run for free)
// 3. the row's library clips in one animation request (3 credits a clip)
// 4. avatar-3d/kestrel/tools/pack-glb.py → models/<id>.glb (clips renamed to the row's names, 1K textures)
// Each step is skipped when runs/<id>/<step>/task.json already says SUCCEEDED, so a re-run never pays twice.
// Spend goes to data/spend.json; the row in data/models.json gets status, credits, task ids and the GLB path.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLAY = join(ROOT, '..');
const MESHY = join(PLAY, 'avatar-3d', 'kestrel', 'tools', 'meshy.mjs');
const PACK = join(PLAY, 'avatar-3d', 'kestrel', 'tools', 'pack-glb.py');
const id = process.argv[2];
const catPath = join(ROOT, 'data', 'models.json');
const row = () => JSON.parse(readFileSync(catPath, 'utf8')).models.find(x => x.id === id);
if (!row()) { console.error('unknown id ' + id); process.exit(2); }
const runs = join(ROOT, 'runs', id), ref = join(ROOT, 'ref', id);

function done(step) { try { return JSON.parse(readFileSync(join(runs, step, 'task.json'), 'utf8')); } catch { return null; } }
function ok(step) { const t = done(step); return t && t.status === 'SUCCEEDED' ? t : null; }
function run(step, kind, body) {
  if (ok(step)) { console.log(`${id}: ${step} already done`); return ok(step); }
  console.log(`${id}: ${step}…`);
  const r = spawnSync('node', [MESHY, 'run', kind, JSON.stringify(body), join(runs, step)], { cwd: PLAY, encoding: 'utf8', timeout: 40 * 60e3 });
  const t = done(step);
  if (!t || t.status !== 'SUCCEEDED') { console.error(`${id}: ${step} FAILED\n${(r.stderr || '').slice(-800)}`); process.exit(1); }
  spend(step, t);
  return t;
}
function spend(step, t) {
  const p = join(ROOT, 'data', 'spend.json');
  const s = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { _doc: 'Every Meshy job the Model Library paid for.', tasks: [] };
  s.tasks.push({ model: id, step, credits: t.consumed_credits ?? null, task_id: t.id, at: new Date().toISOString() });
  s.total = s.tasks.reduce((a, x) => a + (x.credits || 0), 0);
  writeFileSync(p, JSON.stringify(s, null, 1) + '\n');
}
function update(patch) {
  const c = JSON.parse(readFileSync(catPath, 'utf8'));
  Object.assign(c.models.find(x => x.id === id), patch);
  writeFileSync(catPath, JSON.stringify(c, null, 2) + '\n');
}

const m = row();
for (const v of ['front', 'left', 'back', 'right']) if (!existsSync(join(ref, v + '.png'))) { console.error(`${id}: no ref/${id}/${v}.png — run tools/crop.py first`); process.exit(1); }
const model = run('model', 'multi-image-to-3d', {
  image_urls: ['front', 'left', 'back', 'right'].map(v => `@${join(ref, v + '.png')}`),
  ai_model: 'meshy-7.1', should_texture: true, enable_pbr: true, texture_resolution: '2k', should_remesh: true,
  topology: 'triangle', target_polycount: 8000, pose_mode: 'a-pose', image_enhancement: false, target_formats: ['glb'], multi_view_thumbnails: true,
});
const rig = run('rig', 'rigging', { input_task_id: model.id, height_meters: m.height });
const names = Object.keys(m.clips), ids = Object.values(m.clips);
const anim = run('anim', 'animations', { rig_task_id: rig.id, action_ids: ids });
// optional second request (clips added after the first build, e.g. with the last credits)
const names2 = Object.keys(m.clips2 || {}), ids2 = Object.values(m.clips2 || {});
const anim2 = ids2.length ? run('anim2', 'animations', { rig_task_id: rig.id, action_ids: ids2 }) : null;

// pack: rigged body + free walk/run + the library clips, renamed
const find = (step, re) => { const f = readdirSync(join(runs, step)).find(n => re.test(n)); return f ? join(runs, step, f) : null; };
const body = find('rig', /^result-rigged_character_glb_url\.glb$/);
const walk = find('rig', /^result-basic_animations-walking_glb_url\.glb$/), runClip = find('rig', /^result-basic_animations-running_glb_url\.glb$/);
const clips = find('anim', /^result-animation_glb_url\.glb$/);
const out = join(ROOT, 'models', id + '.glb');
const args = ['-I', PACK, body, out, '--tex', '1024'];
if (walk) args.push('--anim', `${walk}:walk`);
if (runClip) args.push('--anim', `${runClip}:run`);
args.push('--anim', `${clips}:${names.join(',')}`);
if (anim2) args.push('--anim', `${find('anim2', /^result-animation_glb_url\.glb$/)}:${names2.join(',')}`);
const p = spawnSync('python3', args, { encoding: 'utf8' });
if (p.status !== 0) { console.error(`${id}: pack failed\n${p.stderr}`); process.exit(1); }
console.log(p.stdout.trim());
const s = JSON.parse(readFileSync(join(ROOT, 'data', 'spend.json'), 'utf8'));
update({ status: 'ready', glb: `models/${id}.glb`, credits: s.tasks.filter(x => x.model === id).reduce((a, x) => a + (x.credits || 0), 0),
  tasks: { model: model.id, rig: rig.id, anim: anim.id, ...(anim2 ? { anim2: anim2.id } : {}) }, clipNames: ['walk', 'run', ...names, ...names2] });
console.log(`${id}: models/${id}.glb`);
