// Tabard: Codex paints an outfit over a body's clay sheet.
//   node avatar-3d/tabard/tools/paint.mjs <body> <outfit> [--again] [--fal]   (--fal: FLUX Kontext instead of Codex, see runFal)
// In:  ref/<body>/base.png (tools/sheet.py), data/outfits.json, ref/<body>/skin.png for every outfit but skin
// Out: ref/<body>/<outfit>.png + ref/<body>/<outfit>.prompt.txt; the Codex log in ref/<body>/job-<outfit>/codex.log
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, rmdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
//   node avatar-3d/tabard/tools/paint.mjs prop <id> [--again]     (a prop from data/props.json, painted over its clay views)
let [body, outfit] = process.argv.slice(2);
const O = JSON.parse(readFileSync(join(ROOT, 'data', 'outfits.json'), 'utf8'));
const PROPS = JSON.parse(readFileSync(join(ROOT, 'data', 'props.json'), 'utf8')).props;
const isProp = body === 'prop';
let o;
if (isProp) {
  const pr = PROPS[outfit];
  if (!pr) { console.error('unknown prop ' + outfit); process.exit(2); }
  o = { all: pr.look, prop: pr }; body = 'prop_' + outfit; outfit = 'paint';
} else if (outfit === 'head') {
  // not an outfit: the skin painting with a clean head (bald, clean-shaven, no brows) for tools/head_clean.py —
  // hair, brows and beards are separate layers now (round 4, 2026-11-23)
  o = { all: 'the same character', intro: 'head' };
} else {
  o = O.outfits[outfit];
  if (!o || !['male', 'female'].includes(body)) { console.error('usage: paint.mjs <male|female> <outfit> | prop <id>'); process.exit(2); }
}
const dir = join(ROOT, 'ref', body), job = join(dir, 'job-' + outfit);
const out = join(dir, outfit + '.png');
if (existsSync(out) && !process.argv.includes('--again')) { console.log(`${body}/${outfit}: already painted (use --again)`); process.exit(0); }
mkdirSync(job, { recursive: true });
rmSync(join(job, 'painted.png'), { force: true });   // a stale picture from an earlier run must never pass for a new one
// skin: paint over the clay sheet. Every other outfit EDITS the painted skin sheet (one picture in): with two pictures
// Codex tends to draw a fresh figure at a new size, which no longer lines up with the 3D body (2026-11-22).
const src = (isProp || outfit === 'skin') ? 'base.png' : 'skin.png';   // 'head' edits the skin painting too
copyFileSync(join(dir, src), join(job, 'base.png'));
const imgs = ['base.png'];
const subject = o[body] || o.all;
const intro = o.intro === 'head'
  ? `base.png is a finished model sheet of ONE character shown four times — FRONT, LEFT SIDE, BACK, RIGHT SIDE — on a flat light-grey background.
Task: change ONLY the head, in place on these exact figures:
- make the head completely BALD: smooth bare scalp skin all over the top, sides and back of the head, the same warm skin tone as the face with the same soft painted light and shade — no hair, no stubble, no hairline, no shaved shadow;
- remove any beard and moustache completely: clean-shaven smooth skin on the jaw, chin, cheeks and upper lip;
- remove the eyebrows: smooth bare skin on the brow ridge;
- keep the eyes, nose, mouth, lips and ears exactly as they are; keep the clothes, body, pose and every outline pixel-for-pixel where they are. This is an in-place edit of this picture, not a new drawing.`
  : isProp
  ? `base.png is a model sheet: the SAME plain clay 3D model of a ${o.prop.kind} shown four times — FRONT, LEFT SIDE, BACK, RIGHT SIDE — on a flat light-grey background.
Task: paint this exact model as a finished game prop texture reference, as if painting directly onto the clay.${o.prop.seeThrough ? ' Where the cloth is torn away (ragged hem, holes), leave the flat light-grey background showing through: those parts become see-through.' : ''}${o.prop.viewNote ? '\n' + o.prop.viewNote : ''}`
  : outfit === 'skin'
  ? `base.png is a model sheet: the SAME plain clay 3D body shown four times — FRONT, LEFT SIDE, BACK, RIGHT SIDE — in an A-pose on a flat light-grey background.
Task: paint this body as a finished game character texture reference, as if painting directly onto the clay statue.`
  : `base.png is a finished model sheet of ONE character shown four times — FRONT, LEFT SIDE, BACK, RIGHT SIDE — on a flat light-grey background.
Task: change ONLY the clothing. Repaint the clothes on these exact figures; keep the face, hair, skin, body shape, pose and every outline pixel-for-pixel where they are. This is an in-place edit of this picture, not a new drawing.`;
const prompt = `Use your image generation tool to EDIT the attached base.png and save the result in the current working directory as painted.png (1536x1024 PNG). Do nothing else (do not write code, do not edit other files).
${intro}
Subject: ${subject}.
Style: ${o.style === "farm" ? O.styleFarm : o.style === "town" ? O.styleTown : O.style}.
Hard rules (the painting is projected back onto a 3D model, so alignment matters more than anything):
- Keep the four figures EXACTLY where they are: same pose, same silhouette, same size, same outline, same position on the sheet, same arm angles, same feet, same head size. Do not move, resize, zoom, turn or redraw the bodies; paint on top of them.
${isProp ? '- Paint only on the model: nothing may stick out past its outline; add no other objects.' : '- Everything worn must be tight to the body like paint on a statue: no loose cloth sticking out past the outline, no capes, no wide skirts, no hoods, no hats, no helmets, no shoulder pads, no weapons, no shields, nothing held in the hands. Those are separate 3D pieces.'}
- All four views show the same design consistently (front details on the front view, back details on the back view).
- Even, flat studio lighting; keep the plain flat light-grey background exactly as it is; no floor shadow.
- No text, no labels, no watermark, no extra figures.
`;
writeFileSync(join(dir, outfit + '.prompt.txt'), prompt);
function runCodex() {
  rmSync(join(job, 'painted.png'), { force: true });
  const args = ['exec', '-s', 'danger-full-access', '--skip-git-repo-check'];
  for (const i of imgs) args.push('-i', i);
  args.push('-');
  const r = spawnSync('codex', args, { cwd: job, input: prompt, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
  const strip = t => (t || '').replace(/[A-Za-z0-9+/=]{200,}/g, '<picture data>');   // keep the log readable
  writeFileSync(join(job, 'codex.log'), strip(r.stdout).slice(-20000) + '\n--- stderr ---\n' + strip(r.stderr).slice(-20000));
  if (existsSync(join(job, 'painted.png'))) return true;
  // Codex sometimes draws the picture but never saves it where asked; it always keeps its own copy under
  // ~/.codex/generated_images/<session id>/ — take the newest one from THIS run's session (2026-11-22, the helm)
  const sid = ((r.stderr || '') + (r.stdout || '')).match(/session id: ([0-9a-f-]+)/)?.[1];
  const gdir = sid && join(homedir(), '.codex', 'generated_images', sid);
  if (gdir && existsSync(gdir)) {
    const pics = readdirSync(gdir).filter(f => f.endsWith('.png')).map(f => join(gdir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (pics.length) { copyFileSync(pics[0], join(job, 'painted.png')); console.error(`${body}/${outfit}: took the picture from Codex's own folder`); return true; }
  }
  return false;
}
// --fal (O7, 2026-12-05: Codex hit its image usage limit until Dec 10): the same edit by a cheap fal.ai IMAGE model —
// FLUX Kontext (US$0.04 a picture; never Patina, never a fal 3D model). Same prompt minus the Codex save line, the result
// scaled to the sheet's 1536x1024, the same alignment gate. Every call is logged in avatar-3d/fal/data/spend.json (tag
// tabard-o7-paint) and refused past the round's cap (US$8). The key is read at run time, never printed.
// --fal=<model>: nano (default; Gemini image edit, keeps the sheet's layout), kontext (FLUX Kontext: re-laid the four views
// out as a 2 x 2 grid on the first try, 2026-12-05)
const FAL_ARG = process.argv.find(a => a.startsWith('--fal')), FAL = !!FAL_ARG, FAL_TAG = process.env.FAL_TAG || 'tabard-o7-paint', FAL_CAP = Number(process.env.FAL_CAP || 8);
const FAL_MODELS = {
  nano: { ep: 'fal-ai/nano-banana/edit', price: 0.039, body: (url, text, attempt) => ({ image_urls: [url], prompt: text, output_format: 'png', aspect_ratio: '3:2', num_images: 1 }) },
  // img2img: denoises FROM the clay sheet, so the four views cannot move (strength = how far it may repaint)
  i2i: { ep: 'fal-ai/flux/dev/image-to-image', price: 0.04, flux: true, body: (url, text, attempt) => ({ image_url: url, prompt: text, strength: Number(process.env.FAL_STRENGTH || 0.82), num_inference_steps: 40, guidance_scale: 3.5, seed: 11 + attempt, output_format: 'png', enable_safety_checker: true }) },
  // Qwen image edit: an instruction edit that keeps the picture's own size and layout (US$0.03 a megapixel)
  qwen: { ep: 'fal-ai/qwen-image-edit', price: 0.05, body: (url, text, attempt) => ({ image_url: url, prompt: text, output_format: 'png', num_inference_steps: 30, guidance_scale: 4, seed: 5 + attempt, enable_safety_checker: true }) },
  kontext: { ep: 'fal-ai/flux-pro/kontext', price: 0.04, body: (url, text, attempt) => ({ image_url: url, prompt: text, output_format: 'png', guidance_scale: 3.5, aspect_ratio: '3:2', seed: 7 + attempt }) }
};
const FM = FAL_MODELS[(FAL_ARG || '').split('=')[1] || 'nano'], FAL_PRICE = FM?.price, FAL_EP = FM?.ep;
const FAL_DIR = join(ROOT, '..', 'fal', 'data');
function falKey() {
  if (process.env.FALAI_API_KEY) return process.env.FALAI_API_KEY;
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  const m = readFileSync('D:/playground/secrets/.env', 'utf8').match(/^\s*(?:export\s+)?FALAI_API_KEY\s*=\s*['"]?([^'"\s]+)/m);
  if (!m) throw new Error('no fal key'); return m[1];
}
const falSpent = () => JSON.parse(readFileSync(join(FAL_DIR, 'spend.json'), 'utf8')).jobs.filter(j => j.tag === FAL_TAG).reduce((a, j) => a + j.price, 0);
async function falLog(row) {
  const lock = join(FAL_DIR, '.spend.lock');
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 400) throw new Error('spend.json is locked'); await new Promise(r => setTimeout(r, 50)); } }
  try {
    const f = join(FAL_DIR, 'spend.json'), s = JSON.parse(readFileSync(f, 'utf8'));
    if (!s.rounds.some(r => r.tag === FAL_TAG)) s.rounds.push({ tag: FAL_TAG, name: process.env.FAL_ROUND_NAME || 'Tabard O7: endgame armour set paintings (2026-12-05)', added: 0, cap: FAL_CAP, before: s.total, rule: process.env.FAL_ROUND_RULE || 'O7: paintings by Codex, or a cheap fal.ai IMAGE model when Codex is out (it hit its usage limit until Dec 10); never Patina, never fal 3D; under about US$8.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === FAL_TAG); r.added = Math.round(s.jobs.filter(j => j.tag === FAL_TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(f, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}
async function runFal(attempt) {
  rmSync(join(job, 'painted.png'), { force: true });
  if (falSpent() + FAL_PRICE > FAL_CAP + 1e-9) { console.error(`BUDGET: ${FAL_TAG} would pass US$${FAL_CAP}`); process.exit(3); }
  const key = falKey(), auth = { Authorization: 'Key ' + key };
  const text = FM.flux ? `A model sheet of one game prop shown four times in a row on a flat light-grey background (front, left side, back, right side views, same size and position as the grey clay model): ${subject}. ${O.style}. Painted texture on the exact clay shapes, nothing outside them, no text.`
    : prompt.replace(/^Use your image generation tool[^\n]*\n/, '').replace(/base\.png/g, 'this picture')
      // O20: the cheap model often handed the SECOND figure (the left-side profile) back untouched
      + (isProp || outfit === 'skin' || outfit === 'head' ? '' : '- Repaint ALL FOUR figures, including the second one (the LEFT SIDE profile) and the fourth (the RIGHT SIDE profile): every figure wears the same complete outfit from the neck to the feet; no figure keeps its bare skin or the plain base shorts.\n');
  const url = 'data:image/png;base64,' + readFileSync(join(job, 'base.png')).toString('base64');
  const t0 = Date.now();
  const r = await fetch('https://queue.fal.run/' + FAL_EP, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(FM.body(url, text, attempt)) });
  if (!r.ok) { console.error('fal submit ' + r.status + ' ' + (await r.text()).slice(0, 200)); return false; }
  const q = await r.json();
  for (;;) {
    const st = await (await fetch(q.status_url, { headers: auth })).json();
    if (st.status === 'COMPLETED') break;
    if (st.status !== 'IN_QUEUE' && st.status !== 'IN_PROGRESS') { console.error('fal status ' + JSON.stringify(st).slice(0, 200)); return false; }
    await new Promise(res => setTimeout(res, 3000));
  }
  const res = await (await fetch(q.response_url, { headers: auth })).json();
  const img = res.images?.[0]?.url;
  if (!img || !/^https:\/\/[a-z0-9.-]*fal\.(media|ai|run)\//.test(img)) { console.error('fal: no image'); return false; }
  const buf = Buffer.from(await (await fetch(img)).arrayBuffer());
  const raw = join(job, `fal-${attempt}.png`); writeFileSync(raw, buf);
  await falLog({ id: `tabard-${body}-${outfit}-${attempt}`, endpoint: FAL_EP, request_id: q.request_id || null, price: FAL_PRICE, tag: FAL_TAG, input: { image_url: `avatar-3d/tabard/ref/${body}/job-${outfit}/base.png`, prompt: `avatar-3d/tabard/ref/${body}/${outfit}.prompt.txt` }, note: `Tabard ${process.env.FAL_ROUND_LABEL || 'O7'} painting ${body}/${outfit} (try ${attempt})`, files: [{ file: `avatar-3d/tabard/ref/${body}/job-${outfit}/fal-${attempt}.png`, bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) });
  // the sheet is 1536x1024; Kontext answers at its own 3:2 size
  const z = spawnSync(PY, ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").resize((1536,1024),Image.LANCZOS).save(sys.argv[2])', raw, join(job, 'painted.png')], { encoding: 'utf8' });
  if (z.status) { console.error('resize failed ' + z.stderr); return false; }
  return true;
}
// Python for align.py: $PYTHON, else python3 (Linux VM), else Blender's own Python on the Windows PC (tools/env.sh's rule;
// the PC has no other Python — 2026-12-02, the first paintings made on Windows)
const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python')
  : 'python3');
process.env.PYTHONUTF8 = '1';
// alignment gate: the painted figures must be within 3% of the clay size, else try again (twice at most)
for (let attempt = 1; attempt <= Number(process.env.PAINT_TRIES || 3); attempt++) {
  if (!(FAL ? await runFal(attempt) : runCodex())) { console.error(`${body}/${outfit}: ${FAL ? 'fal' : 'Codex'} made no picture (try ${attempt}, see ${job}/codex.log)`); continue; }
  copyFileSync(join(job, 'painted.png'), out);
  const a = spawnSync(PY, [join(ROOT, 'tools', 'align.py'), body, outfit, ...(o.prop?.seeThrough ? ['--see-through'] : []), ...(o.prop?.fitWidth && !FAL ? ['--fit-width'] : []), ...(FAL ? ['--fit-box'] : [])], { encoding: 'utf8' });
  const rep = JSON.parse(readFileSync(join(ROOT, 'build', `${body}_${outfit}_align.json`), 'utf8'));
  // fal paintings are fitted box to box (--fit-box): the gate is the share of the clay outline left unpainted (<= 8 % a view; the bake fills those pixels from the other views)
  // O20: and every view really repainted (the cheap model sometimes hands one figure back as bare skin): tools/fal_views.py
  const fv = FAL && !isProp && outfit !== 'skin' ? spawnSync(PY, [join(ROOT, 'tools', 'fal_views.py'), body, outfit], { encoding: 'utf8' }) : null;
  if (fv && fv.status) { console.error(`${body}/${outfit}: a view was not repainted ${(fv.stdout || '').trim()} (try ${attempt})`); copyFileSync(out, join(dir, `${outfit}.rejected-${attempt}.png`)); continue; }
  const worst = FAL ? Math.max(...Object.values(rep).map(v => v.bgkey_pct / 100)) * 3 / 8 : Math.max(...Object.values(rep).map(v => Math.abs(v.scale - 1)));
  if (worst <= 0.03 && !isProp) { const fb = join(dir, outfit + '.fitbox'); if (FAL) writeFileSync(fb, 'painted by ' + FAL_EP + ': align.py fits it box to box (O20)\n'); else rmSync(fb, { force: true }); }
  if (worst <= 0.03) { console.log(`${body}/${outfit}: ref/${body}/${outfit}.png (try ${attempt}, worst scale off ${(worst * 100).toFixed(1)}%)`); process.exit(0); }
  console.error(`${body}/${outfit}: figures ${(worst * 100).toFixed(1)}% off the clay size on try ${attempt} — painting again`);
  copyFileSync(out, join(dir, `${outfit}.rejected-${attempt}.png`));
}
if (FAL) rmSync(out, { force: true });   // O20: a failed cheap-model try never stays where a bake would take it (its copies are the .rejected-N files)
console.error(`${body}/${outfit}: no aligned painting after ${process.env.PAINT_TRIES || 3} tries`); process.exit(1);
