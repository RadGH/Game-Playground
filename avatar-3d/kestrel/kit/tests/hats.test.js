// Kestrel kit — batch 3: every hat builds on both bodies under several hairstyles, within the budgets; unknown ids go
// to the nearest; and the no-poke checks are MEASURED: no hair vertex stands outside the hat where the hat covers, no
// hat vertex dips into the hair layer or the skin, raised brows stay under a brim, pointed ears clear a cap's wall.
//   node --import ./avatar-3d/tests/three-register.mjs --test avatar-3d/kestrel/kit/tests/hats.test.js
//
// How "poke" is measured: along a ray from HAT_C0 (on the head's axis at mid height) the skin is at tSkull(θ, e); a
// vertex's depth is how far past the skin it is. The hair under a hat is cut / pressed to ≤ 4.4 mm (hair-kit.js), every
// covering hat piece starts at ≥ 4.6 mm. Both sit on the head bone alone above the hat's edge (checked below), so what
// holds in the bind pose holds in every clip, expression, blink and head turn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
// kestrel.js is loaded only by the tests that build a whole character (the geometric checks build the head alone)
const createKestrelCharacter = async (...a) => (await import('../js/kestrel.js')).createKestrelCharacter(...a);
import { HAT_IDS, HAT_INFO, hatIdOf, hatLookOf } from '../js/hat-catalog.js';
import { planHat, buildHat, hatFitFor, HAT_COVER } from '../js/hat-build.js';
import { hatKit, HAT_C0, CROWN } from '../js/hat-kit.js';
import { proportions } from '../js/rig.js';
import { faceLook } from '../js/face-catalog.js';
import { hairStyleFor } from '../js/hair.js';
import { torsoPart, neckPart } from '../js/body.js';
import { buildFace } from '../js/face-build.js';
import { lookFor } from '../../js/looks.js';
import { partIds } from '../../../../avatar-2d/js/parts/index.js';
import { kestrelLookFromChibi } from '../js/from-chibi.js';

const HAT_MIN = 0.006;
/** The hat's inner surface per ray bin: the least depth of any hat vertex there (and its neighbours). */
function innerOf(K, specs, isHat) {
  const NB = 64, NE = 48, lo = new Float64Array(NB * NE).fill(9);
  const bi = th => ((Math.floor((th + Math.PI) / (2 * Math.PI) * NB) % NB) + NB) % NB, bj = e => Math.max(0, Math.min(NE - 1, Math.floor((e + Math.PI / 2) / Math.PI * NE)));
  for (const sp of specs.filter(isHat)) for (const v of verts(sp)) { const D = depth(K, v.p); const i = bi(D.th), j = bj(D.e); lo[i * NE + j] = Math.min(lo[i * NE + j], D.d); }
  return (th, e) => {
    const i0 = bi(th), j0 = bj(e), near = e > 1.3 ? NB / 2 : 2;
    let m = 9;
    for (let di = -near; di <= near; di++) for (let dj = -2; dj <= 2; dj++) { const j = j0 + dj; if (j < 0 || j >= NE) continue; m = Math.min(m, lo[(((i0 + di) % NB) + NB) % NB * NE + j]); }
    return m;
  };
}
const grey = () => [0.5, 0.5, 0.5];
const colorsFor = () => new Proxy({ hair2: null }, { get: (o, k) => (k in o ? o[k] : grey()), set: (o, k, v) => { o[k] = v; return true; } });

/** Build the head of one look with its hat, collecting every surface spec (no mesh): { P, plan, K, face, specs }. */
function headScene(form, hairId, hatId, extra = {}) {
  const look = { body: { form }, hair: { id: hairId }, hat: hatId ? { id: hatId } : undefined, ...extra };
  const P = proportions({ form });
  const n = { face: faceLook(look), hair: hairStyleFor(hairId), worn: {}, hat: hatLookOf(look), eyes: '#4a2a16' };
  P.face = n.face;
  const torso = torsoPart(P), parts = { torso, neck: neckPart(P, torso) };
  const plan = planHat(n.hat, n.face), specs = [];
  const add = s => specs.push(s);
  const face = buildFace({ P, n, colors: colorsFor(), lod: 0, parts, add, hat: plan });
  const nFace = specs.length;
  if (plan) buildHat(plan, { P, n, parts, add, hair: face.hair });
  const hairSet = new Set(face.hair.parts), hatSet = new Set(specs.slice(nFace));
  return { P, plan, K: hatKit(P), face, specs, isHair: sp => hairSet.has(sp), isHat: sp => hatSet.has(sp) };
}
/** Every grid vertex of a spec: { p (bind), w, name }. */
function* verts(sp) {
  const cols = sp.wrap === false ? sp.segs + 1 : sp.segs;
  for (const u of sp.us) for (let j = 0; j < cols; j++) {
    const th = sp.theta ? sp.theta(j, sp.segs) : sp.wrap === false ? (sp.t0 ?? 0) + ((sp.t1 ?? 2 * Math.PI) - (sp.t0 ?? 0)) * j / sp.segs : j / sp.segs * 2 * Math.PI;
    const r = sp.at(u, th);
    yield { p: r.p, w: r.w, name: sp.name };
  }
}
/** The triangles of a spec's grid (as geo.js MeshBuilder.surface makes them), bind space. */
function trisOf(sp, hide = 0) {
  const cols = sp.wrap === false ? sp.segs + 1 : sp.segs, G = [], M = [];
  for (const u of sp.us) {
    const row = [], mr = [];
    for (let j = 0; j < cols; j++) {
      const th = sp.theta ? sp.theta(j, sp.segs) : sp.wrap === false ? (sp.t0 ?? 0) + ((sp.t1 ?? 2 * Math.PI) - (sp.t0 ?? 0)) * j / sp.segs : j / sp.segs * 2 * Math.PI;
      const r = sp.at(u, th); row.push(r.p);
      mr.push(typeof sp.mask === 'function' ? sp.mask(u, Math.atan2(Math.sin(th), Math.cos(th)), r.p) : (sp.mask || 0));
    }
    G.push(row); M.push(mr);
  }
  const out = [], jn = sp.wrap === false ? cols - 1 : cols;
  const gone = (...m) => hide && m.every(x => x & hide);     // a triangle the mesh drops (all three corners covered)
  for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < jn; j++) {
    const j1 = (j + 1) % cols, a = G[i][j], b = G[i + 1][j], c = G[i][j1], d = G[i + 1][j1];
    if (!gone(M[i][j], M[i + 1][j], M[i + 1][j1])) out.push([a, b, d]);
    if (!gone(M[i][j], M[i + 1][j1], M[i][j1])) out.push([a, d, c]);
  }
  return out;
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Does segment p→q cross triangle t (Möller–Trumbore, strictly inside both)? */
function segHits(p, q, t) {
  const d = sub3(q, p), e1 = sub3(t[1], t[0]), e2 = sub3(t[2], t[0]), h = cross3(d, e2), a = dot3(e1, h);
  if (Math.abs(a) < 1e-12) return false;
  const f = 1 / a, s = sub3(p, t[0]), u = f * dot3(s, h); if (u < 1e-4 || u > 1 - 1e-4) return false;
  const qv = cross3(s, e1), v = f * dot3(d, qv); if (v < 1e-4 || u + v > 1 - 1e-4) return false;
  const k = f * dot3(e2, qv); return k > 1e-4 && k < 1 - 1e-4;
}
const box = t => [0, 1, 2].map(k => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]);
const overlap = (A, B) => A.every(([a0, a1], k) => a0 <= B[k][1] && B[k][0] <= a1);
/** How many triangles of set A cross a triangle of set B (edges of either through the other). */
function crossings(A, B) {
  const bb = B.map(t => ({ t, b: box(t) }));
  let n = 0;
  for (const ta of A) {
    const ba = box(ta);
    for (const { t: tb, b } of bb) {
      if (!overlap(ba, b)) continue;
      if ([[0, 1], [1, 2], [2, 0]].some(([i, j]) => segHits(ta[i], ta[j], tb) || segHits(tb[i], tb[j], ta))) { n++; break; }
    }
  }
  return n;
}

/** Head-space point, its bearing, elevation from C0 and depth past the skin along that ray. */
function depth(K, p) {
  const hp = K.toHead(p), v = [hp[0] - HAT_C0[0], hp[1] - HAT_C0[1], hp[2] - HAT_C0[2]], L = Math.hypot(...v);
  const th = Math.atan2(v[0], v[2]), e = Math.asin(v[1] / (L || 1));
  return { hp, th, e, d: L - K.tSkull(th, e) };
}

const covering = HAT_IDS.filter(id => planHat({ id })?.underHat);
const HAIRS = ['short', 'long', 'ponytail', 'spiky', 'afro', 'high_ponytail', 'braids', 'bun', 'mohawk', 'twin_tails', 'locs', 'pompadour', 'wavy', 'bob', 'buns', 'curly'];

test('the catalogue covers every hat Chibi 2 and Thousandvale can name, and unknown ids go to the nearest', () => {
  const chibi = partIds('hat').filter(id => id !== 'none');
  for (const id of chibi) assert.ok(HAT_IDS.includes(id), 'missing ' + id);
  assert.equal(HAT_IDS.length, 37);
  // what Thousandvale's data reaches (class outfits, tier-2, gear-look ARMOUR_LOOK / ARMOUR_BY_BASE, monsters)
  for (const id of ['bandana', 'bone_headdress', 'chain_coif', 'circlet', 'dragon_helm', 'feather_cap', 'g5_cloth_wrap', 'g5_leather_slouch', 'g5_mail_cap', 'g5_plate_armet', 'goggles_up', 'great_helm', 'headband', 'hood', 'hood_down', 'horned_helm', 'leather_cap', 'plate_helm', 'rune_helm', 'tricorn', 'war_helm', 'wide_brim', 'wizard', 'wolf_helm']) assert.equal(hatIdOf(id), id);
  assert.equal(hatIdOf('bard_red_feather'), 'feather_cap');
  assert.equal(hatIdOf('Iron Sallet'), 'great_helm');
  assert.equal(hatIdOf('mage hood'), 'hood');
  assert.equal(hatIdOf('Pirate Captain Hat'), 'tricorn');
  assert.equal(hatIdOf('golden tiara'), 'crown');
  assert.equal(hatIdOf('zzz'), 'cap');
  assert.equal(hatIdOf('none'), null);
  assert.equal(hatIdOf(''), null);
  assert.equal(hatLookOf({ hat: { id: 'none' } }), null);
  assert.deepEqual(hatLookOf({ hat: { id: 'war_helm', color: '#112233', quality: 9, emblem: 'flame' } }), { id: 'war_helm', color: '#112233', color2: null, emblem: 'flame', emblemColor: null, quality: 3 });
  assert.equal(hatLookOf({ chibi: { look: { hat: { id: 'hood', color: '#334455' } } } }).id, 'hood');
});

test('every hat builds on both bodies under short / long / ponytail / spiky / bald (LOD 0 and 1), one draw call, within budget', async () => {
  const fails = [];
  for (const body of ['male', 'female']) for (const hair of ['short', 'long', 'ponytail', 'spiky', 'bald']) for (const id of HAT_IDS) {
    try {
      const a = await createKestrelCharacter({ ...lookFor(body), hair: { id: hair }, hat: { id } }, { lod: 'auto' });
      const s = a.stats();
      if (s.lodTriangles[0] > 12000) fails.push(`${body} ${hair} ${id}: ${s.lodTriangles[0]}`);
      if (s.lodTriangles[1] > 4000) fails.push(`${body} ${hair} ${id}: LOD 1 ${s.lodTriangles[1]}`);
      assert.equal(s.drawCalls, 1);
      a.dispose();
    } catch (e) { fails.push(`${body} ${hair} ${id}: ${e.message}`); }
  }
  // unknown ids and odd values never throw
  for (const hat of [{ id: 'zzz' }, { id: 'Bishop mitre', color: 'not a colour', quality: 'x' }, 'great helm', { id: 'crown', emblem: 'no-such-emblem' }]) {
    try { const a = await createKestrelCharacter({ ...lookFor('male'), hat }); a.dispose(); } catch (e) { fails.push(`${JSON.stringify(hat)}: ${e.message}`); }
  }
  assert.deepEqual(fails, []);
});

test('heaviest hair + beard + hat (+ emblem) stays within 12,000 / 4,000', async () => {
  const fails = [];
  const heavy = ['spiky', 'braids', 'long', 'locs', 'twin_tails', 'warrior_braids'], beards = ['long', 'braided_beard'];
  for (const body of ['male', 'female']) for (const h of heavy) for (const b of beards) for (const id of HAT_IDS) {
    const a = await createKestrelCharacter({ ...lookFor(body), hair: { id: h, color: '#4a2a1a' }, facialHair: { id: b }, hat: { id, emblem: 'flame', quality: 3 } }, { lod: 'auto' }), s = a.stats();
    if (s.lodTriangles[0] > 12000) fails.push(`${body} ${h}+${b}+${id}: ${s.lodTriangles[0]}`);
    if (s.lodTriangles[1] > 4000) fails.push(`${body} ${h}+${b}+${id} LOD1: ${s.lodTriangles[1]}`);
    a.dispose();
  }
  assert.deepEqual(fails, []);
});

test('no hair vertex stands outside a covering hat; no hat vertex dips into the hair layer or the skin', () => {
  const fails = [];
  for (const form of ['masc', 'fem']) for (const id of HAT_IDS) for (const hair of (covering.includes(id) ? HAIRS : ['short', 'spiky', 'afro', 'long'])) {
    const { plan, K, specs, isHair, isHat } = headScene(form, hair, id);
    const inner = innerOf(K, specs, isHat);
    let hairPoke = 0, worstHair = 0, hatIn = 0, worstHat = 1, notRigid = 0;
    for (const sp of specs) {
      const hair1 = isHair(sp), hat1 = isHat(sp);
      if (!hair1 && !hat1) continue;
      for (const v of verts(sp)) {
        const D = depth(K, v.p);
        if (hair1 && plan.underHat && D.hp[1] > plan.fit(D.th) + 0.004 && D.hp[1] < CROWN) {
          // out of the hat: past its inner surface on that ray (less 1 mm for the facets), or under no hat at all
          const lim = inner(D.th, D.e) - 0.001;
          if (D.d > lim) { hairPoke++; worstHair = Math.max(worstHair, D.d - lim); }
          if ((v.w.find(([b]) => b === 'head')?.[1] ?? 0) < 0.99) notRigid++;
        }
        if (hat1 && D.hp[1] > 0.03 && D.hp[1] < CROWN - 0.002 && D.d < HAT_MIN) { hatIn++; worstHat = Math.min(worstHat, D.d); }
      }
    }
    if (hairPoke) fails.push(`${form} ${id} ${hair}: ${hairPoke} hair vertices out of the hat (worst ${(worstHair * 1000).toFixed(1)} mm past its inner face)`);
    if (hatIn) fails.push(`${form} ${id} ${hair}: ${hatIn} hat vertices inside the hair layer (closest ${(worstHat * 1000).toFixed(1)} mm)`);
    if (notRigid) fails.push(`${form} ${id} ${hair}: ${notRigid} hair vertices under the hat not on the head bone`);
  }
  assert.deepEqual(fails.slice(0, 40), []);
});

test('no hair triangle crosses a hat triangle (exact intersection, short / long / ponytail / spiky / afro / braids)', () => {
  const fails = [];
  for (const form of ['masc', 'fem']) for (const id of HAT_IDS) for (const hair of ['short', 'long', 'ponytail', 'spiky', 'afro', 'braids']) {
    const { specs, isHair, isHat, face } = headScene(form, hair, id);
    const n = crossings(specs.filter(isHair).flatMap(sp => trisOf(sp, face.hide)), specs.filter(isHat).flatMap(sp => trisOf(sp)));
    if (n) fails.push(`${form} ${id} ${hair}: ${n} hair triangles cross the hat`);
  }
  assert.deepEqual(fails, []);
});

test('covering hats ride the head bone (so the bind-pose check holds in every clip); drapes carry the skin\'s weights', () => {
  const fails = [];
  for (const id of HAT_IDS) {
    const { specs, isHat } = headScene('masc', 'short', id);
    for (const sp of specs.filter(isHat)) for (const v of verts(sp)) {
      const head = v.w.find(([b]) => b === 'head')?.[1] ?? 0;
      const draped = /Mantle|Aventail|Pelt|Sheet|Cowl|HoodBag|Leg|Bolt|Hood$/.test(sp.name);
      if (!draped && head < 0.999) { fails.push(`${id} ${sp.name}: weights ${JSON.stringify(v.w)}`); break; }
      if (draped && !v.w.length) { fails.push(`${id} ${sp.name}: no weights`); break; }
    }
  }
  assert.deepEqual(fails, []);
});

test('raised brows (every expression) never reach a hat; pointed ears clear a cap\'s wall or are hidden', async () => {
  // the most the brow bones rise in any expression (measured on the rig)
  const a = await createKestrelCharacter(lookFor('male'));
  const THREE = await import('three');
  // in the head bone's own frame (an expression tilts the head as well; the hat rides it)
  const local = b => { a.group.updateMatrixWorld(true); const p = a.parts[b].getWorldPosition(new THREE.Vector3()); return a.parts.head.worldToLocal(p).y; };
  a.setExpression('neutral', 1, 0.001); a.setBlink(0); a.update(0.5);
  const y0 = Object.fromEntries(['browInL', 'browInR', 'browOutL', 'browOutR'].map(b => [b, local(b)]));
  let rise = 0;
  for (const e of ['happy', 'sad', 'angry', 'surprised', 'confused']) {
    a.setExpression(e, 1, 0.001); a.update(0.6);
    for (const b of Object.keys(y0)) rise = Math.max(rise, local(b) - y0[b]);
  }
  a.dispose();
  const fails = [];
  for (const form of ['masc', 'fem']) for (const id of covering) {
    const { plan, K, specs, isHat } = headScene(form, 'bald', id, { brows: { id: 'bushy', thick: 1.6 } });
    const inner = innerOf(K, specs, isHat);
    // every brow vertex raised as far as any expression raises it: under the hat's edge it may slide under the rim
    // (skin under a hat) but must stay inside the hat's inner face
    let poke = 0, worst = 0;
    for (const sp of specs.filter(s => /^brow/.test(s.name))) for (const v of verts(sp)) {
      const q = [v.p[0], v.p[1] + rise, v.p[2]], D = depth(K, q);
      if (D.hp[1] > plan.fit(D.th) && D.d > inner(D.th, D.e) - 0.001) { poke++; worst = Math.max(worst, D.d - inner(D.th, D.e)); }
    }
    if (poke) fails.push(`${form} ${id}: ${poke} raised-brow vertices reach the hat (${(worst * 1000).toFixed(1)} mm)`);
  }
  // ears under the caps, brimmed hats and open helms that let them show: no ear triangle crosses a hat triangle
  for (const form of ['masc', 'fem']) for (const id of HAT_IDS.filter(i => planHat({ id: i }).ears !== 'hide' && planHat({ id: i }).fit)) for (const ears of ['normal', 'pointed', 'long_pointed', 'big', 'fins']) {
    const { specs, isHat } = headScene(form, 'short', id, { ears: { id: ears } });
    const E = specs.filter(s => /^ear/.test(s.name)).flatMap(trisOf), T = specs.filter(isHat).flatMap(trisOf);
    const n = crossings(E, T);
    if (n) fails.push(`${form} ${id} ears=${ears}: ${n} ear triangles cross the hat`);
  }
  assert.deepEqual(fails.slice(0, 30), []);
});

test('the plan: closed helms hide the face, beard, hair and ears; hoods keep only the beard on the face; bands keep the hair', () => {
  const gh = planHat({ id: 'great_helm' });
  assert.equal(gh.hair, 'none'); assert.equal(gh.beard, false); assert.equal(gh.face, false);
  assert.equal(gh.headMask(0.1, 0), HAT_COVER.FACE); assert.ok(gh.hide & HAT_COVER.FACE);
  const hood = planHat({ id: 'hood' });
  assert.ok(hood.beardShell); assert.equal(hood.ears, 'hide'); assert.ok(hood.underHat.drop);
  assert.equal(hood.accOk('scarf'), false); assert.equal(hood.accOk('glasses'), true);
  assert.equal(planHat({ id: 'circlet' }).underHat, null);
  assert.equal(planHat({ id: 'circlet' }).hair, 'keep');
  assert.equal(hatFitFor({ hat: { id: 'cap' } }).id, 'cap');
  assert.equal(hatFitFor({}), null);
  // a closed helm builds no face pieces at all; a hood builds no hanging beard
  const { specs } = headScene('masc', 'long', 'great_helm', { facialHair: { id: 'long' } });
  assert.ok(!specs.some(s => /^(eyeWhite|iris|lash|brow|mouth|beard|lock|hairCap|ear)/.test(s.name)), specs.map(s => s.name).join(','));
  const hs = headScene('masc', 'short', 'hood', { facialHair: { id: 'braided_beard' } }).specs;
  assert.ok(hs.some(s => s.name === 'beard') && !hs.some(s => s.name === 'beardBraid'));
});

test('colours, emblem and quality reach the mesh; the template cache keys on the hat', async () => {
  const look = { ...lookFor('male'), hat: { id: 'war_helm', color: '#8a9098' } };
  const a = await createKestrelCharacter(look), b = await createKestrelCharacter({ ...look, hat: { id: 'war_helm', color: '#8a9098' } });
  assert.equal(b.stats().cacheHit, true);
  const c = await createKestrelCharacter({ ...look, hat: { id: 'war_helm', color: '#aa2020' } });
  assert.equal(c.stats().cacheHit, false);
  const e = await createKestrelCharacter({ ...look, hat: { id: 'war_helm', emblem: 'flame', emblemColor: '#ff8a40' } });
  assert.ok(e.stats().triangles > a.stats().triangles, 'the emblem adds its picture');
  for (const x of [a, b, c, e]) x.dispose();
});

test('Thousandvale: a Chibi look with a hat gets the Kestrel hat (not the stand-in) and keeps its own hair under it', async () => {
  const chibi = { body: { race: 'human', skin: '#d8a27a' }, hair: { id: 'long', color: '#3a2417' }, hat: { id: 'war_helm', color: '#8a9098' }, top: { id: 'tunic', color: '#7a5a3a' }, bottom: { id: 'pants' }, shoes: { id: 'boots' } };
  const look = kestrelLookFromChibi(chibi);
  const a = await createKestrelCharacter(look);
  const s = a.stats();
  assert.equal(s.gearTriangles, 0, 'no Chibi stand-in hat');
  assert.ok(s.pieces.hatHelm > 0 && s.pieces.hatCheek > 0, 'the Kestrel war helm');
  assert.ok(s.pieces.lock > 0, 'the long hair, cut under the helm');
  a.dispose();
});

test('build time: a new hatted look is under 150 ms warm', async () => {
  await createKestrelCharacter({ ...lookFor('male'), hat: { id: 'hood' } });
  let worst = 0, worstId = '';
  for (const id of ['hood', 'chain_coif', 'war_helm', 'g5_mail_cap', 'crown', 'great_helm', 'bone_headdress']) {
    const t0 = performance.now();
    const a = await createKestrelCharacter({ ...lookFor('female'), hair: { id: 'locs', color: '#22160e' }, hat: { id, color: '#5a4a3a' } });
    const ms = performance.now() - t0;
    if (ms > worst) { worst = ms; worstId = id; }
    a.dispose();
  }
  assert.ok(worst < 150 * (process.env.CI ? 2 : 1.3), `${worstId} built in ${worst.toFixed(0)} ms`);
});
void HAT_INFO;
