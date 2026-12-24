// Phaseglass levels: reading the level file, the starting state of a level, which levels are open. Pure.
import { FIELD, MAX_EMITTERS, MAX_TARGETS, emitters, clampSource, canMove, canTune, canHue, families, mirrorSide, mirrorDist, driftReach } from './field.js';
export const MAX_LIGHTS = 6;                                       // the lights the picture can draw (render/shaders.js uSrc)

/** The state a level starts in: every light at its listed spot, unflipped unless the level says so. */
export function startState(level) {
  return { t: 0, sources: level.sources.map(s => ({ x: s.x, y: s.y, flip: !!s.flip, pitch: s.pitch || 0, tone: s.tone || 0 })) };
}

/** The state the level file lists as one known answer (the hint and the tests use it). */
export function answerState(level) {
  return { t: 0, sources: level.sources.map((s, i) => { const a = level.answer?.[i] || {}; return { x: a.x ?? s.x, y: a.y ?? s.y, flip: a.flip ?? !!s.flip, pitch: a.pitch ?? s.pitch ?? 0, tone: a.tone ?? s.tone ?? 0 }; }) };
}

/** Problems with a level's data (an empty list = fine). */
export function levelProblems(level) {
  const out = [], bad = m => out.push(`${level.id || '?'}: ${m}`);
  if (!level.id || !level.name) bad('needs an id and a name');
  if (!Array.isArray(level.sources) || !level.sources.length) bad('needs lights');
  if (!Array.isArray(level.targets) || !level.targets.length) bad('needs targets');
  if ((level.targets || []).length > MAX_TARGETS) bad(`more than ${MAX_TARGETS} targets`);
  if ((level.sources || []).length > MAX_LIGHTS) bad(`more than ${MAX_LIGHTS} lights`);
  const two = families(level) === 2;
  // R4 — drift: a piece that moves by itself goes round a circle or to and fro on a line, in whole seconds, and stays on the field
  const driftBad = dr => !dr ? null : !['orbit', 'sway'].includes(dr.kind) ? `drift "${dr.kind}"` : !(Number.isInteger(dr.period) && dr.period >= 4 && dr.period <= 40) ? 'a drift takes a whole number of seconds, 4 to 40' : !(driftReach(dr) > 0 && driftReach(dr) <= 2.4) ? 'a drift reaches up to 2.4 units' : null;
  if (level.breath && !(Number.isInteger(level.breath.period) && level.breath.period >= 4 && level.breath.amp > 0 && level.breath.amp <= 0.2)) bad('breath: a whole number of seconds and at most a fifth of the spacing');
  if ([...(level.sources || []), ...(level.targets || [])].filter(d => d.drift).length > 4) bad('more than 4 pieces that drift (the picture draws four paths)');
  for (const [i, s] of (level.sources || []).entries()) {
    if (![0, 1, 2].includes(s.tone || 0) || (!two && s.tone)) bad(`light ${i}: colour "${s.tone}"`);
    if (s.hues && !(two && canHue(s) && s.hues.every(h => [0, 1, 2].includes(h)) && s.hues.includes(s.tone || 0))) bad(`light ${i}: hues must be colours of a two-colour level with its starting colour among them`);
    if (s.hues && (s.flips || s.tunes)) bad(`light ${i}: a tap does one thing to a light`);
    if (level.answer?.[i]?.tone != null && level.answer[i].tone !== (s.tone || 0) && !(s.hues || []).includes(level.answer[i].tone)) bad(`light ${i}: the listed answer needs a colour it cannot take`);
    if (!['free', 'rail', 'ring', 'fixed'].includes(s.move)) bad(`light ${i}: move "${s.move}"`);
    if (driftBad(s.drift)) bad(`light ${i}: ${driftBad(s.drift)}`);
    if (s.drift && s.move === 'rail') bad(`light ${i}: a rail light does not drift`);
    if (s.drift && (Math.abs(s.x) + driftReach(s.drift) > FIELD.maxX + 1e-6 || Math.abs(s.y) + driftReach(s.drift) > FIELD.maxY + 1e-6)) bad(`light ${i}: its path leaves the field`);
    if (s.move === 'rail' && !(Array.isArray(s.rail) && s.rail.length === 4)) bad(`light ${i}: a rail light needs rail [x1, y1, x2, y2]`);
    if (s.tunes && !(canTune(s) && s.tunes.every(Number.isInteger) && s.tunes.includes(s.pitch || 0))) bad(`light ${i}: tunes must be whole steps with its starting pitch among them`);
    if (s.tunes && s.flips) bad(`light ${i}: a tap either turns a light or tunes it, not both`);
    if (Math.abs(s.pitch || 0) > 2 || (s.tunes || []).some(p => Math.abs(p) > 2)) bad(`light ${i}: pitch beyond two steps`);
    if (canMove(s)) { const [x, y] = clampSource(s, s.x, s.y, level.mirrors); if (Math.hypot(x - s.x, y - s.y) > 1e-6) bad(`light ${i} does not start where it may be`); }
    if (Math.abs(s.x) > FIELD.w / 2 || Math.abs(s.y) > FIELD.h / 2) bad(`light ${i} is off the field`);
    for (const m of level.mirrors || []) {
      if (mirrorDist(s.x, s.y, m) - driftReach(s.drift) < 0.2) bad(`light ${i} starts on or behind a mirror`);
      if (s.rail && (mirrorDist(s.rail[0], s.rail[1], m) < 0.2 || mirrorDist(s.rail[2], s.rail[3], m) < 0.2)) bad(`light ${i}: its rail crosses a mirror`);
    }
    const a = level.answer?.[i];
    if (a && a.pitch != null && a.pitch !== (s.pitch || 0) && !(s.tunes || []).includes(a.pitch)) bad(`light ${i}: the listed answer needs a pitch it cannot be tuned to`);
    if (a && s.move === 'free' && a.x != null) { const [x, y] = clampSource(s, a.x, a.y, level.mirrors); if (Math.hypot(x - a.x, y - a.y) > 1e-3) bad(`light ${i}: the listed answer is not somewhere it may be`); }
  }
  for (const [i, t] of (level.targets || []).entries()) {
    if (!['bright', 'still'].includes(t.want)) bad(`target ${i}: want "${t.want}"`);
    if (![0, 1, 2].includes(t.tone || 0) || (!two && t.tone)) bad(`target ${i}: colour "${t.tone}"`);
    if (Math.abs(t.x) + driftReach(t.drift) > FIELD.maxX || Math.abs(t.y) + driftReach(t.drift) > FIELD.maxY) bad(`target ${i} is off the field`);
    if (driftBad(t.drift)) bad(`target ${i}: ${driftBad(t.drift)}`);
    for (const m of level.mirrors || []) if (mirrorSide(t.x, t.y, m) <= 0 || mirrorDist(t.x, t.y, m) < driftReach(t.drift)) bad(`target ${i} is behind a mirror`);
  }
  if (level.sources && level.targets && emitters(level, startState(level), 99).length > MAX_EMITTERS) bad(`more than ${MAX_EMITTERS} lights and mirror images`);
  return out;
}

/** Flat list of levels in play order, each with its chapter and its number in it. */
export function flatten(book) {
  const out = [];
  for (const [c, ch] of book.chapters.entries()) for (const [i, lv] of (ch.levels || []).entries()) out.push({ ...lv, chapter: ch.id, chapterName: ch.name, chapterNo: c + 1, no: i + 1, of: ch.levels.length });
  return out;
}

/**
 * Open levels: everything solved, the first unsolved one, and the one after it (so nobody is ever stuck on one puzzle).
 * `solved` = a Set or array of level ids.
 */
export function openLevels(levels, solved) {
  const done = solved instanceof Set ? solved : new Set(solved || []);
  const open = new Set();
  let spare = 2;
  for (const lv of levels) {
    if (done.has(lv.id)) { open.add(lv.id); continue; }
    if (spare > 0) { open.add(lv.id); spare--; }
  }
  return open;
}

/** The level to play next: the first open one that is not solved, else the last one. */
export function nextUnsolved(levels, solved) {
  const done = solved instanceof Set ? solved : new Set(solved || []);
  return levels.find(l => !done.has(l.id)) || levels[levels.length - 1] || null;
}
