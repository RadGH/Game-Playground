// Every level, trial, spell and tool has its pixel-art icon, and no player-facing text uses emoji
// (emoji are allowed only on the title menu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData, read } from './load.mjs';
import { makeTrial } from '../js/game/trials.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const has = (id) => fs.existsSync(path.join(root, 'assets', 'icons', id + '.webp'));
const EMOJI = /\p{Extended_Pictographic}/u;   // pictures; plain symbols like ✦ ★ ➤ are fine

test('every level and every trial kind has an icon file', () => {
  const d = loadData();
  for (const a of d.levels.acts) for (const l of a.levels) assert.ok(has(l.icon), `${l.id}: ${l.icon}`);
  for (let k = 0; k < 40; k++) { const day = new Date(Date.UTC(2026, 9, 1 + k, 12)).toISOString().slice(0, 10); const T = makeTrial(day, []); assert.ok(has(T.icon), T.icon); }
});

test('every spell and tool has an icon file, and icons.json lists them', () => {
  const d = loadData();
  const listed = new Set(read('icons').icons);
  for (const id of Object.keys(d.spells.spells)) { assert.ok(has('spell-' + id), id); assert.ok(listed.has('spell-' + id), id); }
  for (const id of ['erase', 'torch', 'grab', 'inspect']) assert.ok(has('tool-' + id), id);
});

test('no emoji in level text or game data', () => {
  const d = loadData();
  for (const a of d.levels.acts) assert.ok(!EMOJI.test(JSON.stringify(a)), a.id);
  assert.ok(!EMOJI.test(JSON.stringify(d.spells)));
  for (const f of ['js/ui/play.js', 'js/ui/icons.js', 'js/game/trials.js']) assert.ok(!EMOJI.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
