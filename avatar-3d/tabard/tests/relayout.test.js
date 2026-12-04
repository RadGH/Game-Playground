// G21 (owner 2026-12-04): the mesh + UV cleanup is part of every prop's build. Every prop in data/props.json is either
//   - cleaned: its models/props/<id>.glb carries asset.extras.tabardRelayout (written by tools/blender/tb_relayout.py;
//     recoloured copies keep it — tools/faction_tint.py copies the cleaned file; trimmed copies get it from tb_trim.py), or
//   - opted out in data/relayout.json optOut with a written reason (it, or the prop it was copied from).
// A new prop that skipped the relayout fails here. Fix: tools/bake-props.sh <id> (it runs tb_relayout.py), or for a
// copy re-run its generator from the cleaned source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const T = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = JSON.parse(fs.readFileSync(path.join(T, 'data/props.json'), 'utf8')).props;
const RL = JSON.parse(fs.readFileSync(path.join(T, 'data/relayout.json'), 'utf8'));

function glbExtras(file) {
  const b = fs.readFileSync(file); const jl = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + jl).toString('utf8')).asset?.extras || {};
}
const source = id => P[id]?.reskinOf || P[id]?.trimOf?.from || null;
function optOutReason(id) {
  for (let k = id, n = 0; k && n < 4; k = source(k), n++) if (RL.optOut?.[k]) return RL.optOut[k];
  return null;
}

test('every opt-out names a real prop and gives a reason', () => {
  for (const [id, why] of Object.entries(RL.optOut || {})) {
    assert.ok(P[id], `optOut ${id}: no such prop`);
    assert.ok(typeof why === 'string' && why.trim().length >= 20, `optOut ${id}: give a real reason`);
  }
  for (const id of Object.keys(RL.props || {})) assert.ok(P[id], `relayout.json props.${id}: no such prop`);
});

test('every prop is cleaned (tb_relayout.py stamp in its .glb) or opted out with a reason', () => {
  const bad = [];
  const root = id => { let k = id; for (let n = 0; n < 4 && source(k); n++) k = source(k); return k; };
  const pending = new Set(RL.pending?.shapes || []);           // rollout only (2026-12-04); gone once it is done
  for (const id of Object.keys(P)) {
    if (optOutReason(id)) continue;
    if (pending.has(P[root(id)]?.build?.shape || root(id))) continue;
    const f = path.join(T, 'models/props', id + '.glb');
    if (!fs.existsSync(f)) continue;             // unfinished (wip) pieces have no model yet: data.test.js covers those
    if (!glbExtras(f).tabardRelayout) bad.push(id);
  }
  assert.deepEqual(bad, [], `props without the G21 cleanup (run tools/bake-props.sh <id>, or re-run the copy's generator): ${bad.join(', ')}`);
});
