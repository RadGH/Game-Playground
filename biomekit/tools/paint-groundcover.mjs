// Biome Kit K11 (2026-12-05) — paint the ground-cover plant cards with a cheap fal.ai IMAGE model (FLUX text to image).
// Pictures only: never Patina, never a fal 3D model. Every paid call is logged in avatar-3d/fal/data/spend.json
// (tag biomekit-k11-groundcover) and the runner refuses to pass the round's cap (US$6 unless --cap says less).
// Our own paintings from a written description — nothing is traced or copied from any other game.
//
//   node biomekit/tools/paint-groundcover.mjs <species…> | --all  [--variant b] [--seed 7] [--model dev|schnell] [--again] [--jobs 3]
//   node biomekit/tools/paint-groundcover.mjs --pick <species> <variant>      (copies it to ref/groundcover/<id>/painted.png)
//
// Out: biomekit/ref/groundcover/<id>/<variant>.png (+ .json: prompt, model, seed) — raw 1024 sources, not committed.
// tools/groundcover-atlas.py cuts each picked painting out of its flat key colour and packs textures/groundcover.webp.
// The key is read at run time — never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const GC = JSON.parse(readFileSync(join(KIT, 'data', 'groundcover.json'), 'utf8'));
const TAG = 'biomekit-k11-groundcover';
const MODELS = {   // prices from https://fal.ai/models/<endpoint>, per megapixel (1024² = 1 MP)
  schnell: { endpoint: 'fal-ai/flux/schnell', price: 0.003, input: { num_inference_steps: 4 } },
  dev: { endpoint: 'fal-ai/flux/dev', price: 0.025, input: { num_inference_steps: 28, guidance_scale: 3.5 } },
};
const BG = { magenta: 'perfectly flat solid pure magenta (#FF00FF)', cyan: 'perfectly flat solid pure cyan (#00FFFF)' };
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);
const dirOf = id => join(KIT, 'ref', 'groundcover', id);

if (flag('pick')) {
  const i = process.argv.indexOf('--pick'), id = process.argv[i + 1], v = process.argv[i + 2];
  copyFileSync(join(dirOf(id), v + '.png'), join(dirOf(id), 'painted.png'));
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
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Biome Kit K11: hand-painted ground-cover plant cards (grass, wildflowers, ferns, reeds, heather, scrub) (2026-12-05)', added: 0, cap, before: s.total, rule: 'Owner K11: plant cards by Codex or a cheap fal.ai IMAGE model (cents per image); never Patina; under about US$6.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(spendFile, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

const promptFor = sp => `Stylized hand-painted fantasy game foliage sprite: ${sp.subject}. Side view at eye level, a dense bushy clump that fills most of the picture, the whole plant visible from its base to the very tips, the stems simply end at the bottom as if cut, floating with nothing under it, centred, painterly brush strokes, rich natural colours, soft even daylight from above. Isolated on a ${BG[sp.bg] || BG.magenta} background, no ground, no dirt mound, no soil, no rocks, no grass mat, no shadow, no pot, no text, no border, no frame.`;

async function paint(id, { model, seed, variant, cap }) {
  const M = MODELS[model], sp = GC.species[id];
  if (!sp) throw new Error('unknown species ' + id);
  const dir = dirOf(id), out = join(dir, variant + '.png');
  if (existsSync(out) && !flag('again')) { console.log(`${id}.${variant}: have it`); return; }
  if (spent() + running + M.price > cap + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${(spent() + running).toFixed(3)}; another picture would pass US$${cap}`);
  running += M.price;
  const prompt = promptFor(sp);
  const input = { prompt, image_size: { width: 1024, height: 1024 }, num_images: 1, seed, enable_safety_checker: true, output_format: 'png', ...M.input };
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
  await logSpend({ id: `bk-gc-${id}.${variant}`, endpoint: M.endpoint, request_id: res.request_id || null, price: M.price, tag: TAG, input: { prompt, seed: meta.seed, image_size: '1024x1024' }, note: `Biome Kit ground-cover card ${id}`, files: [{ file: `biomekit/ref/groundcover/${id}/${variant}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }, cap);
  running -= M.price;
  console.log(`${id}.${variant}: ${model} seed ${meta.seed} ${Math.round(buf.length / 1024)} KB ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

const skip = new Set(['--model', '--seed', '--variant', '--jobs', '--cap']);
let ids = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !skip.has(A[i - 1]));
if (flag('all')) ids = Object.keys(GC.species);
const model = arg('model', 'dev');
const cap = Math.min(6, parseFloat(arg('cap', '6')));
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
