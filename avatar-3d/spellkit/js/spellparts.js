// Spell Kit — spell looks built from PARTS (F4, Far Wilds 2026-12-28; owner plan: "spells described by parts —
// delivery x element x size x impact; the Spell Kit draws from the parts, talents change the look automatically").
// A spell's rules row (Oathwild's spell rows; any game's row with the same fields) is read into parts, and a visual is
// built from the parts with the kit's own visuals as donors (data/parts.json says which). Nothing here draws or needs
// three.js: Node tests, the coverage page and the games use the same functions.
//
//   import { partsOf, composeLook, lookFor, installParts, alikeScore, alikePairs, loadPartsLib } from '…/spellparts.js'
//   const lib = await loadPartsLib()                       // data/parts.json
//   const parts = partsOf(row, { id, ultimate, variant })  // → { delivery, element, size, impact, count, statuses, power, … }
//   const look = lookFor(row, { id }, { visuals, lib })     // → { visual, def, school, palette, scale, parts, key }
//   const P = installParts(kit, { lib, rowFor(spellId) → row | null, ultimate(spellId) → bool, variants })
//     kit.visualFor now answers from the parts for every spell rowFor knows (looks are made once per parts key and kept
//     in kit.visuals); P.refresh() after talents / gear / class change (rows changed), P.lookOf(id), P.stats()
//
// Parts:
//   delivery  bolt · lob (a ball that bursts) · beam · chain · cone · arc (melee sweep) · nova · strike (one blow on a
//             spot) · zone (lasting ground) · rain (pieces from the sky) · aura (buff) · summon · dash · leap
//   element   fire · ice · lightning · holy · shadow · nature · arcane · physical · poison · blood (leech / blood cost /
//             bleed on a weapon or shadow spell)
//   size      tiny · small · medium · large · huge — from the TRUE size (radius, burst radius, reach, beam width, zone)
//   impact    burst · shatter · quake · zap · splash · drain · mend · ward · cut · smite · curse · pierce
//   count     how many times it lands (repeats, bolts, pieces, summons) — 1 to 12
//   statuses  the other elements its statuses carry (a frost bolt that burns: a fire accent)
//   power     light · strong · mighty (its damage share)
//   ultimate  the class's Ultimate (bigger, brighter, a ring of force)
//   variant   the spell's own flourish, 0-7 (data/parts.json flourishes): two spells with the same parts never share one
//             when a variant table is given (tools/parts-catalogue.mjs writes data/parts-catalogue.json)

export const PARTS_URL = new URL('../data/parts.json', import.meta.url);
export const PARTS_CATALOGUE_URL = new URL('../data/parts-catalogue.json', import.meta.url);
export const PARTS_VARIANTS_URL = new URL('../data/parts-variants.json', import.meta.url);
export const DELIVERY_ORDER = ['bolt', 'lob', 'beam', 'chain', 'cone', 'arc', 'nova', 'strike', 'zone', 'rain', 'aura', 'summon', 'dash', 'leap'];
export const IMPACT_ORDER = ['burst', 'shatter', 'quake', 'zap', 'splash', 'drain', 'mend', 'ward', 'cut', 'smite', 'curse', 'pierce'];
export const ELEMENT_ORDER = ['fire', 'ice', 'lightning', 'holy', 'shadow', 'nature', 'arcane', 'physical', 'poison', 'blood'];
const ELEMENT_ALIAS = { frost: 'ice', cold: 'ice', bleed: 'blood', true: 'arcane' };

export async function loadPartsLib(url = PARTS_URL) {
  if (typeof process !== 'undefined' && process.versions?.node && String(url).startsWith('file:')) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const r = await fetch(url); if (!r.ok) throw new Error(`spell parts ${url} -> ${r.status}`);
  return r.json();
}

const num = v => (Number.isFinite(v) ? v : 0);
const statusIds = row => [...(row?.applies || []), ...(row?.statuses || [])].map(a => (typeof a === 'string' ? a : a?.id)).filter(Boolean);

/** Which way the spell gets there (see the head of the file). */
export function deliveryOf(row) {
  if (!row) return 'aura';
  if (row.summon || row.pet || row.shape === 'summon') return 'summon';
  const reps = Math.max(num(row.repeats), 1);
  switch (row.shape) {
    case 'bolt':
      if (row.target === 'ally' || row.healPower) return row.channel ? 'beam' : 'aura';
      return row.explode ? 'lob' : 'bolt';
    case 'beam': return row.chain || (row.channel && row.element === 'lightning') ? 'chain' : 'beam';
    case 'melee': return num(row.reach) > 6 ? 'cone' : 'arc';
    case 'around': return 'nova';
    case 'ground':
      if (row.scatter || (row.channel && reps >= 4) || (reps >= 6 && !row.place)) return 'rain';
      if (row.place || reps >= 3) return 'zone';
      return 'strike';
    case 'self': return row.mult && row.radius ? 'nova' : 'aura';
    case 'dash': return 'dash';
    case 'leap': return 'leap';
    default: return row.chain ? 'chain' : 'aura';
  }
}

/** The element the look is drawn in: the row's, or blood for a spell paid in blood / that drinks it / that bleeds. */
export function elementOf(row) {
  let el = ELEMENT_ALIAS[row?.element] || row?.element || 'physical';
  if (!ELEMENT_ORDER.includes(el)) el = 'arcane';
  const st = statusIds(row);
  if ((el === 'physical' || el === 'shadow') && (row?.leech || row?.hpCost || (el === 'physical' && st.includes('bleed') && row?.shape !== 'melee'))) el = 'blood';
  return el;
}

/** The TRUE size in metres that the look covers. */
export function trueSize(row) {
  if (!row) return 1;
  const R = num(row.radius) || num(row.explode?.radius) || num(row.place?.radius) || num(row.scatter?.radius) * 2 || 0;
  if (R) return R;
  if (row.shape === 'melee') return num(row.reach) || 3;
  if (row.shape === 'beam') return Math.max(1, num(row.width) * 1.5 + num(row.range) / 10);
  if (row.shape === 'dash' || row.shape === 'leap') return num(row.splash) || num(row.range) / 4 || 2;
  if (row.shape === 'self') return num(row.allies) ? Math.min(8, row.allies / 2) : 2;
  return num(row.mult) >= 1.6 ? 2.6 : 1.6;
}

/** What it does where it lands (the head of the file). */
export function impactOf(row, el = elementOf(row), delivery = deliveryOf(row)) {
  const st = new Set(statusIds(row));
  if (row?.healPower || row?.heal || row?.revive || row?.target === 'ally') return 'mend';
  if (row?.barrier || ((delivery === 'aura' || delivery === 'summon') && (row?.selfBuff || row?.allies))) return 'ward';
  if (row?.leech || row?.hpCost) return 'drain';
  if (row?.explode || (el === 'fire' && num(row?.mult) >= 1.5)) return 'burst';
  if (st.has('chill') || st.has('root') || st.has('freeze')) return 'shatter';
  if ((st.has('shock') || st.has('stun')) && el === 'lightning') return 'zap';
  if ((st.has('poison') || st.has('weaken')) && (el === 'poison' || el === 'nature')) return 'splash';
  if (st.has('bleed')) return 'cut';
  if (row?.knock?.down || (el === 'physical' && (delivery === 'nova' || delivery === 'leap' || delivery === 'strike'))) return 'quake';
  if (el === 'holy' && num(row?.mult)) return 'smite';
  if (el === 'shadow' || st.has('fear') || st.has('curse')) return 'curse';
  if (el === 'physical' && (delivery === 'bolt' || delivery === 'cone' || delivery === 'dash')) return 'pierce';
  return { lightning: 'zap', fire: 'burst', ice: 'shatter', nature: 'splash', poison: 'splash', blood: 'cut', arcane: 'burst', physical: 'cut' }[el] || 'burst';
}

/**
 * A rules row → its parts. o: { id (the spell id), ultimate (the class's Ultimate), variant (0-7; else from the id),
 * lib (data/parts.json: sizes + status colours) }.
 */
export function partsOf(row, { id = row?.id || '', ultimate = false, variant = null, lib = null } = {}) {
  const delivery = deliveryOf(row);
  const element = elementOf(row);
  const R = trueSize(row);
  const sizes = lib?.sizes || [{ id: 'tiny', upTo: 2.5 }, { id: 'small', upTo: 4 }, { id: 'medium', upTo: 6 }, { id: 'large', upTo: 8.5 }, { id: 'huge', upTo: 999 }];
  let si = sizes.findIndex(s => R <= s.upTo); if (si < 0) si = sizes.length - 1;
  if (ultimate) si = Math.min(sizes.length - 1, si + 1);
  const impact = impactOf(row, element, delivery);
  const count = Math.max(1, Math.min(12, Math.round(Math.max(num(row?.repeats), num(row?.count), num(row?.summon?.count), num(row?.scatter?.pieces), 1))));
  const statusEl = lib?.statuses || {};
  const statuses = [...new Set(statusIds(row).map(s => statusEl[s]).filter(e => e && e !== element))].sort();
  const m = num(row?.mult);
  const power = m >= 1.6 ? 'mighty' : m >= 0.9 ? 'strong' : 'light';
  const wide = (row?.arc || 0) > 2.2, spin = delivery === 'nova' && (num(row?.repeats) > 1);
  const v = variant ?? hashOf(id) % 8;
  const theme = themeOf(`${id} ${row?.name || ''}`, lib);
  return { id, delivery, element, size: sizes[si].id, sizeIndex: si, R: Math.round(R * 10) / 10, impact, count, statuses, power, ultimate: !!ultimate, wide, spin, channel: !!row?.channel, theme, variant: v };
}

/** The spell's theme from the words in its name (data/parts.json themes: claws, stars, song, blades…), or ''. */
export function themeOf(words, lib) {
  const w = ' ' + String(words).toLowerCase().replace(/_/g, ' ');
  for (const [id, T] of Object.entries(lib?.themes || {})) if (T.words.some(k => w.includes(' ' + k))) return id;
  return '';
}

/** The parts that decide the look's shape (the variant and palette are per spell on top). */
export function partsKey(p) {
  return [p.delivery, p.element, p.size, p.impact, p.count > 1 ? `x${Math.min(p.count, 6)}` : '', p.statuses.join('+'), p.theme || '', p.power, p.ultimate ? 'ult' : '', p.wide ? 'wide' : '', p.spin ? 'spin' : '', `v${p.variant}`].filter(Boolean).join('.');
}

export function hashOf(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ------------------------------------------------------------------ colours (pure: hex string ↔ number, hue turns)
const hexNum = h => (typeof h === 'number' ? h : parseInt(String(h).replace('#', ''), 16));
function toHsl(n) {
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl([h, s, l]) {
  const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  let r, g, b;
  if (!s) r = g = b = l; else { const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3); }
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}
export function turnHue(hex, deg, light = 0) { const [h, s, l] = toHsl(hexNum(hex)); return fromHsl([(h + deg / 360 + 1) % 1, s, Math.max(0, Math.min(1, l + light))]); }
const toHex = n => '#' + n.toString(16).padStart(6, '0');

/** The spell's own palette: its element's, the hue turned a little by its flourish; the accent from its first status. */
export function paletteOf(p, lib) {
  const E = lib.elements[p.element] || lib.elements.arcane, F = lib.flourishes[p.variant % lib.flourishes.length] || {};
  const hue = F.hue || 0, li = p.power === 'mighty' ? 0.03 : p.power === 'light' ? -0.03 : 0;
  const out = {};
  for (const k of ['hot', 'mid', 'deep', 'smoke']) out[k] = k === 'hot' ? hexNum(E.palette.hot) : turnHue(E.palette[k], hue, k === 'mid' ? li : 0);
  const acc = p.statuses[0] && lib.elements[p.statuses[0]];
  if (acc) out.accent = hexNum(acc.palette.mid);
  return out;
}

// ------------------------------------------------------------------ composing the visual
const clone = o => JSON.parse(JSON.stringify(o));
/** The phase's layer list (creating it for phases that hold { layers }). */
function listOf(def, phase) {
  const p = def[phase];
  if (!p) return null;
  return Array.isArray(p) ? p : (p.layers ||= []);
}
/** Colour names → the hex colours of another element's palette (a status accent drawn in its own element's colours). */
function recolour(layers, pal) {
  const map = c => (typeof c === 'string' && pal[c] ? pal[c] : c === 'accent' ? pal.hot : c);
  return layers.map(L => { const o = clone(L); if (Array.isArray(o.color)) o.color = o.color.map(map); else if (o.color) o.color = map(o.color); if (o.edge) o.edge = map(o.edge); if (o.tex?.includes('{school}')) o.tex = o.tex.replace('{school}', pal.tex || 'arcane'); return o; });
}
/** One-off phases: a steady emitter needs a duration there (validateVisuals); motif layers for them are bursts. */
const asBurst = layers => layers.map(L => (L.type === 'emitter' || !L.type) && L.rate && !L.burst ? { ...L, burst: Math.max(4, Math.round(L.rate * 0.4)), rate: undefined, max: undefined } : L);
const anchoredTravel = layers => layers.map(L => ({ ...L, at: 'missile' }));
const anchoredBody = layers => layers.map(L => ({ ...L, at: L.at || 'body' }));

/** A phone's lite looks: the donor's pieces × LITE_DONOR, the parts laid on it × LITE_EXTRA (their extra lights dropped). */
export const LITE_DONOR = 0.85, LITE_EXTRA = 0.6;
/** Emitters' pieces × k (bursts, rates, caps); lights dropped unless `lights` (a phone's lite looks). */
function thinBy(layers, k, lights = false) { return layers.filter(L => lights || L.type !== 'light').map(L => ((L.type || 'emitter') === 'emitter' ? { ...L, ...(L.burst ? { burst: Math.max(2, Math.round(L.burst * k)) } : {}), ...(L.rate ? { rate: Math.max(2, Math.round(L.rate * k)) } : {}), ...(L.max ? { max: Math.max(2, Math.round(L.max * k)) } : {}) } : L)); }

function donorOf(p, lib) {
  const D = lib.deliveries[p.delivery];
  const d = D.donors;
  if (p.delivery === 'arc' && p.wide && p.element === 'physical' && d['physical:wide']) return d['physical:wide'];
  if (p.delivery === 'nova' && p.spin && p.element === 'physical' && d['physical:spin']) return d['physical:spin'];
  if (p.delivery === 'aura' && p.impact === 'mend' && d[`${p.element}:mend`]) return d[`${p.element}:mend`];
  return d[p.element] || d['*'];
}
/** a visual with its refs resolved (the kit's setVisuals does the same when it loads) */
function resolved(visuals, id) {
  let v = visuals[id], guard = 0;
  while (v?.ref && visuals[v.ref] && guard++ < 8) v = { ...visuals[v.ref], ...v, ref: visuals[v.ref].ref };
  return v;
}

/**
 * Parts → a visual (spell-visuals/1). o: { visuals (the kit's, resolved or not), lib (data/parts.json) }.
 * → { id: 'parts:<key>', def }
 */
export function composeLook(p, { visuals, lib, lite = false }) {
  const donorId = donorOf(p, lib);
  const donor = resolved(visuals, donorId) || resolved(visuals, 'bolt_generic');
  const def = clone(donor);
  delete def.ref; delete def.ghost; delete def.aim; delete def.palette;
  // lite: the donor's own pieces at LITE_DONOR (a phone's CPU moves every particle; measured in a Far Wilds fight). (C2,
  // owner 12-28 "the spells have basically no effects": 0.6 / 0.4 left a phone's spells thin once they drew again —
  // now 0.85 / 0.6, the donor's lights kept)
  if (lite) for (const ph of ['windup', 'release', 'travel', 'impact', 'point', 'area', 'linger', 'aura']) { const P0 = def[ph]; if (Array.isArray(P0)) def[ph] = thinBy(P0, LITE_DONOR, true); else if (P0?.layers) P0.layers = thinBy(P0.layers, LITE_DONOR, true); }
  const E = lib.elements[p.element] || lib.elements.arcane;
  def.school = E.school;
  def.label = `${lib.deliveries[p.delivery].label} · ${E.label} · ${p.size} · ${lib.impacts[p.impact]?.label || p.impact}`;
  def.parts = { delivery: p.delivery, element: p.element, size: p.size, impact: p.impact, count: p.count, statuses: p.statuses, theme: p.theme, donor: donorId, variant: p.variant };
  const isArea = def.kind === 'area';
  // lite (a phone): the layers laid on the donor are thinned — half the pieces, no extra lights — so a parts look costs
  // about what the donor alone did (measured: the phone frame of a fight, Far Wilds F4); the donor itself is unchanged
  const thin = layers => (lite ? thinBy(layers, LITE_EXTRA) : layers);
  const add = (phase, layers) => { const L = listOf(def, phase); if (L && layers?.length) L.push(...clone(thin(layers))); };
  // the element's own motif on every phase the donor has
  add('windup', E.windup);
  if (def.travel) { add('travel', anchoredTravel(E.trail)); if (E.core && p.delivery === 'bolt' && p.element !== 'physical') add('travel', [{ type: 'mesh', kind: E.core, at: 'missile', size: 0.45, color: 'hot', edge: 'mid', spin: [0, 0, 6] }]); }
  const impact = [...asBurst(E.burst), ...E.mark, ...(lib.impacts[p.impact]?.layers || [])];
  add('impact', impact);
  if (def.point) add('point', asBurst(E.burst).map(L => (L.burst ? { ...L, burst: Math.max(4, Math.round(L.burst * 0.4)) } : L)).filter(L => L.type !== 'light' && L.type !== 'shell'));
  if (def.aura) add('aura', anchoredBody(E.aura));
  if (p.delivery === 'aura' && !def.aura) def.aura = anchoredBody(clone(E.aura));
  if (def.linger) add('linger', E.aura.map(L => ({ ...L, at: 'point', shape: 'disc', rad: 0.8, radius: undefined, height: undefined })));
  if (isArea && def.storm) {
    def.storm.layers ||= [];
    def.storm.layers.push(...clone(E.mark).map(L => ({ ...L, rad: 0.95, life: undefined, fadeOut: 0.8, opacity: Math.min(L.opacity ?? 1, 0.3) })));
    if (def.storm.drop) def.storm.drop.impact = [...(def.storm.drop.impact || []), ...asBurst(E.burst).filter(L => L.type !== 'light' && L.type !== 'shell').map(L => (L.burst ? { ...L, burst: Math.max(3, Math.round(L.burst * 0.3)) } : L))];
  }
  // the size: bigger rings, dust and light on the impact (on the area's strike for a rain)
  const S = lib.sizes[p.sizeIndex] || {};
  add('impact', S.layers || []);
  // each status adds a small accent in its own element's colours
  for (const s of p.statuses.slice(0, 2)) {
    const SE = lib.elements[s]; if (!SE) continue;
    const pal = { ...SE.palette, tex: SE.school === 'ice' ? 'frost' : SE.school === 'blood' ? 'shadow' : SE.school };
    add('impact', recolour([...lib.accent, ...asBurst(SE.burst).slice(0, 1)], pal));
    if (def.travel) add('travel', recolour(anchoredTravel(SE.trail), pal).map(L => ({ ...L, rate: Math.round((L.rate || 20) * 0.5), max: Math.round((L.max || 20) * 0.5) })));
  }
  // more than one: a ring of glowing beads at the hands, one for each (up to six)
  if (p.count > 1) add('windup', [{ type: 'emitter', at: 'hands', follow: true, tex: 'dot_soft', rate: 8 * Math.min(6, p.count), max: Math.min(6, p.count) * 2, shape: 'ring', radius: 0.35, swirl: 7, life: [0.25, 0.35], size: [0.14, 0.2], color: ['white', 'accent', 'hot'] }]);
  // its theme (the words in its name: claws rake, stars fall, songs ring…)
  const TH = p.theme && lib.themes?.[p.theme];
  if (TH) { add('impact', TH.impact); if (def.travel) add('travel', TH.travel); add('windup', TH.windup); if (def.aura) add('aura', TH.aura); }
  // the spell's own flourish
  const F = lib.flourishes[p.variant % lib.flourishes.length] || {};
  add('windup', F.windup); add('impact', F.impact); if (def.travel) add('travel', F.travel); if (def.aura) add('aura', F.aura);
  if (p.ultimate) { add('impact', lib.ultimate); add('windup', [{ type: 'emitter', at: 'caster', tex: 'mote_star', rate: 60, max: 40, shape: 'ring', radius: 1.2, converge: true, life: [0.4, 0.6], size: [0.1, 0.16], color: ['white', 'accent', 'hot'] }, { type: 'light', at: 'caster', intensity: 18, range: 7, flicker: 0.3, y: 1.2 }]); }
  // a phase-less donor slot (a self buff without aura layers): never empty
  if (def.kind === 'beam' && !def.beam) def.beam = { seconds: 0.5, layers: [{ type: 'arc', width: 0.5, jitter: 0.2, every: 0.08, color: 'hot', edge: 'mid' }] };
  for (const ph of ['impact', 'release', 'point', 'area']) { const L = listOf(def, ph); if (L) for (let i = 0; i < L.length; i++) if ((L[i].type || 'emitter') === 'emitter' && L[i].rate && !L[i].burst && L[i].duration == null) L[i] = { ...L[i], duration: 0.3 }; }
  return { id: `parts:${partsKey(p)}${lite ? ':lite' : ''}`, def };
}

/** A row → everything a game needs to draw it: the visual (made from its parts), school, palette and scale. */
export function lookFor(row, o = {}, { visuals, lib, lite = false }) {
  const p = partsOf(row, { ...o, lib });
  const { id, def } = composeLook(p, { visuals, lib, lite });
  const D = lib.deliveries[p.delivery];
  const scale = D.scaled ? (lib.sizes[p.sizeIndex]?.scale ?? 1) : 1;
  return { visual: id, def, school: def.school, palette: paletteOf(p, lib), scale, parts: p, key: partsKey(p) };
}

// ------------------------------------------------------------------ how alike two spells look (the coverage page's flags)
/**
 * 0..1: 1 = they would look the same. Delivery and element weigh most (a fire bolt and a frost bolt are far apart);
 * size, impact, count, statuses, power and the flourish make the rest.
 */
export function alikeScore(a, b) {
  if (a.delivery !== b.delivery) return 0.1 * (a.element === b.element ? 1 : 0);
  if (a.element !== b.element) return 0.25;
  let s = 1;
  if (a.size !== b.size) s -= 0.08 * Math.min(2, Math.abs(a.sizeIndex - b.sizeIndex));
  if (a.impact !== b.impact) s -= 0.12;
  if (Math.min(a.count, 6) !== Math.min(b.count, 6)) s -= 0.06;
  if (a.statuses.join() !== b.statuses.join()) s -= 0.08;
  if (a.power !== b.power) s -= 0.03;
  if ((a.theme || '') !== (b.theme || '')) s -= 0.12;
  if (!!a.wide !== !!b.wide || !!a.spin !== !!b.spin) s -= 0.12;
  if (a.ultimate !== b.ultimate) s -= 0.1;
  if (a.variant % 8 !== b.variant % 8) s -= 0.1;
  return Math.max(0, Math.round(s * 100) / 100);
}
/** Pairs at or over `at` (default 0.9): [{ a, b, score }] — the spells a player could mistake for each other. */
export function alikePairs(list, at = 0.9) {
  const out = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const s = alikeScore(list[i], list[j]); if (s >= at) out.push({ a: list[i].id, b: list[j].id, score: s }); }
  return out;
}
/**
 * Flourishes so that spells with the same parts never share one: ids sorted, each group of same-shaped parts counts
 * 0, 1, 2 … starting at the first's own hash. → { spellId: variant }
 */
export function assignVariants(partsList, n = 8) {
  const groups = new Map();
  for (const p of [...partsList].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const k = [p.delivery, p.element, p.impact, p.theme || ''].join('.');   // close looks (not only the same parts) spread over the flourishes
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p.id);
  }
  const out = {};
  for (const ids of groups.values()) { const base = hashOf(ids[0]) % n; ids.forEach((id, i) => { out[id] = (base + i) % n; }); }
  return out;
}

// ------------------------------------------------------------------ in a game: the kit answers from the parts
/**
 * kit.visualFor(spellId) answers with the spell's parts look while rowFor(spellId) gives a row (else the kit's own
 * mapping, unchanged). Looks are made once per parts key and kept in kit.visuals (pooled pieces only: nothing to compile).
 * o: { lib, rowFor(spellId) → row|null, ultimate(spellId) → bool, variants ({ id: n }, data/parts-variants.json), lite (a phone:
 * the layers on top of the donor thinned to under half, no extra lights) }
 */
export function installParts(kit, { lib, rowFor, ultimate = () => false, variants = {}, lite = false }) {
  const own = kit.visualFor.bind(kit);
  const cache = new Map();         // spell id → mapping { visual, school, palette, scale, parts }
  let made = 0;
  function lookOf(spellId) {
    if (!spellId || typeof spellId !== 'string') return null;
    if (cache.has(spellId)) return cache.get(spellId);
    let row = null; try { row = rowFor(spellId); } catch { row = null; }
    if (!row) { cache.set(spellId, null); return null; }
    const L = lookFor(row, { id: spellId, ultimate: !!ultimate(spellId), variant: variants[spellId] ?? null }, { visuals: kit.visuals, lib, lite });
    if (!kit.visuals[L.visual]) { kit.visuals[L.visual] = L.def; made++; }
    const m = { visual: L.visual, school: L.school, palette: L.palette, scale: L.scale, parts: L.parts };
    cache.set(spellId, m);
    return m;
  }
  kit.visualFor = (spellId, row = null) => lookOf(spellId) || own(spellId, row);
  // a spell id that is also a visual id (fireball, blizzard, whirlwind…) is a SPELL here: its parts look wins
  const res0 = kit.resolve.bind(kit);
  kit.resolve = (id, extra) => (typeof id === 'string' && lookOf(id) ? res0(lookOf(id), extra) : res0(id, extra));
  kit.parts = { lookOf, refresh() { cache.clear(); }, stats: () => ({ spells: cache.size, looks: made }), off() { kit.visualFor = own; kit.resolve = res0; delete kit.parts; } };
  return kit.parts;
}

export { toHex };
