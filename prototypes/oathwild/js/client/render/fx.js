// Spell and combat visuals. When the Spell Kit (avatar-3d/spellkit) and its
// data (data/spell-visuals.json) are there, it draws every phase: hands lighting up while you aim (windup), the
// targeting indicator, missiles, impacts and lingering ground effects. Until then — or if it fails to load — this file
// draws the same phases simply: a draped indicator on the ground, glowing bolts, a burst and a ring.
// (Hook: everything goes through fx.*; swapping the simple layer for the kit is the `kit` branch in each call.)
//
//   const fx = await createFx(view, { heightAt, quality })
//   fx.indicator(shape, { at, dir, radius, length, width, angle, inner, kind, fill }) → { set(opts), flash(s), stop() }
//     (fill 0..1: a monster's telegraph filling from the inside out, D5; shape 'ring' has a safe middle `inner`)
//   fx.windup(object3d, spellId, element) → { stop() }    fx.impact([x,y,z], spellId, element)
//   fx.ground([x,y,z], spellId, element, radius, seconds)  fx.bolts(list, dt) (server projectiles)  fx.update(dt)
//   A magic weapon's bolt arrives as 'w:<element>:<style>' in place of a spell id: drawn with the element's bolt
//   visual, sized by data/casters.json `look` (fx.looks, set by the play screen); js/client/render/caster-fx.js draws
//   the other styles (cones, beams, rings, lobs, runes, chains).
import * as THREE from 'three';
import { createKnifeFan } from './knife-fan.js';

export const ELEMENT_COLOUR = { physical: '#e8dcc0', fire: '#ff8a3a', ice: '#8fd8ff', lightning: '#b8b0ff', arcane: '#c58aff', shadow: '#8a5ab0', holy: '#ffe48a', nature: '#8fe07a', poison: '#a8e05a' };

export async function createFx(view, { heightAt, quality = 'medium', spells = null }) {
  const scene = view.scene;
  let kit = null, swingData = null, knifeFans = {};
  try {
    const [{ createSpellKit }, visuals, swings] = await Promise.all([
      import('../../../../../avatar-3d/spellkit/js/spellkit.js'),
      fetch(new URL('../../../data/spell-visuals.json', import.meta.url)).then(r => (r.ok ? r.json() : null)),
      fetch(new URL('../../../data/swing-visuals.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    // basic-attack swing looks (render/swings.js): their visuals join the spell visuals in the one kit
    knifeFans = visuals?.knifeFans || {};
    if (visuals && swings) { Object.assign(visuals.visuals, swings.visuals); swingData = swings; }
    if (visuals) {
      kit = await createSpellKit({ THREE, scene, camera: view.camera, renderer: view.renderer, visuals, heightAt, quality: quality === 'low' ? 'low' : 'high' });
      kit.warm?.();
    }
  } catch (e) { console.info('spell kit not used yet:', e.message); kit = null; }

  // ---------------------------------------------------------------- the simple layer
  const ringTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 60, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.82, 'rgba(255,255,255,0.22)'); g.addColorStop(0.93, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const SEG = 20;
  function drapedGrid() {
    const n = SEG + 1, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    return geo;
  }
  // Materials are POOLED, never disposed (lag reports #197/#206/#207, 2026-12-01: a wand flash or a ground ring made a
  // material and disposed it a moment later; the last user of a shader program going away frees the program, so EVERY
  // cast compiled the shader again — 1.3-4.8 s on a Windows graphics driver). Kinds: flat (no picture), ring (the
  // ring picture), side2 (both faces, no picture). warmFx() below compiles each kind once at load.
  const matPool = { flat: [], ring: [], side2: [] };
  const MAT_OPTS = {
    flat: () => ({ map: null, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    ring: () => ({ map: ringTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    side2: () => ({ map: null, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
  const takeMat = kind => matPool[kind].pop() || Object.assign(new THREE.MeshBasicMaterial(MAT_OPTS[kind]()), { userData: { pool: kind } });
  const giveMat = m => { m.opacity = 1; m.color.set('#ffffff'); matPool[m.userData.pool]?.push(m); };
  const KIND = { valid: '#8fdcff', friendly: '#9af0a0', hostile: '#ffb070', invalid: '#ff7a7a', neutral: '#ffe6a0', danger: '#ff5a2a' };
  function simpleIndicator(shape, opts) {
    if (shape === 'ring') shape = 'circle';                  // (the simple layer draws a ring's outer circle)
    const geo = drapedGrid();
    const mat = takeMat(shape === 'circle' ? 'ring' : 'flat');
    mat.color.set(KIND.valid); mat.opacity = shape === 'circle' ? 0.9 : 0.32;
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6;
    scene.add(mesh);
    const st = { at: { x: 0, z: 0 }, dir: { x: 0, z: 1 }, radius: 3, length: 8, width: 1.6, angle: Math.PI / 2, kind: 'valid' };
    const h = {
      set(o = {}) {
        if (o.at) st.at = { x: o.at.x ?? o.at[0], z: o.at.z ?? o.at[2] ?? o.at[1] };
        if (o.dir) { const l = Math.hypot(o.dir.x, o.dir.z) || 1; st.dir = { x: o.dir.x / l, z: o.dir.z / l }; }
        for (const k of ['radius', 'length', 'width', 'angle', 'kind']) if (o[k] != null) st[k] = o[k];
        mat.color.set(KIND[st.kind] || (String(st.kind).startsWith('#') ? st.kind : KIND.valid));
        if (o.fill != null) mat.opacity = 0.2 + 0.6 * Math.max(0, Math.min(1, o.fill));   // a telegraph: brighter as it fills
        const p = geo.attributes.position.array, u = geo.attributes.uv.array, n = SEG + 1;
        const rx = st.dir.z, rz = -st.dir.x;          // right of the aim
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const fu = i / SEG, fv = j / SEG, o = (j * n + i);
          let lx, ly;                                  // local metres: x right, y forward
          if (shape === 'circle') { lx = (fu * 2 - 1) * st.radius; ly = (fv * 2 - 1) * st.radius; }
          else if (shape === 'cone') { const a = (fu - 0.5) * st.angle, r = fv * st.length; lx = Math.sin(a) * r; ly = Math.cos(a) * r; }
          else { lx = (fu - 0.5) * st.width; ly = fv * st.length; }
          const x = st.at.x + rx * lx + st.dir.x * ly, z = st.at.z + rz * lx + st.dir.z * ly;
          p[o * 3] = x; p[o * 3 + 1] = heightAt(x, z) + 0.08; p[o * 3 + 2] = z;
          u[o * 2] = fu; u[o * 2 + 1] = fv;
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true; geo.computeBoundingSphere();
        return h;
      },
      stop() { if (!mesh.parent) return; scene.remove(mesh); geo.dispose(); giveMat(mat); },
      flash(seconds = 0.3) { mat.opacity = 1; mat.color.set('#fff2dc'); setTimeout(() => h.stop(), seconds * 1000); return h; },
      mat,
    };
    h.set(opts);
    return h;
  }

  // pooled glow sprites for bolts, bursts and rings (made once: no material churn mid-fight — rule 29)
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const sprites = [];
  for (let i = 0; i < 64; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); sprites.push({ s, busy: false, life: 0, max: 0, grow: 0, base: 1 }); }
  const take = () => sprites.find(p => !p.busy) || sprites.reduce((a, b) => (a.life < b.life ? a : b));
  function burst(at, colour, size = 1.6, life = 0.35) {
    const p = take(); p.busy = true; p.life = p.max = life; p.base = size * 0.4; p.grow = size;
    p.s.material.color.set(colour); p.s.position.set(at[0], at[1], at[2]); p.s.scale.setScalar(p.base); p.s.visible = true;
  }
  const rings = [];
  function groundRing(at, colour, radius, seconds) {
    const geo = new THREE.RingGeometry(radius * 0.92, radius, 40); geo.rotateX(-Math.PI / 2);
    const ringMat = takeMat('side2'); ringMat.color.set(colour); ringMat.opacity = 0.55;
    const m = new THREE.Mesh(geo, ringMat);
    m.position.set(at[0], heightAt(at[0], at[2]) + 0.12, at[2]); m.renderOrder = 5; scene.add(m);
    const fillMat = takeMat('ring'); fillMat.color.set(colour); fillMat.opacity = 0.28;
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), fillMat);
    fill.position.copy(m.position); fill.position.y -= 0.02; scene.add(fill);
    const r = { m, fill, left: seconds, stop() { scene.remove(m); scene.remove(fill); m.geometry.dispose(); giveMat(m.material); fill.geometry.dispose(); giveMat(fill.material); } };
    rings.push(r);
    return r;
  }

  // server projectiles: one glowing sprite each, moved between snapshots along their direction
  const bolts = new Map();
  /** 'w:<element>:<style>' → { el, look } for a magic weapon's bolt (null for a spell id or an arrow). */
  const wandVis = spell => {
    if (typeof spell !== 'string' || !spell.startsWith('w:')) return null;
    const [, el, ...rest] = spell.split(':');
    const key = rest.join(':');
    return { el, key, look: api.looks?.[key] || {} };
  };
  // a bolt the server removed: stop its missile where it is, and a moment later (once this snapshot's events are in)
  // give it an ending — an exploding ball that got no 'burst' event explodes here, a bolt that hit nobody fizzles
  const ends = [], hits = [], bursts = [];
  const handAt = new THREE.Vector3();
  function syncBolts(list, elementOf, { handNear = null, rowOf = null } = {}) {
    const seen = new Set();
    for (const [id, x, z, dx, dz, speed, spell] of list || []) {
      seen.add(id);
      let b = bolts.get(id);
      if (!b) {
        const wv = wandVis(spell);
        const p = take(); p.busy = true; p.life = p.max = 99; p.grow = 0; p.base = wv ? 0.6 * (wv.look.scale || 1) : spell ? 0.9 : 0.45;
        const col = ELEMENT_COLOUR[wv ? wv.el : elementOf(spell)] || '#ffe6b0';
        p.s.material.color.set(col); p.s.scale.setScalar(p.base); p.s.visible = true;
        b = { p, x, z, dx, dz, speed, spell, col, kh: null };
        // the Spell Kit draws a spell's missile (scaled up a little: small bolts read small from over the shoulder);
        // a wand's bolt is its element's bolt visual, sized by its style (a heavy bolt is big, a fan's three are small)
        const visual = wv && kit ? kit.visualFor(null, { kind: 'bolt', element: wv.el }) : spell;
        b.row = !wv && spell ? rowOf?.(spell) : null;
        // it starts at the shooter's hand and then rides the server's bolt (CASE-PALADIN §3.10: it used to fly a
        // fixed 30 m from the body's middle, on through whatever it hit)
        const hand = handNear?.(x, z);
        const from = hand ? handAt.set(hand[0], hand[1], hand[2]) : handAt.set(x, heightAt(x, z) + 1.3, z);
        // an arrow (no spell): the kit's arrow — a shaft with a streak behind it, not a dot (owner report #138)
        if (kit && (spell || kit.visuals.arrow)) {
          try {
            b.kh = kit.missile(from.clone(), null, spell ? visual : 'arrow', { track: out => out.set(b.x, heightAt(b.x, b.z) + 1.3, b.z), scale: wv ? 1.15 * (wv.look.scale || 1) : spell ? 1.15 : 1, school: wv?.el });
            b.kh?.catch?.(() => {}); p.s.visible = false;
          } catch { b.kh = null; }
        }
        bolts.set(id, b);
      }
      b.x = x; b.z = z; b.dx = dx; b.dz = dz; b.speed = speed;
    }
    for (const [id, b] of bolts) if (!seen.has(id)) {
      b.p.busy = false; b.p.s.visible = false; bolts.delete(id);
      if (b.kh) { b.kh.stop?.(); ends.push({ at: [b.x, heightAt(b.x, b.z) + 1.3, b.z], spell: b.spell, row: b.row, t: performance.now() }); }
    }
  }
  function settleEnds() {
    const t = performance.now();
    for (let i = ends.length - 1; i >= 0; i--) {
      const e = ends[i];
      if (t - e.t < 120) continue;
      ends.splice(i, 1);
      const close = list => list.some(h => t - h.t < 600 && h.spell === e.spell && Math.hypot(h.at[0] - e.at[0], h.at[2] - e.at[2]) < (e.row?.explode?.radius || 2.5) + 1.5);
      try {
        if (e.row?.explode) { if (!close(bursts)) { const R = e.row.explode.radius || 3; kit.impact(e.at, e.spell, { radius: R, scale: Math.max(0.9, R / 4) }); kit.spread(e.spell, { shape: 'ring', at: [e.at[0], e.at[1] - 1.3, e.at[2]], radius: R * 0.8, n: 10 }); } }
        else if (!close(hits) && typeof e.spell === 'string' && !e.spell.startsWith('w:')) kit.impact(e.at, e.spell, { radius: 1, scale: 0.7 });
      } catch { /* a fizzle is decoration */ }
    }
    for (const L of [hits, bursts]) while (L.length && t - L[0].t > 1000) L.shift();
  }

  const windups = new Set();
  // a shape flashed on the ground in an element's colour, fading out (a wand's cone or beam: its true size at a glance)
  const flashes = [];
  function flash(shape, opts, colour, seconds = 0.35) {
    const h = simpleIndicator(shape, { ...opts, kind: colour });
    const o0 = h.mat.opacity;
    flashes.push({ h, left: seconds, max: seconds, o0 });
  }
  // compile every pooled kind (and the Spell Kit again) once the world and its lights are in the scene: the first
  // frame of play, not mid-fight (a program is keyed by the scene's light count, so warming before the world's lights
  // exist would not count)
  let warmed = false;
  function warmFx(opts = {}) {
    warmed = true;
    const r = view.renderer; if (!r?.compile) return Promise.resolve();
    const jobs = [];
    // both shapes of mesh each kind is drawn on: the draped grid (no normals) and a ring / disc (with normals) —
    // a program also depends on which attributes the geometry has
    const g = new THREE.Group(), tri = new THREE.PlaneGeometry(0.01, 0.01), grid = drapedGrid(), used = [];
    for (const k of Object.keys(matPool)) for (const geo of [tri, grid]) { const m = takeMat(k); used.push(m); g.add(new THREE.Mesh(geo, m)); }
    // (view.warm: the form the frame really draws — into the post effects' target — and the shadow form; compiles at once)
    try { if (view.warm) jobs.push(view.warm(g, opts)); else r.compile(g, view.camera, scene); } catch { /* a warm-up only */ }
    for (const m of used) giveMat(m);
    tri.dispose(); grid.dispose();
    // the Spell Kit's own pooled pieces only (kit.warm() would compile the whole scene in one frame) — hidden ones too:
    // the pool is hidden until a spell borrows a piece, and three.js compiles only what shows (report #293: Cleave's
    // ground, shell, ribbon and glow pieces were built at the first cast, 4.9-5.5 s frozen on the owner's driver)
    try { if (kit?.root) { if (view.warm) jobs.push(view.warm(kit.root, { ...opts, hidden: true })); else r.compile(kit.root, view.camera, scene); } } catch { /* a warm-up only */ }
    return Promise.all(jobs.map(j => j?.catch?.(() => null)));
  }
  // report #271: Fan of Knives throws real knives (render/knife-fan.js; data/spell-visuals.json knifeFans)
  const knives = createKnifeFan(scene, { heightAt });
  const api = {
    flash, knives,
    /** Build every pooled effect's shaders again (a quality change drew them in another form, report #292). → Promise */
    rewarm: opts => warmFx(opts),
    /** spell id -> { knives, seconds, spin, size } for spells drawn as a ring of thrown knives */
    get knifeFans() { return knifeFans; },
    kit, looks: null, ELEMENT_COLOUR, burst, groundRing,
    /** data/swing-visuals.json (render/swings.js), or null without the kit */
    get swingData() { return swingData; },
    indicator(shape, opts) { if (kit) { try { return kit.indicator(shape, opts); } catch { /* fall back */ } } return simpleIndicator(shape, opts); },
    windup(obj, spell, element, hands = null) {
      if (kit) { try { const w = kit.windup(obj, spell, { hands }); return { stop: () => w.release() }; } catch { /* simple */ } }
      const p = take(); p.busy = true; p.life = p.max = 99; p.grow = 0; p.base = 0.7; p.s.material.color.set(ELEMENT_COLOUR[element] || '#ffe6b0'); p.s.visible = true;
      const w = { obj, p, stop() { p.busy = false; p.s.visible = false; windups.delete(w); } };
      windups.add(w);
      return w;
    },
    /** a spell landed on a body here (a bolt that ends near it doesn't fizzle) */
    noteHit(at, spell) { if (spell) hits.push({ at, spell, t: performance.now() }); },
    /** a ball burst here (its bolt's end draws no second blast) */
    noteBurst(e) { if (e?.at) bursts.push({ at: [e.at[0], 0, e.at[1]], spell: e.spell, t: performance.now() }); },
    impact(at, spell, element, radius = 1.2, { scale = 1 } = {}) {
      if (kit && spell) { try { kit.impact(at, spell, { radius, scale }); return; } catch { /* simple */ } }
      burst(at, ELEMENT_COLOUR[element] || '#fff1d0', 1.2 + radius * 0.6, 0.3);
    },
    ground(at, spell, element, radius, seconds) {
      if (kit && spell) { try { return kit.ground(at, spell, { radius, seconds }); } catch { /* simple */ } }
      return groundRing(at, ELEMENT_COLOUR[element] || '#ffe6a0', radius, seconds);
    },
    swing(at, colour = '#fff4dc') { burst(at, colour, 0.9, 0.18); },
    bolts: syncBolts,
    update(dt) {
      if (!warmed) warmFx();
      kit?.update(dt);
      knives.update(dt);
      if (kit && ends.length) settleEnds();
      for (const p of sprites) {
        if (!p.busy || p.max > 50) continue;
        p.life -= dt;
        const k = 1 - Math.max(0, p.life) / p.max;
        p.s.scale.setScalar(p.base + p.grow * k);
        p.s.material.opacity = 1 - k;
        if (p.life <= 0) { p.busy = false; p.s.visible = false; p.s.material.opacity = 1; }
      }
      for (const b of bolts.values()) { b.x += b.dx * b.speed * dt; b.z += b.dz * b.speed * dt; b.p.s.position.set(b.x, heightAt(b.x, b.z) + 1.3, b.z); if (b.kh) b.p.s.visible = false; }
      for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.left -= dt; f.h.mat.opacity = f.o0 * Math.max(0, f.left / f.max) * 1.6; if (f.left <= 0) { f.h.stop(); flashes.splice(i, 1); } }
      for (const w of windups) { w.obj.getWorldPosition(w.p.s.position); w.p.s.position.y += 1.25; w.p.s.scale.setScalar(0.55 + Math.sin(performance.now() / 90) * 0.12); }
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.left -= dt; r.m.material.opacity = 0.35 + 0.2 * Math.sin(performance.now() / 160); if (r.left <= 0) { r.stop(); rings.splice(i, 1); } }
    },
  };
  return api;
}
