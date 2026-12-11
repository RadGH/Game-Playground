// Owner report #301 (2026-12-10): "All the NPCs have white hair. I don't want any NPCs except maybe specifically
// 'elders' having white hair." js/game/npc-dress.js npcHair: a natural spread for everyone, grey / white only for an
// elder; the same person always the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { npcHair, isElder, NPC_HAIR, ELDER_HAIR } from '../../js/game/npc-dress.js';
import { hashStr } from '../../js/rules/farhold.js';

const NPCS = JSON.parse(readFileSync(new URL('../../data/npcs.json', import.meta.url), 'utf8')).npcs;
const light = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return { l: (Math.max(r, g, b) + Math.min(r, g, b)) / 510, s: Math.max(r, g, b) - Math.min(r, g, b) }; };
const whiteish = hex => { const { l, s } = light(hex); return l > 0.62 || (l > 0.4 && s < 24); };   // pale or grey

test('#301: nobody but an elder has grey or white hair; townsfolk get a natural spread', () => {
  for (const [c] of NPC_HAIR) assert.ok(!whiteish(c), `${c} reads grey or white`);
  for (const c of ELDER_HAIR) assert.ok(whiteish(c), `${c} is an elder's grey / white`);
  // the named people: only the Elder is grey
  const grey = Object.entries(NPCS).filter(([id, n]) => whiteish(npcHair({ id, ...n }, hashStr(id)))).map(([id]) => id);
  assert.deepEqual(grey, ['elder_maren']);
  assert.ok(isElder({ ...NPCS.elder_maren }) && !isElder({ ...NPCS.widow_perrin }), 'the Elder is an elder; the old Weaver is not');
  // 400 townsfolk (the ids the villagers use): a spread of colours, none grey unless their role is elder
  const seen = new Map();
  for (let i = 0; i < 400; i++) { const c = npcHair({ id: `larkford:r${i}`, body: {} }, hashStr(`larkford:r${i}`)); seen.set(c, (seen.get(c) || 0) + 1); assert.ok(!whiteish(c)); }
  assert.ok(seen.size >= 10, `${seen.size} colours among 400 townsfolk`);
  assert.ok(Math.max(...seen.values()) < 400 * 0.2, 'no colour is a fifth of the town');
  assert.ok(whiteish(npcHair({ id: 'x', body: { role: 'elder' } }, hashStr('x'))), 'a townsperson whose role is elder is grey');
  assert.equal(npcHair({ id: 'a' }, hashStr('a')), npcHair({ id: 'a' }, hashStr('a')), 'the same person, the same hair');
});
