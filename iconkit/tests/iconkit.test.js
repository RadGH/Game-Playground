// Icon Kit: theme lookups, the spell -> glyph mapping, stable spec keys, and every layer file on disk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createKit, mechanicOf, SHAPES } from '../js/iconkit.js';

const ROOT = new URL('..', import.meta.url).pathname;
const read = n => JSON.parse(readFileSync(join(ROOT, 'data', n + '.json'), 'utf8'));
const data = { themes: read('themes'), glyphs: read('glyphs'), layers: read('layers') };
const kit = createKit(data);
const HEX = /^#[0-9a-f]{6}$/i;

test('every class and element theme has a plate tint, a glow and a glyph that exists', () => {
  for (const [kind, rows] of [['class', data.themes.classes], ['element', data.themes.elements]]) {
    for (const id of Object.keys(rows)) {
      const t = kit.themeFor(id);
      assert.equal(t.kind, kind, id);
      assert.match(t.tint, HEX, `${id} tint`); assert.match(t.glow, HEX, `${id} glow`);
      assert.ok(kit.glyph(t.glyph), `${id}: glyph ${t.glyph} is not in glyphs.json`);
    }
  }
  for (const e of data.glyphs.elements) assert.ok(data.themes.elements[e], `element ${e} has no theme`);
});

test('mage and warrior read differently; aliases and unknown ids resolve', () => {
  assert.notEqual(kit.themeFor('mage').tint, kit.themeFor('warrior').tint);
  assert.equal(kit.themeFor('ice').id, 'frost');
  assert.equal(kit.themeFor('Fighter').id, 'warrior');
  assert.equal(kit.themeFor('nobody').kind, 'default');
  assert.equal(kit.themeFor(null).kind, 'default');
});

test('mechanicOf reads the shared spell-row fields', () => {
  assert.equal(mechanicOf({ shape: 'bolt' }), 'bolt');
  assert.equal(mechanicOf({ shape: 'around' }), 'nova');
  assert.equal(mechanicOf({ shape: 'ground' }), 'area');
  assert.equal(mechanicOf({ shape: 'melee' }), 'strike');
  assert.equal(mechanicOf({ shape: 'leap' }), 'leap');
  assert.equal(mechanicOf({ shape: 'self', heal: 3 }), 'heal');
  assert.equal(mechanicOf({ shape: 'self', barrier: { share: 0.2 } }), 'ward');
  assert.equal(mechanicOf({ shape: 'self', summon: { def: 'imp' } }), 'summon');
  assert.equal(mechanicOf({ shape: 'self', selfBuff: { damage: 0.2 } }), 'buff');
  for (const m of ['bolt', 'nova', 'area', 'strike', 'leap', 'heal', 'ward', 'summon', 'buff', 'dash', 'beam', 'form']) assert.ok(data.glyphs.mechanics[m], m);
});

test('iconFor: a name word picks its glyph, the class sets the plate, the element sets the glow', () => {
  const fb = kit.iconFor({ id: 'fireball', name: 'Fireball', shape: 'bolt', element: 'fire' }, 'mage');
  assert.equal(fb.glyph, 'fireball'); assert.equal(fb.match, 'named'); assert.equal(fb.fallback, false);
  assert.equal(fb.spec.tint, kit.themeFor('mage').tint);
  assert.equal(fb.spec.glowColor, kit.themeFor('fire').glow);
  const sb = kit.iconFor({ name: 'Shield Bash', shape: 'melee', element: 'physical' }, 'warrior');
  assert.equal(sb.glyph, 'shield-bash'); assert.equal(sb.spec.tint, kit.themeFor('warrior').tint);
  // a word of another element's glyph never wins: "Arrow" on a fire spell is not the physical arrow glyph
  assert.notEqual(kit.iconFor({ name: 'Flame Arrow', shape: 'beam', element: 'fire' }, 'ranger').glyph, 'arrow-volley');
});

test('iconFor falls back in order and says so', () => {
  const ex = kit.iconFor({ name: 'Zzz', shape: 'bolt', element: 'frost' }, 'mage');
  assert.equal(ex.match, 'exact'); assert.equal(ex.glyph, 'frost-shard');
  const gen = kit.iconFor({ name: 'Zzz', shape: 'ground', element: 'fire' }, 'mage');
  assert.equal(gen.match, 'mechanic'); assert.equal(kit.glyph(gen.glyph).tintable, true);
  assert.equal(gen.spec.glyphTint, kit.themeFor('fire').glyphTint, 'a tintable glyph takes the element colour');
  assert.equal(gen.fallback, true);
  const el = kit.iconFor({ name: 'Fire Storm', shape: 'ground', element: 'fire' }, 'mage');
  assert.equal(el.match, 'element'); assert.equal(el.glyph, 'fireball'); assert.equal(el.fallback, true);
  // no element on the row = physical; still returns a real glyph
  const none = kit.iconFor({}, null);
  assert.ok(kit.glyph(none.glyph));
});

test('spec keys are stable: same icon -> same key, any field order; a change -> a new key', () => {
  const a = { shape: 'circle', glyph: 'fireball', tint: '#38469a', glow: 'soft', glowColor: '#ff9a3a', size: 40 };
  const b = { size: 40, glowColor: '#ff9a3a', glow: 'soft', tint: '#38469a', glyph: 'fireball', shape: 'circle' };
  assert.equal(kit.specKey(a), kit.specKey(b));
  assert.equal(kit.specKey(a), kit.specKey(kit.normalize(a)), 'normalising does not change the key');
  for (const ch of [{ shape: 'square' }, { glyph: 'lightning' }, { tint: '#000000' }, { glow: null }, { size: 64 }, { state: 'disabled' }, { art: 'placeholder' }])
    assert.notEqual(kit.specKey({ ...a, ...ch }), kit.specKey(a), JSON.stringify(ch));
  assert.equal(kit.specKey(a), 'circle|gold|stone|#38469a|0.65|soft|#ff9a3a|fireball||40|ready|0|best', 'the key format is frozen (caches depend on it)');
});

test('normalize repairs bad input', () => {
  const s = kit.normalize({ shape: 'hex', glyph: 'nope', frame: 'x', plate: 'y', glow: 'z', size: 'big', state: 'odd', strength: 7 });
  assert.ok(SHAPES.includes(s.shape)); assert.ok(kit.glyph(s.glyph)); assert.equal(s.frame, 'gold'); assert.equal(s.plate, 'stone');
  assert.equal(s.glow, 'soft'); assert.equal(s.size, 40); assert.equal(s.state, 'ready'); assert.equal(s.strength, 1);
  assert.equal(kit.normalize({ glow: 'none' }).glow, null);
});

test('every layer and glyph file named in the data exists', () => {
  const files = [];
  for (const g of data.glyphs.glyphs) {
    assert.ok(g.id && g.name && g.mechanic && Array.isArray(g.tags), `${g.id}: incomplete row`);
    assert.ok(data.glyphs.mechanics[g.mechanic], `${g.id}: unknown mechanic ${g.mechanic}`);
    assert.ok(!g.element || data.glyphs.elements.includes(g.element), `${g.id}: unknown element ${g.element}`);
    files.push(g.file, g.placeholder, g.small);
    if (g.fit) for (const s of SHAPES) assert.ok(g.fit[s] > 0.2 && g.fit[s] <= 1.2, `${g.id}: odd fit ${g.fit[s]}`);
  }
  const L = data.layers;
  for (const f of Object.values(L.frames)) for (const s of SHAPES) { files.push(f[s].placeholder, f[s].file, f[s].small); assert.ok(f[s].inner > 0.25 && f[s].inner < 0.48, 'frame opening'); }
  for (const p of Object.values(L.plates)) for (const s of SHAPES) files.push(p[s].placeholder, p[s].file, p[s].small);
  for (const g of Object.values(L.glows)) files.push(g.placeholder, g.file, g.small);
  for (const f of files.filter(Boolean)) assert.ok(existsSync(join(ROOT, f)), `missing ${f}`);
  assert.equal(new Set(data.glyphs.glyphs.map(g => g.id)).size, data.glyphs.glyphs.length, 'duplicate glyph id');
});

test('layer sources: painted art when present, the small file for small icons, placeholders on request', () => {
  const painted = data.glyphs.glyphs.find(g => g.file.endsWith('.webp'));
  if (!painted) return;
  const big = kit.layerSources({ glyph: painted.id, size: 64 }, 128);
  const small = kit.layerSources({ glyph: painted.id, size: 24 }, 48);
  const drawn = kit.layerSources({ glyph: painted.id, size: 64, art: 'placeholder' }, 128);
  assert.equal(big.glyph, painted.file); assert.equal(small.glyph, painted.small); assert.equal(drawn.glyph, painted.placeholder);
  assert.ok(big.glyphScale < 1, 'a painted glyph is scaled to sit inside the frame'); assert.equal(drawn.glyphScale, 1);
});

test('glyph matrix covers every element x mechanic', () => {
  const m = kit.glyphMatrix();
  for (const e of m.elements) for (const k of Object.keys(m.mechanics)) assert.ok(['painted', 'tinted', 'missing'].includes(m.cells[e][k].status));
  assert.equal(m.cells.fire.bolt.status, 'painted');
});

test('iconHtml stacks plate, clip (glow + glyph) and frame in one fixed square', () => {
  const h = kit.iconHtml({ glyph: 'fireball', size: 40 }, { label: 'Fireball' });
  assert.match(h, /^<span class="ik ik-circle is-ready"/);
  assert.match(h, /--ik-size:40px/);
  const order = ['ik-plate', 'ik-clip', 'ik-glow', 'ik-glyph', 'ik-frame'].map(c => h.indexOf(`class="${c}"`));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'layers in order');
  assert.doesNotMatch(h, /title=/, 'no browser tooltips');
});
