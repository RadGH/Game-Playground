// M7, the page's pure half: every creator option, the wardrobe, the gallery.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { TABS, ROWS, getPath, setPath, rowShown, designAvatar, designFromAvatar, fitRace, makerOf, RACES, faceKey } from '../js/client/design.js';
import { WEAR_KINDS, WEAR_SLOTS, UNIFORMS, setFor } from '../js/client/outfits.js';
import { buildAvatar, randomDesign, createLooks } from '../js/client/looks.js';
import { profileFor, delivery } from '../js/client/voice-api.js';
import { createSim } from '../js/sim/index.js';
import { loadData, town } from './sim/helpers.js';
import { partIds } from '../../../avatar-2d/js/parts/index.js';
import { randomChibi2 } from '../../../avatar-3d/js/chibi2-races.js';
import { randomAvatar, makeRng } from '../../../avatar-2d/js/random.js';
import { createHash } from 'node:crypto';

const data = loadData(), presets = JSON.parse(readFileSync(new URL('../../../avatar-2d/data/presets.json', import.meta.url), 'utf8'));
const lists = { traits: data.people.traits.map(t => t.id), quirks: data.people.quirks };
const fresh = (seed = 1) => randomDesign(seed, { presets, people: data.people });
const ctxOf = (design, wear = 'casual') => ({ design, wear, lists, households: [{ v: 'new', name: 'x' }, { v: 'kettles', name: 'y' }], jobs: [{ v: 'auto', name: 'x' }, { v: 'clerk', name: 'y' }], editing: null });
const optionsOf = (row, ctx) => (row.type === 'range' ? [row.min, (row.min + row.max) / 2, row.max].map(v => +v.toFixed(2)) : typeof row.options === 'function' ? row.options(ctx).map(o => o.v) : []);

test('every tab fits a phone: six rows at most, and there are no two tabs with one name', () => {
  for (const t of TABS) assert.ok(t.rows.length <= 6, t.id);
  assert.equal(new Set(TABS.map(t => t.id)).size, TABS.length);
});

test('every creator option survives the trip: creator -> sim -> save -> load -> the same design and the same avatar', () => {
  let count = 0;
  for (const wear of WEAR_KINDS) for (const row of ROWS) {
    if (row.type === 'name' || row.type === 'action' || row.path.startsWith('$')) continue;
    if (wear !== 'casual' && !row.path.includes('$wear')) continue;
    const base = fresh(7);
    for (const v of optionsOf(row, ctxOf(base, wear))) {
      const d = JSON.parse(JSON.stringify(base)), ctx = ctxOf(d, wear);
      if (row.path === 'race') fitRace(d, v); else setPath(d, row.path, v, ctx);
      assert.equal(getPath(d, row.path, ctx), v, row.path);
      const sim = createSim({ seed: 1, data, town });
      sim.tick([{ kind: 'addPerson', ...makerOf(d) }]);
      const again = createSim({ data, town, save: sim.save(1) }), p = again.state.people.at(-1);
      assert.deepEqual(p.design, JSON.parse(JSON.stringify(d)), `${row.path} = ${v}`);
      assert.deepEqual(designAvatar(p.design, wear), designAvatar(d, wear), `${row.path} = ${v}`);
      count++;
      if (count > 40) break;      // the sim once a row is enough: it stores the design whole. The rest go through JSON, which is what a save is
    }
    for (const v of optionsOf(row, ctxOf(base, wear))) {
      const d = JSON.parse(JSON.stringify(base)), ctx = ctxOf(d, wear); if (row.path === 'race') fitRace(d, v); else setPath(d, row.path, v, ctx);
      const back = JSON.parse(JSON.stringify(d)); assert.deepEqual(designAvatar(back, wear), designAvatar(d, wear)); assert.equal(getPath(back, row.path, ctxOf(back, wear)), v); count++;
    }
  }
  console.log(`    ${count} options through the trip`);
  assert.ok(count > 500);
});

test('every clothes id in the creator and every uniform is registered, or the shared normaliser would drop it', () => {
  for (const [wear, slots] of Object.entries(WEAR_SLOTS)) for (const [slot, ids] of Object.entries(slots)) for (const id of ids) if (id !== 'none' && id !== 'barefoot') assert.ok(partIds(slot).includes(id), `${wear} ${slot} ${id}`);
  for (const [job, u] of Object.entries(UNIFORMS)) for (const [slot, row] of Object.entries(u)) assert.ok(partIds(slot).includes(row.id), `${job} ${slot} ${row.id}`);
});

test('every job in the game has work clothes', () => {
  for (const j of data.jobs.jobs) assert.ok(UNIFORMS[j.id], j.id);
});

test('other games stay exactly as they were: 400 seeded looks per race hash the same as before the new clothes', () => {
  const was = JSON.parse(readFileSync(new URL('./fixtures/random-looks.json', import.meta.url), 'utf8')).races;
  for (const race of Object.keys(was)) {
    const h = createHash('sha1');
    for (let seed = 1; seed <= 400; seed++) { h.update(JSON.stringify(randomChibi2(randomAvatar, presets, { race, seed, makeRng, known: (s, i) => partIds(s).includes(i) }))); h.update(JSON.stringify(randomAvatar(presets, { seed }))); }
    assert.equal(h.digest('hex'), was[race], race);
  }
});

test('anyone can be dressed for anything, from the seed alone, the same every time', () => {
  for (const w of WEAR_KINDS) if (w !== 'casual') for (const g of ['f', 'm']) for (let s = 0; s < 40; s++) {
    const a = setFor(s * 37, g, w); assert.deepEqual(a, setFor(s * 37, g, w));
    for (const slot of ['top', 'bottom', 'shoes']) assert.ok(a[slot].id && a[slot].color, `${w} ${slot}`);
  }
  const looks = createLooks({ presets, premades: data.premades }), p = { race: 'elf', gender: 'f', look: 'elf-f-3', job: 'nurse' };
  assert.notEqual(looks.avatarFor(p, 'sleep').top.id, looks.avatarFor(p, 'casual').top.id);
  assert.equal(looks.avatarFor(p, 'work').top.id, 'scrubs');
  assert.equal(looks.avatarFor(p).body.skin, looks.avatarFor(p, 'party').body.skin, 'same person');
  assert.notDeepEqual(looks.colours(p, 'work'), looks.colours(p, 'sleep'));
});

test('rows that do not apply are not drawn', () => {
  const d = fresh(3), ctx = ctxOf(d); d.face.hair.id = 'short';
  assert.equal(rowShown(ROWS.find(r => r.path === 'face.hair.color2'), ctx), false);
  d.face.hair.id = 'locs'; assert.equal(rowShown(ROWS.find(r => r.path === 'face.hair.color2'), ctx), true);
});

test('Random makes a whole, valid person; changing race moves ears and skin to suit', () => {
  for (let s = 0; s < 60; s++) {
    const d = fresh(s), ctx = ctxOf(d);
    assert.ok(RACES.includes(d.race)); assert.ok(d.name.includes(' ')); assert.equal(d.traits.length, data.people.traitsPerPerson); assert.ok(d.quirk);
    for (const w of WEAR_KINDS) assert.ok(d.wardrobe[w]?.top.id, w);
    assert.ok(JSON.stringify(d).length < 6000, 'it must fit the sim\'s limit');
    void ctx;
  }
  const d = fitRace(fresh(1), 'beast'); assert.equal(d.face.ears.id, 'wolf_ears'); assert.notEqual(d.body.tail, 'none');
});

test('someone who already lives here opens in the creator as they are, and saving that changes nothing', () => {
  const looks = createLooks({ presets, premades: data.premades });
  const p = { id: 1, race: 'dwarf', gender: 'm', look: 'dwarf-premade-ironfoot-0', name: 'Bram Ironfoot', age: 34, traits: ['gruff', 'loyal'], quirks: ['park_judge'], job: 'logger' };
  const d = looks.designOf(p), a = looks.avatarFor(p), b = designAvatar(d, 'casual');
  for (const slot of ['hair', 'facialHair', 'top', 'bottom', 'shoes', 'eyes']) assert.equal(b[slot].id, a[slot].id, slot);
  assert.equal(b.body.skin, a.body.skin); assert.equal(designAvatar(d, 'work', 'logger').top.id, 'hi_vis_vest');
});

test('a chosen voice is used, a mumbler mumbles, and a stranger still has the town\'s own', () => {
  const v = { pitch: 0.9, warmth: 0.1, rough: 0.8, speed: 0.2, engine: 'babble' }, a = profileFor({ id: 3, race: 'human', gender: 'f', age: 30, voice: v }), b = profileFor({ id: 3, race: 'human', gender: 'f', age: 30 });
  assert.equal(a.pitch, 0.9); assert.equal(a.rough, 0.8); assert.notEqual(b.pitch, 0.9);
  assert.equal(delivery('hello there', { household: true, profile: a }).engine, 'babble'); assert.equal(delivery('hello there', { household: true, profile: b }).engine, 'formant');
});

test('the gallery: 24 households, every race more than once, one sentence each, no stray names, every face baked and up to date', () => {
  const H = data.premades.households, index = JSON.parse(readFileSync(new URL('../data/portraits/index.json', import.meta.url), 'utf8'));
  assert.equal(H.length, 24);
  const races = {}; for (const h of H) for (const m of h.members) races[m.race] = (races[m.race] || 0) + 1;
  for (const r of RACES) assert.ok(races[r] >= 3, `${r}: ${races[r]}`);
  const looks = createLooks({ presets, premades: data.premades }), jobs = new Set(data.jobs.jobs.map(j => j.id)), traits = new Set(lists.traits), quirks = new Set(lists.quirks.map(q => q.id));
  for (const h of H) {
    assert.ok(/^[^.!?]+[.!?]$/.test(h.story.replace(/\b(Mr|Mrs)\b\.?/g, 'x')), `${h.id}: one sentence`);
    assert.ok(!/\b(ember|veil|muster|hearthstone|horde|alliance)/i.test(JSON.stringify(h)), h.id);
    h.members.forEach((m, i) => {
      if (m.job) assert.ok(jobs.has(m.job), m.job);
      for (const t of m.traits) assert.ok(traits.has(t), t); assert.ok(quirks.has(m.quirk), m.quirk);
      for (const slot of ['top', 'bottom', 'shoes', 'hair']) if (m.look[slot]) assert.ok(partIds(slot).includes(m.look[slot]), `${h.id} ${m.given} ${slot} ${m.look[slot]}`);
      const k = `${h.id}-${i}`; assert.equal(index[k], faceKey(looks.premadeAvatar(h, i)), `${k} is stale: run tools/bake-portraits.mjs`);
      assert.ok(existsSync(new URL(`../data/portraits/${k}.webp`, import.meta.url)), k);
    });
  }
  void buildAvatar; void designFromAvatar;
});
