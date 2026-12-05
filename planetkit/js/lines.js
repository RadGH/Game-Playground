// Planet Kit — rivers and roads near the ground: water ribbons on the planet pass's river lines (at the water level the
// generator carved the channel for) and road ribbons pressed on the drawn ground, out to a few km; further away the
// ground colour carries them (the same lines, tinted into the far patches by how much of a vertex they cover).
// Water: the Water Kit takes over through js/sea.js once it is committed; until then a small painted water shader.
//
//   const lines = createLines({ THREE, scene, gen, tier })
//   lines.update(cam, sunDir, now)
import { makeFrame } from './frame.js';
import { waterMaterial as kitWater, waterAttributes, styleFor } from '../../waterkit/js/kit.js';
import { planetWater } from './sea.js';
import { drawnWidth } from './planetpass.js';

const REACH = { low: { river: 2200, road: 1100 }, medium: { river: 3200, road: 1600 }, high: { river: 4500, road: 2200 } };

function waterMaterial(THREE) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide,     // seen from above either way (a ribbon is thin: no cost)
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSunLight: { value: 4.4 }, uFar: { value: 3000 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 flow; attribute float edge;
      varying vec3 vW; varying vec2 vFlow; varying float vEdge;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vFlow = flow; vEdge = edge; gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSun, uUp; uniform float uTime, uSunLight, uFar;
      varying vec3 vW; varying vec2 vFlow; varying float vEdge;
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(vW);
        vec3 V = normalize(-vW), N = uUp;
        // ripples sliding downstream (along flow.x)
        float r = sin(vFlow.x * 0.9 - uTime * 2.2 + sin(vFlow.y * 1.7) * 1.3) * 0.5 + sin(vFlow.x * 2.3 - uTime * 3.1 + vFlow.y * 0.8) * 0.25;
        r *= 1.0 - smoothstep(40.0, 400.0, d);          // ripples smaller than a pixel would sparkle: calm water further out
        N = normalize(N + (uSun - uUp * dot(uSun, uUp)) * r * 0.06);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(V, uUp), 0.0), 5.0);
        vec3 deep = vec3(0.02, 0.1, 0.11), sky = vec3(0.22, 0.38, 0.55) * smoothstep(-0.2, 0.3, dot(uUp, uSun));
        vec3 col = mix(deep * (0.5 + 1.5 * max(dot(uUp, uSun), 0.0)), sky, fres * 0.7);
        vec3 H = normalize(V + uSun);
        col += vec3(1.0, 0.92, 0.8) * pow(max(dot(N, H), 0.0), 120.0) * 1.1 * step(0.0, dot(uUp, uSun));
        col += vec3(0.85) * smoothstep(0.82, 1.0, vEdge) * 0.25;                      // a little froth along the banks
        float a = mix(0.92, 0.78, fres) * (1.0 - smoothstep(uFar * 0.75, uFar, d));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
function roadMaterial(THREE) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide,     // seen from above either way (a ribbon is thin: no cost)
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSunLight: { value: 4.4 }, uFar: { value: 1500 } },
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 flow; attribute float edge;
      varying vec3 vW; varying vec2 vFlow; varying float vEdge;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vFlow = flow; vEdge = edge; gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSun, uUp; uniform float uSunLight, uFar;
      varying vec3 vW; varying vec2 vFlow; varying float vEdge;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(vW);
        // packed earth: two wheel ruts, grassy verges fading into the ground
        vec2 c = floor(vFlow * vec2(1.3, 3.0));
        float speck = h1(c) * 0.12;
        float rut = smoothstep(0.12, 0.0, abs(abs(vEdge - 0.5) - 0.22)) * 0.12;
        vec3 earth = vec3(0.43, 0.36, 0.26) * (0.9 + speck) - rut;
        vec3 verge = vec3(0.3, 0.34, 0.18);
        vec3 alb = mix(earth, verge, smoothstep(0.78, 1.0, abs(vEdge - 0.5) * 2.0));
        float day = smoothstep(-0.2, 0.3, dot(uUp, uSun));
        vec3 col = pow(alb, vec3(2.2)) * (uSunLight * max(dot(uUp, uSun), 0.0) + 0.5 * day + 0.02);
        if (d > uFar) discard;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createLines({ THREE, scene, gen, tier = 'medium', spacing = 0.9, crossings = null }) {
  const reach = REACH[tier] || REACH.medium;
  const F0 = gen.features;
  const group = new THREE.Group(); group.name = 'lines'; group.matrixAutoUpdate = false; scene.add(group);
  const wmat = waterMaterial(THREE), rmat = roadMaterial(THREE);
  // rivers wear the Water Kit (M3.5): one material per river style, one shader for all of them
  const kitMats = new Map();
  const riverMat = look => { let m = kitMats.get(look.id); if (!m) { m = planetWater(THREE, kitWater(look, { quality: tier === 'low' ? 'low' : tier === 'high' ? 'high' : 'medium' }), { far: [reach.river * 0.75, reach.river] }); kitMats.set(look.id, m); } return m; };
  let frame = null, meshes = [], lastBuild = null, crossV = -1;
  const stats = { river: 0, road: 0, ms: 0 };

  /** A ribbon along a polyline (planet dirs), in `frame`: y from yAt(i, x, z), width from widthAt(i). */
  function ribbon(pts, yAt, widthAt, step) {
    const P = [], n = pts.length / 3;
    for (let k = 0; k < n; k++) { const w = frame.toLocal([pts[k * 3] * gen.R, pts[k * 3 + 1] * gen.R, pts[k * 3 + 2] * gen.R]); P.push([w[0], w[2]]); }
    // densify to `step` metres
    const D = [], idx = [];
    for (let k = 0; k < P.length - 1; k++) {
      const a = P[k], b = P[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / step));
      for (let s = 0; s < m; s++) { const t = s / m; D.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); idx.push(k + t); }
    }
    D.push(P[P.length - 1]); idx.push(P.length - 1);
    const pos = [], flow = [], edge = [], tri = [], tan = [];
    let along = 0;
    for (let k = 0; k < D.length; k++) {
      const a = D[Math.max(0, k - 1)], b = D[Math.min(D.length - 1, k + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      if (k > 0) along += Math.hypot(D[k][0] - D[k - 1][0], D[k][1] - D[k - 1][1]);
      const w = widthAt(idx[k]) / 2;
      for (const s of [-1, 1]) {
        const x = D[k][0] - tz * w * s, z = D[k][1] + tx * w * s;
        pos.push(x, yAt(idx[k], x, z), z); flow.push(along, s * w); edge.push(s < 0 ? 0 : 1); tan.push(tx, tz);
      }
      // wound to face UP (x east, z south: the left edge is the north one) — the old order faced down
      if (k > 0) { const i = (k - 1) * 2; tri.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
    g.setIndex(tri); g.computeBoundingSphere();
    g.userData.tan = tan; g.userData.idx = idx; g.userData.half = D.map((_, k) => widthAt(idx[k]) / 2);
    return g;
  }
  const near = (pts, cam, R0, r) => {      // the run of points within r of the camera's spot (with one point of margin)
    const n = pts.length / 3, out = [];
    let first = -1, last = -1;
    for (let k = 0; k < n; k++) { const dd = Math.hypot(pts[k * 3] * R0 - cam[0], pts[k * 3 + 1] * R0 - cam[1], pts[k * 3 + 2] * R0 - cam[2]); if (dd < r) { if (first < 0) first = k; last = k; } }
    if (first < 0) return null;
    first = Math.max(0, first - 1); last = Math.min(n - 1, last + 1);
    return { from: first, pts: pts.slice(first * 3, (last + 1) * 3) };
  };

  function rebuild(cam) {
    const t0 = performance.now();
    for (const m of meshes) { m.geometry.dispose(); group.remove(m); }
    meshes = []; stats.river = stats.road = 0;
    const r = Math.hypot(...cam), dir = cam.map(v => v / r);
    frame = makeFrame(gen, dir, { spacing });
    const R0 = gen.R, groundRef = [dir[0] * R0, dir[1] * R0, dir[2] * R0];
    for (const rv of F0.rivers) {
      const run0 = near(rv.pts, groundRef, R0, reach.river + 600); if (!run0) continue;
      // the ribbon stops at the coast (the sea is the ground's own water past the river mouth)
      let nk = run0.pts.length / 3; while (nk > 1 && rv.surface[run0.from + nk - 1] <= 0.3) nk--;
      nk = Math.min(run0.pts.length / 3, nk + 1);          // one point into the mouth, so it meets the coast
      if (nk < 2) continue;
      const run = { from: run0.from, pts: run0.pts.slice(0, nk * 3) };
      const surf = i => { const k = run.from + i, k0 = Math.floor(k), t = k - k0; const a = rv.surface[k0], b = rv.surface[Math.min(rv.surface.length - 1, k0 + 1)]; return a + (b - a) * t; };
      const wid = i => { const k = run.from + i, k0 = Math.floor(k), t = k - k0; const a = rv.width[k0], b = rv.width[Math.min(rv.width.length - 1, k0 + 1)]; return drawnWidth(a + (b - a) * t); };   // (a little wider than the channel: it meets the banks)
      // the water level as a local y: the sphere of radius R + level, met on the vertical line at (x, z)
      const yAt = (i, x, z) => { const p = frame.toWorld(x, 0, z), pu = p[0] * frame.U[0] + p[1] * frame.U[1] + p[2] * frame.U[2], pp = p[0] * p[0] + p[1] * p[1] + p[2] * p[2], rr = R0 + surf(i); return -pu + Math.sqrt(Math.max(0, pu * pu - pp + rr * rr)); };
      const g = ribbon(run.pts, yAt, wid, 12);
      // the Water Kit's river water (its style by the biome there): depth from the middle to the banks, the flow downstream
      const mid = run.pts.length / 6 | 0, md = [run.pts[mid * 3], run.pts[mid * 3 + 1], run.pts[mid * 3 + 2]];
      const look = styleFor('river', gen.biomeAt(md[0], md[1], md[2]));
      { const fl = g.getAttribute('flow'), n = fl.count, wa = new Float32Array(n * 4), uv = new Float32Array(n * 2), T = g.userData.tan, dep = i => { const k = run.from + i, k0 = Math.min(rv.depth.length - 1, Math.floor(k)); return rv.depth[k0]; };
        for (let v = 0; v < n; v++) { const row = v >> 1, half = g.userData.half[row], ac = Math.abs(fl.getY(v)) / Math.max(1, half), dp = dep(g.userData.idx[row]);
          wa[v * 4] = Math.max(0.05, dp * (1 - ac * ac)) * (ac > 0.97 ? 0 : 1); wa[v * 4 + 1] = Math.max(0, half - Math.abs(fl.getY(v))); wa[v * 4 + 2] = T[row * 2] * (look.flow || 0.6); wa[v * 4 + 3] = T[row * 2 + 1] * (look.flow || 0.6);
          uv[v * 2] = fl.getY(v); uv[v * 2 + 1] = fl.getX(v); }
        waterAttributes(g, wa); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); }
      const m = new THREE.Mesh(g, riverMat(look)); m.renderOrder = 6; m.frustumCulled = false; group.add(m); meshes.push(m); stats.river++;
    }
    for (const rd of F0.roads) {
      const run0 = near(rd.pts, groundRef, R0, reach.road + 400); if (!run0) continue;
      // a town has its own streets: the road stops at the town's edge
      const runs = [];
      let cur = [];
      for (let k = 0; k < run0.pts.length / 3; k++) {
        const d = [run0.pts[k * 3], run0.pts[k * 3 + 1], run0.pts[k * 3 + 2]], tw = F0.townNear(d);
        // the road also stops where a House Kit bridge (js/crossings.js) carries it over the river
        if ((tw && tw.d < tw.town.radius * 1.05) || crossings?.near(d)) { if (cur.length >= 6) runs.push(cur); cur = []; } else cur.push(...d);
      }
      if (cur.length >= 6) runs.push(cur);
      for (const pts of runs) {
      const run = { pts };
      // pressed on the ground; where a House Kit bridge stands (crossings) the road stops at its deck and follows its graded
      // ramps; where none is built yet (far away) a simple plank deck 1.6 m above the water stands in
      const yAt = (i, x, z) => {
        const g = frame.groundAt(x, z) + 0.06, d = frame.dirAt(x, z);
        // on a bridge's graded approach the road follows the Net Kit's grade (metres above sea → this frame's y)
        const lv = crossings?.roadLevel(d);
        if (lv != null) { const p = frame.toWorld(x, 0, z), pu = p[0] * frame.U[0] + p[1] * frame.U[1] + p[2] * frame.U[2], pp = p[0] * p[0] + p[1] * p[1] + p[2] * p[2], rr = R0 + lv + 0.06; return Math.max(g, -pu + Math.sqrt(Math.max(0, pu * pu - pp + rr * rr))); }
        const rv = F0.riverNear(d);
        if (!rv || rv.d > rv.width / 2 + 45) return g;
        const p = frame.toWorld(x, 0, z), pu = p[0] * frame.U[0] + p[1] * frame.U[1] + p[2] * frame.U[2], pp = p[0] * p[0] + p[1] * p[1] + p[2] * p[2], rr = R0 + rv.surface + 1.6;
        const deck = -pu + Math.sqrt(Math.max(0, pu * pu - pp + rr * rr));
        const t = Math.min(1, Math.max(0, (rv.width / 2 + 45 - rv.d) / 37)), k = t * t * (3 - 2 * t);
        return Math.max(g, g + (deck - g) * k);
      };
      const g = ribbon(run.pts, yAt, () => rd.width, 4);
      const m = new THREE.Mesh(g, rmat); m.frustumCulled = false; group.add(m); meshes.push(m); stats.road++;
      }
    }
    lastBuild = cam.slice();
    stats.ms = Math.round(performance.now() - t0);
  }

  function update(cam, sunDir, now) {
    const alt = Math.hypot(...cam) - gen.R;
    group.visible = alt < reach.river * 1.5;
    if (!group.visible) return;
    const cv = crossings ? crossings.version : 0;
    if (!lastBuild || cv !== crossV || Math.hypot(cam[0] - lastBuild[0], cam[1] - lastBuild[1], cam[2] - lastBuild[2]) > reach.road * 0.45) { crossV = cv; rebuild(cam); }
    group.matrix.fromArray(frame.matrixElements(cam));
    for (const m of kitMats.values()) m.userData.setFrame(frame);
    for (const m of [wmat, rmat]) { m.uniforms.uSun.value.copy(sunDir); m.uniforms.uUp.value.set(frame.U[0], frame.U[1], frame.U[2]); }
    wmat.uniforms.uTime.value = now; wmat.uniforms.uFar.value = reach.river; rmat.uniforms.uFar.value = reach.road;
  }
  // the materials to warm before the first view (a river style's material: they all share one shader)
  riverMat(styleFor('river', null));
  return { update, group, stats, get materials() { return [rmat, ...kitMats.values()]; } };
}
