// Biome Kit: the painted surfaces in tools/textures.json (stones, moss, river banks / beds), made by a cheap fal.ai
// IMAGE model (FLUX.1 [dev], US$0.025 for a 1024 square). Pictures only — never a 3D model, never Patina.
//
//   node biomekit/tools/fal-textures.mjs <id…> | --all  [--variant b] [--seed 7] [--model dev|schnell] [--again] [--jobs 3] [--cap 5]
//   node biomekit/tools/fal-textures.mjs --tile <id…> | --all     (after tools/seam-prep.py: repaint the seam cross)
//
// Seams: FLUX does not paint tileable pictures. tools/seam-prep.py rolls the picked picture by half (its edges now meet
// in a cross in the middle, and its new edges already wrap) and masks that cross; --tile has FLUX inpainting
// (fal-ai/flux-lora/inpainting, US$0.035 a megapixel) repaint only the cross → ref/<id>/tiled.png, which repeats with no
// seam and no ghosted double image. paint-textures.py prefers tiled.png over painted.png.
//
// Out: biomekit/ref/<id>/<variant>.png (+ .json: prompt, model, seed) — raw 1024 sources, not committed. Pick one per id
// with  `--pick <id> <variant>`  (copies it to ref/<id>/painted.png), then tools/paint-textures.py makes it seamless and
// small (textures/<id>.webp). Every paid call is logged in avatar-3d/fal/data/spend.json (tag biomekit-k8-paint) and the
// runner refuses to pass the round's cap (US$5). Same call as dungeonkit/tools/paint-art.mjs. The key is read at run
// time — never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const S = JSON.parse(readFileSync(join(KIT, 'tools', 'textures.json'), 'utf8'));
const TAG = 'biomekit-k8-paint';
const MODELS = {   // prices from https://fal.ai/models/<endpoint>, per megapixel (1024² = 1 MP)
  schnell: { endpoint: 'fal-ai/flux/schnell', price: 0.003, input: { num_inference_steps: 4 } },
  dev: { endpoint: 'fal-ai/flux/dev', price: 0.025, input: { num_inference_steps: 28, guidance_scale: 3.5 } },
  inpaint: { endpoint: 'fal-ai/flux-lora/inpainting', price: 0.035, input: { num_inference_steps: 28, guidance_scale: 3.5, strength: 0.95 } },
};
const dataUri = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);
const TILE = flag('tile');

if (flag('pick')) {
  const i = process.argv.indexOf('--pick'), id = process.argv[i + 1], v = process.argv[i + 2];
  copyFileSync(join(KIT, 'ref', id, v + '.png'), join(KIT, 'ref', id, 'painted.png'));
  console.log(`${id}: picked ${v}`); process.exit(0);
}

function falKey() {
  if (process.env.FALAI_API_KEY) return process.env.FALAI_API_KEY;
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  const m = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
  if (!m) throw new Error('no fal key'); return m[1];
}
const spendFile = join(FAL, 'data', 'spend.json');
let running = 0;
const spent = () => JSON.parse(readFileSync(spendFile, 'utf8')).jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0);
async function logSpend(row, cap) {
  const lock = join(FAL, 'data', '.spend.lock');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 400) throw new Error('spend.json is locked'); await new Promise(r => setTimeout(r, 50)); } }
  try {
    const s = JSON.parse(readFileSync(spendFile, 'utf8'));
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Biome Kit K8 follow-up: hand-painted seamless stone, moss and river bank textures (2026-12-04)', added: 0, cap, before: s.total, rule: 'Owner: cheap fal.ai IMAGE models allowed for textures; NEVER Patina, never fal 3D; keep the batch under about US$5, ask before more.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(spendFile, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

const promptFor = t => `A seamless tileable hand-painted texture for a stylized fantasy game: an all-over repeating surface seen from directly above, perfectly flat and evenly lit, with no border, no frame, no vignette, no single centre point, no cast shadows, no perspective, filling the whole square edge to edge: ${t.what}. Style: ${S.style}. Painterly brush strokes, bold chunky shapes, clean readable detail. No text, no objects, no people.`;

async function paint(id, { model, seed, variant, cap }) {
  const M = MODELS[TILE ? 'inpaint' : model], t = S.textures[id];
  if (!t) throw new Error('unknown texture ' + id);
  const dir = join(KIT, 'ref', id), out = join(dir, TILE ? 'tiled.png' : variant + '.png');
  if (TILE) variant = 'tiled';
  if (existsSync(out) && !flag('again')) { console.log(`${id}.${variant}: have it`); return; }
  if (spent() + running + M.price > cap + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${(spent() + running).toFixed(3)}; another picture would pass US$${cap}`);
  running += M.price;
  const prompt = t.prompt ? `${t.prompt} ${S.style}.` : promptFor(t);   // a short own prompt when the long one gets a framed picture
  const input = TILE ? { prompt, image_url: dataUri(join(dir, 'rolled.png')), mask_url: dataUri(join(dir, 'mask.png')), num_images: 1, seed, enable_safety_checker: true, output_format: 'png', ...M.input }
    : { prompt, image_size: { width: 1024, height: 1024 }, num_images: 1, seed, enable_safety_checker: true, output_format: 'png', ...M.input };
  const t0 = Date.now();
  let res;
  for (let tries = 0; ; tries++) {
    const r = await fetch('https://fal.run/' + M.endpoint, { method: 'POST', headers: { Authorization: 'Key ' + falKey(), 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (r.ok) { res = await r.json(); break; }
    const txt = (await r.text()).slice(0, 200);
    if (tries < 2 && (r.status >= 500 || r.status === 429)) { await new Promise(z => setTimeout(z, 4000)); continue; }
    running -= M.price;
    throw new Error(`${id}.${variant}: ${r.status} ${txt}`);
  }
  const url = res.images?.[0]?.url;
  if (!url || !/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(url)) { running -= M.price; throw new Error(`${id}.${variant}: no fal image url`); }
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  mkdirSync(dir, { recursive: true });
  writeFileSync(out, buf);
  const meta = { id, variant, model: M.endpoint, price: M.price, seed: res.seed ?? seed, prompt, made: new Date().toISOString() };
  writeFileSync(join(dir, variant + '.json'), JSON.stringify(meta, null, 1));
  if (!TILE) writeFileSync(join(dir, 'prompt.txt'), prompt);
  await logSpend({ id: `bk-${id}.${variant}`, endpoint: M.endpoint, request_id: res.request_id || null, price: M.price, tag: TAG, input: { prompt, seed: meta.seed, image_size: '1024x1024', ...(TILE ? { image_url: `biomekit/ref/${id}/rolled.png`, mask_url: `biomekit/ref/${id}/mask.png`, strength: M.input.strength } : {}) }, note: TILE ? `Biome Kit seam repaint ${id}` : `Biome Kit painted surface ${id}`, files: [{ file: `biomekit/ref/${id}/${variant}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }, cap);
  running -= M.price;
  console.log(`${id}.${variant}: ${TILE ? 'inpaint' : model} seed ${meta.seed} ${Math.round(buf.length / 1024)} KB ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

const skip = new Set(['--model', '--seed', '--variant', '--jobs', '--cap']);
let ids = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !skip.has(A[i - 1]));
if (flag('all')) ids = Object.keys(S.textures);
const model = arg('model', 'dev');
const cap = Math.min(5, parseFloat(arg('cap', '5')));
const seed = parseInt(arg('seed', '7'), 10), variant = arg('variant', 'a'), jobs = parseInt(arg('jobs', '3'), 10);
const queue = [...ids]; let failed = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (queue.length) {
    const id = queue.shift();
    try { await paint(id, { model, seed, variant, cap }); } catch (e) { failed++; console.error(e.message); if (/BUDGET|401|403/.test(e.message)) queue.length = 0; }
  }
}));
console.log(`done: ${ids.length - failed} of ${ids.length}; ${TAG} total US$${spent().toFixed(3)}`);
process.exit(failed ? 1 : 0);
