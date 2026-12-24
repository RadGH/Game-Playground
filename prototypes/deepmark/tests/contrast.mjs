// Deepmark — every monster reads against the ground, measured (owner 2026-12-06, iPhone, a dark cellar: "Can't see the
// rats they're the same color as the ground. We need to ensure characters have sufficient contrast."). Also the
// browser look for the off-screen-hit fix ("I was killed by something either off screen or invisible … no indicator
// where"): the portrait camera's width, the edge arrow, the health bars and pictures of rats / bats in the dark.
//
// For each place — a cellar (flagstones), a cavern (fieldstone; ?zone=rookwood, the caverns zone), Millbridge's
// streets and the Mill Fields' meadow (round D3) — every monster kind of every Deepmark roster is stood on the floor at three spots round the hero, drawn by
// the game's own renderer and light, and measured: its silhouette (the monster alone, drawn white into a mask) against
// the ring of floor round it (WCAG relative luminance: the body's mean, the floor ring's median — a white bone or a
// spark in the ring is not "the ground"; contrast = (lighter + 0.05) / (darker +
// 0.05)). Measured twice: with the rim + lift off (before) and on (the game). The floor ring is measured with the
// monster's own shadow but without its red floor ring (the strict case).
// Pass: contrast >= MIN at every spot (town and fields: or the body DELTA brighter than the ground, or its dark outline >= MIN:1 darker — round D4), desktop (1366x820) and phone portrait (390x844); 0 console errors.
//   node prototypes/deepmark/tests/contrast.mjs [--desktop|--phone] [--only cellar|cavern|town|fields|rookwood|barrow|bleakmoor|cragpass|broken-keep|keep|reedwater|mirewood|greymere|chapel|hollow|abbey|saltreach|duskmouth|wreckers|cathedral|stonewood|cinderscar|stoneroot|crownfire|highmere|windscour|rimewood|glassbarrens|tombs|rimehalls|vault] [--base http://localhost:8401]
// Pictures: shots/contrast/. Numbers: shots/contrast/report.json.
// Takes the machine-wide heavy-job lock through the Playwright hook (tools/browser-guard.cjs): wait, never bypass.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const MIN = 3;
// Millbridge's sunlit streets (no monster ever walks there; measured because the owner asked for the town ground too):
// a body at least DELTA brighter than the street passes as well (the "set delta" of the brief) — a bright 0.5 body on a
// 0.19 street is 2.5:1 by the ratio yet plainly seen.
const DELTA = 0.3;
// the sunlit fields (round D3): monsters DO walk there and the meadow is bright (a luminance near 0.3), where 3:1 needs a
// near-white or near-black body — so outdoors a body at least DELTA brighter than the ground passes, and that is required
// round D4 ("monsters look pale / ghostly on the sunny meadow"): outdoors the glow is turned down and the body's edge is
// darkened instead — the OUTLINE (the band of the silhouette's outer 2 px) at least MIN:1 against the ground passes too
// (dark on sunlit grass; Rookwood's dark forest floor takes a pale outline: its lighter quarter vs the ground)
const passes = (x, place) => x.contrast >= MIN || ((place.kind === 'town' || place.kind === 'fields') && (x.body - x.floor >= DELTA || x.edgeC >= MIN));
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../shots/contrast/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const which = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const DEV = {
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const PLACES = [
  { id: 'cellar', q: 'go=1&cls=mage&seed=3', kind: 'dungeon' },
  { id: 'cavern', q: 'go=1&cls=mage&seed=5&zone=rookwood', kind: 'dungeon' },
  { id: 'town', q: 'go=town&cls=mage', kind: 'town' },
  { id: 'fields', q: 'go=fields&cls=mage&town=7', kind: 'fields' },   // round D3: the Mill Fields' meadow and road (monsters DO walk here: the strict rule)
  { id: 'rookwood', q: 'go=rookwood&cls=mage&town=7&open=1', kind: 'fields' },   // round D4: the autumn wood's floor
  { id: 'barrow', q: 'go=1&cls=mage&seed=4&zone=mill-fields', kind: 'dungeon' },   // round D4: the barrow's grey-green crypts
  // round D5: (the 'cavern' row above is now the Rook Caves — Rookwood's own dungeon, mossy fieldstone in a green-gold air)
  { id: 'bleakmoor', q: 'go=bleakmoor&cls=mage&town=7&open=1', kind: 'fields' },   // the heather moor
  { id: 'cragpass', q: 'go=cragpass&cls=mage&town=7&open=1', kind: 'fields' },     // the gravel pass
  { id: 'broken-keep', q: 'go=broken-keep&cls=mage&town=7&open=1', kind: 'fields' },   // the gloom hills and the bailey
  { id: 'keep', q: 'go=1&cls=mage&seed=3&zone=broken-keep&lvl=9', kind: 'dungeon' },   // the keep below: mossy stone, violet air
  // round D9: the Duskwater
  { id: 'reedwater', q: 'go=reedwater&cls=mage&town=7&open=1&lvl=11', kind: 'fields' },   // the fen
  { id: 'mirewood', q: 'go=mirewood&cls=mage&town=7&open=1&lvl=13', kind: 'fields' },     // the swamp wood
  { id: 'greymere', q: 'go=greymere&cls=mage&town=7&open=1&lvl=14', kind: 'fields' },     // the dead marsh
  { id: 'chapel', q: 'go=1&cls=mage&seed=3&zone=reedwater&lvl=12', kind: 'dungeon' },
  { id: 'hollow', q: 'go=1&cls=mage&seed=3&zone=mirewood&lvl=13', kind: 'dungeon' },
  { id: 'abbey', q: 'go=1&cls=mage&seed=3&zone=greymere&lvl=14', kind: 'dungeon' },
  // round D10: the second half
  { id: 'saltreach', q: 'go=saltreach&cls=mage&town=7&open=1&lvl=16', kind: 'fields' },   // pale sand: a dark outline
  { id: 'duskmouth', q: 'go=duskmouth&cls=mage&town=7&open=1&lvl=18', kind: 'fields' },   // bone flats at dusk
  { id: 'wreckers', q: 'go=1&cls=mage&seed=3&zone=saltreach&lvl=17', kind: 'dungeon' },
  { id: 'cathedral', q: 'go=1&cls=mage&seed=3&zone=duskmouth&lvl=19', kind: 'dungeon' },
  // round D11: the High Barrens
  { id: 'highmere', q: 'go=highmere&cls=mage&town=7&open=1&lvl=21', kind: 'town' },
  { id: 'windscour', q: 'go=windscour&cls=mage&town=7&open=1&lvl=21', kind: 'fields' },     // red rock
  { id: 'rimewood', q: 'go=rimewood&cls=mage&town=7&open=1&lvl=22', kind: 'fields' },       // snow
  { id: 'glassbarrens', q: 'go=glassbarrens&cls=mage&town=7&open=1&lvl=24', kind: 'fields' },   // pale crystal flats
  { id: 'tombs', q: 'go=1&cls=mage&seed=3&zone=windscour&lvl=22', kind: 'dungeon' },
  { id: 'rimehalls', q: 'go=1&cls=mage&seed=3&zone=rimewood&lvl=23', kind: 'dungeon' },
  { id: 'vault', q: 'go=1&cls=mage&seed=3&zone=glassbarrens&lvl=24', kind: 'dungeon' },
  // round D12: act 3's second half
  { id: 'stonewood', q: 'go=stonewood&cls=mage&town=7&open=1&lvl=26', kind: 'fields' },     // pale stone dust
  { id: 'cinderscar', q: 'go=cinderscar&cls=mage&town=7&open=1&lvl=28', kind: 'fields' },   // black ash
  { id: 'stoneroot', q: 'go=1&cls=mage&seed=3&zone=stonewood&lvl=27', kind: 'dungeon' },
  { id: 'crownfire', q: 'go=1&cls=mage&seed=3&zone=cinderscar&lvl=28', kind: 'dungeon' },
];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const report = { at: new Date().toISOString(), min: MIN, runs: {} };
let failed = false;

/** In the page: build a probe body for each kind, stand it at each spot, measure. */
async function measure(page, setting) {
  return page.evaluate(async ({ setting }) => {
    const app = window.deepmark, P = app.play, view = app.view, r = view.renderer, THREE = await import('three');
    const T = app.T, keep = { rim: T.foeRim, lift: T.foeLift, floor: T.foeFloor, outline: T.foeOutline, outlineP: T.foeOutlinePhone };
    const kinds = new Set();
    for (const t of Object.values(app.D.themes.templates)) {
      for (const ro of [t.roster, ...Object.values(t.deeper || {})]) if (ro) for (const v of Object.values(ro)) for (const id of [].concat(v)) if (typeof id === 'string') kinds.add(id);
      for (const k of ['boss', 'named']) if (t[k]) kinds.add(t[k]);
    }
    for (const pk of P.place?.plan?.packs || []) for (const m of pk.members) kinds.add(m.monster);   // the fields' own roster (round D3)
    // round D4: an outdoor zone is held to the monsters that walk there (its own packs); every dungeon kind is still measured
    // on every dungeon floor, and in town as a note. (A cave bat's flapping wings and a barrow skeleton's thin bones never
    // walk the meadow: on it they measured 2.0-2.3:1 against the outline's 3:1 on a phone.)
    if (P.S.kind === 'fields') { kinds.clear(); const FD = await fetch(new URL('data/fields.json', location.href)).then(r => r.json()); for (const b of FD[P.place.zoneId].packs.bands) for (const g of b.groups) for (const [id] of g) kinds.add(id); }
    // the sim keeps running: nobody notices the hero, nothing hits him
    for (const u of P.world.units.values()) if (u.kind === 'monster') { u.aggroRange = 0; }
    P.hero.safeUntil = 1e9;
    const tick = () => new Promise(res => requestAnimationFrame(() => res()));
    // each kind's body as the game asks for it (a unit made in a scratch world gives its art id)
    const C = await import(new URL('../oathwild/js/rules/combat.js', location.href).href);
    const scratch = C.createWorld(app.rules, { seed: 9 });
    const probes = [];
    for (const def of kinds) {
      const u = C.spawnMonster(scratch, def, 1, [0, 0], {}); if (!u) continue;
      const id = `probe:${def}`;
      const a = P.actors.unit(id, { id, k: 'monster', n: u.name, lv: 1, side: 'monsters', mh: 10, def: u.defId, art: u.art, rank: 'normal' }, {});
      probes.push({ def, id, a });
    }
    for (let i = 0; i < 1800 && probes.some(p => !p.a.body); i++) { P.actors.update(1 / 60); await tick(); }
    // (round D11) a variant in its own colours, as the game draws it (js/client/recolour.js)
    const RC = await import(new URL('js/client/recolour.js', location.href).href);
    for (const p of probes) if (p.a.body) { const spec = RC.recolourOf(app.rules, p.def); if (spec) RC.recolourBody(p.a.body.group, spec); }
    for (const p of probes) if (p.a.body) { P.foes.mark(p.a.body.group); P.foes.grow(p.a); P.foes.outline(p.a.body.group, p.a); }
    const d = P.cam.screenDirs(), h = P.hero;
    for (const p of probes) p.a.place(h.x, -500, h.z, 0);
    // three spots round the hero, each at least 3 m from him (clear of his gold ring) and from the others
    const spots = [];
    for (const [rx, uz] of [[3.5, 0], [0, 4.5], [-4, -1.5], [-3.5, 0], [0, -3.5], [4, 3], [-4, 3], [4, -3], [-4, -3]]) {
      if (spots.length >= 3) break;
      const s = P.walk.standAt(h.x + d.right.x * rx + d.up.x * uz, h.z + d.right.z * rx + d.up.z * uz);
      if (Math.hypot(s.x - h.x, s.z - h.z) < 3 || spots.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 2.5)) continue;
      spots.push(s);
    }
    const size = r.getDrawingBufferSize(new THREE.Vector2()), W = size.x, H = size.y;
    const rt = new THREE.WebGLRenderTarget(W, H);
    const gl = r.getContext(), img = new Uint8Array(W * H * 4), mask = new Uint8Array(W * H * 4);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
    const debug = [];
    // a body whose own shader moves it (the Fauna Kit's flapping wings, a rat's wiggle) keeps that shape in the mask:
    // its own patch runs, then everything is painted white
    const masks = new Map();
    const maskOf = m => {
      if (Array.isArray(m) || !m?.userData?.dmPrev) return white;
      if (!masks.has(m)) {
        const w = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, side: m.side });
        w.onBeforeCompile = (sh, r) => { m.userData.dmPrev.call(w, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = vec4(1.0);'); };
        w.customProgramCacheKey = () => `${m.customProgramCacheKey?.() || ''}|dmMask`;
        masks.set(m, w);
      }
      return masks.get(m);
    };
    const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (b, i) => 0.2126 * lin(b[i]) + 0.7152 * lin(b[i + 1]) + 0.0722 * lin(b[i + 2]);
    const out = [];
    for (const mode of setting === 'both' ? ['before', 'after'] : [setting]) {
      T.foeRim = mode === 'before' ? 0 : keep.rim; T.foeLift = mode === 'before' ? 0 : keep.lift; T.foeFloor = mode === 'before' ? 0 : keep.floor; T.foeOutline = mode === 'before' ? 0 : keep.outline; T.foeOutlinePhone = mode === 'before' ? 0 : keep.outlineP; P.foes.sync?.();
      for (const p of probes) {
        if (!p.a.body) { out.push({ def: p.def, mode, missing: true }); continue; }
        for (let si = 0; si < spots.length; si++) {
          const s = spots[si];
          // the others out of the way, the red rings off (strict: the body against the bare floor)
          // (actors.js owns each body's visibility: the others are moved far below the floor instead)
          for (const q of probes) if (q !== p && q.a.body) q.a.place(h.x, -500, h.z, 0);
          p.a.root.visible = true;
          p.a.place(s.x, P.walk.y(s.x, s.z), s.z, Math.PI * 0.25 + si);
          P.foes.discs.visible = false;
          for (let k = 0; k < 3; k++) { P.actors.update(1 / 60); P.foes.mark(p.a.root); await tick(); }
          // the picture, as the game draws it (read in the same task as the draw)
          P.foes.update(0, new Map(), { heightAt: () => 0, heightOf: () => 1, dying: new Set(), projectiles: [], hostileId: () => false });
          view.render();
          gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, img);
          // the mask: this body white, everything in front of it black (a roof or a wall hides it there too)
          const vis = view.scene.children.map(c => c.visible), fog = view.scene.fog, bg = view.scene.background;
          view.scene.fog = null; view.scene.background = null;
          const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear;
          r.setClearColor(0x000000, 1); r.setRenderTarget(rt); r.clear();
          // (only solid things hide it: glows, marks, water and anything not drawn stay out of this pass)
          p.a.root.visible = false; r.autoClear = false;
          const swap = [];
          view.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; const solid = !Array.isArray(m) && m && m.visible !== false && !m.transparent && m.depthWrite !== false && m.blending === THREE.NormalBlending && !m.isShaderMaterial;
            swap.push([o, m, o.visible]); if (solid) o.material = black; else o.visible = false; });
          r.render(view.scene, view.camera);
          for (const [o, m, v] of swap) { o.material = m; o.visible = v; }
          p.a.root.visible = true;
          for (const c of view.scene.children) c.visible = c === p.a.root;
          const mats = [];
          p.a.root.traverse(o => { if (o.isMesh) { mats.push([o, o.material]); o.material = maskOf(o.material); } });
          r.render(view.scene, view.camera); r.autoClear = ac;
          r.readRenderTargetPixels(rt, 0, 0, W, H, mask);
          r.setRenderTarget(null); r.setClearColor(cc, ca);
          for (const [o, m] of mats) o.material = m;
          view.scene.children.forEach((c, i) => { c.visible = vis[i]; });
          view.scene.fog = fog; view.scene.background = bg;
          // silhouette vs the floor round it
          let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0, sum = 0;
          // the body: its inner pixels (all four neighbours inside too — a thin wing's edge blends with the floor), or
          // every pixel when it is too thin for that
          const inMask = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[(y * W + x) * 4] > 127;
          let ni = 0, sIn = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (mask[i] > 127) { n++; const L = lum(img, i); sum += L; if (inMask(x - 1, y) && inMask(x + 1, y) && inMask(x, y - 1) && inMask(x, y + 1)) { ni++; sIn += L; } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
          // the outline band: body pixels with floor within 2 px (round D4: the dark outline outdoors)
          const band = [];
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inMask(x, y) && (!inMask(x - 2, y) || !inMask(x + 2, y) || !inMask(x, y - 2) || !inMask(x, y + 2))) band.push(lum(img, (y * W + x) * 4));
          band.sort((a, b) => a - b);
          if (ni >= n * 0.3) { sum = sIn; n = ni; }
          if (!n) { out.push({ def: p.def, mode, spot: si, offscreen: true }); continue; }
          const pad = Math.max(6, Math.round(Math.max(x1 - x0, y1 - y0) * 0.35)), gap = Math.max(4, Math.round(pad / 3));   // (gap: the glow's bloom halo is not floor)
          const fl = [];
          for (let y = Math.max(0, y0 - pad); y <= Math.min(H - 1, y1 + pad); y++) for (let x = Math.max(0, x0 - pad); x <= Math.min(W - 1, x1 + pad); x++) {
            let near = false;
            for (let dy = -gap; dy <= gap && !near; dy += gap) for (let dx = -gap; dx <= gap && !near; dx += gap) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && mask[(yy * W + xx) * 4] > 127) near = true; }
            if (near) continue;
            fl.push(lum(img, (y * W + x) * 4));
          }
          fl.sort((a, b) => a - b);
          const Ls = sum / n, Lf = fl[fl.length >> 1] ?? 0, c = (Math.max(Ls, Lf) + 0.05) / (Math.min(Ls, Lf) + 0.05);
          const Lbr = band[Math.floor(band.length * 0.75)] ?? Ls, Ldk = band[Math.floor(band.length * 0.25)] ?? Ls, Le = Ldk < Lf ? Ldk : Lbr,   // (the darker quarter of the rim band: the outline runs round most, not all, of a body seen from above)
          edgeC = Math.max((Lf + 0.05) / (Ldk + 0.05), (Lbr + 0.05) / (Lf + 0.05));   // a dark outline on bright ground or a pale one on dark ground
          if (c < 3 && mode === 'after' && debug.length < 12) {
            // a picture of the failing case: the game's pixels and the mask side by side
            const cw = x1 - x0 + 2 * pad + 1, ch = y1 - y0 + 2 * pad + 1, cv = document.createElement('canvas'); cv.width = cw * 2; cv.height = ch;
            const g = cv.getContext('2d'), id = g.createImageData(cw * 2, ch);
            for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const sx = x0 - pad + x, sy = y1 + pad - y; if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue; const i = (sy * W + sx) * 4, o = (y * cw * 2 + x) * 4, o2 = o + cw * 4; for (let k = 0; k < 3; k++) { id.data[o + k] = img[i + k]; id.data[o2 + k] = mask[i + k]; } id.data[o + 3] = id.data[o2 + 3] = 255; }
            g.putImageData(id, 0, 0); debug.push({ name: `${p.def}-${si}`, url: cv.toDataURL('image/png') });
            if (debug.length === 1) {   // the first failure whole: picture | mask
              const fc = document.createElement('canvas'); fc.width = W * 2; fc.height = H; const fg = fc.getContext('2d'), fd = fg.createImageData(W * 2, H);
              for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((H - 1 - y) * W + x) * 4, o = (y * W * 2 + x) * 4, o2 = o + W * 4; for (let k = 0; k < 3; k++) { fd.data[o + k] = img[i + k]; fd.data[o2 + k] = mask[i + k]; } fd.data[o + 3] = fd.data[o2 + 3] = 255; }
              fg.putImageData(fd, 0, 0); debug.push({ name: `whole-${p.def}-${si}`, url: fc.toDataURL('image/png') });
            }
          }
          out.push({ def: p.def, mode, spot: si, at: [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10], px: n, body: +Ls.toFixed(4), floor: +Lf.toFixed(4), contrast: +c.toFixed(2), edge: +Le.toFixed(4), edgeC: +edgeC.toFixed(2) });
        }
      }
    }
    T.foeRim = keep.rim; T.foeLift = keep.lift; T.foeFloor = keep.floor; T.foeOutline = keep.outline; T.foeOutlinePhone = keep.outlineP;
    rt.dispose();
    // leave every probe standing round the hero for the picture (rings on)
    probes.forEach((p, i) => { const a = i / probes.length * Math.PI * 2, s = P.walk.standAt(h.x + Math.sin(a) * 4.5, h.z + Math.cos(a) * 4.5); p.a.root.visible = true; p.a.place(s.x, P.walk.y(s.x, s.z), s.z, a + Math.PI); });
    P.foes.discs.visible = true;
    return { out, debug };
  }, { setting });
}

for (const dev of which) {
  const ctx = await browser.newContext(DEV[dev]);
  const R = report.runs[dev] = { places: {} };
  const errors = [];
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
  for (const place of PLACES.filter(q => !only || q.id === only)) {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${place.id} pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(`${place.id} console: ${m.text()}`); });
    try {
      await page.goto(`${base}/prototypes/deepmark/index.html?${place.q}`, { waitUntil: 'load' });
      await page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.gameEye.state().play?.kind === k && window.deepmark.play?.started(), place.kind, { timeout: 240000 });
      await page.waitForTimeout(2500);
      const cam = await page.evaluate(() => ({ span: Math.round(window.deepmark.play.cam.span() * 10) / 10, fov: Math.round(window.deepmark.view.camera.fov * 10) / 10, distance: window.deepmark.play.cam.state.distance, exposure: window.deepmark.view.renderer.toneMappingExposure }));
      const { out: rows, debug } = await measure(page, 'both');
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}${dev}-${place.id}-monsters.jpg`, quality: 82 });
      const after = rows.filter(x => x.mode === 'after' && x.contrast), before = rows.filter(x => x.mode === 'before' && x.contrast);
      const worst = after.reduce((a, b) => (b.contrast < a.contrast ? b : a), after[0] || {});
      const worstBefore = before.reduce((a, b) => (b.contrast < a.contrast ? b : a), before[0] || {});
      const missing = rows.filter(x => x.missing).map(x => x.def);
      const low = after.filter(x => !passes(x, place));
      const byKind = {};
      for (const x of rows) if (x.contrast) { const k = byKind[x.def] ||= { before: [], after: [] }; k[x.mode].push(x.contrast); }
      const kinds = Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { before: Math.min(...v.before), after: Math.min(...v.after) }]));
      const edges = after.map(x => x.edgeC).sort((a, b) => a - b), bodies = after.map(x => +(x.body - x.floor).toFixed(3)).sort((a, b) => a - b);
      if (place.kind !== 'dungeon') console.log(dev, place.id, 'outline vs ground (worst, median):', edges[0], edges[edges.length >> 1], '· body minus ground (worst, median):', bodies[0], bodies[bodies.length >> 1]);
      R.places[place.id] = { cam, measured: after.length, worst, worstBefore, low, missing: [...new Set(missing)], kinds };
      console.log(dev, place.id, JSON.stringify({ cam, measured: after.length, worst: [worst.def, worst.contrast], worstBefore: [worstBefore.def, worstBefore.contrast], low: low.length, missing: R.places[place.id].missing }));
      // pictures of the failing cases only (the game's pixels | the mask), for a look
      const lowNames = new Set(low.map(x => `${x.def}-${x.spot}`));
      for (const d of debug) if (lowNames.has(d.name.replace(/^whole-/, ''))) writeFileSync(`${OUT}debug-${dev}-${place.id}-${d.name}.png`, Buffer.from(d.url.split(',')[1], 'base64'));
      if (low.length) (place.kind === 'town' ? console.log : errors.push.bind(errors))((place.kind === 'town' ? 'note (no monster ever walks in town): ' : '') + `${place.id}: ${low.length} spots under ${MIN}:1${place.kind !== 'dungeon' ? ` (or +${DELTA})` : ''} (${[...new Set(low.map(x => x.def))].join(', ')})`);
      if (!after.length) errors.push(`${place.id}: nothing measured`);
      if (missing.length) errors.push(`${place.id}: no body for ${[...new Set(missing)].join(', ')}`);
      if (place.kind === 'dungeon') {
        if (dev === 'phone' && cam.span < 14) errors.push(`${place.id}: portrait phone sees ${cam.span} m across (want >= 14: shooters stand ~8 m off, the edge arrow covers the rest)`);
        // a hit from a foe off the screen: the red edge arrow points at it; a hit from one in view: none
        const arrow = await page.evaluate(async () => {
          const P = window.deepmark.play, d = P.cam.screenDirs(), h = P.hero;
          const foe = [...P.S.units.values()].find(u => u.hostile && !u.downed);
          if (!foe) return { none: true };
          const far = P.walk.standAt(h.x + d.right.x * 14, h.z + d.right.z * 14);
          foe.u.x = foe.sx = foe.ox = far.x; foe.u.z = foe.sz = foe.oz = far.z;
          window.deepmark.hud.hurtBy(foe.id, 6, P.hero.maxHp);
          P.hero.hp = Math.max(1, P.hero.hp - 1);
          await new Promise(r => setTimeout(r, 250));
          const a = window.deepmark.hud.arrowsShown(), p = P.cam.project(far.x, 0.8, far.z);
          return { arrows: a, foeOnScreen: p.on && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight, bars: window.deepmark.hud.barsShown() };
        });
        R.places[place.id].arrow = arrow;
        console.log(dev, place.id, 'arrow', JSON.stringify(arrow));
        await page.screenshot({ path: `${OUT}${dev}-${place.id}-edge-arrow.jpg`, quality: 82 });
        if (!arrow.none && !arrow.foeOnScreen && !(arrow.arrows?.length >= 1)) errors.push(`${place.id}: a hit from off screen showed no edge arrow`);
        if (!arrow.none && arrow.arrows?.length && arrow.arrows[0].x < innerWidthOf(dev) / 2) errors.push(`${place.id}: the arrow is on the wrong side (${arrow.arrows[0].x})`);
      }
    } catch (e) { errors.push(`${place.id} script: ${e.message}`); await page.screenshot({ path: `${OUT}${dev}-${place.id}-fail.png` }).catch(() => {}); }
    await page.close();
  }
  R.errors = errors;
  if (errors.length) { failed = true; console.log(dev, 'ERRORS', errors.slice(0, 12)); } else console.log(dev, '0 errors');
  await ctx.close();
}
function innerWidthOf(dev) { return DEV[dev].viewport.width; }
await browser.close();
writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
process.exit(failed ? 1 : 0);
