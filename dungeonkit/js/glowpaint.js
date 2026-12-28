// Dungeon Kit — painted glow for the Biome Kit's fungus and crystals underground (S6, 2026-12-11). Browser only.
//
// The Biome Kit draws mushrooms and crystals for open daylight: its own lit materials, pale caps, flat blue crystals.
// In a dark cavern they read flat and pale (owner queue S6). Here, and only for the dungeon, those meshes swap to two
// dungeon materials (one shader program between them) that paint them in the K4 look:
//   * painted colour — each piece gets a cavern palette (deep colour → light colour, never black: painter's rule),
//     stems shade from a slate foot to a pale top, the painted atlas laid over as grain (crystal cell on crystals, rock
//     cell on their stone base, a soft cell on fungus);
//   * glow — gills and undersides glow in the piece's light colour, glowcaps' own glow parts glow hard, crystals glow
//     from inside (brighter to the tips) with a bright rim, caps a faint bioluminescent rim; a slow pulse on crystals;
//   * baked light — the dungeon's fire light at each piece (per instance, like the painted pieces).
// The Biome Kit's geometry, its other users and its materials are unchanged (the swap happens on the dungeon's copy).
//
//   const mats = glowMaterials(art, bakeU)       once per scene (dispose them with the scene)
//   paintGlow(group, { materials: mats, bakeAt, palettes }) → { count }   group = buildProps(...).group
//   GLOW_KINDS        the Biome Kit kinds this repaints     tickGlow(t)   the pulse clock (scene3d's tickFluids calls it)
import * as THREE from 'three';

export const GLOW_KINDS = { mushroom_cluster: 'fungus', glow_mushroom: 'fungus', giant_mushroom: 'fungus', crystal_cluster: 'crystal', giant_crystal: 'crystal' };
// cavern palettes: [dark, light, glow]. Dark colours stay colours (deep teal, violet), never #000.
export const PALETTES = {
  fungus: [['#1f3d4c', '#62c6b6', '#62e0c9'], ['#2e2452', '#a47cdc', '#b48cff'], ['#22305e', '#7192e2', '#7fc0ff'], ['#40223f', '#b8648e', '#62e0c9']],
  glowcap: [['#1c4048', '#7ce0cc', '#62e0c9'], ['#2a2a58', '#9a8cf0', '#8fd8ff']],
  crystal: [['#2b2062', '#bba4ff', '#9d8cff'], ['#3a1f58', '#d29cff', '#c08cff'], ['#1e3462', '#a2ccff', '#8ab8ff']],
};
const GLOW_TIME = { value: 0 };
export const tickGlow = t => { GLOW_TIME.value = t; };

const PART = { rock: 0, crystal: 1, stem: 2, cap: 3, gill: 4 };
/** Per corner: x part, y height share (0 foot → 1 top), z glow already painted in (Biome Kit colour > 1), w shade. */
function partsOf(geo, kind) {
  const c = geo.getAttribute('color'), p = geo.getAttribute('position'), n = geo.getAttribute('normal'), N = p.count;
  geo.computeBoundingBox();
  const y0 = geo.boundingBox.min.y, top = Math.max(0.01, geo.boundingBox.max.y - y0);
  const out = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const r = c.getX(i), g = c.getY(i), b = c.getZ(i), glow = Math.max(r, g, b) - 1;
    const h = (p.getY(i) - y0) / top, lum = Math.min(1, r * 0.3 + g * 0.59 + b * 0.11);
    let part;
    if (GLOW_KINDS[kind] === 'crystal') part = b / Math.max(0.01, r) > 1.2 ? PART.crystal : PART.rock;   // crystal hue is blue-heavy, the stone base near grey
    else if (glow > 0.02 || (n && n.getY(i) < -0.3)) part = PART.gill;                                   // glowing gills / undersides
    else if (g / Math.max(0.01, r) > 0.86 && b / Math.max(0.01, r) > 0.68 && b / Math.max(0.01, r) < 0.95) part = PART.stem;   // the pale warm stem (and cap flecks)
    else part = PART.cap;
    out.set([part, h, Math.max(0, glow), lum], i * 4);
  }
  return out;
}

const VERT_PARS = /* glsl */`
  attribute vec4 aGp; attribute vec3 iBake; attribute vec3 iDark; attribute vec3 iLight; attribute vec3 iGlow;
  uniform float uGlowTime;
  varying vec3 vBake; varying vec3 vGlowC; varying vec3 vEm; varying vec3 vGw; varying vec3 vGn; varying vec4 vGp; varying float vPulse;
`;
const VERT_MAIN = /* glsl */`
  {
    mat4 gM = modelMatrix * instanceMatrix;
    vGw = (gM * vec4(transformed, 1.0)).xyz;
    vGn = normalize(mat3(gM) * objectNormal);
    vGp = aGp; vBake = iBake; vGlowC = iGlow;
    int part = int(aGp.x + 0.5);
    float h = aGp.y, lum = aGp.w;
    vPulse = 0.88 + 0.12 * sin(uGlowTime * 1.3 + gM[3].x * 0.7 + gM[3].z * 0.5);
    vec3 paint; vec3 em = vec3(0.0);
    if (part == 0) { paint = mix(iDark * 1.6 + 0.08, vec3(0.46, 0.47, 0.52), 0.55) * (0.7 + 0.5 * lum); }                  // the crystal's stone base
    else if (part == 1) { paint = mix(iDark, iLight, clamp(0.05 + 0.2 * lum + 0.3 * h, 0.0, 1.0)); em = mix(iDark, iGlow, 0.35 + 0.65 * h) * (0.12 + 0.9 * h * h) + iGlow * aGp.z * 0.12; }
    else if (part == 2) { paint = mix(mix(iDark, vec3(0.24, 0.3, 0.34), 0.5), vec3(0.78, 0.82, 0.76), smoothstep(0.0, 0.55, h)); em = iGlow * smoothstep(0.5, 0.75, h) * 0.06; }
    else if (part == 3) { paint = mix(iDark, iLight, clamp(0.05 + 0.45 * smoothstep(0.45, 1.0, h) + 0.25 * lum, 0.0, 1.0)); em = iLight * 0.02; }
    else { paint = mix(iDark, iGlow, 0.55); em = iGlow * (0.45 + 0.9 * min(aGp.z, 1.0)); }
    vColor.rgb = paint; vEm = em;
  }
`;
const FRAG_PARS = /* glsl */`
  uniform sampler2D tGrain; uniform vec4 uCellCrystal; uniform vec4 uCellRock; uniform vec4 uCellSoft; uniform float uBake;
  varying vec3 vBake; varying vec3 vGlowC; varying vec3 vEm; varying vec3 vGw; varying vec3 vGn; varying vec4 vGp; varying float vPulse;
  // one painted cell of the atlas laid from three sides (the cell's gutter wraps, so the repeat has no seam)
  float gCell(vec4 cell, vec3 p, vec3 n, float metres) {
    vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
    vec2 s = cell.zw / metres;
    vec2 a = p.zy, c = p.xz, d = p.xy;
    float la = dot(textureGrad(tGrain, cell.xy + fract(a / metres) * cell.zw, dFdx(a) * s, dFdy(a) * s).rgb, vec3(0.3, 0.59, 0.11));
    float lc = dot(textureGrad(tGrain, cell.xy + fract(c / metres) * cell.zw, dFdx(c) * s, dFdy(c) * s).rgb, vec3(0.3, 0.59, 0.11));
    float ld = dot(textureGrad(tGrain, cell.xy + fract(d / metres) * cell.zw, dFdx(d) * s, dFdy(d) * s).rgb, vec3(0.3, 0.59, 0.11));
    float mean = dot(textureLod(tGrain, cell.xy + cell.zw * 0.5, 9.0).rgb, vec3(0.3, 0.59, 0.11));
    return (la * b.x + lc * b.y + ld * b.z) / max(0.05, mean);
  }
`;
const FRAG_MAP = /* glsl */`
  {
    int part = int(vGp.x + 0.5);
    vec3 n = normalize(vGn);
    float g = part == 1 ? gCell(uCellCrystal, vGw, n, 0.9) : part == 0 ? gCell(uCellRock, vGw, n, 1.4) : gCell(uCellSoft, vGw, n, 1.1);
    diffuseColor.rgb *= mix(1.0, clamp(g, 0.4, 1.7), part == 1 ? 0.55 : part == 0 ? 0.6 : 0.4);
  }
`;
const FRAG_EMIT = /* glsl */`
  #include <emissivemap_fragment>
  {
    int part = int(vGp.x + 0.5);
    vec3 n = normalize(vGn), v = normalize(cameraPosition - vGw);
    float rim = pow(1.0 - clamp(abs(dot(n, v)), 0.0, 1.0), 3.0);
    float rimK = part == 1 ? 0.9 : part == 3 ? 0.35 : part == 4 ? 0.5 : part == 2 ? 0.12 : 0.0;
    // painted form: a fixed key from above one side, so facets and caps read in bands even where no light reaches
    float key = clamp(dot(n, normalize(vec3(0.45, 0.8, 0.35))), 0.0, 1.0);
    // crystals: a low key from one side + a little per facet (flat faces: the normal names the facet), so neighbouring
    // faces always differ
    if (part == 1) key = clamp(0.15 + 0.85 * dot(n, normalize(vec3(0.75, 0.3, -0.58))), 0.0, 1.0) * 0.8 + 0.2 * fract(sin(dot(floor(n * 4.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float form = part == 1 ? 0.45 + 0.9 * key : part == 3 ? 0.7 + 0.45 * key : 1.0;
    diffuseColor.rgb *= part == 1 || part == 3 ? 0.75 + 0.35 * key : 1.0;
    totalEmissiveRadiance += (vEm * form + vGlowC * rim * rimK) * (part == 1 ? vPulse : 1.0);
    // the fire baked at the piece, shaped by the same painted form (a lit side and a shade side, not one flat wash)
    totalEmissiveRadiance += vBake * uBake * diffuseColor.rgb * (part == 1 ? 0.25 + 0.75 * key : part == 3 ? 0.35 + 0.8 * key : 0.6 + 0.4 * key);
  }
`;

/** The two dungeon materials (fungus, crystal) for one scene: one shader program; bake = the scene's baked-light uniform. */
export function glowMaterials(art, bake) { return { fungus: material('fungus', art, bake), crystal: material('crystal', art, bake) }; }
function material(kind, art, bake) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'crystal' ? 0.32 : 0.72, metalness: 0 });
  const cell = name => new THREE.Vector4(...(art.looks[name]?.rect ?? [0, 0, 1, 1]));
  const uniforms = { tGrain: { value: art.tex }, uCellCrystal: { value: cell('crystal') }, uCellRock: { value: cell('rock') }, uCellSoft: { value: cell('iron') }, uBake: bake, uGlowTime: GLOW_TIME };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <project_vertex>', VERT_MAIN + '\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAP)
      .replace('#include <emissivemap_fragment>', FRAG_EMIT);
  };
  m.customProgramCacheKey = () => 'dungeonkit-glowpaint-v1';   // fungus + crystal: one program, two materials
  m.name = 'dungeonkit glow ' + kind;
  return m;
}

const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
/**
 * Repaint the fungus and crystal meshes of a Biome Kit props group (buildProps(...).group) for the dungeon.
 * bakeAt(x, y, z) → [r, g, b] the fire light at a spot; palettes { fungus, glowcap, crystal } override PALETTES
 * (a theme's style.glow). Each instance picks its palette from its spot (same plan → same colours).
 */
export function paintGlow(group, { materials, bakeAt = null, palettes = {} } = {}) {
  const P = { ...PALETTES, ...palettes };
  let count = 0;
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh) continue;
    const kind = mesh.name.split('|')[0], family = GLOW_KINDS[kind];
    if (!family) continue;
    const geo = mesh.geometry, n = mesh.count;
    geo.setAttribute('aGp', new THREE.BufferAttribute(partsOf(geo, kind), 4));
    const bakeA = new Float32Array(n * 3), dark = new Float32Array(n * 3), light = new Float32Array(n * 3), glow = new Float32Array(n * 3);
    const list = kind === 'glow_mushroom' ? P.glowcap : P[family];
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, _m); _m.decompose(_p, _q, _s);
      const pal = list[Math.floor(hash(_p.x, _p.z) * list.length) % list.length];
      dark.set(_c.set(pal[0]).toArray(), i * 3); light.set(_c.set(pal[1]).toArray(), i * 3); glow.set(_c.set(pal[2]).toArray(), i * 3);
      const top = (geo.boundingBox.max.y) * _s.y;
      const b = bakeAt ? bakeAt(_p.x, _p.y + Math.min(2, top * 0.5), _p.z) : null;
      if (b) bakeA.set(b, i * 3);
    }
    geo.setAttribute('iBake', new THREE.InstancedBufferAttribute(bakeA, 3));
    geo.setAttribute('iDark', new THREE.InstancedBufferAttribute(dark, 3));
    geo.setAttribute('iLight', new THREE.InstancedBufferAttribute(light, 3));
    geo.setAttribute('iGlow', new THREE.InstancedBufferAttribute(glow, 3));
    mesh.material = materials[family];
    mesh.userData.glowPaint = family;
    count += n;
  }
  return { count };
}

/**
 * Far Wilds C4 (2026-12-28, "a dark unpainted rock on Thornmere Lodge's floor"): the Biome Kit's other pieces in a
 * dungeon — rocks, scree, bones, broken columns, skulls — took no baked fire, so next to the painted stone (fire baked
 * per vertex) and the painted pieces (per instance) they stood dark and flat, like something not yet painted. Each now
 * takes the fire at its spot per instance, the same way the pieces do: a dungeon-side copy of its Biome Kit material
 * (the kit's own shader kept: grain, moss, colours), one per source material, the Biome Kit's materials untouched.
 * → { count, materials } (the copies: the caller disposes them with the level)
 */
export function bakeStone(group, { bake, bakeAt, copies = new Map() }) {
  let count = 0;
  const made = [];
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh || mesh.userData.glowPaint || !bakeAt) continue;
    const src = mesh.material; if (!src || Array.isArray(src)) continue;
    let m = copies.get(src);   // (one copy per source material for this dungeon: pass the same copies for every level)
    if (!m) {
      m = src.clone(); m.name = (src.name || 'biome') + ' (dungeon fire)';
      const key = (src.customProgramCacheKey?.() || src.name || 'biome') + '-dkfire';
      m.onBeforeCompile = (sh, r) => {
        src.onBeforeCompile?.(sh, r);
        sh.uniforms.uDkBake = bake;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iBake;\nvarying vec3 vDkBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDkBake = iBake;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDkBake;\nuniform float uDkBake;').replace('#include <lights_fragment_begin>', 'totalEmissiveRadiance += vDkBake * uDkBake * diffuseColor.rgb;\n#include <lights_fragment_begin>');
      };
      m.customProgramCacheKey = () => key;
      copies.set(src, m); made.push(m);
    }
    const geo = mesh.geometry, n = mesh.count, arr = new Float32Array(n * 3);
    if (!geo.boundingBox) geo.computeBoundingBox();
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, _m); _m.decompose(_p, _q, _s);
      // (a rock half sunk into a rough wall has its middle in the rock: the brightest of its middle and four spots round
      // it, a metre and a half out, is the fire that reaches its open side)
      const y = _p.y + Math.min(1.2, geo.boundingBox.max.y * _s.y * 0.5 + 0.3), r = Math.max(1.5, _s.x * 0.8);
      let best = null, bs = -1;
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const b = bakeAt(_p.x + dx, y, _p.z + dz); const sum = b ? b[0] + b[1] + b[2] : -1; if (sum > bs) { bs = sum; best = b; } }
      if (best) arr.set(best, i * 3);
    }
    geo.setAttribute('iBake', new THREE.InstancedBufferAttribute(arr, 3));
    mesh.material = m; mesh.userData.stoneBake = true;
    count += n;
  }
  return { count, materials: made };
}
