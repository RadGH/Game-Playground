// Spell Kit data rules, with no three.js import so Node tests and tools can use them too.
// validateVisuals(data, { sprites, maps }) → [problem, …] (empty = fine). The kit runs it at load and warns.

export const LAYER_TYPES = ['emitter', 'flipbook', 'decal', 'shell', 'mesh', 'light', 'shake', 'ribbon', 'trail', 'arc', 'sweep', 'cloud'];   // cloud: a storm cloud / sky rift over an area (2026-12-04)
// point: drawn at each point of the spell's true shape (kit.spread); area: once at the real radius
// storm: an area spell's lasting layers (kit.area); emit: an emitter spell's carrier layers (kit.emitter)
export const PHASES = ['windup', 'release', 'travel', 'impact', 'point', 'area', 'linger', 'aura', 'beam', 'sweep', 'storm', 'emit', 'ghost'];   // ghost: a ghost weapon falling onto the spot (Oathwild #199)
export const KINDS = ['missile', 'ground', 'line', 'nova', 'beam', 'cone', 'melee', 'self', 'shift', 'summon', 'aura', 'area', 'emitter'];
export const EMIT_PATTERNS = ['radial', 'spiral', 'fan', 'random', 'targets'];
export const ANCHORS = ['point', 'ground', 'hands', 'hand_l', 'hand_r', 'caster', 'chest', 'head', 'feet', 'target', 'body', 'missile', 'tip'];
export const SHAPES = ['point', 'sphere', 'disc', 'ring', 'line', 'cylinder', 'cone'];
export const SHELLS = ['cylinder', 'cone', 'funnel', 'dome', 'sphere'];
export const MESHES = ['spike', 'shard', 'core', 'ring', 'pillar', 'arrow', 'hammer', 'sword', 'axe', 'mace'];   // hammer … mace: ghost weapons (layers.js ghostWeapons)
export const SCHOOLS = ['fire', 'ice', 'frost', 'holy', 'nature', 'arcane', 'shadow', 'lightning', 'poison', 'physical', 'bleed', 'blood', 'fel', 'dawn', 'moon', 'haste', 'true'];
const SCHOOL_TEX = ['fire', 'frost', 'holy', 'nature', 'arcane', 'shadow', 'lightning', 'poison'];
const COLOR = /^(hot|mid|deep|smoke|accent|white|black|#[0-9a-f]{6})$/i;

/** the layers of a visual's phase (some phases hold { layers }); storm = an area's lasting layers, emit = the carrier's */
export function phaseLayers(v, phase) {
  if (phase === 'emit') return v.emit?.carrier?.layers || [];
  const p = v[phase];
  return Array.isArray(p) ? p : (p && Array.isArray(p.layers) ? p.layers : []);
}

/**
 * Every layer list of a visual with its name and whether it plays once (a steady emitter there needs a duration):
 * the phases, plus an area's storm.strike / storm.end / storm.drop.layers / storm.drop.impact and an emitter's
 * emit.pulse / emit.end.layers. → [[name, layers, oneShot], …]
 */
export function layerLists(v) {
  const out = PHASES.map(p => [p, phaseLayers(v, p), !['windup', 'aura', 'linger', 'travel', 'storm', 'emit'].includes(p)]);
  const S = v.storm, E = v.emit;
  if (S) out.push(['storm.strike', S.strike || [], true], ['storm.end', S.end || [], true], ['storm.drop.layers', S.drop?.layers || [], false], ['storm.drop.impact', S.drop?.impact || [], true]);
  if (E) out.push(['emit.pulse', E.pulse || [], true], ['emit.end', E.end?.layers || [], true]);
  return out;
}

export function validateVisuals(data, tex = null) {
  const out = [];
  const vis = data.visuals || {};
  const texOk = (id, kind) => {
    if (!tex) return true;
    const ids = id.includes('{school}') ? SCHOOL_TEX.map(s => id.replace('{school}', s)) : [id];
    return ids.every(i => (kind === 'sprite' ? tex.sprites : tex.maps).includes(i));
  };
  for (const [id, v] of Object.entries(vis)) {
    if (v.ref) { if (!vis[v.ref]) out.push(`${id}: ref ${v.ref} does not exist`); continue; }
    if (!KINDS.includes(v.kind)) out.push(`${id}: kind ${v.kind} is not one of ${KINDS.join(' ')}`);
    if (v.school && !SCHOOLS.includes(v.school)) out.push(`${id}: school ${v.school} has no palette`);
    const lists = layerLists(v);
    if (!lists.some(l => l[1].length)) out.push(`${id}: no layers in any phase`);
    for (const [ph, list, once] of lists) list.forEach((L, i) => {
      const at = `${id}.${ph}[${i}]`;
      const type = L.type || 'emitter';
      if (!LAYER_TYPES.includes(type)) out.push(`${at}: unknown layer type ${type}`);
      if (L.at && !ANCHORS.includes(L.at)) out.push(`${at}: unknown anchor ${L.at}`);
      if (L.shape && type === 'emitter' && !SHAPES.includes(L.shape)) out.push(`${at}: unknown emitter shape ${L.shape}`);
      if (L.shape && type === 'shell' && !SHELLS.includes(L.shape)) out.push(`${at}: unknown shell shape ${L.shape}`);
      if (type === 'mesh' && L.kind && !MESHES.includes(L.kind)) out.push(`${at}: unknown mesh ${L.kind}`);
      for (const t of [L.tex, ...(L.texs || [])].filter(Boolean)) {
        const sprite = type === 'emitter' || type === 'flipbook' || type === 'cloud';
        if (!texOk(t, sprite ? 'sprite' : 'map')) out.push(`${at}: no ${sprite ? 'particle sprite' : 'texture'} ${t}`);
      }
      for (const c of [].concat(L.color ?? [], L.edge ?? [])) if (typeof c === 'string' && !COLOR.test(c)) out.push(`${at}: colour ${c} is not a palette name or #rrggbb`);
      for (const k of ['life', 'size', 'speed']) if (Array.isArray(L[k]) && (L[k].length !== 2 || L[k][0] > L[k][1])) out.push(`${at}: ${k} must be [low, high]`);
      if (type === 'emitter' && !L.rate && !L.burst) out.push(`${at}: an emitter needs rate or burst`);
      if (type === 'emitter' && L.rate && once && L.duration == null) out.push(`${at}: a steady emitter in a one-off phase needs a duration`);
      if (type === 'decal' && L.cone != null && !(L.cone > 0 && L.cone <= 6.3)) out.push(`${at}: a decal's cone is its full angle in radians (0..2 pi)`);
    });
    if ((v.kind === 'missile') && !v.travel) out.push(`${id}: a missile needs a travel phase`);
    if (v.kind === 'beam' && !v.beam) out.push(`${id}: a beam needs a beam phase`);
    if (v.kind === 'aura' && !phaseLayers(v, 'aura').length) out.push(`${id}: an aura needs aura layers`);
    if (v.kind === 'area') {
      const S = v.storm;
      if (!S) out.push(`${id}: an area spell needs a storm block`);
      else {
        if (!(S.seconds > 0) || !(S.radius > 0)) out.push(`${id}: storm needs seconds and radius above 0`);
        if (S.drop && !(S.drop.every >= 0.02)) out.push(`${id}: storm.drop.every must be at least 0.02 s`);
        if (S.drop && !(S.drop.layers || []).length) out.push(`${id}: storm.drop needs layers (what falls)`);
        const W = typeof S.warn === 'object' ? S.warn?.seconds : S.warn;
        if (W != null && !(W >= 0.25)) out.push(`${id}: a warning circle shows at least 0.25 s`);
      }
    }
    if (v.kind === 'emitter') {
      const E = v.emit;
      if (!E) out.push(`${id}: an emitter spell needs an emit block`);
      else {
        const cid = typeof E.child === 'string' ? E.child : E.child?.visual;
        if (!cid || !vis[cid]) out.push(`${id}: emit.child ${cid} is not a visual`);
        else if (vis[cid].kind === 'emitter' || vis[cid].kind === 'area') out.push(`${id}: emit.child ${cid} must be a missile or beam, not another ${vis[cid].kind}`);
        if (!EMIT_PATTERNS.includes(E.pattern || 'radial')) out.push(`${id}: emit.pattern ${E.pattern} is not one of ${EMIT_PATTERNS.join(' ')}`);
        if (!(E.every >= 0.03)) out.push(`${id}: emit.every must be at least 0.03 s`);
        if (!(E.count >= 1)) out.push(`${id}: emit.count must be at least 1`);
        if (!(E.carrier?.seconds > 0)) out.push(`${id}: emit.carrier.seconds must be above 0`);
      }
    }
  }
  for (const [sp, m] of Object.entries(data.spells || {})) {
    const vid = typeof m === 'string' ? m : m.visual;
    if (!vis[vid]) out.push(`spell ${sp}: visual ${vid} does not exist`);
    if (typeof m === 'object' && m.school && !SCHOOLS.includes(m.school)) out.push(`spell ${sp}: school ${m.school} has no palette`);
  }
  for (const [k, vid] of Object.entries(data.fallback || {})) if (!vis[typeof vid === 'string' ? vid : vid.visual]) out.push(`fallback ${k}: visual ${vid} does not exist`);
  return out;
}
