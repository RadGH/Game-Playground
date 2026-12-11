// Recolour — a monster drawn in other colours on a body that already exists (shared since 2026-12-11; first made for
// Deepmark round D11, where Morrowmaw the Duskwater Wyrm had to stop wearing the Cinder Wyrm's orange).
//
// A recolour spec is   { "hue": "#1f8f86", "mix": 0.9, "sat": 1, "val": 1, "satFloor"?, "valFloor"?, "lift"?, "parts"? }
// Every pixel of the body's painted texture keeps its own lightness and (scaled) saturation; only the hue moves, so
// scales, eyes and shading stay readable — a multiply tint (Oathwild's art.json `tint`) only darkens an orange body
// towards brown.
//   hue       the new colour (only its hue is used; its saturation sets how strongly greys take it, see satFloor)
//   mix       0..1, how far each pixel goes to the new colour (default 0.9)
//   sat, val  multiply saturation / brightness (defaults 1)
//   satFloor  near-grey parts take at least this much colour so the body reads as one colour (default min(0.55, hue sat × 0.6))
//   valFloor  painter's rule: the recolour never makes a pixel darker than this (or than it was) — no new black (default 0.08)
//   lift      opt-in: the darkest parts are raised to at least this brightness in the new hue, so dark reads as a deep
//             colour, never black (default 0: Deepmark's bodies are drawn exactly as before)
//   parts     per material / mesh name: [{ "match": "eye", "keep": true }] leaves those parts alone,
//             [{ "match": "cloth", "hue": "#…", … }] gives them their own spec (first match wins; case-insensitive text)
//
// Named variants live in data/recolours.json (beside this file's page, model-library/): a game names "frost-goblin"
// and gets a base body + a spec. Base bodies are Oathwild monster ids (`monster`, drawn the way the game finds a body:
// Model Library model, fal.ai body, critter) or Model Library ids (`model`).
//
//   recolourBody(group, spec)          → materials cloned for this body and patched (safe to call again). → how many
//   recolourOf(rules, defId)           → an Oathwild-rules monster row's spec or null (a string names a variant: useRecolours)
//   useRecolours(table) / loadRecolours(url?) → set / fetch the named table;  variant(id, table?) → the row or null
//   specOf(nameOrSpec, table?)         → a spec from a variant name or a spec object
//   recolourRgb([r,g,b], spec)         → the same maths on one colour in plain JS (tests, swatches)
//   checkSpec(spec)                    → [] or the reasons the spec breaks the painter's rule

const done = new WeakSet();
let TABLE = null;

/** Hex colour → { h, s, l } (0..1), no three.js needed. */
export function hexHsl(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}

/** A spec with every default filled in (the numbers the shader gets). */
export function fullSpec(spec) {
  const hsl = hexHsl(spec?.hue || '#1f8f86');
  return {
    hue: hsl.h, mix: spec?.mix ?? 0.9, sat: spec?.sat ?? 1, val: spec?.val ?? 1,
    satFloor: spec?.satFloor ?? Math.min(0.55, hsl.s * 0.6), valFloor: spec?.valFloor ?? 0.08, lift: spec?.lift ?? 0,
  };
}

const rgbHsv = ([r, g, b]) => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
  return [h, max ? d / max : 0, max];
};
const hsvRgb = ([h, s, v]) => [1, 2 / 3, 1 / 3].map(k => v * (1 + s * (Math.min(1, Math.max(0, Math.abs(((h + k) % 1) * 6 - 3) - 1)) - 1)));   // the shader's dmHsv2Rgb
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = x => Math.min(1, Math.max(0, x));

/** The recolour of one linear colour [r,g,b] (0..1) — the shader's maths in plain JS. */
export function recolourRgb(rgb, spec) {
  const S = spec && 'satFloor' in spec && typeof spec.hue === 'number' ? spec : fullSpec(spec);
  const H = rgbHsv(rgb), v0 = H[2];
  H[0] = S.hue;
  H[1] = clamp01(Math.max(H[1] * S.sat, S.satFloor * smooth(0.08, 0.3, v0)));
  H[2] = Math.max(v0 * S.val, Math.min(v0, S.valFloor), S.lift);
  if (S.lift > 0) H[1] = Math.max(H[1], S.satFloor);
  const out = hsvRgb(H);
  return rgb.map((c, i) => c + (out[i] - c) * S.mix);
}

/** Painter's rule check for one spec: [] when fine, else the reasons. */
export function checkSpec(spec) {
  const bad = [];
  if (!/^#[0-9a-f]{6}$/i.test(spec?.hue || '')) { bad.push(`hue "${spec?.hue}" is not a #rrggbb colour`); return bad; }
  const S = fullSpec(spec), hsl = hexHsl(spec.hue);
  if (hsl.l < 0.15) bad.push(`hue ${spec.hue} is nearly black`);
  if (!(S.mix > 0 && S.mix <= 1)) bad.push(`mix ${S.mix} outside 0..1`);
  if (!(S.val >= 0.6 && S.val <= 2)) bad.push(`val ${S.val} would crush or blow out the body`);
  if (!(S.sat >= 0 && S.sat <= 2)) bad.push(`sat ${S.sat} outside 0..2`);
  if (!(S.valFloor >= 0.04)) bad.push(`valFloor ${S.valFloor} lets the recolour make black`);
  // a spread of painted colours (dark leather to pale bone): nothing comes out darker than the floor unless it was already
  for (const c of [[0.02, 0.02, 0.02], [0.06, 0.04, 0.03], [0.2, 0.1, 0.05], [0.5, 0.25, 0.1], [0.4, 0.4, 0.4], [0.9, 0.85, 0.7], [0.1, 0.3, 0.1]]) {
    const o = recolourRgb(c, S), v = Math.max(...o), v0 = Math.max(...c);
    // (a mix of two colours can sit a little under both in brightness, hence the half)
    if (v < Math.min(v0, S.valFloor) * 0.5) bad.push(`colour ${c.join(',')} goes darker than the floor (${v.toFixed(3)})`);
  }
  return bad;
}

// ---------- named variants ----------
/** Use this table of named variants (data/recolours.json's object). */
export function useRecolours(table) { TABLE = table || null; return TABLE; }
/** Fetch the named table (default: this kit's data/recolours.json) and use it. */
export async function loadRecolours(url = new URL('../data/recolours.json', import.meta.url)) {
  return useRecolours(await (await fetch(url)).json());
}
/** A named variant row { name, monster | model, recolour, scale? } or null. */
export function variant(id, table = TABLE) { return table?.variants?.[id] || null; }
/** A spec from a variant name or a spec object. */
export function specOf(x, table = TABLE) { return typeof x === 'string' ? variant(x, table)?.recolour || null : x || null; }

/** The recolour spec of an Oathwild-rules monster row (by its id), or null. A string names a variant. */
export function recolourOf(rules, defId) {
  if (!defId) return null;
  const row = rules?.data?.monsters?.monsters?.[defId];
  return specOf(row?.recolour || null);
}

// ---------- drawing ----------
const GLSL = `
vec3 dmRgb2Hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y), e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 dmHsv2Rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
uniform float dmRcHue; uniform float dmRcMix; uniform float dmRcSat; uniform float dmRcVal; uniform float dmRcFloor;
uniform float dmRcVFloor; uniform float dmRcLift;`;

/** One material turned to the spec's hue (a fresh copy: never the body catalogue's shared material). */
function patch(m, spec) {
  const S = fullSpec(spec);
  const U = {
    dmRcHue: { value: S.hue }, dmRcMix: { value: S.mix }, dmRcSat: { value: S.sat }, dmRcVal: { value: S.val },
    dmRcFloor: { value: S.satFloor }, dmRcVFloor: { value: S.valFloor }, dmRcLift: { value: S.lift },
  };
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 dmC = diffuseColor.rgb; vec3 dmH = dmRgb2Hsv(dmC); float dmV0 = dmH.z;
    // the hue moves to the spec's; a near-grey part takes a little of it (dmRcFloor) so the whole body reads as one colour
    dmH.x = dmRcHue; dmH.y = clamp(max(dmH.y * dmRcSat, dmRcFloor * smoothstep(0.08, 0.3, dmV0)), 0.0, 1.0);
    // painter's rule: never darker than the floor (or than it was); with a lift, dark reads as a deep colour
    dmH.z = max(max(dmV0 * dmRcVal, min(dmV0, dmRcVFloor)), dmRcLift);
    if (dmRcLift > 0.0) dmH.y = max(dmH.y, dmRcFloor);
    diffuseColor.rgb = mix(dmC, dmHsv2Rgb(dmH), dmRcMix); }`);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|dmRecol`;
  m.userData.dmRecol = U;
  m.needsUpdate = true;
  done.add(m);
  return m;
}

/** The spec for one mesh / material (the `parts` list: keep or its own spec), or null to leave it. */
function partSpec(spec, mesh, mat) {
  if (!spec.parts?.length) return spec;
  const name = `${mesh.name || ''} ${mat.name || ''}`.toLowerCase();
  const p = spec.parts.find(q => q.match && name.includes(String(q.match).toLowerCase()));
  if (!p) return spec;
  if (p.keep) return null;
  return { ...spec, ...p, parts: undefined };
}

/** Turn a body's colours (its own copies of the materials). A variant name works too. → how many materials were patched. */
export function recolourBody(group, spec) {
  spec = specOf(spec);
  if (!group || !spec) return 0;
  let n = 0;
  group.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.dmOutline) return;
    const list = [].concat(o.material);
    if (list.every(m => done.has(m))) return;
    const fresh = list.map(m => {
      if (done.has(m) || m.isShaderMaterial || !m.color) return m;
      const s = partSpec(spec, o, m);
      if (!s) { done.add(m); return m; }
      return patch(m.clone(), s);
    });
    o.material = Array.isArray(o.material) ? fresh : fresh[0];
    n += fresh.length;
  });
  return n;
}
