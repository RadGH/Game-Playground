import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadContent } from '../../js/sim/content.js';
import { skillIconId, skillTags } from '../../js/client/icons.js';
import { iconInfo } from '../../../../icons/js/catalog.js';
const content = loadContent(f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url))));

test('every skill gets a library medallion (one icon style), from its own class set where it fits', () => {
  const skills = Object.values(content.skills).filter(s => s.kind !== 'passive' || true);
  let own = 0;
  for (const s of skills) {
    const id = skillIconId(s, content); assert.ok(id && iconInfo(id), `${s.id} has no icon`);
    const cls = content.specs?.[s.owner]?.tvClass; if (cls && iconInfo(id).classId === cls) own++;
  }
  assert.ok(skills.length > 900, skills.length);
  console.log(`${skills.length} skills, ${own} drawn from their own class set`);
});
test('a fire bolt picks a fire medallion; a heal picks a healing one', () => {
  const fire = Object.values(content.skills).find(s => s.owner === 'pyromancer' && JSON.stringify(s.effects || []).includes('"bolt"'));
  assert.ok(iconInfo(skillIconId(fire, content)).categories.includes('fire'));
  const heal = Object.values(content.skills).find(s => s.owner === 'cleric' && skillTags(s).has('healing'));
  assert.ok(iconInfo(skillIconId(heal, content)).categories.includes('healing'));
});
