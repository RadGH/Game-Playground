// Tabard combo sweep (O18, 2026-12-07). Every per-item check passes alone (qa-hair, qa-beard, qa-cape-cloth,
// qa-pauldron-gap, qa-hat-nape…); this one wears pieces TOGETHER — capes / cloaks, long hair, hair extras, quivers and
// weapons sheathed on the back, head items (face covers open and closed), beards, the scarf, shoulder pieces — on both
// bodies, through idle / walk / run / attack / cast / sit, and measures where they meet (tests/combo-probe.js):
//   crossing mm — one piece through another (the smaller of the two ways: what pokes through the one lying over it)
//   flicker     — two surfaces within 0.6 mm facing the same way (z-fighting)
//   standoff    — a cape held off the back (floating) compared with the same cape worn alone
//   stretch     — a swinging triangle's longest edge over its rest length; holes — blanked swinging hair triangles
// Two passes:
//   mix   — combos of every factor at once, chosen greedily so that every pair of values of the factors that touch
//           (cape × hair, cape × quiver, helm × shoulders, beard × scarf, …) is worn together at least once (as far
//           as N combos reach); seeded, so the same N gives the same combos.
//   rigid — the rigid neighbours in full: every head item × every shoulder piece (and the scarf), every cape × every
//           back item, in idle / run / attack (no hair) — cheap, so no sampling.
// Usage: node avatar-3d/tabard/tests/qa-combos.mjs [bodies] [passes] [N per body] [port]
//   env: COMBOS_JSON (default build/qa_combos.json), ONLY=<combo json list> / ONLY_FILE=<its file> (re-measure given combos), O18_OFF=1 (before)
// -> { ok, limits, classes: { 'shoulders×head': { cases, over, worst… } }, worst: [...], rows }  (tools/qa.sh key `combos`)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [bodies = 'male,female', passArg = 'mix,rigid', nArg = '160', port = '8401'] = process.argv.slice(2);
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.COMBOS_JSON || join(T, 'build', 'qa_combos.json');
const ONLY = process.env.ONLY_FILE ? JSON.parse(readFileSync(process.env.ONLY_FILE, 'utf8')) : process.env.ONLY ? JSON.parse(process.env.ONLY) : null;   // O19: ONLY_FILE = a combo list too long for an environment variable
const CLIPS = (process.env.CLIPS || 'idle,walk,run,attack,cast,sit').split(',');
// gated limits (ok = nothing over them in a gated class); everything else is reported
export const LIMITS = { mm: 3, flicker: 12, stretch: 1.8, standoffMm: 40, extraGapMm: 12 };
const D = JSON.parse(readFileSync(join(T, 'data', 'items.json'), 'utf8'));
const HAIR = JSON.parse(readFileSync(join(T, 'data', 'hair.json'), 'utf8'));
const BEARDS = JSON.parse(readFileSync(join(T, 'data', 'beards.json'), 'utf8'));

// ---- the factors
const items = slot => Object.entries(D.items).filter(([, it]) => it.slot === slot);
const shapeKey = id => [].concat(D.items[id].attach || []).map(p => { try { const b = readFileSync(join(T, 'models', 'props', p + '.glb')); const n = b.readUInt32LE(12); return JSON.stringify(JSON.parse(b.subarray(20, 20 + n)).accessors.map(x => [x.count, x.min, x.max])); } catch { return p; } }).join('|');
const distinct = slot => { const seen = new Map(); for (const [id, it] of items(slot)) { if (!it.attach) continue; const k = shapeKey(id); if (!seen.has(k)) seen.set(k, id); } return [...seen.values()]; };
const HEADS = distinct('head'), SHOULDERS = distinct('shoulders'), CAPES = items('back').map(([id]) => id);
const LONG = Object.entries(HAIR.styles).filter(([, s]) => (s.pieces || []).some(p => (p.length || 0) >= 0.14 || /knot|fins/.test(p.type || p.kind))).map(([id]) => id);
const BEARD_IDS = Object.entries(BEARDS.styles).filter(([, s]) => s.pieces.length).map(([id]) => id);
const EXTRAS = Object.keys(BEARDS.extras).filter(k => k !== '_doc');
const GEAR = ['wpn_quiver_fletcher', 'wpn_quiver_hunt', 'wpn_quiver_wicker', 'sheathe:wpn_gsword_highland', 'sheathe:staff_oak', 'sheathe:bow_horn', 'sheathe:wpn_spear_partisan', 'sheathe:wpn_xbow_stirrup'];
const PROPS = JSON.parse(readFileSync(join(T, 'data', 'props.json'), 'utf8')).props;
const OPENS = new Set(Object.entries(D.items).filter(([, it]) => { if (it.slot !== 'head') return false; const c = it.face || PROPS[[].concat(it.attach || [])[0]]?.face; return c && c.kind !== 'fixed' && c.open && c.part; }).map(([id]) => id));
const FACTORS = {
  back: [null, ...CAPES], hair: ['short', ...LONG], extra: [null, ...EXTRAS], gear: [null, ...GEAR],
  head: [null, ...HEADS.flatMap(h => [h])], open: [false, true], beard: [null, ...BEARD_IDS], neck: [null, 'scarf_farm_knit'], shoulders: [null, ...SHOULDERS],
};
const TOUCH = [['back', 'hair'], ['back', 'extra'], ['back', 'gear'], ['back', 'head'], ['back', 'beard'], ['back', 'neck'], ['back', 'shoulders'],
  ['hair', 'gear'], ['hair', 'shoulders'], ['hair', 'neck'], ['extra', 'gear'], ['gear', 'shoulders'], ['gear', 'head'], ['head', 'neck'],
  ['head', 'shoulders'], ['beard', 'neck'], ['beard', 'shoulders'], ['neck', 'shoulders'], ['head', 'open']];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function sampleMix(n, seed) {
  const R = rng(seed), un = new Set(); for (const [a, b] of TOUCH) for (const x of FACTORS[a]) for (const y of FACTORS[b]) un.add(`${a}=${x}|${b}=${y}`);
  const total = un.size, out = [];
  const pick = l => l[Math.floor(R() * l.length)];
  const keysOf = c => TOUCH.map(([a, b]) => `${a}=${c[a]}|${b}=${c[b]}`);
  for (let k = 0; k < n; k++) {
    let best = null, bs = -1;
    for (let t = 0; t < 40; t++) {
      const c = Object.fromEntries(Object.entries(FACTORS).map(([f, l]) => [f, pick(l)]));
      const s = keysOf(c).filter(x => un.has(x)).length; if (s > bs) { bs = s; best = c; }
    }
    for (const x of keysOf(best)) un.delete(x);
    if (!OPENS.has(best.head)) best.open = false;
    out.push(best);
  }
  return { combos: out, coverage: +(1 - un.size / total).toFixed(3) };
}
const BACK_SHAPES = [...new Map(CAPES.map(id => [shapeKey(id), id])).values()];
const rigidCombos = () => [
  ...HEADS.flatMap(h => [...SHOULDERS.map(s => ({ head: h, shoulders: s })), { head: h, neck: 'scarf_farm_knit' }, ...(OPENS.has(h) ? [{ head: h, open: true, neck: 'scarf_farm_knit' }] : [])]),
  ...SHOULDERS.map(s => ({ shoulders: s, neck: 'scarf_farm_knit' })),
  ...CAPES.flatMap(b => GEAR.map(g => ({ back: b, gear: g }))),
  ...BACK_SHAPES.flatMap(b => [...HEADS.map(h => ({ back: b, head: h })), ...SHOULDERS.map(s => ({ back: b, shoulders: s })), { back: b, neck: 'scarf_farm_knit' }]),
];
function comboId(c) { return Object.entries(c).filter(([k, v]) => v && k !== 'clips').map(([k, v]) => `${k}=${v}`).join(',') || 'bare'; }

// ---- run
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
if (process.env.PROFILE) { await page.addInitScript(() => { window.__o18prof = 1; }); page.on('console', m => { if (m.text().startsWith('O18PROF')) console.log(m.text()); }); }
if (process.env.O18_OFF) await page.addInitScript(() => { window.__tabardO18Off = 1; });
if (process.env.KNOBS) await page.addInitScript(k => Object.assign(window, JSON.parse(k)), process.env.KNOBS);   // experiments: page switches
const rows = [], meta = {};
const N = +nArg;
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.evaluate(async () => { window.__probe = await import('/avatar-3d/tabard/tests/combo-probe.js'); window.__tabard.__freeze = true; });
  const runs = [];
  if (ONLY) runs.push(['only', ONLY.filter(c => !c.body || c.body === body), CLIPS]);
  else {
    if (passArg.includes('mix')) { const s = sampleMix(N, 18 + (body === 'female' ? 1 : 0)); meta[body] = { mixCoverage: s.coverage, mix: s.combos.length }; runs.push(['mix', s.combos, CLIPS]); }
    if (passArg.includes('rigid')) { const rc = rigidCombos(); meta[body] = { ...(meta[body] || {}), rigid: rc.length }; runs.push(['rigid', rc, ['idle', 'run', 'attack']]); }
  }
  // the same cape alone: its standoff to compare with (floating)
  const base = {};
  for (const cape of CAPES) base[cape] = await one(page, { back: cape }, ['idle', 'run'], true);
  for (const [pass, combos, clips] of runs) {
    let k = 0;
    for (const c of combos) {
      const r = await one(page, c, clips, pass === 'rigid');
      rows.push({ body, pass, id: comboId(c), combo: c, ...summarise(r, c.back ? base[c.back] : null) });
      if (++k % 25 === 0) console.log('…', body, pass, k, '/', combos.length);
    }
  }
}
async function one(page, c, clips, rigid) {
  return page.evaluate(async ([c, clips, rigid]) => {
    const P = window.__probe, Tb = window.__tabard, a = Tb.actors[0], tm = { equip: 0, step: 0, measure: 0 }; let t0 = performance.now();
    a.sheathe(false);
    const gear = c.gear || '', sh = gear.startsWith('sheathe:') ? gear.slice(8) : null;
    await a.equip('offhand', !sh && gear ? gear : null);
    await a.equip('mainhand', sh);
    for (const s of ['head', 'shoulders', 'back', 'neck']) if ((a.worn[s] || null) !== (c[s] || null)) await a.equip(s, c[s] || null);
    await a.setDisplay({ faceOpen: !!c.open });
    const want = { hair: { id: rigid ? 'none' : (c.hair || 'short'), color: '#5a3a22' }, facialHair: { id: c.beard || 'none' }, hairExtra: { id: c.extra || 'none', color: '#d9a441' } };
    if (JSON.stringify(a.__o18look) !== JSON.stringify(want)) { await a.setLook({ ...(a.look || {}), ...want }); a.__o18look = want; }
    await a.layers.hair.ready;
    if (sh) a.sheathe(true);
    P.keepRest(a);
    const out = {}; tm.equip = performance.now() - t0;
    for (const clip of clips) {
      a._mixer.stopAllAction(); if (!a.play(clip, 0)) throw new Error('no clip ' + clip);
      a._mixer.setTime(0); a.layers.hair.settle(); for (const c of a.debugCloths()) c.reset();
      const moments = [];
      for (const [n, at] of [[40, 'a'], [35, 'b']]) {
        t0 = performance.now(); for (let i = 0; i < n; i++) a.update(1 / 60); tm.step += performance.now() - t0;
        t0 = performance.now(); moments.push(P.measure(a, Tb.data, { flicker: true })); tm.measure += performance.now() - t0;
      }
      out[clip] = moments;
    }
    if (window.__o18prof) console.log('O18PROF', JSON.stringify(tm));
    return out;
  }, [c, clips, rigid]);
}
function cls(p) { return [p.ac, p.bc].sort().join('×'); }
function summarise(r, base) {
  const pairs = {}, flags = [];
  let worstMm = 0, worstAt = null, flick = 0, stretch = 1, holes = 0, gapUp = 0, exGap = 0;
  for (const [clip, ms] of Object.entries(r)) for (const m of ms) {
    for (const p of m.pairs) {
      const k = `${cls(p)}:${p.a}×${p.b}`;
      const e = pairs[k] || (pairs[k] = { cls: cls(p), a: p.a, b: p.b, mm: 0, flick: 0, clip: null, edges: 0 });
      if (p.mm > e.mm) { e.mm = p.mm; e.clip = clip; e.big = p.big; e.edges = p.edges; e.at = p.at; }
      e.flick = Math.max(e.flick, p.flick);
    }
    for (const [, s] of Object.entries(m.stretch)) stretch = Math.max(stretch, s.worst);
    holes = Math.max(holes, m.holes);
    if (m.extraGap != null) exGap = Math.max(exGap, m.extraGap);
    if (m.gap && base?.[clip]?.[0]?.gap && clip === 'idle') gapUp = Math.max(gapUp, m.gap.p50 - base[clip][0].gap.p50);
  }
  const list = Object.values(pairs).filter(e => e.mm > 0.5 || e.flick > 0).sort((a, b) => b.mm - a.mm);
  for (const e of list) { if (e.mm > worstMm) { worstMm = e.mm; worstAt = e; } flick = Math.max(flick, e.flick); }
  return { worstMm: +worstMm.toFixed(1), worst: worstAt && `${worstAt.a}×${worstAt.b}@${worstAt.clip}`, pairs: list, flick, stretch: +stretch.toFixed(2), holes, gapUp: Math.round(gapUp), extraGap: +exGap.toFixed(1) };
}

// ---- report
const classes = {};
for (const r of rows) for (const p of r.pairs) {
  const c = classes[p.cls] || (classes[p.cls] = { cases: 0, over: 0, worstMm: 0, flickCases: 0, worst: null, mmSum: 0 });
  c.cases++; c.mmSum += p.mm; if (p.mm > LIMITS.mm) c.over++; if (p.flick > LIMITS.flicker) c.flickCases++;
  if (p.mm > c.worstMm) { c.worstMm = p.mm; c.worst = `${r.body} ${r.id} :: ${p.a}×${p.b}@${p.clip}`; }
}
for (const c of Object.values(classes)) { c.meanMm = +(c.mmSum / c.cases).toFixed(1); delete c.mmSum; }
// gated: the classes O18 fixed (others are reported, with the numbers to beat next)
// The gate (a full run only: both bodies, mix + rigid, the default N): per class, how many combos have a crossing over
// LIMITS.mm, against data/qa/combo-ceilings.json — the counts measured once the O18 rules were in. A run may come in at
// most 10 % (+3) over a ceiling; a change that brings a class back (or a new class) fails. Plus the counts of stretched
// cloth / hair, capes held off the back and hair extras off the hair. WRITE_CEIL=1 writes the ceilings from this run.
// S5 (2026-12-11): gearAtRest = combos where a cape goes through a quiver / a weapon on the back while standing or sitting
// (idle, sit) — back gear is seated over the hanging cape now (before S5: 124 of 5,402; after: 3)
const count = {}, extra = { stretch: 0, gapUp: 0, extraGap: 0, gearAtRest: 0 };
for (const r of rows) {
  if (r.pairs.some(p => p.cls === 'back×backgear' && p.mm > LIMITS.mm && (p.clip === 'idle' || p.clip === 'sit'))) extra.gearAtRest++;
  const seen = new Set(); for (const p of r.pairs) if (p.mm > LIMITS.mm) seen.add(p.cls);
  for (const k of seen) count[k] = (count[k] || 0) + 1;
  if (r.stretch > LIMITS.stretch) extra.stretch++; if (r.gapUp > LIMITS.standoffMm) extra.gapUp++; if (r.extraGap > LIMITS.extraGapMm) extra.extraGap++;
}
const CEIL_PATH = join(T, 'data', 'qa', 'combo-ceilings.json');
const full = !ONLY && bodies === 'male,female' && passArg === 'mix,rigid' && nArg === '160';
if (process.env.WRITE_CEIL && full) writeFileSync(CEIL_PATH, JSON.stringify({ _doc: 'tests/qa-combos.mjs (O18): per class, combos (both bodies, mix 160 + rigid) with a crossing over 3 mm, and counts of stretched / floating; a run may be at most 10 % (+3) over', crossings: count, ...extra }, null, 1));
let CEIL = null; try { CEIL = JSON.parse(readFileSync(CEIL_PATH, 'utf8')); } catch { /* no ceilings yet */ }
const over = (n, c) => n > Math.floor((c || 0) * 1.1) + 3;
const bad = !full || !CEIL ? [] : [...Object.entries(count).filter(([k, n]) => over(n, CEIL.crossings[k])).map(([k, n]) => `${k} ${n} (ceiling ${CEIL.crossings[k] || 0})`),
  ...Object.entries(extra).filter(([k, n]) => over(n, CEIL[k])).map(([k, n]) => `${k} ${n} (ceiling ${CEIL[k] || 0})`)];
const rep = {
  _doc: 'tests/qa-combos.mjs (O18): pieces worn together, both bodies, idle/walk/run/attack/cast/sit (rigid pass: idle/run/attack). Pair mm = the smaller of the two ways one part goes through another (tests/combo-probe.js); flick = points within 0.6 mm of a same-facing surface; gapUp = cape standoff (idle median) over the same cape alone; stretch = longest swinging edge / rest; holes = blanked swinging hair triangles.',
  ok: full && !!CEIL && bad.length === 0, over: bad, counts: count, ...extra, limits: LIMITS, clips: CLIPS, meta, cases: rows.length,
  classes: Object.fromEntries(Object.entries(classes).sort((a, b) => b[1].over - a[1].over)),
  worst: [...rows].sort((a, b) => b.worstMm - a.worstMm).slice(0, 40).map(r => ({ body: r.body, id: r.id, combo: r.combo, worstMm: r.worstMm, worst: r.worst })),
  other: { stretch: [...rows].sort((a, b) => b.stretch - a.stretch).slice(0, 8).map(r => [r.body, r.id, r.stretch]), gapUp: [...rows].sort((a, b) => b.gapUp - a.gapUp).slice(0, 8).map(r => [r.body, r.id, r.gapUp]), extraGap: [...rows].sort((a, b) => b.extraGap - a.extraGap).slice(0, 8).map(r => [r.body, r.id, r.extraGap]), holes: [...rows].sort((a, b) => b.holes - a.holes).slice(0, 8).map(r => [r.body, r.id, r.holes]), flicker: [...rows].sort((a, b) => b.flick - a.flick).slice(0, 8).map(r => [r.body, r.id, r.flick]) },
  rows,
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(rep, null, 1));
console.log('combos:', rep.ok ? `WITHIN CEILINGS (${rows.length} combos)` : full ? (CEIL ? 'OVER: ' + bad.join(', ') : 'no ceilings (WRITE_CEIL=1)') : `partial run (${rows.length} combos; the gate needs the full run)`, '-', Object.entries(rep.classes).slice(0, 12).map(([k, c]) => `${k} ${c.over}/${c.cases} worst ${c.worstMm}mm`).join('; '));
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
