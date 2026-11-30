// Icon Kit: theme lookups, the spell -> glyph mapping, stable spec keys, and every layer file on disk.
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createKit, mechanicOf, timeText, SHAPES, STATES, DISPELS, ITEM_STATES } from '../js/iconkit.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = n => JSON.parse(readFileSync(join(ROOT, 'data', n + '.json'), 'utf8'));
const data = { themes: read('themes'), glyphs: read('glyphs'), layers: read('layers'), items: read('items') };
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
  for (const [name, row, want] of [['Charge', { shape: 'dash', element: 'physical' }, 'charge'], ['Bull Rush', { shape: 'dash', element: 'physical' }, 'charge'],
    ['Whirlwind', { shape: 'around', element: 'physical' }, 'whirlwind'], ['Ground Slam', { shape: 'around', element: 'physical' }, 'ground-slam'],
    ['Heal', { shape: 'bolt', element: 'holy' }, 'heal'], ['Taunt', { shape: 'self', element: 'physical' }, 'taunt'], ['Stealth', { shape: 'self', element: 'physical' }, 'stealth'],
    ['Smoke Bomb', { shape: 'ground', element: 'physical' }, 'stealth']])
    assert.equal(kit.iconFor({ name, ...row }, 'warrior').glyph, want, name);
  // a word of another element's glyph never wins: "Arrow" on a fire spell is not the physical arrow glyph
  assert.notEqual(kit.iconFor({ name: 'Flame Arrow', shape: 'beam', element: 'fire' }, 'ranger').glyph, 'arrow-volley');
});

test('iconFor falls back in order and says so', () => {
  const ex = kit.iconFor({ name: 'Zzz', shape: 'bolt', element: 'frost' }, 'mage');
  assert.equal(ex.match, 'exact'); assert.equal(ex.glyph, 'frost-shard');
  // pick a pair the matrix has no painting for yet (round-3 batches fill them in over time)
  const general = data.glyphs.glyphs.filter(g => !g.spells);
  const hole = data.glyphs.elements.flatMap(e => ['area', 'nova', 'beam', 'dash'].map(k => [e, k])).find(([e, k]) => !general.some(g => g.element === e && g.mechanic === k) && general.some(g => !g.element && g.mechanic === k));
  if (!hole) return;   // every pair painted: nothing left to fall back from
  const shapeOf = { area: 'ground', nova: 'around', beam: 'beam', dash: 'dash' };
  const gen = kit.iconFor({ name: 'Zzz', shape: shapeOf[hole[1]], element: hole[0] }, 'mage');
  assert.equal(gen.match, 'mechanic', hole.join(' ')); assert.equal(kit.glyph(gen.glyph).tintable, true);
  const th = kit.themeFor(hole[0]);
  assert.equal(gen.spec.glyphTint, th.glyphTint || th.glow, 'a tintable glyph takes the element colour');
  const gl = kit.glyph(gen.glyph);
  if (gl.artElement && gl.artElement !== hole[0] && kit.isPainted(gl.id)) assert.equal(gen.spec.glyphArt, 'drawn', 'a painting in another colour falls back to the tinted drawing');
  assert.equal(gen.fallback, true);
  const fireArea = general.some(g => g.element === 'fire' && g.mechanic === 'area');
  const el = kit.iconFor({ name: 'Fire Storm', shape: 'ground', element: 'fire' }, 'mage');
  if (fireArea) assert.equal(el.match, 'exact', 'a painted fire area wins over the element picture');
  else { assert.equal(el.match, 'element'); assert.equal(el.glyph, 'fireball'); assert.equal(el.fallback, true); }
  // no element on the row = physical; still returns a real glyph
  const none = kit.iconFor({}, null);
  assert.ok(kit.glyph(none.glyph));
});

test('spec keys are stable: same icon -> same key, any field order; a change -> a new key', () => {
  const a = { shape: 'circle', glyph: 'fireball', tint: '#38469a', glow: 'soft', glowColor: '#ff9a3a', size: 40, mode: { cooldown: 0.5, stacks: 2 } };
  const b = { mode: { stacks: 2, cooldown: 0.5 }, size: 40, glowColor: '#ff9a3a', glow: 'soft', tint: '#38469a', glyph: 'fireball', shape: 'circle' };
  assert.equal(kit.specKey(a), kit.specKey(b));
  assert.equal(kit.specKey(a), kit.specKey(kit.normalize(a)), 'normalising does not change the key');
  for (const ch of [{ shape: 'square' }, { glyph: 'lightning' }, { tint: '#000000' }, { glow: null }, { size: 64 }, { state: 'disabled' }, { art: 'placeholder' },
    { frame: 'thin' }, { frame: 'thin', frameColor: '#ff0000' }, { dispel: 'magic' }, { state: 'passive' }, { glyphArt: 'drawn' }, { kind: 'item' },
    { mode: { cooldown: 0.4, stacks: 2 } }, { mode: { cooldown: 0.5, stacks: 3 } }, { mode: { cooldown: 0.5, stacks: 2, cast: 0.3 } },
    { mode: { cooldown: 0.5, stacks: 2, seconds: 4 } }, { mode: { cooldown: 0.5, stacks: 2, duration: 30 } }, { mode: { cooldown: 0.5, stacks: 2, maxStacks: 5 } }])
    assert.notEqual(kit.specKey({ ...a, ...ch }), kit.specKey(a), JSON.stringify(ch));
  // the first twelve fields are the round-1 format; new fields were appended after them, never in between
  assert.equal(kit.specKey({ shape: 'circle', glyph: 'fireball', tint: '#38469a', glow: 'soft', glowColor: '#ff9a3a', size: 40 }).split('|').slice(0, 12).join('|'),
    'circle|gold|stone|#38469a|0.65|soft|#ff9a3a|fireball||40|ready|best');
});

test('frames: gold, thin, hairline, none, class themed and line colours resolve', () => {
  assert.equal(kit.normalize({ frame: 'class', cls: 'warrior' }).frame, 'warrior');
  assert.equal(kit.normalize({ frame: 'class', cls: 'fighter' }).frame, 'warrior', 'aliases reach the class frame');
  assert.equal(kit.normalize({ frame: 'class' }).frame, 'gold', 'no class: the default frame');
  assert.equal(kit.normalize({ frame: 'nope' }).frame, 'gold');
  for (const c of Object.keys(data.themes.classes)) assert.ok(data.layers.frames[kit.themeFor(c).frame], `${c}: themed frame ${kit.themeFor(c).frame} missing`);
  assert.equal(kit.normalize({ frame: 'thin', frameColor: 'class', cls: 'mage' }).frameColor, kit.themeFor('mage').glow);
  assert.equal(kit.normalize({ frame: 'gold', frameColor: '#ff0000' }).frameColor, null, 'only line frames take a colour');
  const none = kit.layerSources({ frame: 'none', glyph: 'fireball' }), gold = kit.layerSources({ frame: 'gold', glyph: 'fireball' }), hair = kit.layerSources({ frame: 'hairline', glyph: 'fireball' });
  assert.equal(none.frame, null);
  assert.ok(none.inner > hair.inner && hair.inner > gold.inner, 'openings: none > hairline > gold');
  assert.ok(none.plateScale > gold.plateScale, 'the plate grows into a wider opening');
  assert.ok(none.glyphScale >= gold.glyphScale, 'the glyph grows with the opening');
  assert.ok(kit.layerSources({ frame: 'thin', frameColor: '#ff0000' }).frameTint === '#ff0000', 'a coloured line frame is the drawn one, tinted');
  for (const f of ['gold', 'thin', 'hairline', 'none', 'warrior']) for (const shape of SHAPES) {
    const l = kit.layerSources({ frame: f, shape, glyph: 'sword-slash' });
    assert.ok(l.inner > 0.25 && l.inner < 0.5 && l.plateScale > 0.5 && l.plateScale < 1.6 && l.glyphScale > 0.3 && l.glyphScale <= 1.12, `${f} ${shape}: ${JSON.stringify(l)}`);
  }
});

test('states, dispel and modes normalise and render', () => {
  for (const st of STATES) assert.equal(kit.normalize({ state: st }).state, st);
  assert.equal(kit.normalize({ state: 'odd' }).state, 'ready');
  const legacy = kit.normalize({ state: 'cooldown', cd: 0.3 });
  assert.equal(legacy.state, 'ready'); assert.equal(legacy.mode.cooldown, 0.3, 'the round-1 cooldown state still works');
  const m = kit.normalize({ mode: { cooldown: 7, seconds: -1, cast: 2, castStyle: 'x', stacks: 3.7, maxStacks: 3, duration: 95 } }).mode;
  assert.deepEqual(m, { cooldown: 1, seconds: null, cast: 1, castStyle: 'bottom', stacks: 3, maxStacks: 3, duration: '2m' });
  assert.equal(kit.normalize({ mode: {} }).mode.cast, null);
  for (const d of DISPELS) { assert.equal(kit.normalize({ dispel: d }).dispel, d); assert.match(data.themes.dispel[d], HEX, d); }
  assert.equal(kit.normalize({ dispel: 'nope' }).dispel, null);
  assert.equal(kit.layerSources({ state: 'passive', glow: 'soft' }).glow, null, 'a passive has no glow');
  const h = kit.iconHtml({ glyph: 'fireball', state: 'channeling', dispel: 'curse', mode: { cooldown: 0.5, seconds: 4.2, cast: 0.4, castStyle: 'face', stacks: 5, maxStacks: 5, duration: 30 } });
  for (const c of ['ik-cd', 'ik-castf', 'ik-inner', 'ik-sweep', 'ik-disp', 'ik-sec', 'ik-stk is-full', 'ik-dur', 'is-channeling']) assert.ok(h.includes(c), c);
  assert.match(h, />5<\/b>/); assert.match(h, />30<\/b>/); assert.match(h, />5<\/b>/);
  assert.ok(kit.iconHtml({ mode: { cast: 0.2 } }).includes('ik-castb'), 'cast along the bottom by default');
  assert.ok(kit.iconHtml({ state: 'nomana' }).includes('ik-wash'));
  assert.ok(!kit.iconHtml({ frame: 'none' }).includes('ik-frame'), 'no frame layer when the frame is none');
});

test('timeText', () => {
  assert.equal(timeText(0), ''); assert.equal(timeText(2.34), '2.3'); assert.equal(timeText(3), '3'); assert.equal(timeText(12.2), '13');
  assert.equal(timeText(90), '2m'); assert.equal(timeText(3700), '2h'); assert.equal(timeText('x'), '');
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
  for (const [id, f] of Object.entries(L.frames)) for (const s of SHAPES) {
    files.push(f[s].placeholder, f[s].file, f[s].small);
    assert.ok(f[s].inner > 0.25 && f[s].inner < 0.49, `${id} ${s}: frame opening`);
    assert.ok(f.style === 'none' || f[s].placeholder, `${id} ${s}: needs a drawn fallback`);
  }
  for (const p of Object.values(L.plates)) for (const s of SHAPES) files.push(p[s].placeholder, p[s].file, p[s].small);
  for (const g of Object.values(L.glows)) files.push(g.placeholder, g.file, g.small);
  for (const f of files.filter(Boolean)) assert.ok(existsSync(join(ROOT, f)), `missing ${f}`);
  assert.equal(new Set(data.glyphs.glyphs.map(g => g.id)).size, data.glyphs.glyphs.length, 'duplicate glyph id');
  for (const g of data.glyphs.glyphs) if (g.artElement) assert.ok(data.glyphs.elements.includes(g.artElement), `${g.id}: artElement`);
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
  const h = kit.iconHtml({ glyph: 'fireball', size: 40, dispel: 'magic' }, { label: 'Fireball' });
  assert.match(h, /^<span class="ik ik-circle is-ready ik-f-painted"/);
  assert.match(h, /--ik-size:40px/);
  const order = ['ik-plate', 'ik-clip', 'ik-glow', 'ik-glyph', 'ik-fx', 'ik-frame'].map(c => h.indexOf(`class="${c}"`));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'layers in order');
  assert.doesNotMatch(h, /title=/, 'no browser tooltips');
});

test('passive (round 3): no frame, a fading plate, a smaller glyph, the same in both shapes', () => {
  for (const shape of SHAPES) for (const frame of ['gold', 'hairline', 'class']) {
    const ready = kit.layerSources({ glyph: 'fireball', shape, frame, cls: 'mage' }), p = kit.layerSources({ glyph: 'fireball', shape, frame, cls: 'mage', state: 'passive' });
    assert.equal(p.frame, null, `${shape} ${frame}: a passive has no frame`);
    assert.equal(p.fade, true); assert.equal(ready.fade, false);
    const none = kit.layerSources({ glyph: 'fireball', shape, frame: 'none' });
    assert.ok(p.glyphScale < none.glyphScale, 'the glyph is smaller than a frameless button\'s');
    assert.ok(p.glyphScale > 0.3, 'but still readable');
  }
  const h = kit.iconHtml({ glyph: 'fireball', state: 'passive', frame: 'gold' });
  assert.match(h, /class="ik ik-circle is-passive ik-f-none"/);
  assert.ok(h.includes('class="ik-fade"') && !h.includes('ik-frame'), 'plate + glyph wrapped in the fade, no frame layer');
  const order = ['ik-fade', 'ik-plate', 'ik-clip'].map(c => h.indexOf(`class="${c}"`));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the fade wraps the plate and the glyph');
  assert.ok(!kit.iconHtml({ glyph: 'fireball' }).includes('ik-fade'), 'only a passive fades');
  assert.equal(kit.normalize({ state: 'passive', passiveStyle: 'socket' }).passiveStyle, 'buff', 'the old looks read as the one passive look');
});

test('items (round 3): every Oathwild base has its own glyph, rarity tints the silver frame, every item is square (jewellery too)', () => {
  const owLoot = JSON.parse(readFileSync(join(ROOT, '../prototypes/oathwild/data/loot-tables.json'), 'utf8')).kinds;
  const bases = [...new Set(['weapon', 'armour', 'jewellery', 'magic'].flatMap(k => owLoot[k]))];
  const ev = JSON.parse(readFileSync(join(ROOT, '../prototypes/emberveil/data/items.json'), 'utf8'));
  for (const b of bases) {
    const def = ev.weaponBases[b] || ev.armorBases[b];
    const pick = kit.itemIconFor({ baseKey: b, ...def, rarity: 'magic' });
    assert.equal(pick.match, 'base', `${b}: ${pick.why}`); assert.equal(pick.fallback, false);
    assert.equal(pick.spec.shape, 'square', b);
  }
  const s = kit.layerSources(kit.itemIconFor({ baseKey: 'sword', rarity: 'legendary' }).spec);
  assert.equal(s.frameTint, data.themes.rarity.legendary, 'the frame takes the rarity colour');
  assert.equal(s.frameStyle, 'item'); assert.ok(s.frame.includes('frame-item-square'));
  assert.ok(s.plate.includes('plate-item'), 'a dark item plate, not the class stone');
  for (const [r, want] of [['normal', '#d8d4cc'], ['magic', '#4a8cff'], ['rare', '#e8c74a'], ['legendary', '#ff9a2e']]) assert.equal(data.themes.rarity[r].toLowerCase(), want, r);
  assert.equal(kit.rarityOfItem({ rarity: 'rare', setId: 's1' }), 'set'); assert.equal(kit.rarityOfItem({ quest: true }), 'quest'); assert.equal(kit.rarityOfItem({ rarity: '???' }), 'normal');
  // fallbacks: an unknown base of a known subtype, a slot, a quest item, nothing at all
  assert.equal(kit.itemIconFor({ baseKey: 'dragonfang_dagger', subtype: 'dagger' }).glyph, 'item-dagger');
  assert.equal(kit.itemIconFor({ baseKey: 'dragonfang_dagger', subtype: 'dagger' }).match, 'subtype');
  assert.equal(kit.itemIconFor({ baseKey: 'wyrmscale_helm', slot: 'head' }).match, 'slot');
  assert.equal(kit.itemIconFor({ baseKey: 'aegis_shield', slot: 'offhand', isShield: true }).glyph, 'item-shield');
  assert.equal(kit.itemIconFor({ quest: true, name: 'Old letter' }).glyph, 'item-quest');
  assert.ok(kit.glyph(kit.itemIconFor({}).glyph), 'an empty item still gets a picture');
  // gem, states, count
  const sp = kit.itemIconFor({ baseKey: 'ring', slot: 'ring', rarity: 'rare', quality: 'elite', count: 3 }, { equipped: true }).spec;
  assert.equal(sp.gem, 'elite'); assert.equal(sp.itemState, 'equipped'); assert.equal(sp.count, 3);
  assert.equal(kit.itemIconFor({ quality: 'low' }).spec.gem, null, 'low quality: no gem');
  assert.equal(kit.itemIconFor({}, { broken: true, equipped: true }).spec.itemState, 'broken', 'broken wins');
  for (const st of ITEM_STATES) assert.equal(kit.normalize({ kind: 'item', itemState: st }).itemState, st);
  assert.equal(kit.normalize({ itemState: 'new' }).itemState, null, 'item states only on items');
  const h = kit.iconHtml({ ...sp, itemState: 'cannotwear' });
  for (const c of ['ik-item', 'ik-r-rare', 'is-cannotwear', 'ik-nowear', 'ik-wash', 'ik-gem', 'ik-cnt']) assert.ok(h.includes(c), c);
  assert.ok(kit.iconHtml({ ...sp, itemState: 'new' }).includes('ik-glint')); assert.ok(kit.iconHtml(sp).includes('ik-tick'));
  assert.notEqual(kit.specKey(sp), kit.specKey({ ...sp, rarity: 'magic' }));
  assert.notEqual(kit.specKey(sp), kit.specKey({ ...sp, count: 4 }));
});

test('items.json: every row has a drawn stand-in on disk, ids follow the base, fallbacks point at rows', () => {
  const ids = new Set(data.items.items.map(r => r.id));
  assert.equal(ids.size, data.items.items.length, 'duplicate item id');
  for (const r of data.items.items) {
    assert.equal(r.id, `item-${r.base.replace(/_/g, '-')}`, r.id);
    for (const f of [r.placeholder, r.file, r.small].filter(Boolean)) assert.ok(existsSync(join(ROOT, f)), `missing ${f}`);
    assert.ok(r.placeholder || r.file, `${r.id}: no picture`);
    assert.ok(!data.glyphs.glyphs.some(g => g.id === r.id), `${r.id} also in glyphs.json`);
  }
  const fb = data.items.fallbacks;
  for (const id of [...Object.values(fb.subtype), ...Object.values(fb.slot), fb.shield, fb.focus, fb.quiver, fb.quest, fb.potion, fb.default]) assert.ok(ids.has(id), `fallback ${id}`);
  for (const s of SHAPES) assert.ok(data.layers.frames.item[s].placeholder && data.layers.plates.item[s].placeholder);
});

test('a glyph painted for one spell goes to that spell only', () => {
  const rows = { ...data.glyphs, glyphs: [...data.glyphs.glyphs, { id: 'spell-test-meteor', name: 'Meteor', file: 'layers/placeholder/glyph-fireball.svg', element: 'fire', mechanic: 'area', tintable: false, tags: [], spells: ['Meteor'] }] };
  const k = createKit({ ...data, glyphs: rows });
  const own = k.iconFor({ name: 'Meteor', shape: 'ground', element: 'fire' }, 'mage');
  assert.equal(own.glyph, 'spell-test-meteor'); assert.equal(own.match, 'named'); assert.equal(own.fallback, false);
  assert.notEqual(k.iconFor({ name: 'Fire Rain', shape: 'ground', element: 'fire' }, 'mage').glyph, 'spell-test-meteor', 'a look-alike spell does not take it');
  assert.ok(!k.glyphMatrix().cells.fire.area.painted.includes('spell-test-meteor'), 'nor does it fill the matrix');
});

test('import-layers.py reads a round-3 batch folder: skips what is not painted, names rows by kind (dry run)', () => {
  let py = true; try { execFileSync('python3', ['-I', '-c', 'import PIL'], { stdio: 'ignore' }); } catch { py = false; }
  if (!py) return;
  const dir = mkdtempSync(join(tmpdir(), 'iconkit-r3-'));
  writeFileSync(join(dir, 'rows.json'), JSON.stringify([
    { file: 'glyph-fire-strike.png', id: 'fire-strike', element: 'fire', mechanic: 'strike' },
    { file: 'glyph-spell-meteor.png', id: 'spell-meteor', name: 'Meteor', element: 'fire', mechanic: 'area' },
    { file: 'item-dagger.png', id: 'item-dagger', base: 'dagger' },
  ]));
  // one painted picture (a white disc on transparent), the rest not yet
  execFileSync('python3', ['-I', '-c', `from PIL import Image, ImageDraw\nim = Image.new('RGBA', (256, 256))\nImageDraw.Draw(im).ellipse((60, 70, 200, 190), fill=(255, 255, 255, 255))\nim.save(${JSON.stringify(join(dir, 'glyph-fire-strike.png'))})`]);
  const out = execFileSync('python3', ['-I', join(ROOT, 'tools/import-layers.py'), dir, '--dry', '--force'], { encoding: 'utf8' });
  assert.match(out, /1 imported, 0 already imported, 2 not painted yet \(of 3\)/);
  assert.match(out, /dry run, nothing written/);
});

// ---- the old icon sets in the kit's look (owner 2026-11-28: "keep the icons from the old icon kits and retro fit them
// with the new borders") — tools/import-legacy.mjs → data/legacy.json + layers/legacy/*.svg
test('legacy: every old spell, button and item picture is a kit glyph, lifted off its old backdrop, drawn in a kit frame', async () => {
  const legacy = JSON.parse(readFileSync(join(ROOT, 'data/legacy.json'), 'utf8'));
  const lk = createKit({ ...data, legacy });
  const { icons } = await import('../../icons/js/catalog.js');
  const { UI_ICONS, ITEM_ART } = await import('../../icons/js/game-icons.js');
  assert.equal(legacy.counts.spells, icons.length, 'every old spell icon (re-run tools/import-legacy.mjs after adding to icons/)');
  assert.equal(legacy.counts.ui, Object.keys(UI_ICONS).length, 'every old button icon');
  assert.equal(legacy.counts.items, Object.keys(ITEM_ART).length, 'every old item picture');
  for (const g of legacy.glyphs) {
    const svg = readFileSync(join(ROOT, g.file), 'utf8');
    assert.ok(!/r="15(\.5)?"/.test(svg.slice(0, 900)) || g.set !== 'spells', `${g.id}: the old midnight disc was lifted off`);
    assert.ok(svg.includes('filter="url(#lg)"'), `${g.id}: has the dark outline that keeps it readable on the stone`);
  }
  const s = lk.legacyIcon('cleave');
  assert.equal(s.glyph, 'old:cleave'); assert.equal(s.frame, 'gold');
  assert.equal(lk.layerSources(s, 80).glyph, 'layers/legacy/spell-cleave.svg');
  assert.equal(lk.legacyIcon('cleave', { frame: 'hairline', shape: 'square' }).shape, 'square', 'any frame and shape');
  assert.equal(lk.legacyIcon('healing_potion', { set: 'items' }).kind, 'item', 'items take the item frame');
  assert.equal(lk.legacyIcon('no_such_icon'), null);
  // never picked by the spell matcher: a new spell gets a kit glyph, not an old picture by accident
  assert.ok(!lk.iconFor({ id: 'cleave', name: 'Cleave', element: 'physical' }, 'warrior').glyph.startsWith('old'));
});
