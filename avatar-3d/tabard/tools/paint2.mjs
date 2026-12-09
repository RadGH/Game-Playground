// Tabard paint-sheet v2 (O8, 2026-12-05): paint a body outfit or a prop from SEPARATED-PART sheets with a design guide.
//   node avatar-3d/tabard/tools/paint2.mjs <male|female> <outfit> [options]
//   node avatar-3d/tabard/tools/paint2.mjs prop <id> [options]
// Options: --codex (Codex instead of fal.ai; Codex is out of image credits until Dec 10), --stage=front,back,… (default:
//          every sheet in order), --tries=N (more tries a sheet, default 3; a re-run adds tries), --again (try again even if
//          every view passed), --fresh (forget a sheet's earlier tries), --ref=sides,limbs (also attach the front there),
//          --no-ref (no reference at all), --resheet (redraw the clay sheets after a guide change)
// Before: blender tb_sheet2.py body <body> | prop <id> (views + data passes), data/guides/<outfit>.json | prop_<id>.json.
// Steps: 1. tools/paint2.py sheet — bodies: clay_front (trunk + both arms from the front), clay_back, clay_sides (both side
//           figures + the inner legs), clay_limbs (the lone arms from outside and inside); props: clay_front, clay_rest;
//           the design guide drawn on the clay;
//        2. the FRONT sheet first; 3. the BACK (props: the rest) with the finished front attached (item O8 d); then the rest;
//        4. per try paint2.py align (each view scored: unpainted share ≤ 8 %, painted at all, guide followed ≥ 45 %), then
//           paint2.py pick (best passing try per view) and at the end paint2.py check (view-consistency heat map).
// Out: ref/<key>/v2/<outfit>/painted_<sheet>_<try>.png (+ painted_<sheet>.png, the try that won most views) + prompt_*.txt;
//      build/v2/<key>/<outfit>_<view>.png, _align.json, _check.json + _check.png. Nothing is baked or published here:
//      tools/paint2.py adopt <key> <outfit> switches it to the v2 painting (ref/<key>/<outfit>.v2.json), then
//      rebuild-body.sh / bake-props.sh use it.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, rmdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const [who, name] = argv;
const opt = k => argv.find(a => a.startsWith('--' + k))?.split('=')[1];
const has = k => argv.includes('--' + k);
const O = JSON.parse(readFileSync(join(ROOT, 'data', 'outfits.json'), 'utf8'));
const PROPS = JSON.parse(readFileSync(join(ROOT, 'data', 'props.json'), 'utf8')).props;
const isProp = who === 'prop';
const key = isProp ? 'prop_' + name : who, outfit = isProp ? 'paint' : name;
if (!isProp && (!['male', 'female'].includes(who) || !O.outfits[name])) { console.error('usage: paint2.mjs <male|female> <outfit> | prop <id>'); process.exit(2); }
if (isProp && !PROPS[name]) { console.error('unknown prop ' + name); process.exit(2); }
const o = isProp ? PROPS[name] : O.outfits[name];
const subject = isProp ? o.look : (o[who] || o.all);
const guideFile = join(ROOT, 'data', 'guides', (isProp ? key : name) + '.json');
const G = existsSync(guideFile) ? JSON.parse(readFileSync(guideFile, 'utf8')) : null;
const dir = join(ROOT, 'ref', key, 'v2', outfit);
mkdirSync(dir, { recursive: true });

const PY = process.env.PYTHON || (process.platform === 'win32'
  ? (readdirSync('D:/blender', { withFileTypes: true }).filter(d => /^blender-5\./.test(d.name)).map(d => d.name).sort().reverse()
      .map(n => `D:/blender/${n}/${n.match(/blender-(5\.\d+)/)[1]}/python/bin/python.exe`).find(p => existsSync(p)) || 'python')
  : 'python3');
process.env.PYTHONUTF8 = '1';
const py = (...a) => { const r = spawnSync(PY, [join(ROOT, 'tools', 'paint2.py'), ...a], { encoding: 'utf8' }); process.stdout.write(r.stdout); if (r.status) { console.error(r.stderr); throw new Error('paint2.py ' + a[0] + ' failed'); } return r.stdout; };

// ---------------------------------------------------------------- prompts
const style = o.style === 'farm' ? O.styleFarm : o.style === 'town' ? O.styleTown : O.style;
const legend = G ? Object.entries(G.legend).map(([k, v]) => `  - ${k} zones (${G.colours[k]}): ${v}`).join('\n') : '';
const guideText = G ? `The flat colour zones painted on the clay are the DESIGN GUIDE. They say exactly where each material goes, and they are the same on every view, so the finished painting matches from every side. Paint the finished texture OVER them: keep every zone where it is, with the same shape and edges; give each zone its material with painted light, shade, wear and detail:
${legend}
Areas left as skin or bare clay stay as they are.` : '';
const bodyFront = `This picture is a model sheet for ONE game character, on a flat light-grey background. It shows the character's 3D body from the FRONT, taken apart so nothing hides anything else: in the middle the body (head, torso and legs) with BOTH ARMS REMOVED at the shoulders, and the two arms on their own beside it, hanging straight down (the character's right arm on the left of the picture, the left arm on the right). Paint it as if painting a statue whose arms were taken off for painting.`;
const bodyBack = `The FIRST picture is a model sheet for ONE game character, on a flat light-grey background. It shows the character's 3D body from the BACK, taken apart so nothing hides anything else: in the middle the body (head, torso and legs) seen from behind with BOTH ARMS REMOVED at the shoulders, and the two arms on their own beside it, hanging straight down, also seen from behind (the character's left arm on the left of the picture, the right arm on the right).
The SECOND picture is the finished FRONT painting of the same outfit on the same body. Paint the back so it matches that front exactly: the same materials, colours, trims, rivets, stitching and level of detail, each design continuing round to the back.`;
const bodySides = `The FIRST picture is a model sheet for ONE game character, on a flat light-grey background, everything seen from the SIDE (in profile). The two tall figures are the character's 3D body from its LEFT side and from its RIGHT side, with BOTH ARMS REMOVED at the shoulders (the round opening at each shoulder is where the arm was taken off; leave it as background). The two single legs are each leg taken off on its own, seen in profile from its INNER side (the side that faces the other leg), toes pointing left or right like the tall figures' feet.
The SECOND picture is the finished FRONT painting of the same outfit on the same body. Paint every piece in the first picture as a SIDE view that matches that front exactly: the same materials, colours, trims, rivets, stitching and level of detail, each design continuing round the sides to the back. Keep each piece in profile; do not turn any of them to face the viewer.`;
const bodyLimbs = `The FIRST picture is a model sheet for ONE game character, on a flat light-grey background. It shows the character's two ARMS taken off the 3D body, each hanging straight down, each seen from its OUTER side and from its INNER side (four arm pictures).
The SECOND picture is the finished FRONT painting of the same outfit on the same body, with the arms beside it. Paint every arm so it matches that front exactly: the same materials, colours, trims, rivets, stitching and level of detail, each design continuing round the arm.`;
const propFront = `This picture shows ONE game prop — ${o.kind} — as a plain clay 3D model seen from the FRONT, large, on a flat light-grey background.${o.viewNote ? '\n' + o.viewNote : ''}`;
const propRest = `The FIRST picture shows the SAME clay 3D model of ${o.kind} three times — from its LEFT side, its BACK and its RIGHT side — on a flat light-grey background.${o.viewNote ? '\n' + o.viewNote : ''}
The SECOND picture is the finished FRONT painting of this exact prop. Paint the three views so they match it exactly: the same materials, colours, trims, studs and detail, continuing the design round the sides and back.`;
function prompt(stage, withRef) {
  let intro = isProp ? (stage === 'front' ? propFront : propRest) : ({ front: bodyFront, back: bodyBack, sides: bodySides, limbs: bodyLimbs })[stage];
  if (!withRef && stage !== 'front') intro = intro.replace(/\nThe SECOND picture[\s\S]*$/, '').replace(/^The FIRST picture/, 'This picture');
  return `${intro}
Task: paint this exact model as a finished game texture reference, as if painting directly onto the clay. This is an in-place edit of the picture, not a new drawing.
${guideText}
Subject: ${subject}.
Style: ${style}.
Hard rules (the painting is projected back onto the 3D model, so alignment matters more than anything):
- Keep every piece EXACTLY where it is: same outline, same size, same position on the sheet. Do not move, resize, turn, join or redraw the pieces; paint on top of them.
- Paint only inside each piece's outline; nothing sticks out past it.${isProp ? '' : ' Do not paint arms or hands onto the body, and do not add any piece that is not there (no capes, hoods, helmets, shoulder pads, belts, weapons, shields: those are separate 3D pieces).'}
- Even, flat studio lighting; keep the plain flat light-grey background exactly as it is, including the gaps between the pieces; no floor shadow.
- No text, no labels, no watermark, no extra figures.`;
}

// ---------------------------------------------------------------- painters
const FAL_TAG = process.env.FAL_TAG || 'tabard-o8-paint', FAL_CAP = Number(process.env.FAL_CAP || 5), FAL_EP = 'fal-ai/nano-banana/edit', FAL_PRICE = 0.039;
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
    if (!s.rounds.some(r => r.tag === FAL_TAG)) s.rounds.push({ tag: FAL_TAG, name: process.env.FAL_ROUND_NAME || 'Tabard O8: paint-sheet v2 pilot (separated parts + design guide, 2026-12-05)', added: 0, cap: FAL_CAP, before: s.total, rule: process.env.FAL_ROUND_RULE || 'O8: a cheap fal.ai IMAGE model while Codex is out (until Dec 10); never Patina, never fal 3D; under about US$5.' });
    s.jobs.push(row);
    s.total = Math.round(s.jobs.reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    const r = s.rounds.find(x => x.tag === FAL_TAG); r.added = Math.round(s.jobs.filter(j => j.tag === FAL_TAG).reduce((a, j) => a + j.price, 0) * 1000) / 1000;
    writeFileSync(f, JSON.stringify(s, null, 1));
  } finally { rmdirSync(lock); }
}
async function paintFal(stage, inputs, text, attempt, out) {
  if (falSpent() + FAL_PRICE > FAL_CAP + 1e-9) { console.error(`BUDGET: ${FAL_TAG} would pass US$${FAL_CAP}`); process.exit(3); }
  const auth = { Authorization: 'Key ' + falKey() };
  const urls = inputs.map(f => 'data:image/png;base64,' + readFileSync(f).toString('base64'));
  const t0 = Date.now();
  const r = await fetch('https://queue.fal.run/' + FAL_EP, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_urls: urls, prompt: text, output_format: 'png', aspect_ratio: '3:2', num_images: 1 }) });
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
  const raw = join(dir, `fal_${stage}_${attempt}.png`); writeFileSync(raw, buf);
  const rel = p => p.replace(/\\/g, '/').replace(/^.*?avatar-3d\//, 'avatar-3d/');
  await falLog({ id: `tabard-v2-${key}-${outfit}-${stage}-${attempt}`, endpoint: FAL_EP, request_id: q.request_id || null, price: FAL_PRICE, tag: FAL_TAG,
    input: { image_urls: inputs.map(rel), prompt: rel(join(dir, `prompt_${stage}.txt`)) }, note: `Tabard ${process.env.FAL_ROUND_LABEL || 'O8 v2'} v2 painting ${key}/${outfit} ${stage} (try ${attempt})`,
    files: [{ file: rel(raw), bytes: buf.length }], submitted: new Date(t0).toISOString(), done: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) });
  const z = spawnSync(PY, ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").resize((1536,1024),Image.LANCZOS).save(sys.argv[2])', raw, out], { encoding: 'utf8' });
  return !z.status;
}
function paintCodex(stage, inputs, text, attempt, out) {
  const job = join(dir, 'job-' + stage); mkdirSync(job, { recursive: true });
  const names = inputs.map((f, i) => { const n = ['sheet.png', 'front.png', 'back.png'][i]; copyFileSync(f, join(job, n)); return n; });
  rmSync(join(job, 'painted.png'), { force: true });
  const p = `Use your image generation tool to EDIT the attached ${names[0]}${names[1] ? ` (the other attached pictures, ${names.slice(1).join(' and ')}, are the finished paintings to match: the second and third pictures named below)` : ''} and save the result in the current working directory as painted.png (1536x1024 PNG). Do nothing else (do not write code, do not edit other files).\n` + text;
  const args = ['exec', '-s', 'danger-full-access', '--skip-git-repo-check'];
  for (const n of names) args.push('-i', n);
  args.push('-');
  const r = spawnSync('codex', args, { cwd: job, input: p, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
  const strip = t => (t || '').replace(/[A-Za-z0-9+/=]{200,}/g, '<picture data>');
  writeFileSync(join(job, 'codex.log'), strip(r.stdout).slice(-20000) + '\n--- stderr ---\n' + strip(r.stderr).slice(-20000));
  let got = existsSync(join(job, 'painted.png'));
  if (!got) {
    const sid = ((r.stderr || '') + (r.stdout || '')).match(/session id: ([0-9a-f-]+)/)?.[1];
    const gdir = sid && join(homedir(), '.codex', 'generated_images', sid);
    if (gdir && existsSync(gdir)) {
      const pics = readdirSync(gdir).filter(f => f.endsWith('.png')).map(f => join(gdir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
      if (pics.length) { copyFileSync(pics[0], join(job, 'painted.png')); got = true; }
    }
  }
  if (!got) return false;
  const z = spawnSync(PY, ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").resize((1536,1024),Image.LANCZOS).save(sys.argv[2])', join(job, 'painted.png'), out], { encoding: 'utf8' });
  return !z.status;
}

// ---------------------------------------------------------------- run
// Each try of a sheet is cut into its views and every view is scored on its own (paint2.py align: painted at all, the
// guide followed, the outline covered); the best passing version of each view across tries is kept (paint2.py pick).
// Tries stop once every view of the sheet has passed, or after --tries. Re-running adds tries (--fresh starts over).
// Reference pictures (item O8 d): the back is painted with the finished front beside it. The sides and limbs are not by
// default: with the front attached, the cheap fal model copied the front figure onto those sheets (pilot 2026-12-05);
// --ref=sides,limbs turns it on for them (try it with Codex).
const tries = Number(opt('tries') || 3);
const META = JSON.parse(readFileSync(join(ROOT, 'build', 'v2', key, 'views.json'), 'utf8'));
const SHEETS = ['front', 'back', 'sides', 'limbs', 'rest'].filter(s => Object.values(META.views).some(v => v.sheet === s));
const stages = (opt('stage') || 'all') === 'all' ? SHEETS : opt('stage').split(',');
const REFD = new Set(['back', 'rest', ...((opt('ref') || '').split(',').filter(Boolean))]);
if (!existsSync(join(dir, 'clay_front.png')) || has('resheet')) py('sheet', key, outfit);
const tryDir = join(ROOT, 'build', 'v2', key, 'try', outfit); mkdirSync(tryDir, { recursive: true });
for (const stage of stages) {
  if (has('fresh')) for (const f of readdirSync(tryDir)) if (f.startsWith(stage + '-') || f.includes('.' + stage + '-')) rmSync(join(tryDir, f));
  const done = () => { const vs = Object.entries(META.views).filter(([, d]) => d.sheet === stage).map(([v]) => v);
    const ok = new Set(); for (const f of readdirSync(tryDir).filter(f => f.startsWith(stage + '-') && f.endsWith('.json'))) for (const [v, r] of Object.entries(JSON.parse(readFileSync(join(tryDir, f), 'utf8')))) if (r.ok) ok.add(v);
    return vs.filter(v => !ok.has(v)); };
  if (!done().length && !has('again')) { console.log(`${key}/${outfit} ${stage}: every view already has a passing try (use --again for more)`); continue; }
  const inputs = [join(dir, `clay_${stage}.png`)];
  const withRef = stage !== 'front' && REFD.has(stage) && !has('no-ref');
  if (withRef) {
    if (!existsSync(join(dir, 'painted_front.png'))) { console.error('paint the front sheet first'); process.exit(2); }
    inputs.push(join(dir, 'painted_front.png'));
  }
  const text = prompt(stage, withRef); writeFileSync(join(dir, `prompt_${stage}.txt`), text);
  let n0 = 0; for (const f of readdirSync(dir)) { const m = f.match(new RegExp(`^painted_${stage}_(\\d+)\\.png$`)); if (m) n0 = Math.max(n0, +m[1]); }
  for (let k = 1; k <= tries; k++) {
    const attempt = n0 + k, out = join(dir, `painted_${stage}_${attempt}.png`);
    const got = has('codex') ? paintCodex(stage, inputs, text, attempt, out) : await paintFal(stage, inputs, text, attempt, out);
    if (!got) { console.error(`${stage}: no picture (try ${attempt})`); continue; }
    py('align', key, outfit, stage, String(attempt));
    const left = done();
    if (!left.length) { console.log(`${key}/${outfit} ${stage}: every view passed (try ${attempt})`); break; }
    console.error(`${key}/${outfit} ${stage}: still without a passing try: ${left.join(', ')}`);
  }
  py('pick', key, outfit);
  if (stage === 'front' && !existsSync(join(ROOT, 'build', 'v2', key, `${outfit}_${isProp ? 'front' : 'trunk_front'}.png`))) { console.error('no usable front painting'); process.exit(1); }
}
if (SHEETS.every(s => existsSync(join(dir, `painted_${s}.png`)))) py('check', key, outfit);
console.log(`spent so far (${FAL_TAG}): US$${falSpent().toFixed(3)}`);
