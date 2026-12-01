// Birds view: every kind and its looks posed side by side (perched, flapping, gliding, soaring, taking off), or the
// kind's flock living over a meadow with trees to perch in and a pond.
import { BIRDS, birdSpec } from '../birds.js';
import { makeBird, makeFlock } from '../draw.js';
import { perchesFromTrees } from '../plan.js';
import { makeTree, createWind, WIND_PRESETS } from '../../../treekit/js/kit.js';

const POSES = [['perch', 'Perched'], ['flap', 'Flapping'], ['glide', 'Gliding'], ['soar', 'Soaring'], ['takeoff', 'Taking off']];
// how many birds each kind's flock has, and its area radius
const FLOCK = { songbird: [140, 26], crow: [14, 24], gull: [16, 30], hawk: [3, 30], owl: [4, 18], duck: [12, 9], goose: [13, 40], heron: [3, 9], parrot: [14, 22], hen: [12, 8], bat: [40, 18], spirit_bird: [4, 20] };

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q, setDay } = ctx;
  const kinds = Object.keys(BIRDS);
  const st = {
    kind: kinds.includes(q.get('kind')) ? q.get('kind') : 'all',
    view: q.get('mode') === 'flock' ? 'flock' : 'lineup',
    pose: POSES.some(p => p[0] === q.get('pose')) ? q.get('pose') : 'perch',
    quality: ['high', 'medium', 'low'].includes(q.get('q')) ? q.get('q') : 'high',
  };
  let items = [], flocks = [], extras = [], wind = null, t = 0;
  const root = new THREE.Group(); scene.add(root);

  // ---- side panel
  const c1 = ui.card('Birds', 'Built in code: smooth bodies, real overlapping feathers, painted plumage. Every kind has several looks, and each bird differs a little (size, colour, crest). Wings fold on the graphics card, so one model perches, flaps, glides and soars.');
  ui.seg(c1, 'Show', [['lineup', 'Line-up'], ['flock', 'Flocks']], st.view, v => { st.view = v; rebuild(); });
  const poseSeg = ui.seg(c1, 'Pose', POSES, st.pose, v => { st.pose = v; });
  ui.seg(c1, 'Detail', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], st.quality, v => { st.quality = v; rebuild(); });
  const facts = ui.card('This kind');
  const c2 = ui.card('Every kind');
  ui.list(c2, [{ id: 'all', label: 'All twelve', note: 'side by side' }, ...kinds.map(k => ({ id: k, label: BIRDS[k].label, note: `${BIRDS[k].looks.length} looks`, fant: k === 'spirit_bird' }))], st.kind, id => { st.kind = id; rebuild(); });

  async function rebuild() {
    for (const it of items) it.dispose(); items = [];
    for (const f of flocks) f.dispose(); flocks = [];
    for (const e of extras) { root.remove(e); e.userData.dispose?.(); } extras = [];
    for (const c of [...root.children]) root.remove(c);
    document.getElementById('labels').replaceChildren();
    poseSeg.set(st.pose);
    st.view === 'flock' ? await buildFlocks() : buildLineup();
    showFacts();
  }

  function buildLineup() {
    setDay('day'); scene.background.set('#a9c8de');
    const g = groundDisc(40, 'grass', 14); root.add(g); extras.push(g);
    const list = st.kind === 'all' ? kinds : [st.kind];
    const flying = st.pose !== 'perch';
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
        const s = (flying ? 1.5 / b.wingSpan : 0.95 / b.height) * b.spec.size / 1;
        b.base = { at: [(i - 2.5) * 1.6, flying ? 1.0 : 0, -2.2], scale: s };
        root.add(b.object); items.push(b);
      }
      camera.position.set(0.6, 2.4, 6.2); controls.target.set(0, flying ? 0.8 : 0.4, -0.8);
    }
    frameSun(new THREE.Vector3(0, 0, -2), 12);
    controls.update();
  }

  async function buildFlocks() {
    setDay('day'); scene.background.set('#9cc4e8');
    const g = groundDisc(140, 'grass', 40); root.add(g); extras.push(g);
    wind = createWind({ seed: 3, ...WIND_PRESETS.breeze, angle: 0.5 });
    // a few trees to perch in, a pond for the swimmers and waders
    const treeAt = [[-14, -8, 'oak', 17], [10, -14, 'beech', 19], [-4, -22, 'pine', 21], [18, 4, 'birch', 15], [-20, 8, 'maple', 16]];
    const trees = [];
    for (const [x, z, id, h] of treeAt) {
      const tr = await makeTree(id, { height: h, seed: x * 3 + z, quality: 'medium', wind });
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

  function showFacts() {
    const k = st.kind === 'all' ? null : st.kind;
    facts.querySelector('h2').textContent = k ? BIRDS[k].label : 'All birds';
    if (!k) {
      ui.facts(facts, [['Kinds', '12'], ['Looks', ui.n0(kinds.reduce((a, x) => a + BIRDS[x].looks.length, 0))], ['Triangles each', items.length ? `${ui.n0(Math.min(...items.map(i => i.triangles)))} – ${ui.n0(Math.max(...items.map(i => i.triangles)))}` : '—']]);
      return;
    }
    const K = BIRDS[k], s = birdSpec(k, { seed: 1 }), it = items[0];
    ui.facts(facts, [['Looks', ui.n0(K.looks.length)], ['Body length', `${ui.n2(K.len)} m`], ['Wingspan', it ? `${ui.n2(it.wingSpan / it.spec.size * 1)} m` : '—'], ['Wing beats', `${ui.n1(K.fly.flap)} a second`], ['Flies at', `${ui.n0(K.fly.speed)} m/s`], ['Triangles', it ? ui.n0(it.triangles) : '—'], ['Flock style', ({ songbird: 'murmuration', goose: 'V formation', gull: 'circles, lands', hawk: 'soars in circles', owl: 'perches, flies at dusk', crow: 'perches, hops to peck', duck: 'swims, dabbles', heron: 'wades, strikes', parrot: 'canopy flocks', hen: 'walks and pecks', bat: 'flits at night', spirit_bird: 'drifts in loops' })[k]]]);
  }

  await rebuild();
  return {
    tick(dt) {
      t += dt;
      wind?.update?.(dt);
      for (const it of items) it.pose({ mode: st.pose, t: t + it.spec.seed * 0.37, at: it.base.at, scale: it.base.scale, yaw: st.pose === 'perch' ? 0.35 : 0, pitch: st.pose === 'takeoff' ? -0.35 : 0, bank: 0 });
    },
    hud: () => st.view === 'flock' ? [['Birds', ui.n0(flocks.reduce((a, f) => a + f.birds.length, 0))], ['Draw calls', ui.n0(flocks.reduce((a, f) => a + f.stats().draws, 0))]] : [['Birds', ui.n0(items.length)]],
    stats: () => ({ view: st.view, kind: st.kind, birds: st.view === 'flock' ? flocks.reduce((a, f) => a + f.birds.length, 0) : items.length, flocks: flocks.map(f => f.stats()), fps: window.__fk.fps }),
    dispose() { for (const it of items) it.dispose(); for (const f of flocks) f.dispose(); },
  };
}
