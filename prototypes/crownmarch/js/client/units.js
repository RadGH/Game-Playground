// Crownmarch — the units on the page: the sim worker link, the drawn positions (between the last two sim steps, lessons
// rule 28), Fellhost's three-tier army renderer (full Tabard close up, baked instanced soldiers, far picture cards),
// a ground mark under every unit (R2: a solid disc for soldiers, a ring for workers; R3: foes wear a hollow diamond in
// their side's colour, the hero a gold ring), selection rings, order markers, life bars, missiles in flight and the
// screen points selection reads.
// R3: every side is a group (your seat(s), the Rebels, the Keep, the creeps); a troop type is baked only when a unit of it
// first appears (Fellhost's army.ensure), and bakes are kept in IndexedDB between visits (bake-store.js).
//
//   const U = createUnits({ renderer, scene, camera, M, kinds, foes, rules, tuning, quality, seats, data, ages })
//   await U.ready(progress)               the worker built the March; the first troop types baked (shaders warmed)
//   U.spawn(kind, n, x, z, seat) → ids    U.order(ids, x, z, mode)   U.stop(ids)   U.hold(ids)   U.attack(ids, target)
//   U.cmd(seat, msg) / U.hero(seat, msg)  → the sim's answer
//   U.update(dt)                          interpolate, draw, marks, rings, bars, missiles, markers
//   U.points(project) → [{ id, kind, seat, x, y, top, depth }]  on screen
//   U.selected (Set)  U.list (records)  U.byId
import * as THREE from 'three';
import { createArmyRenderer } from '../../../fellhost/js/render/army.js';
import { createBakeStore } from '../../../fellhost/js/render/bake-store.js';
import { SNAP, STEP, FLAG, REBELS, SIDE } from '../sim/sim.js';
import { SEAT_TEAMS, ALLY_MARKS, MINE_MARK } from '../net/protocol.js';

/** The strategy camera's tiers (PLAN "Performance budget"): full Tabard bodies only for the selection and the heroes when
 *  zoomed right in (a pool of 4 on phones: each full body costs ~4 ms of a slowed phone's processor); baked soldiers to
 *  ~30 m (phones) / ~80 m (desktop) across the ground from the camera; picture cards beyond. A zoomed-out view is all
 *  cards (2 triangles a unit). The baked tier is lighter than Fellhost's (~1,000 / ~1,600 triangles).
 *  R12: heldScale — what soldiers hold is baked a third bigger (the lead: "guns hard to read at play zoom"); the close,
 *  full bodies keep the true size. maxKinds (phones): past 12 baked soldier types the least seen (none within 450 m for
 *  30 s) are let go — PLAN "Performance budget" 3; one comes back from the bake store when it is seen again. */
export const TIERS = {
  low: { nearR: 20, near: 4, farR: 30, band: 8, budget: 1000, fullR: 10, heldScale: 1.35, maxKinds: 12 },
  medium: { nearR: 30, near: 16, farR: 80, band: 12, budget: 1400, fullR: 18, heldScale: 1.3 },
  high: { nearR: 34, near: 24, farR: 100, band: 14, budget: 1700, fullR: 22, heldScale: 1.25 },
};

/** The faction whose armour every seat's troops wear (colours come from the seat). */
export const SHARED_LOOK = 'redmarch';
/** The foes' sides (R3): who they are, their armour, the colour on their cloth and under their feet. */
export const FOE_SIDES = [
  { seat: REBELS, name: 'Rebels', livery: 'rebels', faction: 'stonehollow', team: '#3c3b36', mark: '#ff5a24' },
  { seat: SIDE.KEEP, name: 'The Black Keep', livery: 'keep', faction: 'calder', team: '#5b2d82', mark: '#ff2438' },
  { seat: SIDE.CREEPS, name: 'Creeps', livery: 'creeps', faction: 'stonehollow', team: '#7a5a2a', mark: '#ff8616' },
];
export const REBEL_SEAT = FOE_SIDES[0];
/** The friend / foe colours of the life bars. */
const BAR = { mine: new THREE.Color('#5fe05a'), ally: new THREE.Color('#7fc8ff'), foe: new THREE.Color('#ff3b30'), back: new THREE.Color('#141010') };

export function createUnits({ renderer, scene, camera, M, spec, kinds, foes = {}, rules = null, research = null, heroes = null, items = null, quests = null, keep = null, tuning, quality = 'medium', seats, data = null, ages = null, testKinds = false, stamp = 'r3' }) {
  const worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' });
  // R4: the sim behind units is the worker (solo) or the room server (online: js/client/net-link.js, the same messages)
  let link = worker, stepMs = STEP * 1000;
  const list = [], byId = new Map(), selected = new Set();
  // every troop row the page may draw: the players' units, the foes, the wave captains
  const rows = { ...foes, ...(rules ? Object.fromEntries(Object.entries(rules.captains.rows).map(([k, v]) => [k, { ...v, marker: 'disc', side: 'keep' }])) : {}), ...kinds };
  delete rows._doc;
  // the army's groups: eight seat colours (R4: any number of seats — seat 8 wears seat 0's colour, their names tell them
  // apart), then the foes' sides
  const SEATG = SEAT_TEAMS.length;
  const groups = [...SEAT_TEAMS.map((team, i) => ({ ...(seats[i] || {}), name: seats[i]?.name || 'Seat ' + (i + 1), team: i === 0 && seats[0]?.team ? seats[0].team : team, faction: SHARED_LOOK })), ...FOE_SIDES];
  const groupOf = seat => (seat >= 0 ? seat % SEATG : SEATG + FOE_SIDES.findIndex(f => f.seat === seat));
  const battle = { soldiers: [], groups: groups.map((s, i) => ({ livery: 'seat' + i })), time: 0 };
  const simSoldiers = [];            // one per sim unit (the snapshot's order)
  const extras = [];                 // the page's own people drawn with the army (townsfolk, the wagon's driver): after the sim's
  let prev = null, cur = null, recvAt = 0, simMs = 0, ready = null, refN = 0;
  const waits = new Map();
  const ask = (m) => new Promise(r => { const ref = ++refN; waits.set(ref, r); link.postMessage({ ...m, ref }); });
  const listeners = new Set();
  const onMessage = e => {
    const m = e.data;
    if (m.ref && waits.has(m.ref)) { waits.get(m.ref)(m); waits.delete(m.ref); }
    if (m.t === 'ready') ready?.(m);
    else if (m.t === 'reset') clearUnits();
    else if (m.t === 'units') for (const u of m.list) addUnit(u);
    else if (m.t === 'snap') {
      prev = cur; cur = { time: m.time, n: m.n, buf: m.buf }; recvAt = performance.now(); simMs = m.simMs;
      for (const u of m.born || []) addUnit(u);
      for (const ev of m.ev) { if (ev.t === 'shot') shot(ev); else if (ev.t === 'boom') boom(ev); for (const f of listeners) f(ev); }
    }
  };
  worker.onmessage = onMessage;
  worker.onerror = e => console.error('crownmarch: sim worker', e.message || e);

  // ---------------------------------------------------------------- the army renderer (Fellhost's three tiers), types baked as they come
  const T = TIERS[quality] || TIERS.medium;
  /** Wait for the next frame to be drawn (a hidden tab: 100 ms at most). */
  const nextFrame = () => new Promise(ok => { let done = false; const go = () => { if (!done) { done = true; setTimeout(ok, 0); } }; requestAnimationFrame(go); setTimeout(go, 100); });
  const drawable = k => { const r = rows[k]; return r && r.look && r.draw !== 'wagon' && r.draw !== 'piece' && r.draw !== 'vehicle' && r.draw !== 'structure' && (!r.test || testKinds); };
  const kindFor = (k, g) => {
    const row = rows[k], G = groups[g];
    // a foe's own armour (its row's faction); a deserter wears the Rebels'; a seat's troops the shared look
    const faction = g >= SEATG ? (row.look?.faction || G.faction) : SHARED_LOOK;
    return { key: `${k}|seat${g}`, troop: { id: k, ...row, look: { ...row.look, faction: undefined } }, faction, team: G.team, side: g, capacity: g >= SEATG ? 400 : 900 };
  };
  const store = createBakeStore({ name: 'crownmarch-bakes', stamp });
  store.prune();
  const army = createArmyRenderer({
    renderer, scene, camera, quality: quality === 'low' ? 'phone' : 'desktop', groundAt: M.walkY,
    qualityOverride: T, nearOnly: s => selected.has(s.id) || (quality !== 'low' && s.isHero && s.side === seatAt()), bakeStore: store, lazyNear: true, standIn: (key, s) => standIn(key, s),
    // (L1, lag report #326: a type baked during play — its people built, its clips baked, its far cards — comes a frame
    // at a time, never one long frozen frame)
    pace: nextFrame,
    // the first types only (what the start shows: the wagon's driver, your Warrior): the wagon's people (workers, club men,
    // spear throwers) bake on the title, in the background, before anyone unpacks (main.js); the rest when first seen
    kinds: ['folk', 'warrior'].filter(drawable).map(k => kindFor(k, 0)),
  });
  // a type is baked when a unit of it first comes near the view (within ~350 m of where the camera looks), or when asked
  // ahead (prewarm); never while the page is still loading its first types
  // (R3 review: never an empty mark) while a type bakes its soldiers are drawn as a ready type of their own side: a foe as
  // another foe of its side, yours as one of your soldiers (the far / baked tiers swap to the real look when its bake lands)
  const STAND_IN = { seat: ['clubman2', 'thrower', 'clubman', 'worker', 'warrior', 'folk'], foe: ['goblin_boss', 'goblin_thrower', 'goblin_pup', 'rebel_captain', 'grave_lord', 'rebel_serf', 'keep_guard', 'crown_guard'] };
  const standInKey = new Map();
  function standIn(key, s) {
    const g = s.g, cached = standInKey.get(key);
    if (cached && army.has(cached)) return cached;
    const prefer = g < SEATG ? STAND_IN.seat : STAND_IN.foe;
    let out = null;
    for (const k of prefer) if (army.has(`${k}|seat${g}`)) { out = `${k}|seat${g}`; break; }
    if (!out) for (const k of army.kinds.keys()) if (k.endsWith('|seat' + g)) { out = k; break; }
    if (!out && g >= SEATG) for (const k of STAND_IN.foe) for (let h = SEATG; h < groups.length && !out; h++) if (army.has(`${k}|seat${h}`)) out = `${k}|seat${h}`;
    if (!out) out = army.has('clubman2|seat0') ? 'clubman2|seat0' : army.has('folk|seat0') ? 'folk|seat0' : null;
    if (out) { standInKey.set(key, out); standIns.add(key); }
    return out;
  }
  const standIns = new Set();
  const gapFrom = new Map(), gaps = [];   // a type wanted on screen before ready → how long until its bake landed       // types drawn as a stand-in at least once (the bake-gap check)
  let selChanged = false;
  const want = new Set();
  let booted = false, lookAt = [0, 0], scanAt = 0;
  function ensureKind(kind, g, force = false) {
    if (!drawable(kind)) return;
    const k = kindFor(kind, g);
    if (army.has(k.key)) return;
    // (the bake-gap check) a soldier is on screen before its type is ready: from now until the bake lands it is a stand-in
    if (!force && booted && !gapFrom.has(k.key)) gapFrom.set(k.key, performance.now());
    if (want.has(k.key)) return;
    if (!booted && !force) return;
    want.add(k.key);
    army.ensure([k]).then(() => { want.delete(k.key); const t0 = gapFrom.get(k.key); if (t0 != null) gaps.push({ kind: k.key, ms: Math.round(performance.now() - t0) }); });
  }
  function scanKinds() {
    const [cx, cz] = lookAt, R2 = 350 * 350;
    for (const r of list) { if (!r || r.dead || r.gone) continue; if ((r.x - cx) ** 2 + (r.z - cz) ** 2 < R2) ensureKind(r.kind, groupOf(r.seat)); }
  }

  function addUnit(u) {
    if (byId.has(u.id)) return;
    // R10: a slot taken by someone new (the long dead give up their slots in the sim): the one before leaves the page's lists
    const old = list[u.index];
    if (old && old.id !== u.id) { byId.delete(old.id); if (selected.delete(old.id)) selChanged = true; army.forget(u.index); }
    const K = rows[u.kind] || {};
    const r = { id: u.id, kind: u.kind, seat: u.seat, index: u.index, x: 0, z: 0, y: 0, yaw: 0, moving: false, dead: false, gone: false, carry: false, working: false, down: false, camp: false, fight: false, hp: 1, badge: 0,
      draw: K.draw || 'army', soldier: !!K.soldier, hero: !!K.hero, foe: u.seat < 0, fly: K.fly || 0, size: K.top ? K.top / 2.15 : Math.max(1, K.look?.height ? K.look.height / 1.8 : K.look?.scale || 1) };      // (R7: a structure's bar over its top)
    list[u.index] = r; byId.set(u.id, r);
    simSoldiers[u.index] = { i: u.index, id: u.id, troop: u.kind, g: groupOf(u.seat), x: 0, z: 0, px: 0, pz: 0, yaw: 0, act: 0, actT: 0, alive: r.draw === 'army', look: (u.id * 40503) & 65535, side: u.seat, hero: false, isHero: r.hero, fled: false, burn: 0, deadAt: r.draw === 'army' ? -1 : -1e9, fixed: false };
  }

  // ---------------------------------------------------------------- ground marks: a disc (soldier) or a ring (worker) in the seat's colour;
  // foes a hollow diamond in their side's colour; your hero a gold ring
  const diamond = (() => { const s = new THREE.Shape(); const R0 = 0.95, R1 = 0.5; s.moveTo(R0, 0); s.lineTo(0, R0); s.lineTo(-R0, 0); s.lineTo(0, -R0); s.lineTo(R0, 0); const h = new THREE.Path(); h.moveTo(R1, 0); h.lineTo(0, -R1); h.lineTo(-R1, 0); h.lineTo(0, R1); h.lineTo(R1, 0); s.holes.push(h); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); })();
  const diamondRim = (() => { const s = new THREE.Shape(); const R0 = 1.1, R1 = 0.95; s.moveTo(R0, 0); s.lineTo(0, R0); s.lineTo(-R0, 0); s.lineTo(0, -R0); s.lineTo(R0, 0); const h = new THREE.Path(); h.moveTo(R1, 0); h.lineTo(0, -R1); h.lineTo(-R1, 0); h.lineTo(0, R1); h.lineTo(R1, 0); s.holes.push(h); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); })();
  const markGeo = { disc: new THREE.CircleGeometry(0.78, 20).rotateX(-Math.PI / 2), ring: new THREE.RingGeometry(0.5, 0.8, 22).rotateX(-Math.PI / 2), rim: new THREE.RingGeometry(0.78, 0.98, 22).rotateX(-Math.PI / 2), foe: diamond, foeRim: diamondRim, hero: new THREE.RingGeometry(0.95, 1.35, 32).rotateX(-Math.PI / 2) };
  const markMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const rimMat = new THREE.MeshBasicMaterial({ color: '#1c1210', transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const heroMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const marks = {
    disc: new THREE.InstancedMesh(markGeo.disc, markMat, 2400), ring: new THREE.InstancedMesh(markGeo.ring, markMat, 2400), rim: new THREE.InstancedMesh(markGeo.rim, rimMat, 4800),
    foe: new THREE.InstancedMesh(markGeo.foe, markMat, 2000), foeRim: new THREE.InstancedMesh(markGeo.foeRim, rimMat, 2000), hero: new THREE.InstancedMesh(markGeo.hero, heroMat, 16),
  };
  for (const [k, m] of Object.entries(marks)) { m.count = 0; m.frustumCulled = false; m.renderOrder = 2; m.name = 'unit marks ' + k; scene.add(m); }
  const seatCol = groups.map(s => new THREE.Color(s.mark || s.team));
  // R4: your people's mark is always blue, an ally's its seat's ally colour (never red / orange: those are foes)
  const mineCol = new THREE.Color(seats[0]?.mark || MINE_MARK), allyCol = ALLY_MARKS.map(c => new THREE.Color(c));

  // ---------------------------------------------------------------- life bars (one draw: a quad per unit facing the camera)
  const barGeo = new THREE.PlaneGeometry(1, 1);
  const iFill = new THREE.InstancedBufferAttribute(new Float32Array(2400), 1);
  const iCol = new THREE.InstancedBufferAttribute(new Float32Array(2400 * 3), 3);
  barGeo.setAttribute('iFill', iFill); barGeo.setAttribute('iCol', iCol);
  const barMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true,
    vertexShader: `attribute float iFill; attribute vec3 iCol; varying vec2 vUv; varying float vFill; varying vec3 vCol;
      void main() { vUv = uv; vFill = iFill; vCol = iCol;
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.0);
        c.xy += position.xy * sc.xy;
        gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vUv; varying float vFill; varying vec3 vCol;
      void main() { float edge = step(vUv.x, 0.03) + step(0.97, vUv.x) + step(vUv.y, 0.12) + step(0.88, vUv.y);
        vec3 c = vUv.x <= vFill ? vCol : vec3(0.08, 0.06, 0.06);
        if (edge > 0.0) c = vec3(0.05, 0.04, 0.04);
        gl_FragColor = vec4(c, 0.92); }`,
  });
  const bars = new THREE.InstancedMesh(barGeo, barMat, 2400); bars.count = 0; bars.frustumCulled = false; bars.renderOrder = 6; bars.name = 'life bars'; scene.add(bars);

  // ---------------------------------------------------------------- missiles (arrows, spears, stones, boulders): one draw each
  const flyGeo = {
    arrow: new THREE.BoxGeometry(0.05, 0.05, 0.9), spear: new THREE.BoxGeometry(0.07, 0.07, 1.7),
    // R5: a musket / rifle ball (a short bright streak) and a priest's or a Snare Tower's bolt of light
    ball: new THREE.BoxGeometry(0.06, 0.06, 0.7), bolt: new THREE.IcosahedronGeometry(0.22, 0),
    stone: new THREE.IcosahedronGeometry(0.16, 0), boulder: new THREE.IcosahedronGeometry(0.42, 1),
    // R9: a shell (a short hot slug), a rocket (a body with a bright tail), a bomb falling, a plasma blob in its arc; rays and
    // a coil's lightning are beams from the shooter to the mark (a unit box stretched along its length)
    shell: new THREE.BoxGeometry(0.16, 0.16, 0.9), rocket: new THREE.BoxGeometry(0.2, 0.2, 1.4), bomb: new THREE.IcosahedronGeometry(0.45, 1), plasma: new THREE.IcosahedronGeometry(0.5, 1),
    ray: new THREE.BoxGeometry(0.07, 0.07, 1).translate(0, 0, 0.5), spark: new THREE.BoxGeometry(0.16, 0.16, 1).translate(0, 0, 0.5),
  };
  // (shots in flight glow a little: lessons rule 104b)
  const flyMat = { arrow: new THREE.MeshBasicMaterial({ color: '#fff0c0' }), spear: new THREE.MeshBasicMaterial({ color: '#ffe0a0' }), ball: new THREE.MeshBasicMaterial({ color: '#fff8e0' }), bolt: new THREE.MeshBasicMaterial({ color: '#ffe68a' }), stone: new THREE.MeshLambertMaterial({ color: '#b8b0a2', emissive: '#3a342a' }), boulder: new THREE.MeshLambertMaterial({ color: '#9a9288', emissive: '#2a2620' }),
    shell: new THREE.MeshBasicMaterial({ color: '#ffd27a' }), rocket: new THREE.MeshBasicMaterial({ color: '#ffb060' }), bomb: new THREE.MeshLambertMaterial({ color: '#4a4c46', emissive: '#201810' }),
    plasma: new THREE.MeshBasicMaterial({ color: '#9ff0ff' }), ray: new THREE.MeshBasicMaterial({ color: '#ff6a7a', transparent: true, opacity: 0.75 }), spark: new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0.85 }) };
const BEAM = new Set(['ray', 'spark']);
  const fly = {}; for (const k of Object.keys(flyGeo)) { fly[k] = new THREE.InstancedMesh(flyGeo[k], flyMat[k], 600); fly[k].count = 0; fly[k].frustumCulled = false; fly[k].name = 'missiles ' + k; scene.add(fly[k]); }
  const flying = [];
  function shot(ev) {
    const k = fly[ev.k] ? ev.k : 'arrow';
    const y0 = M.walkY(ev.a[0], ev.a[1]) + (ev.y || 1.4);
    // R9: a beam lasts a moment whatever its flight; a five-a-second gun shows a short burst of three tracers
    if (BEAM.has(k)) { flying.push({ k, beam: true, a: [ev.a[0], y0, ev.a[1]], b: ev.b, to: ev.to, t0: performance.now(), fly: k === 'spark' ? 260 : 180, arc: 0 }); if (flying.length > 1500) flying.splice(0, flying.length - 1500); return; }
    if (ev.burst) for (let j = 1; j < 3; j++) flying.push({ k, a: [ev.a[0], y0, ev.a[1]], b: ev.b, to: ev.to, t0: performance.now() + j * 120, fly: Math.max(0.08, ev.fly) * 1000, arc: 0.05 });
    flying.push({ k, a: [ev.a[0], y0, ev.a[1]], b: ev.b, to: ev.to, t0: performance.now(), fly: Math.max(0.08, ev.fly) * 1000, arc: k === 'boulder' || k === 'plasma' ? 6 + Math.hypot(ev.b[0] - ev.a[0], ev.b[1] - ev.a[1]) * 0.18 : k === 'bomb' || k === 'shell' || k === 'rocket' ? 0.1 : k === 'stone' ? 1.5 : k === 'ball' || k === 'bolt' ? 0.15 : 0.6 + Math.hypot(ev.b[0] - ev.a[0], ev.b[1] - ev.a[1]) * 0.04 });
    if (flying.length > 1500) flying.splice(0, flying.length - 1500);
  }
  // a boulder's landing: a ring of dust that grows and fades
  const dust = new THREE.InstancedMesh(new THREE.RingGeometry(0.6, 1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b8a888', transparent: true, opacity: 0.55, depthWrite: false }), 64);
  dust.count = 0; dust.frustumCulled = false; dust.renderOrder = 3; scene.add(dust);
  const booms = [];
  // (a 'boom' with no place is the baby boom event of R7, not a boulder landing)
  function boom(ev) { if (!ev.at) return; booms.push({ at: ev.at, r: ev.r || 2, t0: performance.now() }); if (booms.length > 64) booms.shift(); }
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 0, 1);
  function drawMissiles() {
    const now = performance.now(), n = {};
    for (const k of Object.keys(fly)) n[k] = 0;
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], t = (now - f.t0) / f.fly;
      if (t >= 1) { flying.splice(i, 1); continue; }
      if (t < 0) continue;                       // (a burst's later tracers)
      // arrows follow their mark (where it is drawn now); boulders land where they were thrown
      let bx = f.b[0], bz = f.b[1];
      if (f.k !== 'boulder' && typeof f.to === 'number') { const r = byId.get(f.to); if (r && !r.dead) { bx = r.x; bz = r.z; } }
      const by = M.walkY(bx, bz) + (f.k === 'boulder' || f.k === 'bomb' || f.k === 'plasma' ? 0.4 : 1.1);
      if (f.beam) {
        // a beam: from the shooter to the mark, the whole length at once (it thins as it fades)
        _v.set(bx - f.a[0], by - f.a[1], bz - f.a[2]); const L = _v.length() || 1; _q.setFromUnitVectors(_up, _v.normalize());
        const w = 1 - t * 0.7; _m.compose(_v.set(f.a[0], f.a[1], f.a[2]), _q, _s.set(w, w, L)); _s.set(1, 1, 1);
        const mesh = fly[f.k]; if (n[f.k] < 600) mesh.setMatrixAt(n[f.k]++, _m);
        continue;
      }
      const x = f.a[0] + (bx - f.a[0]) * t, z = f.a[2] + (bz - f.a[2]) * t, y = f.a[1] + (by - f.a[1]) * t + Math.sin(Math.PI * t) * f.arc;
      const t2 = Math.min(1, t + 0.03), x2 = f.a[0] + (bx - f.a[0]) * t2, z2 = f.a[2] + (bz - f.a[2]) * t2, y2 = f.a[1] + (by - f.a[1]) * t2 + Math.sin(Math.PI * t2) * f.arc;
      _v.set(x2 - x, y2 - y, z2 - z).normalize(); _q.setFromUnitVectors(_up, _v);
      _m.compose(_v.set(x, y, z), _q, _s);
      const mesh = fly[f.k]; if (n[f.k] < 600) mesh.setMatrixAt(n[f.k]++, _m);
    }
    for (const [k, mesh] of Object.entries(fly)) { mesh.count = n[k]; mesh.instanceMatrix.needsUpdate = true; }
    let d = 0;
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i], t = (now - b.t0) / 900; if (t >= 1) { booms.splice(i, 1); continue; }
      const s = b.r * (0.4 + t * 1.2);
      _m.makeScale(s, 1, s).setPosition(b.at[0], M.walkY(b.at[0], b.at[1]) + 0.15, b.at[1]); dust.setMatrixAt(d++, _m);
    }
    dust.count = d; dust.instanceMatrix.needsUpdate = true; dust.material.opacity = 0.5;
  }

  // ---------------------------------------------------------------- selection rings + order markers (one draw each)
  const ringGeo = new THREE.RingGeometry(0.95, 1.22, 28).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd35a', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const rings = new THREE.InstancedMesh(ringGeo, ringMat, 1600); rings.count = 0; rings.frustumCulled = false; rings.renderOrder = 3; rings.name = 'selection rings';
  scene.add(rings);
  const slotGeo = new THREE.CircleGeometry(0.32, 12).rotateX(-Math.PI / 2);
  const slotMat = new THREE.MeshBasicMaterial({ color: '#9fe0a0', transparent: true, opacity: 0.7, depthWrite: false });
  const slots = new THREE.InstancedMesh(slotGeo, slotMat, 1600); slots.count = 0; slots.frustumCulled = false; slots.renderOrder = 3; scene.add(slots);
  const marker = new THREE.Group(); marker.name = 'order marker'; marker.visible = false; scene.add(marker);
  const mRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe08a', transparent: true, depthWrite: false }));
  const mArrow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#7fe08a', transparent: true, depthWrite: false }));
  marker.add(mRing, mArrow); mRing.renderOrder = mArrow.renderOrder = 4;
  let markT = -1, markAt = [0, 0, 0], slotList = [];
  const _m = new THREE.Matrix4(), _c = new THREE.Color();

  function showOrder(o, col = '#7fe08a') {
    if (!o) return;
    markAt = [o.goal[0], M.walkY(o.goal[0], o.goal[1]), o.goal[1]]; markT = 0; slotList = o.slots || [];
    mRing.material.color.set(col); mArrow.material.color.set(col);
    marker.visible = true;
  }

  function interp() {
    if (!cur) return 0;
    const a = prev ? Math.min(1, (performance.now() - recvAt) / stepMs) : 1;
    const n = cur.n, B = cur.buf, P = prev && prev.n === n ? prev.buf : null;
    for (let i = 0; i < n; i++) {
      const s = simSoldiers[i], r = list[i]; if (!s || !r) continue;
      const o = i * SNAP;
      const x0 = P ? P[o] : B[o], z0 = P ? P[o + 1] : B[o + 1];
      const seat = B[o + 6], fl = B[o + 7];
      if (seat !== r.seat) { r.seat = seat; r.foe = seat < 0; s.g = groupOf(seat); s.side = seat; s.kind = undefined; selected.delete(r.id); ensureKind(r.kind, s.g); }
      r.dead = !!(fl & FLAG.dead); r.gone = !!(fl & FLAG.gone); r.carry = !!(fl & FLAG.carry); r.working = !!(fl & FLAG.working); r.down = !!(fl & FLAG.down); r.camp = !!(fl & FLAG.camp); r.fight = !!(fl & FLAG.fight); r.aboard = !!(fl & FLAG.aboard);
      r.hp = B[o + 8]; r.badge = B[o + 9];
      s.px = x0; s.pz = z0; s.x = B[o]; s.z = B[o + 1];
      // the sim's yaw 0 = facing north (-z); a Tabard body at rotation 0 faces +z
      s.yaw = Math.PI - B[o + 2]; s.act = B[o + 3]; s.actT = B[o + 4];
      if (r.draw === 'army') {
        if (r.gone || r.aboard) { s.alive = false; s.deadAt = -1e9; s.aboard = r.aboard; }
        else if (s.aboard) { s.aboard = false; s.alive = true; s.deadAt = -1; }        // (R5: set down from an airship)
        else if (r.dead && s.alive) { s.alive = false; s.deadAt = cur.time; }
        else if (!r.dead && !s.alive && s.deadAt > -1e8) { s.alive = true; s.deadAt = -1; }      // a hero back on his feet
      }
      if ((r.dead || r.gone || r.aboard) && selected.delete(r.id)) selChanged = true;
      r.x = x0 + (B[o] - x0) * a; r.z = z0 + (B[o + 1] - z0) * a; r.yaw = B[o + 2]; r.moving = B[o + 5] > 0; r.y = M.walkY(r.x, r.z) + (r.fly || 0);
    }
    // R4 online: the page knows only the units it has been shown — the army renderer wants no gaps: a stand-in that is never drawn
    for (let i = 0; i < n; i++) if (!simSoldiers[i]) simSoldiers[i] = { i, id: -1, troop: 'folk', g: 0, x: 0, z: 0, px: 0, pz: 0, yaw: 0, act: 0, actT: 0, alive: false, look: 0, side: 0, hero: false, isHero: false, fled: true, burn: 0, deadAt: -1e9, fixed: true, gap: true };
    battle.time = cur.time;
    // the page's own people ride after the sim's units (their index moves only when the sim adds a unit)
    if (extras.length) { battle.soldiers = simSoldiers.concat(extras); for (let k = 0; k < extras.length; k++) extras[k].i = simSoldiers.length + k; }
    else battle.soldiers = simSoldiers;
    return a;
  }

  const camPos = new THREE.Vector3();
  function drawMarks() {
    let nd = 0, nr = 0, nm = 0, nf = 0, nfr = 0, nh = 0, nb = 0;
    const lb = tuning.lifeBars ?? 1;
    camera.getWorldPosition(camPos);
    // (R3 review: creeps vanished into the meadow — the grass tufts stand over their ground marks) a foe near your Warrior
    // or in a fight shows its life bar, drawn over everything, so the first fight reads at the strategy camera
    let hx = 1e9, hz = 1e9;
    for (const h of list) if (h && h.hero && !h.dead && h.seat === seatAt()) { hx = h.x; hz = h.z; break; }
    for (const r of list) {
      if (!r || r.dead || r.gone || r.aboard) continue;
      const K = rows[r.kind]; if (!K || K.marker === 'none') continue;
      const g = groupOf(r.seat);
      // R3: marks grow with the camera's distance past 55 m (a phone's play zoom is ~105 m: a fixed 1.6 m disc was ~8 px
      // there, its dark rim under a pixel; the contrast check measures the rim, tests/contrast.mjs)
      const dz = Math.max(1, Math.min(2.2, Math.hypot(r.x - camPos.x, r.z - camPos.z, r.y - camPos.y) / 55));
      _m.makeScale(dz, 1, dz).setPosition(r.x, r.y - (r.fly || 0) + 0.05, r.z);
      if (r.foe) {
        if (r.size > 1.15) { const k = Math.sqrt(r.size) * dz; _m.makeScale(k, 1, k).setPosition(r.x, r.y - (r.fly || 0) + 0.05, r.z); }
        _c.copy(seatCol[g] || seatCol[0]); marks.foe.setMatrixAt(nf, _m); marks.foe.setColorAt(nf, _c); nf++; marks.foeRim.setMatrixAt(nfr++, _m);
      } else {
        _c.copy(r.seat === seatAt() ? mineCol : allyCol[g] || allyCol[0]);
        if (K.marker === 'ring') { marks.ring.setMatrixAt(nr, _m); marks.ring.setColorAt(nr, _c); nr++; }
        else { if (r.draw === 'wagon') _m.makeScale(2.4, 1, 2.4).setPosition(r.x, r.y - (r.fly || 0) + 0.05, r.z); else if (r.draw === 'piece' || r.draw === 'vehicle') { const s = Math.max(r.fly ? 3 : 2, (rows[r.kind]?.r || 1) * 1.9 * (rows[r.kind]?.drawScale || 1)); _m.makeScale(s, 1, s).setPosition(r.x, r.y - (r.fly || 0) + 0.05, r.z); } marks.disc.setMatrixAt(nd, _m); marks.disc.setColorAt(nd, _c); nd++; }
        marks.rim.setMatrixAt(nm++, _m);
        if (r.hero && nh < 16 && r.seat === seatAt()) { _m.makeScale(dz, 1, dz).setPosition(r.x, r.y - (r.fly || 0) + 0.07, r.z); marks.hero.setMatrixAt(nh++, _m); }
      }
      // a life bar: hurt or chosen (or always), not on the townsfolk
      if (lb > 0 && nb < 2400 && (lb === 2 || r.hp < 0.999 || selected.has(r.id) || r.hero || (r.foe && (r.fight || (r.x - hx) ** 2 + (r.z - hz) ** 2 < 2025))) && !r.down) {
        const d = camPos.distanceTo(_v.set(r.x, r.y, r.z));
        if (d < 230) {
          const w = (r.hero ? 1.7 : r.size > 1.3 ? 1.6 : 1.1) * Math.max(1, d / 55), h = 0.17 * Math.max(1, d / 55);
          _m.makeScale(w, h, 1).setPosition(r.x, r.y + 2.15 * r.size + (r.hero ? 0.35 : 0), r.z);
          bars.setMatrixAt(nb, _m); iFill.array[nb] = r.hp;
          const c = r.foe ? BAR.foe : r.seat === seatAt() ? BAR.mine : BAR.ally;
          iCol.array[nb * 3] = c.r; iCol.array[nb * 3 + 1] = c.g; iCol.array[nb * 3 + 2] = c.b;
          nb++;
        }
      }
    }
    for (const [k, n] of [['disc', nd], ['ring', nr], ['rim', nm], ['foe', nf], ['foeRim', nfr], ['hero', nh]]) { const m = marks[k]; m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    bars.count = nb; bars.instanceMatrix.needsUpdate = true; iFill.needsUpdate = true; iCol.needsUpdate = true;
  }
  let seatAt = () => 0;

  /** No units known (a new link; R10: the room sends its world afresh — a reconnect, a restart — and a loaded world's slots
   *  may differ from the ones this page knew). */
  function clearUnits() {
    for (const s of simSoldiers) if (s) s.alive = false;
    list.length = 0; simSoldiers.length = 0; byId.clear(); if (selected.size) { selected.clear(); selChanged = true; } flying.length = 0; booms.length = 0;
    prev = cur = null;
    battle.soldiers = extras.length ? [...extras] : [];
  }
  const api = {
    worker, list, byId, selected, army, battle, extras, groupOf, rows, store, groups,
    setSeat(f) { seatAt = f; },
    /** R4: play online — the room server (js/client/net-link.js) takes the worker's place: the solo world is dropped (its
     *  units, the selection, the shots in flight), the room's units come in with its stream. stepMs: its update beat. */
    useLink(l, { stepMs: ms = 100 } = {}) {
      if (link === worker) worker.terminate();
      link?.terminate && link !== worker && link.terminate();
      link = l; stepMs = ms; l.onmessage = onMessage;
      clearUnits(); waits.clear();
    },
    get link() { return link; },
    /** R10: the world's story (js/sim/timeline.js) from the sim — the worker, or the room online. */
    timeline: since => ask({ t: 'timeline', since }).then(m => m.res || null),
    /** Did the selection change by itself (a chosen unit died) since the last ask? */
    takeSelChanged() { const c = selChanged; selChanged = false; return c; },
    standIns, gaps,
    /** A page-side person drawn with the army (townsfolk): { troop, seat, x, z, yaw, act } — move it yourself each frame. */
    extra(troop, seat) { ensureKind(troop, groupOf(seat), true); const s = { i: 0, id: -1, troop, g: groupOf(seat), x: 0, z: 0, px: 0, pz: 0, yaw: 0, act: 0, actT: 0, alive: true, look: (extras.length * 7919 + 13) & 65535, side: seat, hero: false, fled: false, burn: 0, deadAt: -1, fixed: true }; extras.push(s); return s; },
    dropExtra(s) { const k = extras.indexOf(s); if (k >= 0) extras.splice(k, 1); },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    async ready(progress = () => {}) {
      const got = new Promise(r => { ready = r; });
      const T0 = Object.fromEntries(Object.keys(tuning).map(k => [k, tuning[k]]));
      worker.postMessage({ t: 'init', spec, kinds, tuning: T0, seed: 1, data, ages, foes, rules, research, heroes, items, quests, keep });
      for (const st of seats) worker.postMessage({ t: 'seat', seat: { name: st.name, livery: st.livery, team: st.team, empire: !!st.empire } });
      const [r] = await Promise.all([got, army.prepare((t, p) => progress(t, p))]);
      // (L1, lag report #326) the hero's close-up characters built now: a visit's first Tabard build (its data, face and hair
      // set-up, ~1 s on a desktop when the baked soldiers come from the browser's store) was paid in play
      progress('Dressing your hero', 1);
      if (army.warmNear) await army.warmNear('warrior|seat0').catch(() => {});
      booted = true;
      return r;
    },
    /** Bake these types now, in the background (the next age's soldiers, the creeps the Strength will bring). */
    prewarm(kindsList, seat = 0) { for (const k of kindsList) ensureKind(k, groupOf(seat), true); },
    async spawn(kind, n, x, z, seat = 0) { const m = await ask({ t: 'spawn', kind, n, x, z, seat }); return m.list.filter(u => u.kind === kind && u.seat === seat).map(u => u.id); },
    /** R10: solo "Play as: Hero" — the seat plays without a town (its wagon leaves). */
    heroOnly: (seat = 0) => ask({ t: 'heroOnly', seat }).then(m => m.res),
    async addHero(seat = 0, kind = 'warrior', at = null, type = null) { const m = await ask({ t: 'addHero', seat, kind, at, type }); return m.hero ?? null; },
    async order(ids, x, z, mode = 'move') { const m = await ask({ t: 'order', ids, x, z, mode }); showOrder(m.order, mode === 'amove' || mode === 'patrol' ? '#ff8a5a' : '#7fe08a'); return m.order; },
    async attack(ids, target) { const m = await ask({ t: 'attack', ids, target }); return m.res; },
    /** An empire's order to the sim (build, line, chop, unpack, upgrade, age, train, untrain, econ, gate, pulldown) → { ok, reason, … } */
    async cmd(seat, msg) { const m = await ask({ t: 'cmd', seat, msg }); return m.res; },
    /** The hero's orders (spend, camp, taunt) → { ok, reason, … } */
    async hero(seat, msg) { const m = await ask({ t: 'hero', seat, msg }); return m.res; },
    async test(m) { const r = await ask({ t: 'test', ...m }); return r.res; },
    /** R8: solo's difficulty / vote → { ok, reason } */
    async vote(seat, level) { const m = await ask({ t: 'vote', seat, level }); return m.res; },
    async difficulty(level) { const m = await ask({ t: 'difficulty', level }); return m.res; },
    showOrder,
    stop(ids) { link.postMessage({ t: 'stop', ids }); },
    hold(ids) { link.postMessage({ t: 'hold', ids }); },
    setCell(i, j, what) { link.postMessage({ t: 'cell', i, j, what }); },
    setGate(i, j, open) { link.postMessage({ t: 'gate', i, j, open }); },
    tuning(values) { link.postMessage({ t: 'tuning', values }); },
    pause(on) { link.postMessage({ t: 'pause', on }); },
    probe: () => ask({ t: 'probe' }),
    /** Where the camera looks (types near it are baked as they come). */
    look(x, z) { lookAt = [x, z]; },
    update(dt) {
      const a = interp();
      if (booted && (scanAt -= dt) <= 0) { scanAt = 0.5; scanKinds(); }
      if (cur) army.update(battle, a, dt);
      drawMarks();
      drawMissiles();
      // rings under the selection, at the drawn feet
      let k = 0;
      for (const id of selected) { const r = byId.get(id); if (!r) continue; const gy = r.y - (r.fly || 0) + 0.08; _m.makeTranslation(r.x, gy, r.z); if (r.draw === 'wagon') _m.makeScale(2.2, 1, 2.2).setPosition(r.x, gy, r.z); else if (r.draw === 'piece' || r.draw === 'vehicle' || r.hero) _m.makeScale(r.fly ? 2.6 : 1.5, 1, r.fly ? 2.6 : 1.5).setPosition(r.x, gy, r.z); rings.setMatrixAt(k++, _m); }
      rings.count = k; rings.instanceMatrix.needsUpdate = true;
      // the order marker: a ring that closes in and an arrow that drops, the slots glowing, then all fade
      if (markT >= 0) {
        markT += dt;
        const life = tuning.markerSecs || 1.6, t = markT / life;
        if (t >= 1) { markT = -1; marker.visible = false; slots.count = 0; }
        else {
          marker.position.set(markAt[0], markAt[1] + 0.1, markAt[2]);
          const s = 1.6 - 0.6 * Math.min(1, t * 3); mRing.scale.setScalar(s);
          mArrow.position.y = 1.4 + 3 * Math.max(0, 1 - t * 4) + Math.sin(markT * 8) * 0.15;
          mRing.material.opacity = mArrow.material.opacity = 1 - t * t;
          slotMat.opacity = 0.7 * (1 - t);
          let q = 0; for (const [x, z] of slotList) { _m.makeTranslation(x, M.walkY(x, z) + 0.06, z); slots.setMatrixAt(q++, _m); if (q >= 1600) break; }
          slots.count = q; slots.instanceMatrix.needsUpdate = true;
        }
      }
    },
    /** Every unit's screen spot (feet and head) for selecting: project([x, y, z]) → [px, py, depth] | null. */
    points(project, height = 1.8) {
      const out = [];
      for (const r of list) {
        if (!r || r.dead || r.gone || r.down || r.aboard) continue;
        // (R5: a flyer is picked by its body up in the air, its foot point under it)
        const f = project(r.x, r.y - (r.fly ? 3 : 0), r.z); if (!f) continue;
        const h = project(r.x, r.y + (r.draw === 'wagon' ? 3 : r.fly ? 4 : height * (r.size || 1)), r.z);
        out.push({ id: r.id, kind: r.kind, seat: r.seat, foe: r.foe, x: f[0], y: f[1], top: h ? h[1] : f[1], depth: f[2] });
      }
      return out;
    },
    /** R12: a soldier type's picture for its button / card (its far card standing, seen from the front, the livery
     *  left grey); null until that type is baked (a type not met yet shows its name only) */
    portrait(kind, seat = 0) { if (!drawable(kind)) return null; return army.portrait?.(`${kind}|seat${groupOf(seat)}`) || null; },
    stats: () => ({ units: list.filter(r => r && !r.dead && !r.gone).length, simMs, missiles: flying.length, bakes: store.stats, pendingKinds: army.pending(), ...army.stats() }),
  };
  return api;
}
