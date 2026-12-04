// Vehicle Kit (K2): paint a model's clay sheet with a cheap fal.ai IMAGE edit (FLUX Kontext, US$0.04 a picture) when
// Codex's free image tool is out of uses (2026-12-04: Codex hit its usage limit on the first vehicle). Images only:
// never Patina, never a fal 3D model. Every job is logged in avatar-3d/fal/data/spend.json (tag vehiclekit-k2) and the
// runner refuses to pass the round's cap (US$5 unless --cap says less).
//   node vehiclekit/tools/fal-paint.mjs <id…> [--again] [--cap 5]
// Out: ref/<id>/paint.png (after the alignment gate, tools/vk_align.py), ref/<id>/paint.prompt.txt
// The key is read at run time (environment, else the secrets file, as the Fauna Kit tools do) and never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { falKey as falEnvKey } from '../../avatar-3d/fal/tools/fal-job.mjs';
// the key: the environment / fal tooling first, else read at run time from the PC's secrets file the same way the Fauna
// Kit's fal tools do (faunakit/tools/young-models.mjs) — read only, never printed or stored
function falKey() {
  try { return falEnvKey(); } catch {}
  const m = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^s*(?:exports+)?FALAI_API_KEYs*=s*['"]?([^'"s]+)/m);
  if (!m) throw new Error('no fal key'); return m[1];
}

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAL = join(KIT, '..', 'avatar-3d', 'fal');
const LOOKS = JSON.parse(readFileSync(join(KIT, 'data', 'looks.json'), 'utf8'));
const ENDPOINT = 'fal-ai/flux-pro/kontext', PRICE = 0.04, TAG = 'vehiclekit-k2';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const CAP = Math.min(5, parseFloat(arg('cap', '5')));
const again = process.argv.includes('--again');
const ids = process.argv.slice(2).filter((a, i, A) => !a.startsWith('--') && A[i - 1] !== '--cap');
const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python')
  : 'python3');
process.env.PYTHONUTF8 = '1';

export function prompt(id) {
  const L = LOOKS[id];
  return `Paint over this clay model sheet. It shows ONE 3D model of ${L.what} five times (left side, right side, front, back, and top view from straight above) on a flat grey background. ` +
    `Repaint every surface as a finished hand-painted stylized game texture: ${L.look}. The body stays ${L.colour}. ` +
    `Style: hand-painted like a classic 2000s MMO prop or a painted toy: soft light from above, dark occlusion in creases and under overlaps, bold panel lines, chunky bolts and seams, crisp highlights on chrome and metal edges, a little honest wear; no photographic detail, no noise. ` +
    `Keep all five views exactly where they are with exactly the same outlines, sizes and positions; paint only inside the outlines; keep the flat grey background; dark glass with a soft reflection, no people or interiors; no text, no letters, no numbers, no logos.`;
}

function spent() {
  const s = JSON.parse(readFileSync(join(FAL, 'data', 'spend.json'), 'utf8'));
  return s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0);
}
async function upload(path, key) {
  const init = await fetch('https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3', {
    method: 'POST', headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ content_type: 'image/png', file_name: 'base.png' }),
  });
  if (!init.ok) throw new Error('upload initiate ' + init.status);
  const { upload_url, file_url } = await init.json();
  const put = await fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: readFileSync(path) });
  if (!put.ok) throw new Error('upload put ' + put.status);
  return file_url;
}
async function logSpend(row) {
  const lock = join(FAL, 'data', '.spend.lock');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 200) throw new Error('spend.json is locked'); await new Promise(r => setTimeout(r, 50)); } }
  try {
    const f = join(FAL, 'data', 'spend.json'), s = JSON.parse(readFileSync(f, 'utf8'));
    if (!s.rounds.some(r => r.tag === TAG)) s.rounds.push({ tag: TAG, name: 'Vehicle Kit K2: paint sheets for the rebuilt vehicles (2026-12-04)', added: 0, cap: 5, before: s.total, rule: 'Owner job K2: paint via Codex or a cheap fal IMAGE model (FLUX-type, cents per image); never Patina, never fal 3D; stop and ask before passing about US$5. Codex hit its image usage limit on the first vehicle, so FLUX Kontext edits (US$0.04) paint the clay sheets.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 100) / 100;
    const r = s.rounds.find(x => x.tag === TAG); r.added = Math.round(s.jobs.filter(j => j.tag === TAG).reduce((a, j) => a + j.price, 0) * 100) / 100;
    writeFileSync(f, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}

async function paintOnce(id, n) {
  if (spent() + PRICE > CAP + 1e-9) throw new Error(`BUDGET: ${TAG} has US$${spent().toFixed(2)}; another picture would pass US$${CAP}`);
  const key = falKey(), auth = { Authorization: 'Key ' + key };
  const dir = join(KIT, 'ref', id), job = join(dir, 'job'); mkdirSync(job, { recursive: true });
  const text = prompt(id); writeFileSync(join(dir, 'paint.prompt.txt'), text + '\n');
  // the sheet goes inline as a data URI (fal reads data URIs; the storage upload answered 401 on this PC)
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
  const out = join(job, `painted-${n}.png`); writeFileSync(out, buf);
  await logSpend({ id: `vk-${id}-${n}`, endpoint: ENDPOINT, request_id: q.request_id, price: PRICE, input: { image_url: `vehiclekit/ref/${id}/base.png`, prompt: `vehiclekit/ref/${id}/paint.prompt.txt` }, note: `Vehicle Kit K2 paint sheet: ${id} (try ${n})`, tag: TAG, files: [{ file: `vehiclekit/ref/${id}/job/painted-${n}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) });
  return out;
}

let failed = 0;
for (const id of ids) {
  const dir = join(KIT, 'ref', id), out = join(dir, 'paint.png');
  if (existsSync(out) && !again) { console.log(`${id}: already painted (use --again)`); continue; }
  let ok = false;
  for (let n = 1; n <= 2 && !ok; n++) {
    let pic;
    try { pic = await paintOnce(id, n); } catch (e) { console.error(`${id}: ${e.message}`); if (/BUDGET/.test(e.message)) process.exit(3); continue; }
    const a = spawnSync(PY, [join(KIT, 'tools', 'vk_align.py'), id, pic], { encoding: 'utf8' });
    process.stdout.write(a.stdout || a.stderr);
    const rep = JSON.parse(readFileSync(join(KIT, 'build', `${id}_align.json`), 'utf8'));
    const worst = Math.max(...Object.values(rep).map(v => v.scale_off));
    if (worst <= 0.05) { copyFileSync(pic, out); ok = true; console.log(`${id}: ref/${id}/paint.png (try ${n}, worst view ${(worst * 100).toFixed(1)}% off; US$${spent().toFixed(2)} spent this round)`); }
    else { copyFileSync(pic, join(dir, `paint.rejected-${n}.png`)); console.error(`${id}: a view is ${(worst * 100).toFixed(1)}% off on try ${n}`); }
  }
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
