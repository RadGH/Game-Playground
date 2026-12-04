// Dungeon Kit K4 (2026-12-04) — paint the material sheets with a cheap fal.ai IMAGE model (FLUX text to image).
// Images only: never Patina, never a fal 3D model. Every paid call is logged in avatar-3d/fal/data/spend.json
// (tag dungeonkit-k4-paint) and the runner refuses to pass the round's cap (US$10 unless --cap says less).
//
//   node dungeonkit/tools/paint-art.mjs <sheet…> | --all  [--model schnell|dev] [--seed 7] [--variant b] [--again] [--jobs 3]
//
// Out: dungeonkit/_raw/art/<sheet>[.<variant>].png (the 1024 source, not committed) + .json (prompt, model, seed, price).
// tools/finish-art.py turns the picked raws into the shipped sheets. The key is read at run time — never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const RAW = join(KIT, '_raw', 'art');
const P = JSON.parse(readFileSync(join(KIT, 'data', 'paint-prompts.json'), 'utf8'));
const TAG = 'dungeonkit-k4-paint';
// prices read from https://fal.ai/models/<endpoint> (2026-12-04, the Icon Kit round): per megapixel (1024² = 1 MP)
const MODELS = {
  schnell: { endpoint: 'fal-ai/flux/schnell', price: 0.003, input: { num_inference_steps: 4 } },
  dev: { endpoint: 'fal-ai/flux/dev', price: 0.025, input: { num_inference_steps: 28, guidance_scale: 3.5 } },
};
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);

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
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Dungeon Kit K4: painted material sheets for dungeon pieces, walls and floors (2026-12-04)', added: 0, cap, before: s.total, rule: 'Owner K4: paint sheets via Codex or a cheap fal.ai IMAGE model (cents per image); NEVER Patina; ask before going over about US$10 total.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(spendFile, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

async function paint(id, { model, seed, variant, cap }) {
  const M = MODELS[model], subject = P.sheets[id];
  if (!subject) throw new Error('unknown sheet ' + id);
  const name = variant ? `${id}.${variant}` : id, out = join(RAW, name + '.png');
  if (existsSync(out) && !flag('again')) { console.log(`${name}: have it`); return; }
  if (spent() + running + M.price > cap + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${(spent() + running).toFixed(3)}; another picture would pass US$${cap}`);
  running += M.price;
  const prompt = P.style.replace('{subject}', subject);
  const input = { prompt, image_size: { width: 1024, height: 1024 }, num_images: 1, seed, enable_safety_checker: true, output_format: 'png', ...M.input };
  const t0 = Date.now();
  let res;
  for (let tries = 0; ; tries++) {
    const r = await fetch('https://fal.run/' + M.endpoint, { method: 'POST', headers: { Authorization: 'Key ' + falKey(), 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (r.ok) { res = await r.json(); break; }
    const t = (await r.text()).slice(0, 200);
    if (tries < 2 && (r.status >= 500 || r.status === 429)) { await new Promise(z => setTimeout(z, 4000)); continue; }
    running -= M.price;
    throw new Error(`${name}: ${r.status} ${t}`);
  }
  const url = res.images?.[0]?.url;
  if (!url || !/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(url)) { running -= M.price; throw new Error(`${name}: no fal image url`); }
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  mkdirSync(RAW, { recursive: true });
  writeFileSync(out, buf);
  const meta = { id, variant: variant || null, model: M.endpoint, price: M.price, seed: res.seed ?? seed, prompt, made: new Date().toISOString() };
  writeFileSync(join(RAW, name + '.json'), JSON.stringify(meta, null, 1));
  await logSpend({ id: `dk-${name}`, endpoint: M.endpoint, request_id: res.request_id || null, price: M.price, tag: TAG, input: { prompt, seed: meta.seed, image_size: '1024x1024' }, note: `Dungeon Kit material sheet ${id}`, files: [{ file: `dungeonkit/_raw/art/${name}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }, cap);
  running -= M.price;
  console.log(`${name}: ${model} seed ${meta.seed} ${Math.round(buf.length / 1024)} KB ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

const skip = new Set(['--model', '--seed', '--variant', '--jobs', '--cap']);
let ids = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !skip.has(A[i - 1]));
if (flag('all')) ids = Object.keys(P.sheets);
const model = arg('model', 'dev');
const cap = Math.min(10, parseFloat(arg('cap', '10')));
const seed = parseInt(arg('seed', '7'), 10), variant = arg('variant', null), jobs = parseInt(arg('jobs', '3'), 10);
const queue = [...ids]; let failed = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (queue.length) {
    const id = queue.shift();
    try { await paint(id, { model, seed, variant, cap }); } catch (e) { failed++; console.error(e.message); if (/BUDGET|401|403/.test(e.message)) queue.length = 0; }
  }
}));
console.log(`done: ${ids.length - failed} of ${ids.length}; ${TAG} total US$${spent().toFixed(3)}`);
process.exit(failed ? 1 : 0);
