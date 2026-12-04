// Tabard art review: helpers shared by tools/review-kit.mjs, tools/review-import.mjs and the review tests (Node).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readZip, stripRoot } from '../js/zip.js';

export const T = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // avatar-3d/tabard
export const REPO = path.resolve(T, '../..');                                          // the playground repo
export const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
export const rel = p => path.relative(T, p).split(path.sep).join('/');

let PY = null;
/** A Python with Pillow: $PYTHON, Blender's own on this PC, or python3 / python on PATH. */
export function python() {
  if (PY) return PY;
  PY = [process.env.PYTHON, 'D:/blender/blender-5.2.2-windows-x64/5.2/python/bin/python.exe', 'python3', 'python'].filter(Boolean)
    .find(c => { try { execFileSync(c, ['-c', 'import PIL, numpy'], { stdio: 'ignore' }); return true; } catch { return false; } });
  if (!PY) throw new Error('no Python with Pillow + numpy (set PYTHON=…)');
  return PY;
}
/** Run picture jobs through tools/review_img.py (see its header). Throws on the first failed job. */
export function pyImages(jobs) {
  const r = spawnSync(python(), ['-I', path.join(T, 'tools/review_img.py')], { input: JSON.stringify(jobs), encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, PYTHONUTF8: '1' } });
  if (r.status !== 0) throw new Error('review_img.py failed: ' + r.stderr);
  const out = JSON.parse(r.stdout);
  out.forEach((x, i) => { if (!x.ok) throw new Error(`picture job ${JSON.stringify(jobs[i])}: ${x.error}`); });
  return out;
}
/** A zip's files as a Map(kit path → Uint8Array), one wrapping folder removed (Node inflate). */
export async function zipFiles(bytes) {
  const entries = stripRoot(readZip(bytes, { inflate: u8 => zlib.inflateRawSync(u8) }));
  const out = new Map();
  for (const e of entries) out.set(e.path, await e.bytes());
  return out;
}
export const readJSON = p => JSON.parse(fs.readFileSync(p, 'utf8'));
