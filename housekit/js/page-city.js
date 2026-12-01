// House Kit review page — the "City" tab (js/town.js planTown through the public entry point hk.town()). Kept apart from
// js/page.js like the Walls & castles tab: page.js hands it its stage helpers and calls build / sync / wire.
//
// Owner 2026-11-30: "Roads should have road hierarchy … a downtown/market strip … smaller roads and even smaller
// alleyways, depending on density. Our city generator should be able to build much larger scale cities like 8x bigger
// than the Market demo … tie that into our new biome/tree kit system so they can automatically fit the biome."
// Size (x the Market demo's area), density, culture (the Village tab's), biome (the trees, bushes and rocks in the town's
// yards, verges, greens and copses — js/decor-biome.js), seed; the numbers: build time, houses, triangles, meshes,
// draw calls, memory.
import * as THREE from 'three';

const BIOMES = [['temperate_deciduous', 'Broadleaf'], ['temperate_mixed', 'Mixed wood'], ['boreal_taiga', 'Taiga'], ['mediterranean', 'Mediterranean'], ['desert_xeric', 'Desert scrub'], ['sand_desert', 'Sand desert'], ['savanna', 'Savanna'], ['tropical_rainforest', 'Rainforest'], ['autumn_deciduous', 'Autumn'], ['orchard', 'Orchard'], ['swamp_wetland', 'Swamp']];
const ground = (x, z) => 0.012 * x + 0.008 * z + 0.8 * Math.sin(x / 37) * Math.cos(z / 41);

export function cityTab(env) {
  const { state, $, el, fmt } = env;
  const Q = new URLSearchParams(location.search);
  Object.assign(state, {
    csize: Math.max(1, Math.min(12, +(Q.get('csize') || 8))), cdens: Math.max(0, Math.min(1, +(Q.get('cdens') ?? 0.6))),
    cbiome: BIOMES.some(b => b[0] === Q.get('cbiome')) ? Q.get('cbiome') : 'temperate_deciduous', ctrees: Q.get('ctrees') !== '0', cseed: +(Q.get('cseed') || 1),
  });
  let decor = null, token = 0;

  async function build() {
    const my = ++token;
    const t0 = performance.now(), hk = env.hk();
    const res = hk.town({ size: state.csize, density: state.cdens, seed: state.cseed, culture: state.culture, quality: state.quality }, { groundAt: ground, chunk: 48, decor: true });
    const tPlan = performance.now() - t0;
    env.addBuilt(res);
    const [x0, z0, x1, z1] = res.town.bounds;
    const gm = env.groundMesh(x0 - 6, z0 - 6, x1 + 6, z1 + 6, (x, z) => ground(x, z) - 0.05, 2);
    env.content.add(gm);
    // the ground takes the biome's colour (the Biome Kit's ground.color, over the page's grass)
    import('../../biomekit/js/kit.js').then(({ getBiome }) => { const c = getBiome(state.cbiome)?.ground?.color; if (c && my === token) { gm.material = gm.material.clone(); gm.material.color.set(c).lerp(new THREE.Color('#ffffff'), 0.35); } }).catch(() => {});
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.max(x1 - x0, z1 - z0) / 2;
    env.frame(R * 0.7, new THREE.Vector3(cx, 1, cz), true);
    const controls = env.controls(), camera = env.camera();
    controls.target.set(cx, 0, cz); camera.position.set(cx - R * 0.35, R * 0.95, cz - R * 1.05); controls.update();
    env.phoneBack();
    const fog = env.scene().fog; fog.near = R * 2.2; fog.far = R * 5;
    env.showDesc(res.town.desc, 'hk.town({ size, density, seed, culture }) plans this description (js/town.js); build() lays the roads first (js/roads.js), then the houses. decor: true lists the tree / bush slots (js/decor.js).');
    const counts = Object.entries(res.town.info.streets).map(([k, n]) => `${n} ${k}`).join(', ');
    const rows = () => [
      ['Town', `${fmt(res.town.info.town[0])} × ${fmt(res.town.info.town[1])} m (${fmt(state.csize)}× the Market demo)`],
      ['Roads', counts], ['Stray road ends', fmt(res.roads.issues.length)],
      ['Houses', fmt(res.stats.houses)], ['Market stalls', fmt(res.boxes.filter(b => b.kind === 'marketstall').length)],
      ['Planned + built in', `${fmt(tPlan)} ms`], ['Triangles (town)', fmt(res.stats.triangles)], ['Meshes (48 m chunks)', fmt(res.stats.drawCalls)],
      ['Decoration slots', fmt(res.decor.length)],
      ...(decor ? [['Trees, bushes, rocks', `${fmt(decor.userData.stats.trees)} / ${fmt(decor.userData.stats.shrubs)} / ${fmt(decor.userData.stats.rocks + decor.userData.stats.props)}`], ['Planted in', `${fmt(decor.userData.ms)} ms`], ['Triangles (planting)', fmt(decor.userData.stats.triangles)]] : []),
      ...(performance.memory ? [['JS memory', `${fmt(performance.memory.usedJSHeapSize / 1048576)} MB`]] : []),
    ];
    env.statRows($('cstats'), rows());
    window.__hk.city = { plan: Math.round(tPlan), memoryMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, houses: res.stats.houses, triangles: res.stats.triangles, meshes: res.stats.drawCalls, issues: res.roads.issues, slots: res.decor.length, decor: null };
    decor = null;
    if (!state.ctrees) return;
    // the planting: the Biome Kit's trees, bushes and rocks for the chosen biome, in the slots the town left
    try {
      const t1 = performance.now();
      const [{ fillDecor }, biomekit] = await Promise.all([import('./decor-biome.js'), import('../../biomekit/js/kit.js')]);
      const g = await fillDecor(res.decor, { biomekit, biome: state.cbiome, seed: state.cseed, groundAt: ground, quality: state.quality });
      if (my !== token) { g.userData.dispose(); return; }
      g.userData.ms = Math.round(performance.now() - t1);
      env.content.add(g); decor = g;
      env.statRows($('cstats'), rows());
      window.__hk.city.decor = { ms: g.userData.ms, ...g.userData.stats };
    } catch (e) { console.error(e); env.statRows($('cstats'), [...rows(), ['Planting', 'did not load: ' + e.message]]); }
  }

  function sync() {
    const chips = (box, items, get, set) => box.replaceChildren(...items.map(([v, text]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(get() === v), text });
      b.addEventListener('click', () => { set(v); sync(); env.rebuild(); });
      return b;
    }));
    chips($('cbiome'), BIOMES, () => state.cbiome, v => { state.cbiome = v; });
    $('csize').value = state.csize; $('csize-v').textContent = `${fmt(state.csize)}×`;
    $('cdens').value = state.cdens; $('cdens-v').textContent = fmt(state.cdens * 100) + '%';
    $('cseed').textContent = String(state.cseed);
    $('ctrees').setAttribute('aria-pressed', String(state.ctrees));
  }
  function wire() {
    $('csize').addEventListener('change', () => { state.csize = +$('csize').value; sync(); env.rebuild(); });
    $('csize').addEventListener('input', () => { $('csize-v').textContent = `${fmt(+$('csize').value)}×`; });
    $('cdens').addEventListener('change', () => { state.cdens = +$('cdens').value; sync(); env.rebuild(); });
    $('cdens').addEventListener('input', () => { $('cdens-v').textContent = fmt(+$('cdens').value * 100) + '%'; });
    $('cseed-prev').addEventListener('click', () => { state.cseed = Math.max(1, state.cseed - 1); sync(); env.rebuild(); });
    $('cseed-next').addEventListener('click', () => { state.cseed++; sync(); env.rebuild(); });
    $('ctrees').addEventListener('click', () => { state.ctrees = !state.ctrees; sync(); env.rebuild(); });
  }
  function url(u) {
    if (state.mode !== 'city') { for (const k of ['csize', 'cdens', 'cbiome', 'ctrees', 'cseed']) u.searchParams.delete(k); return; }
    u.searchParams.set('csize', state.csize); u.searchParams.set('cdens', state.cdens); u.searchParams.set('cbiome', state.cbiome); u.searchParams.set('cseed', state.cseed);
    if (!state.ctrees) u.searchParams.set('ctrees', '0'); else u.searchParams.delete('ctrees');
  }
  function leave() { token++; if (decor) { decor.userData.dispose(); decor = null; } }
  return { build, sync, wire, url, leave };
}
