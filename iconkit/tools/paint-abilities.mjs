// Icon Kit — paint the ability library with a cheap fal.ai IMAGE model (K7b, 2026-12-04).
// The owner rejected the code-drawn vector icons: "I was expecting them to be generated with design … I don't like icons
// with UI interfaces in them." Every ability picture is a painted square from FLUX (text to image), prompt from
// data/ability-prompts.json (style + subject + the family's colours and backdrop; docs/icon-style.md).
// Images only: never Patina, never a fal 3D model. Every paid call is logged in avatar-3d/fal/data/spend.json
// (tag iconkit-k7-paint) and the runner refuses to pass the round's cap (US$10 unless --cap says less).
//
//   node iconkit/tools/paint-abilities.mjs <id…> | --all  [--model schnell|dev] [--seed 7] [--variant b] [--again]
//        [--jobs 4] [--cap 10] [--style-test]
//
// Out: iconkit/_raw/abilities/<id>[.<variant>].png (the 1024 source, not committed) + <same>.json (prompt, model,
// seed, price). tools/finish-abilities.py turns the picked raws into layers/abilities/<id>.webp.
// The key is read at run time (environment, else the PC's secrets file, as the Fauna Kit tools do) — never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const RAW = join(KIT, '_raw', 'abilities');
const P = JSON.parse(readFileSync(join(KIT, 'data', 'ability-prompts.json'), 'utf8'));
const LIB = JSON.parse(readFileSync(join(KIT, 'data', 'abilities.json'), 'utf8'));
const TAG = 'iconkit-k7-paint';
// prices read from https://fal.ai/models/<endpoint> on 2026-12-04: billed per megapixel, rounded up (1024² = 1 MP)
export const MODELS = {
  schnell: { endpoint: 'fal-ai/flux/schnell', price: 0.003, input: { num_inference_steps: 4 } },
  dev: { endpoint: 'fal-ai/flux/dev', price: 0.025, input: { num_inference_steps: 28, guidance_scale: 3.5 } },
};

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes('--' + n);

/** The prompt for one library id (the template in docs/icon-style.md). */
export function promptFor(id, style = P.style) {
  const row = LIB.icons.find(r => r.id === id);
  if (!row) throw new Error('unknown library id ' + id);
  const fam = P.families[row.family], subject = P.icons[id];
  const cap = subject[0].toUpperCase() + subject.slice(1);
  return style.replace('{subject}', cap).replace('{colours}', fam.colours).replace('{backdrop}', fam.backdrop);
}

function falKey() {
  if (process.env.FALAI_API_KEY) return process.env.FALAI_API_KEY;
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  const m = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
  if (!m) throw new Error('no fal key'); return m[1];
}

const spendFile = join(FAL, 'data', 'spend.json');
let running = 0;   // US$ submitted by this process and not logged yet (parallel jobs count against the cap)
function spent() {
  const s = JSON.parse(readFileSync(spendFile, 'utf8'));
  return s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0);
}
async function logSpend(row, cap) {
  const lock = join(FAL, 'data', '.spend.lock');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 400) throw new Error('spend.json is locked'); await new Promise(r => setTimeout(r, 50)); } }
  try {
    const s = JSON.parse(readFileSync(spendFile, 'utf8'));
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Icon Kit K7b: painted ability icons (2026-12-04)', added: 0, cap, before: s.total, rule: 'Owner rejected the code-drawn ability icons ("expecting them to be generated with design"; no UI chrome). Cheap fal IMAGE models only (FLUX schnell / dev text to image, US$0.003 / 0.025 a 1024 picture); never Patina, never fal 3D. Stop and ask before passing about US$10 for the whole batch.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(spendFile, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

async function paint(id, { model, seed, variant, cap, style }) {
  const M = MODELS[model];
  const name = variant ? `${id}.${variant}` : id;
  const out = join(RAW, name + '.png');
  if (existsSync(out) && !flag('again')) { console.log(`${name}: have it`); return; }
  if (spent() + running + M.price > cap + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${(spent() + running).toFixed(3)}; another picture would pass US$${cap}`);
  running += M.price;
  const prompt = promptFor(id, style);
  const input = { prompt, image_size: { width: 1024, height: 1024 }, num_images: 1, seed, enable_safety_checker: true, output_format: 'png', ...M.input };
  const t0 = Date.now();
  let res;
  for (let tries = 0; ; tries++) {
    const r = await fetch('https://fal.run/' + M.endpoint, { method: 'POST', headers: { Authorization: 'Key ' + falKey(), 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (r.ok) { res = await r.json(); break; }
    const t = (await r.text()).slice(0, 300);
    if (tries < 2 && (r.status >= 500 || r.status === 429)) { await new Promise(z => setTimeout(z, 4000)); continue; }
    running -= M.price;
    throw new Error(`${name}: ${r.status} ${t}`);
  }
  const url = res.images?.[0]?.url;
  if (!url || !/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(url)) { running -= M.price; throw new Error(`${name}: no fal image url`); }
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  mkdirSync(RAW, { recursive: true });
  writeFileSync(out, buf);
  const meta = { id, variant: variant || null, model: M.endpoint, price: M.price, seed: res.seed ?? seed, prompt, nsfw: res.has_nsfw_concepts?.[0] || false, made: new Date().toISOString() };
  writeFileSync(join(RAW, name + '.json'), JSON.stringify(meta, null, 1));
  await logSpend({ id: `ik-${name}`, endpoint: M.endpoint, request_id: res.request_id || null, price: M.price, tag: TAG, input: { prompt, seed: meta.seed, image_size: '1024x1024' }, note: `Icon Kit ability picture ${id}`, files: [{ file: `iconkit/_raw/abilities/${name}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }, cap);
  running -= M.price;
  console.log(`${name}: ${model} seed ${meta.seed} ${Math.round(buf.length / 1024)} KB ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const skip = new Set(['--model', '--seed', '--variant', '--jobs', '--cap', '--style']);
  let ids = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && !skip.has(A[i - 1]));
  if (flag('all')) ids = LIB.icons.map(r => r.id);
  const model = arg('model', 'schnell');
  if (!MODELS[model]) throw new Error('model: ' + Object.keys(MODELS).join(' | '));
  const cap = Math.min(10, parseFloat(arg('cap', '10')));
  const seed = parseInt(arg('seed', '7'), 10), variant = arg('variant', null), jobs = parseInt(arg('jobs', '4'), 10);
  const style = arg('style') ? readFileSync(arg('style'), 'utf8').trim() : P.style;
  const queue = [...ids]; let failed = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const id = queue.shift();
      try { await paint(id, { model, seed, variant, cap, style }); }
      catch (e) { failed++; console.error(e.message); if (/BUDGET/.test(e.message)) queue.length = 0; }
    }
  }));
  console.log(`done: ${ids.length - failed} of ${ids.length}; ${TAG} total US$${spent().toFixed(3)}`);
  process.exit(failed ? 1 : 0);
}
