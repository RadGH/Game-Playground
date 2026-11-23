#!/usr/bin/env node
// Redraw a reference picture with Codex (free on the owner's plan) so image-to-3D gets one clean subject.
//   node avatar-3d/fal/tools/refdraw.mjs <id>            → avatar-3d/fal/ref/<id>.png  (+ ref/<id>.prompt.txt)
//   node avatar-3d/fal/tools/refdraw.mjs <id> --again    → draw again over the old one
// Subjects live in data/refs.json: { style, items: [{ id, kind: 'body'|'item', from?, look }] }.
// `from` is the owner's original picture (ref/*-original.jpg), attached as the style + likeness source; `fromNote`
// replaces the default "keep its likeness" line (complete goblin enemies keep the species, not the friendly face).
// One Codex job per folder (two jobs in one folder swap each other's pictures) — pattern from model-library/tools/sheet.mjs.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cat = JSON.parse(readFileSync(join(ROOT, 'data', 'refs.json'), 'utf8'));
const id = process.argv[2];
const m = cat.items.find(x => x.id === id);
if (!m) { console.error('unknown id ' + id); process.exit(2); }
const out = join(ROOT, 'ref', id + '.png');
if (existsSync(out) && !process.argv.includes('--again')) { console.log(id + ': already drawn (use --again)'); process.exit(0); }
const job = join(ROOT, 'ref', 'jobs', id);
mkdirSync(job, { recursive: true });
const args = ['exec', '-s', 'danger-full-access', '--skip-git-repo-check'];
if (m.from) { copyFileSync(join(ROOT, 'ref', m.from), join(job, 'source.jpg')); args.push('-i', 'source.jpg'); }
args.push('-');

const body = `Layout: a model turnaround reference sheet for a 3D modeller: THREE full-body views of the SAME character side by side in one row, left to right: FRONT, LEFT SIDE (true profile, facing left), BACK. Identical scale, tops of heads and soles of feet on the same lines, wide empty space between the figures. Face, body and colours identical between views.
Pose: neutral A-pose — standing straight, feet about shoulder width apart, arms straight and angled about 45 degrees down, away from the body with clear empty space between arms and torso and between the legs, hands OPEN and EMPTY with fingers together (no fists), level shoulders, neutral face looking straight ahead.
Projection: orthographic, no perspective. Whole body from the top of the hair to the soles of the feet; nothing cropped. Margin around each figure.`;
const item = `Layout: ONE object, centred, shown whole, large in the frame with a margin all round, as a 3D modeller's reference. ${m.view || 'Front view, straight on, orthographic, no perspective.'} Nothing else in the picture: no person, no mannequin, no stand, no hands.`;
const prompt = `Use your image generation tool to create ONE image, ${m.kind === 'body' ? 'landscape 1536x1024' : 'square 1024x1024'} PNG, and save it in the current working directory as out.png. Do nothing else (do not write code, do not edit other files).
${m.from ? (m.fromNote || 'The attached source.jpg is the owner\'s concept sheet: keep the character\'s likeness, hair, skin tone and proportions from it, but IGNORE its layout, text, close-ups and fists.') + '\n' : ''}${m.kind === 'body' ? body : item}
Subject: ${m.look}.
Style: ${cat.style}
Lighting/background: even flat lighting, soft shading that describes the forms, no harsh shadows, plain flat light-grey background (#c8c8c8), no floor shadow, no scenery.
Constraints: no text, no labels, no lettering, no watermark, no extra characters or objects.
`;
writeFileSync(join(ROOT, 'ref', id + '.prompt.txt'), prompt);
const r = spawnSync('codex', args, { cwd: job, input: prompt, encoding: 'utf8', timeout: 15 * 60e3 });
writeFileSync(join(job, 'codex.log'), (r.stdout || '') + '\n--- stderr ---\n' + (r.stderr || ''));
if (!existsSync(join(job, 'out.png'))) { console.error(id + ': Codex made no picture (see ref/jobs/' + id + '/codex.log)'); process.exit(1); }
copyFileSync(join(job, 'out.png'), out);
console.log(id + ': ref/' + id + '.png');
