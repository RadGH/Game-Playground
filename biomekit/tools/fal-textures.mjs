// Biome Kit: the painted surfaces in tools/textures.json, made by a cheap fal.ai IMAGE model (FLUX.1 [dev], US$0.025
// a megapixel) when Codex's picture tool is out of usage. Pictures only — never a model, never Patina.
//   node biomekit/tools/fal-textures.mjs [id…] [--again]
// Every call goes through avatar-3d/fal/tools/fal-job.mjs (spend logged in avatar-3d/fal/data/spend.json, tag
// 'biomekit-k8', capped at US$1.00 for the tag). Out: ref/<id>/painted.png (+ prompt.txt). Then build-textures.mjs.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(ROOT, '..', 'avatar-3d', 'fal');
const S = JSON.parse(readFileSync(join(ROOT, 'tools', 'textures.json'), 'utf8'));
const args = process.argv.slice(2), again = args.includes('--again');
const want = args.filter(a => !a.startsWith('--'));
const ids = want.length ? want : Object.keys(S.textures);
const ENDPOINT = 'fal-ai/flux/dev', PRICE = 0.025;   // 1024 x 1024 (one megapixel), from fal.ai/models/fal-ai/flux/dev

for (const id of ids) {
  const t = S.textures[id]; if (!t) { console.error('unknown ' + id); continue; }
  const job = join(ROOT, 'ref', id); mkdirSync(job, { recursive: true });
  if (existsSync(join(job, 'painted.png')) && !again) { console.log(id + ': already painted'); continue; }
  const prompt = `Seamless tileable game texture, ${t.what}. Seen straight from above, flat even lighting from the top-left, the material fills the whole square edge to edge. Style: ${S.style}. No text, no frame, no border, no vignette, no perspective, no objects.`;
  writeFileSync(join(job, 'prompt.txt'), prompt);
  const name = 'bk-' + id + (again ? '-' + Date.now().toString(36) : '');
  const input = { prompt, image_size: 'square_hd', num_inference_steps: 28, guidance_scale: 3.5, num_images: 1, enable_safety_checker: true, output_format: 'png', seed: 4242 };
  const r = spawnSync(process.execPath, [join(FAL, 'tools', 'fal-job.mjs'), ENDPOINT, name, '--price', String(PRICE), '--input', JSON.stringify(input), '--tag', 'biomekit-k8', '--cap', 'biomekit-k8:1.0', '--note', `Biome Kit K8 painted surface ${id} (FLUX dev, 1024 square)`], { cwd: FAL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) { console.error(id + ': fal job failed\n' + (r.stderr || '').slice(-800)); break; }
  const dir = join(FAL, 'models', name), pic = readdirSync(dir).find(f => /\.(png|jpe?g|webp)$/i.test(f));
  if (!pic) { console.error(id + ': no picture in ' + dir); continue; }
  copyFileSync(join(dir, pic), join(job, 'painted.png'));
  console.log(id + ': painted');
}
