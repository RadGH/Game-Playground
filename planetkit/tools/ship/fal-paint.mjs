// Planet Kit skyship: the paid fallback painter, copied from vehiclekit/tools/fal-paint.mjs — ONE cheap fal.ai IMAGE edit
// (FLUX Kontext, US$0.04 a picture) of the clay sheet, used only when Codex's free painter failed twice. Images only:
// never Patina, never a fal 3D model. Every job is logged in avatar-3d/fal/data/spend.json (tag planetkit-ship) and the
// runner refuses to pass US$1 for this tag.
//   node planetkit/tools/ship/fal-paint.mjs [--again]
// Out: ref/ship/paint.png (after the alignment gate), ref/ship/paint.prompt.txt. The key is read at run time, never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { falKey as falEnvKey } from '../../../avatar-3d/fal/tools/fal-job.mjs';
import { WHAT, LOOK, gate } from './paint.mjs';

function falKey() {
  try { return falEnvKey(); } catch {}
  const m = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
  if (!m) throw new Error('no fal key'); return m[1];
}

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = join(HERE, '..', '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const ENDPOINT = 'fal-ai/flux-pro/kontext', PRICE = 0.04, TAG = 'planetkit-ship', CAP = 1;
const again = process.argv.includes('--again');

const prompt = () => `Paint over this clay model sheet. It shows ONE 3D model of ${WHAT}, five times (left side, right side, front, back, and top view from straight above) on a flat grey background. ` +
  `Repaint every surface as a finished hand-painted stylized game texture: ${LOOK}. ` +
  `Style: hand-painted like a classic 2000s MMO prop or a painted toy, not pixel art: soft light from above, dark occlusion in creases and under overlaps, bold panel lines, chunky rivets and seams, crisp highlights on metal edges, a little honest wear; no photographic detail, no noise. ` +
  `Keep all five views exactly where they are with exactly the same outlines, sizes and positions; paint only inside the outlines; keep the flat grey background; no flames or exhaust; blue-grey glass with a soft reflection, no people or interiors; no text, no letters, no numbers, no logos.`;

function spent() {
  const s = JSON.parse(readFileSync(join(FAL, 'data', 'spend.json'), 'utf8'));
  return s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0);
}
async function logSpend(row) {
  const lock = join(FAL, 'data', '.spend.lock');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 200) throw new Error('spend.json is locked'); await new Promise(r => setTimeout(r, 50)); } }
  try {
    const f = join(FAL, 'data', 'spend.json'), s = JSON.parse(readFileSync(f, 'utf8'));
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Planet Kit: paint sheet for the player skyship (2026-12-04)', added: 0, cap: CAP, before: s.total, rule: 'Owner ruling 2026-12-04: ship code-built + hand-painted by Codex or a cheap fal IMAGE model; never Patina, never fal 3D; FLUX Kontext only after Codex failed twice; under US$1.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 100) / 100;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 100) / 100;
    writeFileSync(f, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

async function paintOnce(n) {
  if (spent() + PRICE > CAP + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${spent().toFixed(2)}; another picture would pass US$${CAP}`);
  const key = falKey(), auth = { Authorization: 'Key ' + key };
  const dir = join(KIT, 'ref', 'ship'), job = join(dir, 'job'); mkdirSync(job, { recursive: true });
  const text = prompt(); writeFileSync(join(dir, 'paint.prompt.txt'), text + '\n');
  const url = 'data:image/png;base64,' + readFileSync(join(dir, 'base.png')).toString('base64');
  const t0 = Date.now();
  const r = await fetch('https://queue.fal.run/' + ENDPOINT, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ image_url: url, prompt: text, output_format: 'png', guidance_scale: 3.5 }) });
  if (!r.ok) throw new Error('submit ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const q = await r.json();
  for (;;) {
    const s = await (await fetch(q.status_url, { headers: auth })).json();
    if (s.status === 'COMPLETED') break;
    if (s.status !== 'IN_QUEUE' && s.status !== 'IN_PROGRESS') throw new Error('status ' + JSON.stringify(s).slice(0, 300));
    await new Promise(res => setTimeout(res, 3000));
  }
  const res = await (await fetch(q.response_url, { headers: auth })).json();
  const img = res.images?.[0]?.url; if (!img) throw new Error('no image in the result');
  const buf = Buffer.from(await (await fetch(img)).arrayBuffer());
  const out = join(job, `fal-painted-${n}.png`); writeFileSync(out, buf);
  await logSpend({ id: `planetkit-ship-${n}`, endpoint: ENDPOINT, request_id: q.request_id, price: PRICE, input: { image_url: 'planetkit/ref/ship/base.png', prompt: 'planetkit/ref/ship/paint.prompt.txt' }, note: `Planet Kit skyship paint sheet (try ${n})`, tag: TAG, files: [{ file: `planetkit/ref/ship/job/fal-painted-${n}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) });
  return out;
}

const dir = join(KIT, 'ref', 'ship'), out = join(dir, 'paint.png');
if (existsSync(out) && !again) { console.log('ship: already painted (use --again)'); process.exit(0); }
let ok = false;
for (let n = 1; n <= 2 && !ok; n++) {
  let pic;
  try { pic = await paintOnce(n); } catch (e) { console.error(`ship: ${e.message}`); if (/BUDGET/.test(e.message)) process.exit(3); continue; }
  const worst = gate(pic);
  if (worst <= 0.05) { copyFileSync(pic, out); ok = true; console.log(`ship: ref/ship/paint.png (fal try ${n}, worst view ${(worst * 100).toFixed(1)}% off; US$${spent().toFixed(2)} spent on this tag)`); }
  else { copyFileSync(pic, join(dir, `paint.fal-rejected-${n}.png`)); console.error(`ship: a view is ${(worst * 100).toFixed(1)}% off on fal try ${n}`); }
}
process.exit(ok ? 0 : 1);
