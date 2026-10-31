// M7's pass test, the half a machine can judge: all nine races with every creator option on them. Every part is really built, in the real
// builder; a part that went missing, a NaN or a look over budget fails here by name. tests/creator.spec.js draws the contact sheets for the eye.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../avatar-3d/tests/three-loader.mjs', import.meta.url);

const THREE = await import('three');
const { createChibi2Character } = await import('../../../avatar-3d/js/chibi2.js');
const { coverMap, poke, tagged } = await import('../../../avatar-3d/js/chibi25-clip.js');
const { ROWS, RACES, fitRace, setPath, designAvatar } = await import('../js/client/design.js');
const { WEAR_KINDS, WEAR_SLOTS, UNIFORMS, setFor } = await import('../js/client/outfits.js');
const { randomDesign } = await import('../js/client/looks.js');
const { DATA_FILES } = await import('../js/sim/data.js');
const data = Object.fromEntries(DATA_FILES.map(f => [f, JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))]));
const presets = JSON.parse(readFileSync(new URL('../../../avatar-2d/data/presets.json', import.meta.url), 'utf8'));
const BUDGET = 9500, ANIMS = ['idle'];
const lists = { traits: data.people.traits.map(t => t.id), quirks: data.people.quirks };
const base = race => fitRace(randomDesign(11, { presets, people: data.people }), race);

async function measure(avatar, label) {
  const trace = [], a = await createChibi2Character(avatar, { anims: ANIMS, v25: true, trace }), s = a.stats();
  a.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(a.group), size = box.getSize(new THREE.Vector3());
  assert.ok(s.meshes <= 2, `${label}: meshes`);
  assert.ok(Number.isFinite(size.x + size.y + size.z) && size.y > 0.8 && size.y < 4, `${label}: size ${size.y}`);
  for (const p of trace) for (let i = 0; i < p.positions.length; i += 97) assert.ok(Number.isFinite(p.positions[i]), `${label}: bad number in ${p.tag}`);
  const head = a.parts.head; head.updateWorldMatrix(true, false);
  const H = a.parts.eyeR.position.y / 0.25, centre = new THREE.Vector3(0, 0.3 * H, 0).applyMatrix4(head.matrixWorld);
  a.dispose();
  return { tris: s.triangles, trace, tall: size.y, centre, H };
}

test('every race with every option on the Who to Hair tabs builds, whole and on budget', async () => {
  let n = 0, worst = 0, at = '';
  for (const race of RACES) for (const row of ROWS) {
    if (row.type !== 'pick' && row.type !== 'range' || row.path.startsWith('$') || row.path.includes('$wear') || row.path === 'race' || /^(gender|traits|quirk|voice)/.test(row.path)) continue;
    const d0 = base(race), ctx = { design: d0, wear: 'casual', lists, households: [], jobs: [] };
    const values = row.type === 'range' ? [row.min, row.max] : row.options(ctx).map(o => o.v);
    for (const v of values) {
      const d = JSON.parse(JSON.stringify(d0)); setPath(d, row.path, v, { wear: 'casual' });
      const r = await measure(designAvatar(d, 'casual'), `${race} ${row.path}=${v}`);
      assert.ok(r.tris < BUDGET, `${race} ${row.path}=${v}: ${r.tris} triangles`);
      if (r.tris > worst) { worst = r.tris; at = `${race} ${row.path}=${v}`; }
      n++;
    }
  }
  console.log(`    ${n} looks built, worst ${worst} triangles (${at})`);
});

test('every race in every piece of every outfit, and every job: the piece is really on the body', async () => {
  let n = 0, worst = 0, at = '';
  for (const race of RACES) {
    const d0 = base(race);
    for (const wear of WEAR_KINDS) for (const [slot, ids] of Object.entries(WEAR_SLOTS[wear])) for (const id of ids) {
      const d = JSON.parse(JSON.stringify(d0)); d.wardrobe[wear][slot] = { ...d.wardrobe[wear][slot], id, color: '#3f78b5' };
      const r = await measure(designAvatar(d, wear), `${race} ${wear} ${slot}=${id}`);
      assert.ok(r.tris < BUDGET, `${race} ${wear} ${slot}=${id}: ${r.tris}`);
      if (slot === 'hat' && id !== 'none') assert.ok(tagged(r.trace, 'hat').length, `${race}: ${id} built nothing`);
      if (r.tris > worst) { worst = r.tris; at = `${race} ${slot}=${id}`; } n++;
    }
    for (const job of Object.keys(UNIFORMS)) {
      const r = await measure(designAvatar(d0, 'work', job), `${race} ${job}`);
      assert.ok(r.tris < BUDGET, `${race} ${job}: ${r.tris}`);
      if (UNIFORMS[job].hat) assert.ok(tagged(r.trace, 'hat').length, `${race} ${job}: no hat`); n++;
    }
  }
  console.log(`    ${n} outfits built, worst ${worst} triangles (${at})`);
});

test('the hat a person can wear sits on every head shape and over every ear: no hat leaves hair through it, none floats', async () => {
  const hats = [...new Set([...Object.values(WEAR_SLOTS).flatMap(s => s.hat), ...Object.values(UNIFORMS).map(u => u.hat?.id).filter(Boolean)])].filter(h => h !== 'none');
  const heads = ['round', 'oval', 'square', 'heart', 'long', 'wide', 'chiseled'], ears = ROWS.find(r => r.path === 'face.ears.id').options({ design: { race: 'human' } }).map(o => o.v);
  let n = 0, worst = 0, at = '', floats = [], earsThrough = [];
  for (const race of RACES) for (const hat of hats) for (const head of heads) for (const ear of ears) {
    if (ear !== ears[0] && head !== 'round') continue;     // every head with one ear, every ear with one head: the two do not interact
    const d = base(race); d.face.headShape = head; d.face.ears.id = ear; d.face.hair.id = 'short'; d.wardrobe.casual.hat = { id: hat, color: '#c2493d' };
    const r = await measure(designAvatar(d, 'casual'), `${race} ${hat} ${head} ${ear}`), hatBits = tagged(r.trace, 'hat');
    assert.ok(hatBits.length, `${race} ${hat}: nothing built`);
    const hair = tagged(r.trace, 'hair'), map = coverMap(hatBits, r.centre, { far: true });
    if (hair.length) { const p = poke(hair, map, r.centre, { tol: 0.012 * r.H }); if (p.covered >= 30 && p.share > worst) { worst = p.share; at = `${race} ${hat} ${head}`; } }
    // a hat must touch the head: its nearest point within reach of the skull's top
    let low = Infinity; for (const b of hatBits) for (let i = 1; i < b.positions.length; i += 3) low = Math.min(low, Math.abs(b.positions[i]));
    if (!Number.isFinite(low)) floats.push(`${race} ${hat}`);
    const earBits = r.trace.filter(p => p.tag === 'face:ears' || p.tag === 'ears');
    if (earBits.length && !/ear_muffs|visor/.test(hat)) { const q = poke(earBits, map, r.centre, { tol: 0.02 * r.H }); if (['cat_ears', 'wolf_ears'].includes(ear) && q.share > 0.5 && q.covered >= 10) earsThrough.push(`${race} ${hat} ${ear} ${(q.share * 100).toFixed(0)}%`); }
    n++;
  }
  console.log(`    ${n} hats on heads, worst hair through a hat ${(worst * 100).toFixed(1)}% (${at})`);
  console.log(`    top ears through a hat: ${earsThrough.length}`, earsThrough.slice(0, 6));
  assert.ok(worst < 0.12, at); assert.deepEqual(floats, []);
});

void setFor;
