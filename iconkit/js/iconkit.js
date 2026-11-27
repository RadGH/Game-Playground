// Icon Kit — layered spell / ability icons any game can use.
//
// An icon is four pictures on the SAME square canvas with the SAME centre, stacked bottom to top:
//   plate  (grey stone, tinted by the CLASS theme)  ->  glow (white, tinted by the ELEMENT)  ->  glyph  ->  frame
// so nothing is ever offset: every layer fills the icon's box and the art itself is centred (tools/import-layers.py
// re-centres painted art; the SVG placeholders are drawn centred).
//
//   const kit = await loadKit();                         // reads data/themes.json, glyphs.json, layers.json
//   kit.themeFor('mage') / kit.themeFor('fire')          { id, kind, name, tint, glow, glyph, strength, glyphTint }
//   kit.iconFor(spellRow, classId)                       { spec, glyph, match, fallback, why }
//   kit.iconHtml(spec, { label })                        stacked <span> layers (css/iconkit.css)
//   await kit.iconCanvas(spec, { scale })                one composed <canvas>, cached by spec key
//   await kit.iconDataUrl(spec, { scale })               the same as a PNG data URL (an action bar's <img>)
//   kit.specKey(spec)                                    stable string; same spec -> same key
//
// A spec: { shape: 'circle'|'square', glyph, plate, tint, strength, glow (id|null), glowColor, glyphTint, frame,
//           size, state: 'ready'|'cooldown'|'disabled'|'selected', cd (0..1 cooldown left), art: 'best'|'placeholder' }
// Everything except iconHtml / iconCanvas / iconDataUrl is pure and runs under Node (tests/iconkit.test.js).

export const SHAPES = Object.freeze(['circle', 'square']);
export const STATES = Object.freeze(['ready', 'cooldown', 'disabled', 'selected']);
export const SIZES = Object.freeze([24, 40, 64, 128]);
/** the field order of a spec key — never reorder (saved keys and caches depend on it) */
const KEY_FIELDS = ['shape', 'frame', 'plate', 'tint', 'strength', 'glow', 'glowColor', 'glyph', 'glyphTint', 'size', 'state', 'cd', 'art'];
/** below this many device pixels a layer uses its 64 px picture */
const SMALL_PX = 48;
/** how strongly the glow shows (the same number is in css/iconkit.css .ik-glow) */
const GLOW_ALPHA = 0.6;

const words = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssUrl = u => `url('${String(u).replace(/['\\()\s]/g, c => '\\' + c)}')`;

/**
 * Which kind of ability a game's spell row is (one of data/glyphs.json `mechanics`). Reads the fields Oathwild /
 * Farhold / Thousandvale rows share; a row may also say `mechanic` itself.
 */
export function mechanicOf(row = {}) {
  if (row.mechanic) return row.mechanic;
  if (row.revive || row.heal || row.healPower || row.onHit?.heal) return 'heal';
  if (row.barrier) return 'ward';
  if (row.summon || row.pet || row.shape === 'summon') return 'summon';
  if (row.form) return 'form';
  if (row.dash || row.shape === 'dash') return 'dash';
  switch (row.shape) {
    case 'leap': return 'leap';
    case 'beam': return 'beam';
    case 'bolt': return 'bolt';
    case 'around': return 'nova';
    case 'ground': return 'area';
    case 'melee': return 'strike';
    case 'self': return 'buff';
    default: break;
  }
  if (row.selfBuff || row.allies || row.school === 'song') return 'buff';
  return 'strike';
}

/** Build a kit from its three data files. `base` = the iconkit/ folder URL the layer paths are relative to. */
export function createKit({ themes, glyphs, layers }, { base = '' } = {}) {
  const glyphRows = glyphs.glyphs;
  const byId = new Map(glyphRows.map(g => [g.id, g]));
  const alias = id => { const k = String(id || '').toLowerCase(); return themes.aliases?.[k] || k; };
  const url = p => (p && base ? new URL(p, base).href : p);

  /** Plate tint + glow colour (+ fallback glyph) for a class or an element id; unknown ids get the default theme. */
  function themeFor(id) {
    const k = alias(id), d = themes.defaults;
    const c = themes.classes[k], e = themes.elements[k];
    const t = c || e;
    if (!t) return { id: k || null, kind: 'default', name: 'Default', tint: d.tint, glow: d.glow, glyph: d.glyph, strength: d.strength, glyphTint: null };
    return { id: k, kind: c ? 'class' : 'element', name: t.name, tint: t.tint, glow: t.glow, glyph: t.glyph || d.glyph, strength: t.strength ?? d.strength, glyphTint: t.glyphTint || null };
  }
  const elementOf = row => { const e = alias(row?.element); return themes.elements[e] ? e : 'physical'; };

  /** Every glyph scored against one spell row: tag words in its name, its element, its mechanic. */
  const elementWords = new Set(Object.values(themes.elements).flatMap(e => e.words || []));
  function scoreGlyphs(row, element, mechanic) {
    const w = words(`${row.name || ''} ${String(row.id || '').replace(/_/g, ' ')}`);
    const hit = tag => w.some(x => x === tag || (tag.length >= 4 && x.startsWith(tag)) || (x.length >= 4 && tag.startsWith(x) && tag.length - x.length <= 2));
    return glyphRows.map((g, i) => {
      const all = (g.tags || []).filter(hit);
      const tags = all.filter(t => !elementWords.has(t)), elTags = all.filter(t => elementWords.has(t));   // "Fire" alone only names the element
      const el = g.element === element ? 'match' : g.element ? 'other' : 'any';
      const score = Math.min(tags.length, 2) * 6 + Math.min(elTags.length, 1) * 2 + (el === 'match' ? 4 : el === 'any' ? 1 : -4) + (g.mechanic === mechanic ? 3 : 0) - i * 0.001;
      return { g, tags, elTags, el, mech: g.mechanic === mechanic, score };
    }).sort((a, b) => b.score - a.score);
  }

  /**
   * The kit icon for a game's spell. `classId` picks the plate tint (the class look), the spell's element picks the
   * glow and the glyph. `match` says how sure the pick is: named (a tag word in the name) | exact (element + mechanic)
   * | mechanic (a tintable generic glyph coloured to the element) | element (the element's own glyph) | class (the
   * class emblem). `fallback` = the review page should flag it (mechanic, element and class).
   */
  function iconFor(row = {}, classId = null, { shape } = {}) {
    const element = elementOf(row), mechanic = mechanicOf(row);
    const el = themeFor(element), cls = classId ? themeFor(classId) : null;
    const ranked = scoreGlyphs(row, element, mechanic);
    const named = ranked.find(c => c.tags.length && c.el !== 'other');
    const exact = ranked.find(c => c.el === 'match' && c.mech);
    const saysElement = ranked.find(c => c.elTags.length && c.el === 'match');
    const generic = ranked.find(c => c.el === 'any' && c.mech);
    let glyph, match, why;
    if (named) { glyph = named.g; match = 'named'; why = `name says "${named.tags[0]}"`; }
    else if (exact) { glyph = exact.g; match = 'exact'; why = `${element} ${mechanic}`; }
    else if (saysElement && byId.has(el.glyph)) { glyph = byId.get(el.glyph); match = 'element'; why = `name says ${element}; no ${element} ${mechanic} glyph yet`; }
    else if (generic) { glyph = generic.g; match = 'mechanic'; why = `generic ${mechanic} tinted ${element}`; }
    else if (byId.has(el.glyph) && themes.elements[element]) { glyph = byId.get(el.glyph); match = 'element'; why = `no ${element} ${mechanic} glyph yet`; }
    else { glyph = byId.get(cls?.glyph) || byId.get(themes.defaults.glyph); match = 'class'; why = 'nothing closer'; }
    const look = cls && cls.kind === 'class' ? cls : el;
    const spec = normalize({
      shape: shape || layers.defaults.shape,
      glyph: glyph.id,
      tint: look.tint, strength: look.strength,
      glow: layers.elementGlow?.[element] || layers.defaults.glow, glowColor: el.glow,
      glyphTint: glyph.tintable ? (el.glyphTint || el.glow) : null,
    });
    return { spec, glyph: glyph.id, element, mechanic, match, fallback: match === 'mechanic' || match === 'element' || match === 'class', why };
  }

  /** A full spec: every field present, unknown ids replaced by the defaults. */
  function normalize(spec = {}) {
    const d = layers.defaults, td = themes.defaults;
    const shape = SHAPES.includes(spec.shape) ? spec.shape : d.shape;
    const glow = spec.glow === null || spec.glow === 'none' || spec.glow === false ? null : (layers.glows[spec.glow] ? spec.glow : d.glow);
    const g = byId.get(spec.glyph) || byId.get(td.glyph);
    return {
      shape,
      frame: layers.frames[spec.frame] ? spec.frame : d.frame,
      plate: layers.plates[spec.plate] ? spec.plate : d.plate,
      tint: spec.tint || td.tint,
      strength: Number.isFinite(spec.strength) ? Math.max(0, Math.min(1, spec.strength)) : td.strength,
      glow,
      glowColor: glow ? (spec.glowColor || td.glow) : null,
      glyph: g.id,
      glyphTint: g.tintable ? (spec.glyphTint || '#e8e8e8') : null,
      size: Math.max(8, Math.round(Number(spec.size) || 40)),
      state: STATES.includes(spec.state) ? spec.state : 'ready',
      cd: spec.state === 'cooldown' ? Math.max(0, Math.min(1, Number.isFinite(spec.cd) ? spec.cd : 0.6)) : 0,
      art: spec.art === 'placeholder' ? 'placeholder' : 'best',
    };
  }

  /** Stable cache key: the same icon always gives the same string, whatever order the spec was written in. */
  function specKey(spec) {
    const s = normalize(spec);
    return KEY_FIELDS.map(k => (s[k] == null ? '' : typeof s[k] === 'number' ? +s[k].toFixed(3) : s[k])).join('|');
  }

  /** The picture file for one layer entry: the painted art (small or big by pixel size) or the placeholder. */
  function pick(entry, px, art) {
    if (!entry) return null;
    if (art !== 'placeholder' && entry.file) return url(px <= SMALL_PX && entry.small ? entry.small : entry.file);
    return url(entry.placeholder || entry.file);
  }
  /** The four layer URLs of a spec, bottom to top (glow null when off). `px` = device pixels it will be drawn at. */
  function layerSources(spec, px) {
    const s = normalize(spec);
    const p = px || s.size, g = byId.get(s.glyph), fr = layers.frames[s.frame][s.shape];
    const painted = s.art !== 'placeholder' && !!g.file && !g.file.endsWith('.svg');
    const paintedFrame = s.art !== 'placeholder' && !!fr.file;
    // a drawn glyph in a painted frame shrinks to the painted frame's (narrower) opening
    const drawnScale = paintedFrame && fr.placeholderInner ? +(fr.inner / fr.placeholderInner).toFixed(3) : 1;
    return {
      plate: pick(layers.plates[s.plate][s.shape], p, s.art),
      glow: s.glow ? pick(layers.glows[s.glow], p, s.art) : null,
      glyph: pick(g, p, s.art),
      frame: pick(layers.frames[s.frame][s.shape], p, s.art),
      // painted glyphs carry a measured per-shape scale (tools/import-layers.py) that keeps them inside the opening
      glyphScale: painted ? (g.fit?.[s.shape] ?? 1) : drawnScale,
    };
  }

  /** Stacked HTML layers. Needs css/iconkit.css. Tinting is CSS: a colour layer masked by the picture, blended. */
  function iconHtml(spec, { label = '', cls = '', dpr = 2, only = null } = {}) {
    const s = normalize(spec);
    const has = k => !only || only.includes(k);   // `only`: draw just these layers (the Builder's layer-by-layer view)
    const src = layerSources(s, s.size * dpr);
    const vars = [`--ik-size:${s.size}px`, `--ik-tint:${s.tint}`, `--ik-strength:${s.strength}`, `--ik-plate:${cssUrl(src.plate)}`, `--ik-gs:${src.glyphScale}`];
    if (s.glow) vars.push(`--ik-glow:${s.glowColor}`, `--ik-glow-src:${cssUrl(src.glow)}`);
    if (s.glyphTint) vars.push(`--ik-glyph-tint:${s.glyphTint}`, `--ik-glyph-src:${cssUrl(src.glyph)}`);
    if (s.state === 'cooldown') vars.push(`--ik-cd:${Math.round(s.cd * 360)}deg`);
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    return `<span class="ik ik-${s.shape} is-${s.state}${cls ? ' ' + esc(cls) : ''}" style="${esc(vars.join(';'))}" ${a11y}>`   // lint-ok: per-icon colours and picture URLs are data, set as CSS variables
      + (has('plate') ? `<span class="ik-plate"><img src="${esc(src.plate)}" alt="" draggable="false"><i class="ik-tint"></i></span>` : '')
      // glow + glyph sit in one box cut to the plate's shape, so nothing pokes out under the frame
      + '<span class="ik-clip">'
      + (s.glow && has('glow') ? '<i class="ik-glow"></i>' : '')
      + (has('glyph') ? `<span class="ik-glyph"><img src="${esc(src.glyph)}" alt="" draggable="false">${s.glyphTint ? '<i class="ik-tint"></i>' : ''}</span>` : '')
      + '</span>'
      + (s.state === 'cooldown' && has('plate') ? '<i class="ik-cd"></i>' : '')
      + (has('frame') ? `<img class="ik-frame" src="${esc(src.frame)}" alt="" draggable="false">` : '') + '</span>';
  }

  // ---- canvas (browser only) -----------------------------------------------------------------------------------
  const images = new Map(), canvases = new Map(), dataUrls = new Map();
  function image(src) {
    if (!images.has(src)) images.set(src, new Promise((ok, bad) => { const im = new Image(); im.decoding = 'async'; im.onload = () => ok(im); im.onerror = () => bad(new Error(`iconkit: could not load ${src}`)); im.src = src; }));
    return images.get(src);
  }
  const blank = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  /** `img` recoloured: fill `color` with blend `mode` at `alpha`, then keep only the picture's own shape. */
  function tinted(img, n, color, mode, alpha = 1) {
    const c = blank(n), x = c.getContext('2d');
    x.drawImage(img, 0, 0, n, n);
    x.globalCompositeOperation = mode; x.globalAlpha = alpha; x.fillStyle = color; x.fillRect(0, 0, n, n);
    x.globalAlpha = 1;
    if (mode !== 'source-in') { x.globalCompositeOperation = 'destination-in'; x.drawImage(img, 0, 0, n, n); }   // source-in already kept the shape
    return c;
  }
  async function compose(s, n) {
    const src = layerSources(s, n);
    const [plate, glow, glyph, frame] = await Promise.all([image(src.plate), src.glow ? image(src.glow) : null, image(src.glyph), image(src.frame)]);
    const c = blank(n), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(tinted(plate, n, s.tint, 'color', s.strength), 0, 0);
    // glow + glyph drawn into one layer, cut to the plate (same as the HTML .ik-clip)
    const mid = blank(n), mc = mid.getContext('2d');
    mc.imageSmoothingQuality = 'high';
    if (glow) { mc.globalAlpha = GLOW_ALPHA; mc.drawImage(tinted(glow, n, s.glowColor, 'source-in'), 0, 0); mc.globalAlpha = 1; }
    const gs = src.glyphScale, gn = n * gs, go = (n - gn) / 2;
    mc.drawImage(s.glyphTint ? tinted(glyph, n, s.glyphTint, 'multiply') : glyph, go, go, gn, gn);
    mc.globalCompositeOperation = 'destination-in'; mc.drawImage(plate, 0, 0, n, n);
    x.drawImage(mid, 0, 0);
    if (s.state === 'cooldown' && s.cd > 0) {
      const m = blank(n), mx = m.getContext('2d');
      mx.fillStyle = 'rgba(6,8,14,.68)'; mx.beginPath(); mx.moveTo(n / 2, n / 2);
      mx.arc(n / 2, n / 2, n, -Math.PI / 2, -Math.PI / 2 + s.cd * Math.PI * 2); mx.closePath(); mx.fill();
      mx.globalCompositeOperation = 'destination-in'; mx.drawImage(plate, 0, 0, n, n);
      x.drawImage(m, 0, 0);
    }
    x.drawImage(frame, 0, 0, n, n);
    if (s.state === 'selected') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.35; x.drawImage(frame, 0, 0, n, n); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
    if (s.state === 'disabled') {
      const keep = blank(n); keep.getContext('2d').drawImage(c, 0, 0);
      x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, n, n);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, n, n);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(keep, 0, 0);
      x.globalCompositeOperation = 'source-over';
    }
    return c;
  }
  /** One composed canvas (size × scale device pixels), cached by spec key — draw it into an action bar. */
  function iconCanvas(spec, { scale = 1 } = {}) {
    const s = normalize(spec), n = Math.round(s.size * scale), k = `${specKey(s)}@${n}`;
    if (!canvases.has(k)) canvases.set(k, compose(s, n));
    return canvases.get(k);
  }
  /** The composed icon as a PNG data URL (one <img> per button), cached by spec key. */
  function iconDataUrl(spec, opts = {}) {
    const s = normalize(spec), k = `${specKey(s)}@${opts.scale || 1}`;
    if (!dataUrls.has(k)) dataUrls.set(k, iconCanvas(s, opts).then(c => c.toDataURL('image/png')));
    return dataUrls.get(k);
  }

  /** Which element × mechanic pairs have a painted glyph, only a tintable generic one, or nothing. */
  function glyphMatrix() {
    const cells = {};
    for (const e of glyphs.elements) {
      cells[e] = {};
      for (const m of Object.keys(glyphs.mechanics)) {
        const painted = glyphRows.filter(g => g.element === e && g.mechanic === m).map(g => g.id);
        const tinted = glyphRows.filter(g => !g.element && g.mechanic === m).map(g => g.id);
        cells[e][m] = { painted, tinted, status: painted.length ? 'painted' : tinted.length ? 'tinted' : 'missing' };
      }
    }
    return { elements: [...glyphs.elements], mechanics: { ...glyphs.mechanics }, cells };
  }

  return {
    data: { themes, glyphs, layers }, glyphs: glyphRows, glyph: id => byId.get(id) || null,
    themeFor, iconFor, mechanicOf, normalize, specKey, layerSources, iconHtml, iconCanvas, iconDataUrl, glyphMatrix, url,
    classes: () => Object.keys(themes.classes), elements: () => [...glyphs.elements],
    isPainted: id => !!byId.get(id)?.file?.endsWith('.webp'),
  };
}

/** Read the three data files and build a kit. In a browser it fetches them next to this module. */
export async function loadKit({ base = new URL('../', import.meta.url), readJson = u => fetch(u).then(r => { if (!r.ok) throw new Error(`iconkit: ${u} ${r.status}`); return r.json(); }) } = {}) {
  const [themes, glyphs, layers] = await Promise.all(['themes', 'glyphs', 'layers'].map(n => readJson(new URL(`data/${n}.json`, base))));
  return createKit({ themes, glyphs, layers }, { base: String(base) });
}
