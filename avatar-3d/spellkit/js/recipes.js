// Spell presentation recipes (data/recipes.json): how a spell LOOKS and SOUNDS, kept apart from what it does.
// Pure: no three.js, no DOM — a game, the recipe range page and the Node tests all use it.
//
//   validateRecipes(doc, { visuals, glyphs, sounds })  → [problem text…]   (empty = good)
//   loadRecipes(doc, ctx)                             → { recipes: { id: recipe }, list, errors }
//   recipeTimeline(recipe, { distance })              → [{ step, at, sound?, … }] in time order
//   recipeIconSpec(iconKit, recipe, { cls, … })        → an Icon Kit spec for the spell's button
//
// ctx: `visuals` = the Spell Kit visuals map (spell-visuals.json .visuals), `glyphs` = a Set / array of Icon Kit glyph
// ids, `sounds` = a Set / array of Sound Lab ids. Leave one out to skip those checks.
// The look rules come from game-standards §14 / lessons rule 80: a wind-up of at least 0.25 s with its own cue, the
// impact drawn at the spell's TRUE size (a ground spell's impact radius = its marker radius), a linger of at least
// 1.3 s, and a sound for the wind-up, the release and the impact.

export const FORMAT = 'spell-recipe/1';
export const DELIVERIES = Object.freeze(['projectile', 'ground', 'storm']);   // storm (2026-12-04): a cloud / sky rift over the area raining pieces
/** how a storm's pieces come down: `even` = all over the circle on the kit's own spots (the damage is the whole circle
 *  every `tick` s — Blizzard); `marked` = each piece on its own spot with its own short mark first (the consumer's
 *  rules decide where — Meteor Storm) */
export const STORM_DROPS = Object.freeze(['even', 'marked']);
export const IMPACT_SHAPES = Object.freeze(['disc', 'ring', 'point']);
export const MARKER_KINDS = Object.freeze(['valid', 'invalid', 'friendly', 'hostile', 'neutral']);
export const MIN_WINDUP = 0.25;
export const MIN_LINGER = 1.3;
export const MAX_SHAKE = 0.6;
/** steps that must have a sound cue */
export const CUED = Object.freeze(['windup', 'release', 'impact']);

const asSet = v => (v == null ? null : v instanceof Set ? v : new Set(Array.isArray(v) ? v : Object.keys(v)));
const num = v => typeof v === 'number' && Number.isFinite(v);

/** Every problem with a recipe document, in plain words ("fireball: wind-up 0.1 s is under 0.25 s"). */
export function validateRecipes(doc, ctx = {}) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['the recipe file is not an object'];
  if (doc.format !== FORMAT) errs.push(`format is "${doc.format}", expected "${FORMAT}"`);
  if (!doc.recipes || typeof doc.recipes !== 'object' || !Object.keys(doc.recipes).length) { errs.push('no recipes'); return errs; }
  const visuals = ctx.visuals || null, glyphs = asSet(ctx.glyphs), sounds = asSet(ctx.sounds);
  const vis = (id, at, phase) => {
    if (!id) { errs.push(`${at}: no visual`); return; }
    if (!visuals) return;
    const v = visuals[id];
    if (!v) { errs.push(`${at}: visual "${id}" is not in the Spell Kit visuals`); return; }
    if (phase && !hasPhase(visuals, id, phase)) errs.push(`${at}: visual "${id}" has no ${phase} layers`);
  };
  const snd = (id, at) => { if (id != null && sounds && !sounds.has(id)) errs.push(`${at}: sound "${id}" is not a Sound Lab id`); };
  for (const [id, r] of Object.entries(doc.recipes)) {
    const at = id;
    if (!r || typeof r !== 'object') { errs.push(`${at}: not an object`); continue; }
    if (!/^[a-z][a-z0-9_]*$/.test(id)) errs.push(`${at}: id must be lower_snake_case`);
    if (!r.name) errs.push(`${at}: no name`);
    if (!DELIVERIES.includes(r.delivery)) errs.push(`${at}: delivery "${r.delivery}" must be one of ${DELIVERIES.join(', ')}`);
    // the button picture
    if (!r.icon?.glyph) errs.push(`${at}: no icon glyph`);
    else if (glyphs && !glyphs.has(r.icon.glyph)) errs.push(`${at}: icon glyph "${r.icon.glyph}" is not an Icon Kit glyph`);
    // wind-up
    const w = r.windup || {};
    if (!r.windup) errs.push(`${at}: no wind-up`);
    else {
      vis(w.visual, `${at} wind-up`, 'windup');
      if (!num(w.seconds) || w.seconds < MIN_WINDUP) errs.push(`${at}: wind-up ${w.seconds ?? '?'} s is under ${MIN_WINDUP} s`);
    }
    // travel or marker
    if (r.delivery === 'projectile') {
      const p = r.projectile;
      if (!p) errs.push(`${at}: a projectile spell needs a projectile`);
      else {
        vis(p.visual, `${at} projectile`, 'travel');
        if (!num(p.speed) || p.speed <= 0) errs.push(`${at}: projectile speed must be above 0`);
        snd(p.sound, `${at} projectile`);
      }
      if (r.marker) errs.push(`${at}: a projectile spell has no ground marker (use delivery "ground")`);
    } else if (r.delivery === 'ground') {
      const m = r.marker;
      if (!m) errs.push(`${at}: a ground spell needs a marker`);
      else {
        if (m.shape !== 'circle') errs.push(`${at}: marker shape "${m.shape}" (only circle for now)`);
        if (!num(m.radius) || m.radius <= 0) errs.push(`${at}: marker radius must be above 0`);
        if (!num(m.seconds) || m.seconds < MIN_WINDUP) errs.push(`${at}: marker shows ${m.seconds ?? '?'} s, under ${MIN_WINDUP} s — too short to read`);
        if (m.kind != null && !MARKER_KINDS.includes(m.kind)) errs.push(`${at}: marker kind "${m.kind}"`);
        snd(m.sound, `${at} marker`);
      }
      if (r.projectile) errs.push(`${at}: a ground spell has no projectile (use delivery "projectile")`);
    } else if (r.delivery === 'storm') {
      // a sky storm: the cloud / rift and the falling pieces ARE the spell (no flat ground show) — its storm block
      // gives the true radius and how long it lasts; the ground keeps only a faint rim (the visual's own layers)
      const S = r.storm;
      if (!S) errs.push(`${at}: a storm spell needs a storm block`);
      else {
        vis(S.visual, `${at} storm`, 'storm');
        if (visuals && visuals[S.visual] && !hasCloud(visuals, S.visual)) errs.push(`${at}: storm visual "${S.visual}" has no cloud layer (a sky storm rains from something)`);
        if (!num(S.radius) || S.radius <= 0) errs.push(`${at}: storm radius must be above 0`);
        if (!num(S.seconds) || S.seconds < MIN_LINGER) errs.push(`${at}: storm lasts ${S.seconds ?? '?'} s, under ${MIN_LINGER} s`);
        if (!STORM_DROPS.includes(S.drops)) errs.push(`${at}: storm drops "${S.drops}" must be one of ${STORM_DROPS.join(', ')}`);
        if (S.drops === 'even' && (!num(S.tick) || S.tick <= 0)) errs.push(`${at}: an even storm needs tick (seconds between its hits)`);
        if (S.drops === 'marked') {
          const P = S.pieces || {};
          if (!num(P.count) || P.count < 1) errs.push(`${at}: a marked storm needs pieces.count`);
          if (!num(P.warn) || P.warn < MIN_WINDUP) errs.push(`${at}: each piece's mark shows ${P.warn ?? '?'} s, under ${MIN_WINDUP} s — too short to dodge`);
          if (!num(P.radius) || P.radius <= 0 || P.radius >= S.radius) errs.push(`${at}: a piece's blast radius must be above 0 and under the storm's`);
          snd(P.sound, `${at} pieces`);
        }
        if (S.shake != null && (!num(S.shake) || S.shake < 0 || S.shake > MAX_SHAKE)) errs.push(`${at}: shake ${S.shake} must be 0–${MAX_SHAKE}`);
        if (!S.sound) errs.push(`${at}: no storm sound`); else snd(S.sound, `${at} storm`);
      }
      if (r.projectile || r.marker) errs.push(`${at}: a storm spell has no projectile or single marker (its pieces carry their own)`);
    }
    if (r.delivery === 'storm') {
      for (const k of ['windup', 'release']) { const s2 = r[k]?.sound; if (!s2) errs.push(`${at}: no ${k} sound`); else snd(s2, `${at} ${k}`); }
      continue;
    }
    // impact at the true size
    const i = r.impact;
    if (!i) errs.push(`${at}: no impact`);
    else {
      vis(i.visual, `${at} impact`, 'impact');
      if (!num(i.radius) || i.radius <= 0) errs.push(`${at}: impact radius must be above 0`);
      if (i.shape != null && !IMPACT_SHAPES.includes(i.shape)) errs.push(`${at}: impact shape "${i.shape}"`);
      if (r.delivery === 'ground' && r.marker && num(i.radius) && i.radius !== r.marker.radius) errs.push(`${at}: impact radius ${i.radius} m differs from the marker's ${r.marker.radius} m — draw the TRUE size`);
      if (i.shake != null && (!num(i.shake) || i.shake < 0 || i.shake > MAX_SHAKE)) errs.push(`${at}: shake ${i.shake} must be 0–${MAX_SHAKE}`);
    }
    // linger
    const l = r.linger;
    if (!l) errs.push(`${at}: no linger (a cooldown spell leaves a mark for at least ${MIN_LINGER} s)`);
    else {
      vis(l.visual, `${at} linger`, 'linger');
      if (!num(l.seconds) || l.seconds < MIN_LINGER) errs.push(`${at}: linger ${l.seconds ?? '?'} s is under ${MIN_LINGER} s`);
      if (l.radius != null && i && num(i.radius) && l.radius !== i.radius) errs.push(`${at}: linger radius ${l.radius} m differs from the impact's ${i.radius} m`);
      snd(l.sound, `${at} linger`);
    }
    // sound cues
    const step = { windup: r.windup, release: r.release, impact: r.impact };
    for (const k of CUED) {
      const s = step[k]?.sound;
      if (!s) errs.push(`${at}: no ${k} sound`);
      else snd(s, `${at} ${k}`);
    }
  }
  return errs;
}

/** a visual (following `ref`) has layers for this phase */
function hasPhase(visuals, id, phase, depth = 0) {
  const v = visuals[id];
  if (!v || depth > 4) return false;
  const p = v[phase];
  if (Array.isArray(p) ? p.length : p && (Array.isArray(p.layers) ? p.layers.length : typeof p === 'object')) return true;
  return v.ref ? hasPhase(visuals, v.ref, phase, depth + 1) : false;
}

/** the visual's storm layers hold a cloud (the sky part of a sky storm) */
function hasCloud(visuals, id, depth = 0) {
  const v = visuals[id];
  if (!v || depth > 4) return false;
  if ((v.storm?.layers || []).some(L => L.type === 'cloud')) return true;
  return v.ref ? hasCloud(visuals, v.ref, depth + 1) : false;
}

/** Validate, then hand back the recipes with their id filled in. `errors` non-empty = do not trust them. */
export function loadRecipes(doc, ctx = {}) {
  const errors = validateRecipes(doc, ctx);
  const recipes = {};
  for (const [id, r] of Object.entries(doc?.recipes || {})) recipes[id] = Object.freeze({ id, ...r });
  return { recipes, list: Object.values(recipes), errors };
}

/**
 * When each piece plays, from the moment the key is pressed (seconds). `distance`: hand to target in metres (a
 * projectile's flight time = distance / speed). Steps: windup, release, travel | marker, impact, linger, end.
 * A game plays the steps (and their `sound`) and applies its own rules at `impact`.
 */
export function recipeTimeline(r, { distance = 8 } = {}) {
  const out = [];
  const w = r.windup?.seconds ?? MIN_WINDUP;
  out.push({ step: 'windup', at: 0, seconds: w, visual: r.windup?.visual, sound: r.windup?.sound || null });
  out.push({ step: 'release', at: w, sound: r.release?.sound || null });
  let hit = w;
  if (r.delivery === 'storm') {
    // the storm opens at the release; even storms hit every `tick` s, marked ones drop a piece every seconds/count s,
    // each landing its mark's `warn` s after the mark
    const S = r.storm || {}, sec = S.seconds ?? 0;
    out.push({ step: 'storm', at: w, seconds: sec, radius: S.radius, visual: S.visual, drops: S.drops, sound: S.sound || null });
    if (S.drops === 'even') for (let t = S.delay ?? 0.3; t <= sec + 1e-6; t += S.tick) out.push({ step: 'tick', at: +(w + t).toFixed(3), radius: S.radius });
    else {
      const P = S.pieces || {}, n = P.count || 1, every = (sec - (P.warn || 0)) / n;
      for (let i = 0; i < n; i++) {
        const m = w + (S.delay ?? 0.3) + i * every;
        out.push({ step: 'mark', at: +m.toFixed(3), seconds: P.warn, radius: P.radius, i, sound: P.sound || null });
        out.push({ step: 'piece', at: +(m + (P.warn || 0)).toFixed(3), radius: P.radius, i });
      }
    }
    out.sort((a, b) => a.at - b.at);
    out.push({ step: 'end', at: +(w + sec).toFixed(3) });
    return out;
  }
  if (r.delivery === 'projectile') {
    const fly = Math.max(0.05, distance / (r.projectile?.speed || 1));
    out.push({ step: 'travel', at: w, seconds: +fly.toFixed(3), visual: r.projectile?.visual, speed: r.projectile?.speed, sound: r.projectile?.sound || null });
    hit = w + fly;
  } else {
    const m = r.marker || {};
    out.push({ step: 'marker', at: w, seconds: m.seconds ?? 0, radius: m.radius, kind: m.kind || 'hostile', sound: m.sound || null });
    hit = w + (m.seconds ?? 0);
  }
  out.push({ step: 'impact', at: +hit.toFixed(3), radius: r.impact?.radius, shape: r.impact?.shape || 'disc', visual: r.impact?.visual, shake: r.impact?.shake ?? 0, sound: r.impact?.sound || null });
  const ls = r.linger?.seconds ?? 0;
  out.push({ step: 'linger', at: +hit.toFixed(3), seconds: ls, radius: r.linger?.radius ?? r.impact?.radius, visual: r.linger?.visual, sound: r.linger?.sound || null });
  out.push({ step: 'end', at: +(hit + ls).toFixed(3) });
  return out;
}

/** An Icon Kit spec for the spell's button: the recipe's glyph, the element's glow, the class's (or element's) stone. */
export function recipeIconSpec(iconKit, r, { cls = null, shape = 'circle', frame = 'thin', size = 56 } = {}) {
  const el = r.icon?.element || r.school || null;
  const base = iconKit.iconFor({ id: r.id, name: r.name, element: el }, cls, { shape, frame }).spec;
  return { ...base, glyph: r.icon?.glyph || base.glyph, glyphArt: 'best', size };
}

// ================================================================================================ catalogues (K10)
// A CATALOGUE is a game's whole spell list as look recipes (data/oathwild-catalogue.json, `spell-catalogue/1`): one
// entry a spell — its delivery, true size, wind-up, visual, button glyph and Sound Lab cues — for other games to reuse.
// Lighter than a hand-made recipe (no rules of play); written by a tool from the game's own data.

export const CATALOGUE_FORMAT = 'spell-catalogue/1';
export const CAT_DELIVERIES = Object.freeze(['projectile', 'ground', 'storm', 'emitter', 'cone', 'nova', 'line', 'beam', 'charge', 'leap', 'self', 'summon']);
/** the phase a delivery's visual must have (any one of them) */
const CAT_PHASE = { projectile: ['travel'], ground: ['impact', 'point', 'area', 'linger'], storm: ['storm'], emitter: ['emit'], cone: ['impact', 'point', 'sweep'], nova: ['impact', 'point', 'area'], line: ['impact', 'point'], beam: ['beam', 'impact'], charge: ['impact', 'point', 'aura'], leap: ['impact', 'point', 'area'], self: ['impact', 'aura', 'release'], summon: ['impact', 'release'] };
/** the cues every entry needs (travel too for what flies) */
export const CAT_CUES = Object.freeze(['windup', 'cast', 'impact']);

/** How a game spell is delivered, from its shape (the rules') and its visual's kind (an area / emitter look wins). */
export function catalogueDelivery(shape, visualKind = null) {
  if (visualKind === 'area' && shape === 'ground') return 'storm';
  if (visualKind === 'emitter') return 'emitter';
  if (visualKind === 'beam' && (shape === 'beam' || shape === 'bolt')) return 'beam';
  return { bolt: 'projectile', ground: 'ground', melee: 'cone', around: 'nova', beam: 'line', dash: 'charge', leap: 'leap', self: 'self', summon: 'summon' }[shape] || 'self';
}

/** Every problem with a catalogue, in plain words (empty = good). ctx as validateRecipes: visuals, glyphs, sounds. */
export function validateCatalogue(doc, ctx = {}) {
  const errs = [];
  if (!doc || typeof doc !== 'object') return ['the catalogue is not an object'];
  if (doc.format !== CATALOGUE_FORMAT) errs.push(`format is "${doc.format}", expected "${CATALOGUE_FORMAT}"`);
  const list = Object.entries(doc.recipes || {});
  if (!list.length) return [...errs, 'no recipes'];
  const visuals = ctx.visuals || null, glyphs = asSet(ctx.glyphs), sounds = asSet(ctx.sounds);
  for (const [id, r] of list) {
    if (!/^[a-z][a-z0-9_]*$/.test(id)) errs.push(`${id}: id must be lower_snake_case`);
    if (!r.name) errs.push(`${id}: no name`);
    if (!CAT_DELIVERIES.includes(r.delivery)) errs.push(`${id}: delivery "${r.delivery}" must be one of ${CAT_DELIVERIES.join(', ')}`);
    if (!r.element) errs.push(`${id}: no element (the Range browses by it)`);
    if (!r.visual) errs.push(`${id}: no visual`);
    else if (visuals) {
      if (!visuals[r.visual]) errs.push(`${id}: visual "${r.visual}" is not in the Spell Kit visuals`);
      else if (CAT_PHASE[r.delivery] && !CAT_PHASE[r.delivery].some(ph => hasPhase(visuals, r.visual, ph))) errs.push(`${id}: visual "${r.visual}" has none of ${CAT_PHASE[r.delivery].join(' / ')} for a ${r.delivery} spell`);
    }
    if (!num(r.windup?.seconds) || r.windup.seconds < MIN_WINDUP - 0.03) errs.push(`${id}: wind-up ${r.windup?.seconds ?? '?'} s is under ${MIN_WINDUP} s`);
    const S = r.shape || {};
    if (['ground', 'storm', 'nova', 'leap'].includes(r.delivery) && !(S.radius > 0)) errs.push(`${id}: a ${r.delivery} spell needs its true radius`);
    if (r.delivery === 'cone' && !(S.reach > 0 || S.radius > 0)) errs.push(`${id}: a cone needs its reach`);
    if (S.pieces && !(S.pieces.warn >= MIN_WINDUP)) errs.push(`${id}: each piece's mark shows under ${MIN_WINDUP} s`);
    if (!r.icon?.glyph) errs.push(`${id}: no icon glyph`);
    else if (glyphs && !glyphs.has(r.icon.glyph)) errs.push(`${id}: icon glyph "${r.icon.glyph}" is not an Icon Kit glyph`);
    const cues = [...CAT_CUES, ...(r.delivery === 'projectile' ? ['travel'] : [])];
    for (const k of cues) if (!r.sounds?.[k]) errs.push(`${id}: no ${k} sound`);
    for (const [k, s] of Object.entries(r.sounds || {})) if (sounds && !sounds.has(s)) errs.push(`${id}: ${k} sound "${s}" is not a Sound Lab id`);
  }
  return errs;
}

/** A catalogue's entries grouped by element (the Range's tabs), each group sorted by name. */
export function catalogueByElement(doc) {
  const out = {};
  for (const [id, r] of Object.entries(doc?.recipes || {})) (out[r.element] ||= []).push({ id, ...r });
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}
