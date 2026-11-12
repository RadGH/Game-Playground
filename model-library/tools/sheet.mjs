#!/usr/bin/env node
// Codex reference sheet for one Model Library creature (the Kestrel workflow: avatar-3d/kestrel/ref/README.md).
//   node model-library/tools/sheet.mjs <id>          → model-library/ref/<id>/turnaround.png (+ prompt.txt)
// One Codex job per folder (two jobs in one folder swap each other's pictures). The style picture is Kestrel's male
// turnaround, attached for rendering style and sheet layout only.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cat = JSON.parse(readFileSync(join(ROOT, 'data', 'models.json'), 'utf8'));
const id = process.argv[2];
const m = cat.models.find(x => x.id === id);
if (!m) { console.error('unknown id ' + id); process.exit(2); }
const dir = join(ROOT, 'ref', id), job = join(dir, 'job');
mkdirSync(job, { recursive: true });
copyFileSync(join(ROOT, '..', 'avatar-3d', 'kestrel', 'ref', 'male-turnaround.png'), join(job, 'style.png'));
const prompt = `Use your image generation tool to create ONE image, landscape 1536x1024 PNG, and save it in the current working directory as turnaround.png. Do nothing else (do not write code, do not edit other files).
The attached style.png shows ONLY the rendering style, lighting and sheet layout to match. Do NOT copy the person in it.
Layout: a model turnaround reference sheet for a 3D modeller with FOUR full-body views of the SAME character side by side in one row, left to right: FRONT, LEFT SIDE (true profile, character facing left), BACK, RIGHT SIDE (true profile, character facing right). Identical scale in all four, tops of heads and soles of feet aligned on the same lines, clear empty space between the figures. Keep face, body, clothing and colours exactly consistent between views.
Subject: ${m.look}.
Style: ${cat.style}.
Pose: neutral A-pose — standing straight, feet planted about shoulder width apart, arms straight and angled about 45 degrees down from horizontal, away from the body so there is clear empty space between arms and torso and between the legs, hands open and EMPTY (no weapon, no staff, no shield, nothing held), fingers relaxed together. Level shoulders, neutral face, looking straight ahead.${m.look.includes('tail') ? ' The tail hangs down behind, clear of the legs.' : ''}
Lighting/background: even flat studio lighting, soft shading that clearly describes the forms, no harsh shadows, plain flat light-grey background, no floor shadow, no scenery.
Projection: orthographic, no perspective distortion. Show the whole body from the top of the head to the soles of the feet; do not crop hands, feet, ears or tail. Leave a margin around each figure.
Constraints: no text, no labels, no lettering, no watermark, no props, no weapons, no extra characters.
`;
writeFileSync(join(dir, 'prompt.txt'), prompt);
if (existsSync(join(dir, 'turnaround.png')) && !process.argv.includes('--again')) { console.log(id + ': already drawn (use --again)'); process.exit(0); }
const r = spawnSync('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-i', 'style.png', '-'], { cwd: job, input: prompt, encoding: 'utf8', timeout: 15 * 60e3 });
writeFileSync(join(job, 'codex.log'), (r.stdout || '') + '\n--- stderr ---\n' + (r.stderr || ''));
if (!existsSync(join(job, 'turnaround.png'))) { console.error(id + ': Codex made no picture (see ref/' + id + '/job/codex.log)'); process.exit(1); }
copyFileSync(join(job, 'turnaround.png'), join(dir, 'turnaround.png'));
console.log(id + ': ref/' + id + '/turnaround.png');
