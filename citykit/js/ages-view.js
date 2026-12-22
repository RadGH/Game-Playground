// City Kit review page — the Ages tab (Railbloom): every age building drawn live in 3D the way the game draws them
// (ageParts → one InstancedMesh per model variant × material, the wind rotors spinning), seen from the game's
// top-down camera. Three layouts:
//   grid    every kind (rows) × the four ages (columns), one seed
//   kind    one kind: the four ages (rows) × six seeds (columns) — its variety
//   street  the same block of lots in all four ages, one street per age
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ageParts, ageRows, AGE_KINDS, AGES, normalizeSpec, setAgeNight } from './kit/ages.js';

const STREET = [   // the "same block" of lots, left to right
  ['res', 1, 1, 1], ['res', 1, 1, 1], ['res', 1, 2, 1], ['com', 1, 2, 1], ['res', 2, 2, 2], ['com', 2, 2, 2], ['park', 1, 1, 1],
  ['res', 3, 2, 2], ['com', 3, 2, 2], ['com', 3, 1, 1], ['ind', 2, 2, 2], ['ind', 1, 1, 1], ['townhall', 1, 2, 2], ['power_wind', 1, 1, 1],
];

export class AgesView {
  constructor(canvas, labelsHost, { onInfo } = {}) {
    this.canvas = canvas; this.labelsHost = labelsHost; this.onInfo = onInfo || (() => {});
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.47; this.controls.screenSpacePanning = false;
    this.hemi = new THREE.HemisphereLight('#dbe8ff', '#5a5040', 1.1);
    this.sun = new THREE.DirectionalLight('#fff3e0', 2.6); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#6f8a5c', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true;
    this.ground = ground; this.scene.add(ground);
    this.content = new THREE.Group(); this.scene.add(this.content);
    this.rotors = [];   // { mesh, items: [{ pos, pivot }] }
    this.labels = [];
    this.opts = { mode: 'grid', kind: 'res', density: 1, lot: 'default', seed: 1, time: 0.1 };
    this.running = false; this._t0 = performance.now();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  set(o) { Object.assign(this.opts, o); this.rebuild(); }
  setTime(t) { this.opts.time = t; this.applyTime(); }

  /** The lot size for a row: the picked one, else a size that shows the kind well. */
  lotFor(kind, density) {
    const K = AGE_KINDS[kind];
    if (this.opts.lot !== 'default' && (K.densities || kind === 'park' || kind === 'plaza')) { const [w, d] = this.opts.lot.split('x').map(Number); return [w, d]; }
    if (K.densities) return density === 1 ? [2, 2] : [2, 2];
    return K.size;
  }

  rebuild() {
    for (const o of [...this.content.children]) { this.content.remove(o); if (o.isInstancedMesh) o.dispose(); }
    this.rotors = []; this.labels = []; this.labelsHost.replaceChildren();
    const items = [];   // { spec, x, z }
    const { mode, seed } = this.opts;
    let span = [0, 0];
    if (mode === 'grid') {
      let z = 0;
      const cell = Math.max(...ageRows().map(r => this.lotFor(r.kind, r.density)[0] + 1.2));
      for (const row of ageRows()) {
        const [w, d] = this.lotFor(row.kind, row.density);
        const rowD = d + 1.4;
        this.label(row.label, -cell / 2 - 0.4, z, 'row');
        for (const age of AGE_KINDS[row.kind].ages) items.push({ spec: { kind: row.kind, density: row.density, age, w, d, seed }, x: age * cell, z });
        z += rowD; span = [Math.max(span[0], 3 * cell + w), z];
      }
      for (let a = 0; a < 4; a++) this.label(AGES[a].name, a * cell, -2.2, 'col');
    } else if (mode === 'kind') {
      const { kind, density } = this.opts, [w, d] = this.lotFor(kind, density);
      const cell = w + 0.8, rowD = d + 1.6;
      for (const age of [0, 1, 2, 3]) {
        const z = age * rowD;
        this.label(AGE_KINDS[kind].ages.includes(age) ? AGES[age].name : `${AGES[age].name} — not in this age`, -cell / 2 - 0.4, z, 'row');
        if (AGE_KINDS[kind].ages.includes(age)) for (let i = 0; i < 6; i++) items.push({ spec: { kind, density, age, w, d, seed: seed + i }, x: i * cell, z });
      }
      for (let i = 0; i < 6; i++) this.label(`Seed ${seed + i}`, i * cell, -d / 2 - 1.0, 'col');
      span = [6 * cell, 4 * rowD];
    } else {
      for (const age of [0, 1, 2, 3]) {
        const z = age * 4.2; let x = 0;
        this.label(AGES[age].name, -1.4, z, 'row');
        STREET.forEach(([kind, density, w, d], i) => {
          items.push({ spec: { kind, density, age, w, d, seed: seed + i }, x: x + w / 2, z: z - d / 2 + 1 });
          x += w + 0.06;
        });
        // the street in front (+z) of the block
        const road = new THREE.Mesh(new THREE.PlaneGeometry(x + 2, 0.75), new THREE.MeshStandardMaterial({ color: '#3d4046', roughness: 0.95 }));
        road.rotation.x = -Math.PI / 2; road.position.set(x / 2 - 0.5, 0.001, z + 1.45); road.receiveShadow = true; this.content.add(road);
        span = [x, z + 2];
      }
    }
    // group identical specs: one InstancedMesh per (model variant × material), as the game does
    const byKey = new Map(); let tris = 0, models = 0;
    const outlines = [];
    for (const it of items) {
      const s = normalizeSpec(it.spec);
      const parts = ageParts(s);
      const key = `${s.kind}:${s.age}:${s.w}x${s.d}:${s.density}:${s.storeys}:${s.seed}`;
      if (!byKey.has(key)) byKey.set(key, { parts, at: [] });
      byKey.get(key).at.push([it.x, it.z]);
      tris += parts.tris; models++;
      outlines.push([it.x, it.z, s.w, s.d]);
    }
    const m4 = new THREE.Matrix4();
    for (const { parts, at } of byKey.values()) for (const p of parts) {
      const mesh = new THREE.InstancedMesh(p.geometry, p.material, at.length);
      mesh.castShadow = true; mesh.receiveShadow = true;
      if (p.name) { mesh.frustumCulled = false; this.rotors.push({ mesh, pivot: p.pivot, at }); }
      at.forEach(([x, z], i) => { m4.makeTranslation(x + (p.pivot?.[0] || 0), p.pivot?.[1] || 0, z + (p.pivot?.[2] || 0)); mesh.setMatrixAt(i, m4); });
      mesh.computeBoundingSphere(); this.content.add(mesh);
    }
    // lot outlines (the footprint each model must stay inside)
    const pts = [];
    for (const [x, z, w, d] of outlines) { const a = [x - w / 2, z - d / 2], b = [x + w / 2, z - d / 2], c = [x + w / 2, z + d / 2], e = [x - w / 2, z + d / 2]; for (const [p, q] of [[a, b], [b, c], [c, e], [e, a]]) pts.push(p[0], 0.003, p[1], q[0], 0.003, q[1]); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.content.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#2b3a24', transparent: true, opacity: 0.45 })));
    this.span = span; this.stats = { models, tris, variants: byKey.size };
    this.camPreset(this.lastPreset || 'game', true);
    this.applyTime();
    this.info();
  }

  label(text, x, z, kind) {
    const el = document.createElement('div'); el.className = 'ag-label ag-' + kind; el.textContent = text;
    this.labelsHost.append(el); this.labels.push({ el, p: new THREE.Vector3(x, 0.05, z) });
  }

  /** game: the game's ~55° tilt over the middle; close: ~40 m away at street level; far: everything. */
  camPreset(name, keepTarget = false) {
    this.lastPreset = name;
    const [sx, sz] = this.span || [10, 10];
    const c = new THREE.Vector3(sx / 2 - 1, 0, sz / 2 - 1);
    // square on to the rows (fronts face +z, toward the camera), tilted like the game
    const tilt = THREE.MathUtils.degToRad(55), az = THREE.MathUtils.degToRad(8);
    let dist, target = c;
    if (name === 'close') { dist = 3.2; target = new THREE.Vector3(0.5, 0.3, 0.5); }
    else if (name === 'far') dist = Math.max(sx, sz) * 1.05 + 6;
    else if (this.opts.mode === 'grid') { dist = 24; target = new THREE.Vector3(sx / 2 - 2, 0, 9); }
    else dist = Math.min(Math.max(sx, sz) * 0.75 + 4, 40);
    this.controls.target.copy(target);
    this.camera.position.set(target.x + Math.sin(az) * Math.cos(tilt) * dist, target.y + Math.sin(tilt) * dist, target.z + Math.cos(az) * Math.cos(tilt) * dist);
    this.controls.update();
  }
  turn(dir) {   // Q / E: a quarter turn about the target
    const t = this.controls.target, p = this.camera.position.clone().sub(t);
    p.applyAxisAngle(new THREE.Vector3(0, 1, 0), dir * Math.PI / 2); this.camera.position.copy(t).add(p); this.controls.update();
  }

  applyTime() {
    const t = this.opts.time;   // 0 noon … 1 night
    setAgeNight(Math.min(1, Math.max(0, (t - 0.25) / 0.6)));
    const day = new THREE.Color('#9cc2e4'), night = new THREE.Color('#0a0f1e');
    this.scene.background = day.clone().lerp(night, t);
    this.hemi.intensity = 1.1 * (1 - t * 0.85); this.sun.intensity = 2.6 * Math.max(0.03, 1 - t * 1.1);
    this.sun.color.set(t > 0.35 ? '#ffc890' : '#fff3e0');
    this.ground.material.color.set(t > 0.5 ? '#1c2418' : '#6f8a5c');
  }

  info() {
    const s = this.stats || {}, r = this.renderer.info.render;
    this.onInfo(`${s.models} models · ${s.variants} different models · ${s.tris?.toLocaleString()} triangles · ${r.calls} draws last frame`);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  frame(now) {
    if (!this.running) return;
    requestAnimationFrame(t => this.frame(t));
    this.controls.update();
    // the shadow box follows the view
    const t = this.controls.target, dist = this.camera.position.distanceTo(t), size = Math.min(60, Math.max(4, dist * 0.9));
    this.sun.position.set(t.x - size * 0.6, size * 1.6, t.z + size * 0.9); this.sun.target.position.copy(t); this.sun.target.updateMatrixWorld();
    const sc = this.sun.shadow.camera; sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 0.1; sc.far = size * 5; sc.updateProjectionMatrix();
    // spin the rotors about their hubs
    const ang = ((now - this._t0) / 1000) * 1.6, m = new THREE.Matrix4(), r = new THREE.Matrix4().makeRotationZ(ang);
    for (const { mesh, pivot, at } of this.rotors) { at.forEach(([x, z], i) => { m.makeTranslation(x + pivot[0], pivot[1], z + pivot[2]).multiply(r); mesh.setMatrixAt(i, m); }); mesh.instanceMatrix.needsUpdate = true; }
    this.renderer.render(this.scene, this.camera);
    // labels
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = new THREE.Vector3();
    for (const { el, p } of this.labels) {
      v.copy(p).project(this.camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      el.style.display = on ? '' : 'none';
      if (on) el.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v.y) / 2 * h).toFixed(1)}px)`;
    }
    if (!this._infoT || now - this._infoT > 1000) { this._infoT = now; this.info(); }
  }
  start() { if (this.running) return; this.running = true; this.resize(); if (!this.stats) this.rebuild(); requestAnimationFrame(t => this.frame(t)); }
  stop() { this.running = false; setAgeNight(1); }
}
