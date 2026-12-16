// Birds view: every kind and its looks posed side by side (perched, flapping, gliding, soaring, taking off) — at true
// size next to a 1.8 m person, or all drawn the same size — the kind's living flock over a meadow (perching, pecking,
// swimming…), or the Flocking view: one kind flying by the flocking rules (swarm, V, soaring, loose) over hills with
// trees to land in, with Scatter / Land / Take off, the rules drawn, and a hawk that hunts the swarm.
import { BIRDS, birdSpec } from '../birds.js';
import { makeBird, makeFlock } from '../draw.js';
import { createFlock, FLOCK_PRESETS, FLOCK_PRESET_OF } from '../flocking.js';
import { perchesFromTrees } from '../plan.js';
import { makeTree, createWind, WIND_PRESETS } from '../../../treekit/js/kit.js';

const POSES = [['perch', 'Perched'], ['flap', 'Flapping'], ['glide', 'Gliding'], ['soar', 'Soaring'], ['takeoff', 'Taking off']];
// how many birds each kind's living flock has, and its area radius
const FLOCK = { songbird: [140, 26], crow: [14, 24], gull: [16, 30], hawk: [3, 30], owl: [4, 18], duck: [12, 9], goose: [13, 40], heron: [3, 9], parrot: [14, 22], hen: [12, 8], chick: [8, 4], duckling: [6, 5], bat: [40, 18], spirit_bird: [4, 20] };
// the Flocking view: how many by default
const FLOCKING_N = { songbird: 160, bat: 90, crow: 24, parrot: 22, owl: 6, hen: 8, chick: 8, duckling: 6, duck: 15, goose: 15, heron: 7, gull: 22, hawk: 5, spirit_bird: 6 };
const STYLE_TEXT = { songbird: 'murmuration', goose: 'V formation', gull: 'circles, lands', hawk: 'soars in circles', owl: 'perches, flies at dusk', crow: 'perches, hops to peck', duck: 'swims, dabbles', heron: 'wades, strikes', parrot: 'canopy flocks', hen: 'walks and pecks', bat: 'flits at night', spirit_bird: 'drifts in loops' };
const cm = m => (m < 1 ? `${Math.round(m * 100)} cm` : `${(Math.round(m * 100) / 100).toFixed(2)} m`);
// the rolling hills of the Flocking view (a game passes its own terrain height the same way)
const hills = (x, z) => 5.5 * Math.sin(x * 0.028 + 1.1) * Math.cos(z * 0.023 - 0.4) + 3 * Math.sin((x - z) * 0.045) + 6 + 0.0009 * (x * x + z * z);

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q, setDay } = ctx;
  const kinds = Object.keys(BIRDS);
  const modeQ = q.get('mode');
  const st = {
    kind: kinds.includes(q.get('kind')) ? q.get('kind') : 'all',
    view: modeQ === 'flock' ? 'flock' : modeQ === 'flocking' ? 'flocking' : 'lineup',
    pose: POSES.some(p => p[0] === q.get('pose')) ? q.get('pose') : 'perch',
    quality: ['high', 'medium', 'low'].includes(q.get('q')) ? q.get('q') : 'high',
    scale: q.get('scale') === 'same' ? 'same' : 'true',
    preset: ['auto', ...Object.keys(FLOCK_PRESETS)].includes(q.get('preset')) ? q.get('preset') : 'auto',
    count: +q.get('count') || 0, rules: q.get('rules') === '1', hawk: q.get('hawk') === '1', follow: q.get('follow') !== '0',
  };
  if (st.view === 'flocking' && st.kind === 'all') st.kind = 'songbird';
  let items = [], flocks = [], extras = [], wind = null, t = 0, flock = null, hawk = null, rules = null, token = 0;
  const root = new THREE.Group(); scene.add(root);

  // ---- side panel
  const c1 = ui.card('Birds', 'Built in code: smooth bodies with the neck and head grown out of the chest, real overlapping feathers, painted plumage, every kind at its true size. Wings fold, flap, flex and curl on the graphics card.');
  ui.seg(c1, 'Show', [['lineup', 'Line-up'], ['flock', 'Living flocks'], ['flocking', 'Flocking']], st.view, v => { st.view = v; if (v === 'flocking' && st.kind === 'all') { st.kind = 'songbird'; markKind(); } rebuild(); });
  const lineupBits = document.createElement('div'); c1.appendChild(lineupBits);
  const poseSeg = ui.seg(lineupBits, 'Pose', POSES, st.pose, v => { st.pose = v; });
  ui.seg(lineupBits, 'Size', [['true', 'True size'], ['same', 'All the same']], st.scale, v => { st.scale = v; rebuild(); });
  ui.seg(c1, 'Detail', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], st.quality, v => { st.quality = v; rebuild(); });

  // the Flocking controls
  const fc = ui.card('Flocking', 'Each bird follows a few simple rules — keep a little apart, fly the way your neighbours fly, stay with them — plus the ground, the trees, the area and whatever hunts them. The same code puts birds in a game.');
  const presetSeg = ui.seg(fc, 'Formation', [['auto', 'By kind'], ...Object.entries(FLOCK_PRESETS).filter(([k]) => k !== 'chase').map(([k, p]) => [k, p.label])], st.preset, v => { st.preset = v; flock?.setPreset(v); showFacts(); });
  const countRow = document.createElement('div'); countRow.className = 'fk-row';
  const countLbl = document.createElement('label'); countLbl.className = 'fk-lbl'; countLbl.textContent = 'How many'; countLbl.htmlFor = 'fk-count';
  const range = document.createElement('input'); range.type = 'range'; range.id = 'fk-count'; range.className = 'fk-range'; range.min = '3'; range.max = '400'; range.step = '1';
  const rangeVal = document.createElement('span'); rangeVal.className = 'fk-range-val';
  countRow.append(countLbl, range, rangeVal); fc.appendChild(countRow);
  range.oninput = () => { rangeVal.textContent = ui.n0(+range.value); };
  range.onchange = () => { st.count = +range.value; rebuild(); };
  const acts = document.createElement('div'); acts.className = 'fk-btns'; fc.appendChild(acts);
  const btn = (text, fn, toggle) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fk-btn'; b.textContent = text; if (toggle) b.setAttribute('aria-pressed', 'false'); b.onclick = fn; acts.appendChild(b); return b; };
  btn('Scatter', () => { if (!flock) return; const c = centroid(flock.birds); flock.scatter([c[0] + 2, c[1] - 1, c[2] + 2], { radius: 60 }); });
  btn('Land', () => flock?.land());
  btn('Take off', () => flock?.takeOff());
  const toggles = document.createElement('div'); toggles.className = 'fk-btns'; fc.appendChild(toggles);
  const tog = (text, key, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fk-btn'; b.textContent = text; const set = () => b.setAttribute('aria-pressed', String(!!st[key])); set(); b.onclick = () => { st[key] = !st[key]; set(); fn?.(); }; toggles.appendChild(b); return b; };
  tog('Show the rules', 'rules', () => { if (rules) rules.visible = st.rules; keyList.hidden = !st.rules; });
  tog('A hawk hunts', 'hawk', () => setHawk());
  tog('Camera follows', 'follow');
  const keyList = document.createElement('ul'); keyList.className = 'fk-key'; keyList.hidden = !st.rules;
  for (const [col, text] of [['#7fe08a', 'who a bird watches (its nearest few)'], ['#ffd166', 'the V: each bird\'s place in the wake of the one ahead'], ['#7fc8ff', 'rising air the soaring birds circle in'], ['#ff8a8a', 'where the flock is being drawn (it splits round two, then joins)']]) {
    const li = document.createElement('li'); const i = document.createElement('i'); i.style.background = col; li.append(i, text); keyList.appendChild(li);
  }
  fc.appendChild(keyList);

  const facts = ui.card('This kind');
  const c2 = ui.card('Every kind');
  const kindList = ui.list(c2, [{ id: 'all', label: 'All twelve', note: 'side by side' }, ...kinds.map(k => ({ id: k, label: BIRDS[k].label, note: `${BIRDS[k].looks.length} looks · ${cm(BIRDS[k].real.length)}`, fant: k === 'spirit_bird' }))], st.kind, id => {
    if (st.view === 'flocking' && id === 'all') { markKind(); return; }
    st.kind = id; st.count = 0; rebuild();
  });
  function markKind() { for (const b of kindList.querySelectorAll('.fk-pick')) b.setAttribute('aria-pressed', String(b.dataset.id === st.kind)); }

  function syncUrl() {
    const u = new URL(location.href);
    u.searchParams.set('mode', st.view); if (st.kind !== 'all') u.searchParams.set('kind', st.kind); else u.searchParams.delete('kind');
    history.replaceState(null, '', u);
  }

  async function rebuild() {
    const my = ++token;
    for (const it of items) it.dispose(); items = [];
    for (const f of flocks) f.dispose(); flocks = [];
    flock = null; hawk = null; rules = null;
    for (const e of extras) { root.remove(e); e.userData.dispose?.(); } extras = [];
    for (const c of [...root.children]) root.remove(c);
    document.getElementById('labels').replaceChildren();
    poseSeg.set(st.pose);
    controls.maxPolarAngle = Math.PI * 0.49;
    lineupBits.hidden = st.view !== 'lineup';
    fc.hidden = st.view !== 'flocking';
    syncUrl();
    if (st.view === 'flock') await buildFlocks(my);
    else if (st.view === 'flocking') await buildFlocking(my);
    else buildLineup();
    showFacts();
  }

  // ---------------------------------------------------------------- line-up
  function buildLineup() {
    setDay('day'); scene.background.set('#a9c8de');
    const flying = st.pose !== 'perch';
    if (st.scale === 'true') return buildTrueSize(flying);
    const g = groundDisc(40, 'grass', 14); root.add(g); extras.push(g);
    const list = st.kind === 'all' ? kinds : [st.kind];
    if (st.kind === 'all') {
      // a grid: one column per kind, one row per look; every bird scaled to the same display size (its real size is in the facts)
      list.forEach((k, ci) => {
        const n = BIRDS[k].looks.length;
        for (let li = 0; li < n; li++) {
          const b = makeBird(k, { seed: 7 + li, look: li, quality: st.quality });
          const s = flying ? 1.05 / b.wingSpan : 0.62 / b.height;
          b.base = { at: [(ci - (list.length - 1) / 2) * 1.35, flying ? 0.9 : 0, -li * 1.25], scale: s };
          root.add(b.object); items.push(b);
        }
        label(BIRDS[k].label, null, new THREE.Vector3((ci - (list.length - 1) / 2) * 1.35, flying ? 1.6 : 0.95, 0.4));
      });
      camera.position.set(0, 7.5, 9.5); controls.target.set(0, 0.2, -3.2);
    } else {
      // one kind: its looks in the front row, six random birds of it behind (sizes, crests and colours vary)
      const K = BIRDS[st.kind], n = K.looks.length;
      for (let li = 0; li < n; li++) {
        const b = makeBird(st.kind, { seed: 3 + li, look: li, quality: st.quality });
        const s = flying ? 1.5 / b.wingSpan : 0.95 / b.height;
        b.base = { at: [(li - (n - 1) / 2) * 1.7, flying ? 1.0 : 0, 0], scale: s };
        root.add(b.object); items.push(b);
        label(K.looks[li].name, null, new THREE.Vector3((li - (n - 1) / 2) * 1.7, flying ? 1.9 : 1.15, 0.3));
      }
      for (let i = 0; i < 6; i++) {
        const b = makeBird(st.kind, { seed: 100 + i * 17, quality: st.quality });
        const s = flying ? 1.5 / b.wingSpan : 0.95 / b.height;
        b.base = { at: [(i - 2.5) * 1.6, flying ? 1.0 : 0, -2.2], scale: s };
        root.add(b.object); items.push(b);
      }
      camera.position.set(0.6, 2.4, 6.2); controls.target.set(0, flying ? 0.8 : 0.4, -0.8);
    }
    frameSun(new THREE.Vector3(0, 0, -2), 12);
    controls.update();
  }

  /** True size: every bird at its real length / wingspan, smallest to largest, beside a 1.8 m person and a measuring post. */
  function buildTrueSize(flying) {
    const list = st.kind === 'all' ? [...kinds].sort((a, b) => BIRDS[a].real.length - BIRDS[b].real.length) : [st.kind];
    const gap = 0.25;
    let x = 0;
    const person = personMarker(THREE, ctx.figure); person.position.set(-0.55, 0, 0); root.add(person); extras.push(person);
    label('Person', '1.8 m', new THREE.Vector3(-0.55, 1.98, 0));
    let maxH = 1.8;
    // T5 (tools overhaul): on a narrow (upright phone) screen the row folds into rows one behind the other — smallest in
    // front, the person at the front row's left — so the birds stay big enough to see (one row of 12 put them ~25 m
    // away: 10-20 px birds). A desktop keeps the single row.
    const aspect = (ctx.stage.clientWidth || 1) / (ctx.stage.clientHeight || 1);
    const made = [];
    for (const k of list) {
      const K = BIRDS[k], looks = st.kind === 'all' ? [0] : K.looks.map((_, i) => i);
      for (const li of looks) {
        const b = makeBird(k, { seed: 1, look: li, quality: st.quality });
        made.push({ k, K, li, b, w: flying ? b.wingSpan : Math.max(b.height * 0.6, (BIRDS[k].real.length * b.spec.rel) * 0.75) });
      }
    }
    const pad = it => it.w + gap * (flying ? 2 : 1.2);
    const total = made.reduce((a, it) => a + pad(it), 0);
    const nRows = aspect < 0.9 && made.length > 3 ? Math.min(4, Math.ceil(made.length / 3)) : 1;
    const rowW = total / nRows, rowGap = flying ? 2.2 : 1.25;
    let row = 0; x = 0;
    for (const it of made) {
      if (nRows > 1 && x > 0 && x + pad(it) / 2 > rowW * 1.08 && row < nRows - 1) { row++; x = 0; }
      const { k, K, li, b, w } = it, z = -row * rowGap;
      x += w / 2 + gap * (flying ? 1 : 0.6);
      const y = flying ? 1.95 + w * 0.1 : 0;
      b.base = { at: [x, y, z], scale: 1 };
      root.add(b.object); items.push(b);
      const realLen = K.real.length * b.spec.rel, realSpan = K.real.span * b.spec.rel;
      // rows (phone): a short label just over the bird (name + length), so it never covers the row behind
      if (nRows > 1) label(st.kind === 'all' ? K.label : K.looks[li].name, cm(realLen), new THREE.Vector3(x, y + (flying ? 0.3 : b.height) + 0.06, z));
      else label(st.kind === 'all' ? K.label : K.looks[li].name, `${cm(realLen)} long · ${cm(realSpan)} span`, new THREE.Vector3(x, y + (flying ? 0.35 : b.height) + 0.12 + (items.length % 2) * (flying ? 0.3 : 0.22), z));   // every other label a step higher so neighbours don't hide each other
      maxH = Math.max(maxH, y + b.height);
      x += w / 2;
      it.end = x;
    }
    x = Math.max(...made.map(it => it.end || 0), 0.5);
    const depth = (nRows - 1) * rowGap;
    const left = -0.95, mid = (x + left) / 2, wide = x - left;
    const g = groundDisc(Math.max(12, wide, depth * 2), 'grass', 16); g.position.x = mid; g.position.z = -depth / 2; root.add(g); extras.push(g);
    // far enough that the whole row fits the screen's width (a phone is narrow)
    const fitW = (wide / 2 + 0.4) / (Math.tan(camera.fov * Math.PI / 360) * Math.max(0.3, aspect)), dist = Math.max(3.6, wide * 0.72, fitW);
    if (nRows > 1) {   // rows: from in front and above, so the back rows show over the front one
      camera.position.set(mid, (flying ? 4.2 : 1.5) + depth * 1.0, dist * 0.66 + 0.4); controls.target.set(mid, flying ? 1.6 : 0.35, -depth * 0.5);
    } else if (flying) { camera.position.set(mid, 4.6, dist * 0.8); controls.target.set(mid, 1.5, 0); }   // flying: from a little above, so the wings show
    else { camera.position.set(mid, Math.min(1.4, maxH * 0.55), dist); controls.target.set(mid, maxH * 0.42, 0); }
    frameSun(new THREE.Vector3(mid, 0, 0), Math.max(6, wide * 0.7));
    controls.update();
  }

  // ---------------------------------------------------------------- living flocks (the ecology behaviours)
  async function buildFlocks(my) {
    setDay('day'); scene.background.set('#9cc4e8');
    const g = groundDisc(140, 'grass', 40); root.add(g); extras.push(g);
    wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
    // a few trees to perch in, a pond for the swimmers and waders
    const treeAt = [[-14, -8, 'oak', 17], [10, -14, 'beech', 19], [-4, -22, 'pine', 21], [18, 4, 'birch', 15], [-20, 8, 'maple', 16]];
    const trees = [];
    for (const [x, z, id, h] of treeAt) {
      const tr = await makeTree(id, { height: h, seed: x * 3 + z, quality: 'medium', wind });
      if (my !== token) return;
      tr.position.set(x, 0, z); root.add(tr); extras.push(tr); trees.push({ id, x, z, y: 0, h });
    }
    const pond = new THREE.Mesh(new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3d6a78', roughness: 0.15, metalness: 0.1 }));
    pond.position.set(6, 0.03, 14); root.add(pond); extras.push(pond);
    const perches = perchesFromTrees(trees, { seed: 3 }).concat(trees.flatMap(t => perchesFromTrees([t, t, t], { seed: t.x })));
    const list = st.kind === 'all' ? kinds.filter(k => k !== 'bat') : [st.kind];
    for (const k of list) {
      const [count, r] = FLOCK[k];
      const atPond = k === 'duck' || k === 'heron' || k === 'goose';
      const area = atPond ? { x: 6, z: 14, r: k === 'goose' ? 40 : r } : k === 'hen' ? { x: -8, z: 10, r } : { x: 0, z: -6, r };
      const f = makeFlock({ kind: k, count: st.kind === 'all' ? Math.ceil(count * 0.6) : count, area, perches, seed: 11 + k.length, quality: st.quality, looks: k === 'songbird' ? 1 : 2, water: atPond ? { y: 0.05 } : null, wind: { x: 1.2, z: 0.4 } });
      root.add(f.group); flocks.push(f);
    }
    if (st.kind === 'bat') setDay('dusk');
    camera.position.set(22, 14, 34); controls.target.set(0, 6, -2);
    frameSun(new THREE.Vector3(0, 0, 0), 45);
    controls.update();
  }

  // ---------------------------------------------------------------- Flocking
  async function buildFlocking(my) {
    controls.maxPolarAngle = Math.PI * 0.82;     // here you may look up at the birds against the sky (put back on leaving)
    setDay(st.kind === 'bat' ? 'dusk' : 'day'); if (st.kind !== 'bat') scene.background.set('#9cc4e8');
    // rolling hills (the flock reads their height through heightAt, as a game would pass its terrain)
    const size = 320, seg = 96;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, hills(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const disc = groundDisc(10, 'grass', 60);
    const land = new THREE.Mesh(geo, disc.material); land.receiveShadow = true; land.userData.disposable = true;
    root.add(land); extras.push(land);
    wind = createWind({ seed: 5, ...WIND_PRESETS.breeze, angle: 0.8 });
    // a wood of trees to land in (their crowns are perches, and obstacles to birds just flying by)
    const treeAt = [[-30, -10, 'oak', 18], [-18, -26, 'beech', 20], [-36, 14, 'pine', 22], [12, -34, 'birch', 15], [26, -14, 'maple', 17], [-8, 22, 'oak', 16], [32, 20, 'beech', 19], [6, 40, 'pine', 21], [-44, -32, 'oak', 17]];
    const trees = [];
    for (const [x, z, id, h] of treeAt) {
      const tr = await makeTree(id, { height: h, seed: x * 3 + z, quality: st.quality === 'high' ? 'medium' : 'low', wind });
      if (my !== token) return;
      const y = hills(x, z);
      tr.position.set(x, y, z); root.add(tr); extras.push(tr); trees.push({ id, x, z, y, h });
    }
    const perches = [];
    for (let k = 0; k < 6; k++) perches.push(...perchesFromTrees(trees, { seed: 11 + k * 7 }));
    const obstacles = trees.map(tr => ({ x: tr.x, y: tr.y + tr.h * 0.62, z: tr.z, r: tr.h * 0.22 }));
    const kind = st.kind, n = st.count || FLOCKING_N[kind] || 30;
    range.value = String(n); rangeVal.textContent = ui.n0(n);
    const r = ['goose', 'duck', 'heron'].includes(kind) ? 130 : 95;
    flock = createFlock({ kind, count: n, preset: st.preset, look: kind === 'songbird' ? 4 : null, bounds: { x: 0, z: 0, r }, heightAt: hills, perches, obstacles, wind: { x: 0.6, z: 0.3 }, seed: 7, quality: st.quality, fleeCamera: 6 });
    root.add(flock.group); flocks.push(flock);
    // the rules, drawn: one set of line segments refilled every frame
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6000 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(6000 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    rules = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }));
    rules.frustumCulled = false; rules.renderOrder = 5; rules.visible = st.rules; rules.userData.dispose = () => { lg.dispose(); rules.material.dispose(); };
    root.add(rules); extras.push(rules);
    setHawk();
    const c = centroid(flock.birds);
    // close enough to see them: a sparrow swarm from ~20 m, geese from ~45 m (they are drawn at their true size)
    const high = ['v', 'soar'].includes(flock.preset), dist = Math.max(20, BIRDS[kind].real.span * (high ? 17 : 24));
    // from the ground, looking up at them (as you watch a murmuration), never inside a hill
    const cx = c[0] + dist * 0.55, cz = c[2] + dist * 0.8;
    camera.position.set(cx, high ? c[1] + dist * 0.45 : Math.max(hills(cx, cz) + 2, c[1] - dist * 0.3), cz);   // a V or a soaring circle reads best from above
    controls.target.set(c[0], c[1], c[2]);
    frameSun(new THREE.Vector3(0, 0, 0), 120);
    controls.update();
  }
  function setHawk() {
    if (hawk) { flocks.splice(flocks.indexOf(hawk), 1); hawk.dispose(); hawk = null; flock?.setThreats([]); }
    if (!st.hawk || !flock || st.view !== 'flocking' || flock.kind === 'hawk') return;
    hawk = createFlock({ kind: 'hawk', count: 1, preset: 'chase', prey: flock, bounds: flock.sim.bounds, heightAt: hills, seed: 21, quality: st.quality, look: 5 });
    root.add(hawk.group); flocks.push(hawk);
    flock.setThreats([{ get p() { return hawk ? hawk.birds[0].p : null; }, r: 16 }]);   // the swarm flees the hawk
  }
  const _a = new THREE.Vector3();
  function drawRules() {
    if (!rules || !st.rules || !flock) return;
    const d = flock.debug({ sample: 8 }), P = rules.geometry.attributes.position.array, C = rules.geometry.attributes.color.array;
    let n = 0;
    const seg = (a, b, col) => { if (n >= 6000) return; P.set(a, n * 6); P.set(b, n * 6 + 3); C.set(col, n * 6); C.set(col, n * 6 + 3); n++; };
    for (const [a, b] of d.links) seg(a, b, [0.5, 0.88, 0.54]);
    for (const [a, b] of d.slots) seg(a, b, [1, 0.82, 0.4]);
    for (const th of d.thermals) for (let ring = 0; ring < 5; ring++) {
      const y = th.y + 8 + ring * (th.top / 5);
      for (let i = 0; i < 24; i++) { const a0 = i / 24 * 6.283, a1 = (i + 1) / 24 * 6.283; seg([th.x + Math.cos(a0) * th.r, y, th.z + Math.sin(a0) * th.r], [th.x + Math.cos(a1) * th.r, y, th.z + Math.sin(a1) * th.r], [0.5, 0.78, 1]); }
    }
    for (const c of d.centres) seg([c[0], c[1] - 4, c[2]], [c[0], c[1] + 14, c[2]], [1, 0.54, 0.54]);
    rules.geometry.setDrawRange(0, n * 2);
    rules.geometry.attributes.position.needsUpdate = true; rules.geometry.attributes.color.needsUpdate = true;
  }

  function showFacts() {
    const k = st.kind === 'all' ? null : st.kind;
    facts.querySelector('h2').textContent = k ? BIRDS[k].label : 'All birds';
    if (!k) {
      ui.facts(facts, [['Kinds', '12'], ['Looks', ui.n0(kinds.reduce((a, x) => a + BIRDS[x].looks.length, 0))], ['Smallest', `${BIRDS.songbird.looks[6].name}, ${cm(BIRDS.songbird.real.cm[6] / 100)}`], ['Largest', `${BIRDS.goose.looks[3].name}, ${cm(BIRDS.goose.real.cm[3] / 100)}`], ['Triangles each', items.length ? `${ui.n0(Math.min(...items.map(i => i.triangles)))} – ${ui.n0(Math.max(...items.map(i => i.triangles)))}` : '—']]);
      return;
    }
    const K = BIRDS[k], it = items[0], R = K.real;
    const rows = [['Real size of', R.of], ['Length', cm(R.length)], ['Wingspan', cm(R.span)], ['Standing height', cm(R.height)], ['Looks', ui.n0(K.looks.length)], ['Wing beats', `${ui.n1(K.fly.flap)} a second`], ['Flies at', `${ui.n0(K.fly.speed)} m/s`]];
    if (it) rows.push(['Triangles', ui.n0(it.triangles)]);
    if (st.view === 'flocking') rows.push(['Flies as', FLOCK_PRESETS[st.preset === 'auto' ? FLOCK_PRESET_OF[k] : st.preset].label]);
    else rows.push(['Flock style', STYLE_TEXT[k]]);
    ui.facts(facts, rows);
  }

  await rebuild();
  return {
    tick(dt) {
      t += dt;
      wind?.update?.(dt);
      for (const it of items) it.pose({ mode: st.pose, t: t + it.spec.seed * 0.37, at: it.base.at, scale: it.base.scale, yaw: st.pose === 'perch' ? 0.35 : st.scale === 'true' && st.view === 'lineup' ? 0.6 : 0, pitch: st.pose === 'takeoff' ? -0.35 : 0, bank: 0 });
      if (st.view === 'flocking' && flock) {
        drawRules();
        camera.position.y = Math.max(camera.position.y, hills(camera.position.x, camera.position.z) + 1.6);
        if (st.follow) {
          const c = centroid(flock.birds); _a.set(c[0], c[1], c[2]);
          const k = Math.min(1, dt * 1.5), dx = (_a.x - controls.target.x) * k, dy = (_a.y - controls.target.y) * k, dz = (_a.z - controls.target.z) * k;
          controls.target.x += dx; controls.target.y += dy; controls.target.z += dz; camera.position.x += dx; camera.position.y += dy; camera.position.z += dz;
          camera.position.y = Math.max(camera.position.y, hills(camera.position.x, camera.position.z) + 1.6);
        }
      }
    },
    hud: () => st.view === 'lineup' ? [['Birds', ui.n0(items.length)]] : [['Birds', ui.n0(flocks.reduce((a, f) => a + f.birds.length, 0))], ['Draw calls', ui.n0(flocks.reduce((a, f) => a + f.stats().draws, 0))]],
    stats: () => ({ view: st.view, kind: st.kind, scale: st.scale, preset: flock?.preset, camera: [camera.position.toArray().map(Math.round), controls.target.toArray().map(Math.round)], middle: flock ? centroid(flock.birds).map(Math.round) : null, birds: st.view === 'lineup' ? items.length : flocks.reduce((a, f) => a + f.birds.length, 0), flocks: flocks.map(f => f.stats()), fps: window.__fk.fps }),
    // tests and screenshots: the flock and its controls
    flocking: () => flock, scatter: () => acts.children[0].click(), land: () => flock?.land(), takeOff: () => flock?.takeOff(),
    dispose() { token++; controls.maxPolarAngle = Math.PI * 0.49; for (const it of items) it.dispose(); for (const f of flocks) f.dispose(); },
  };
}

function centroid(birds) {
  let x = 0, y = 0, z = 0, n = 0;
  for (const b of birds) { x += b.p[0]; y += b.p[1]; z += b.p[2]; n++; }
  return n ? [x / n, y / n, z / n] : [0, 10, 0];
}

/** A 1.8 m person (a Tabard traveller: shared/tool-stage.js createScaleFigure, T3) and a measuring post banded every
 * 10 cm, for judging the birds' sizes. The traveller's meshes are shared by every copy: only the post is disposed. */
function personMarker(THREE, figure) {
  const g = new THREE.Group(); g.name = 'person-marker';
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 256;
  const c2 = cv.getContext('2d');
  for (let i = 0; i < 18; i++) { c2.fillStyle = i % 5 === 4 ? '#c0392b' : i % 2 ? '#2b2f33' : '#efe8d6'; c2.fillRect(0, 256 - (i + 1) * 256 / 18, 16, 256 / 18); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.8, 10), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  post.position.set(0.36, 0.9, 0); post.castShadow = true; g.add(post);
  const person = figure.make(); person.rotation.y = 0.35; g.add(person);   // feet at 0, facing the camera, turned a little
  g.userData.dispose = () => { post.geometry.dispose(); post.material.dispose(); tex.dispose(); };
  return g;
}
