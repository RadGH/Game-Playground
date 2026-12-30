// Far Wilds F3 — day, night and the weather on screen (the rules: js/rules/sky.js, data/sky.json).
//   * The clock: a day lasts 24 real minutes; it runs while you play (not in windows) and is kept with the hero. The realm's
//     own sky (Realm Kit, shared/lighting.js AgX: sun, moon, stars) follows it; nights are darker (the exposure comes down)
//     and need light: the hero carries a lantern (one light, made once: Graphics → Lantern light), and the towns light up
//     (warm windows and street lamps: Graphics → Town lights).
//   * The weather: the ring you stand in picks its weather every 4 game hours (seeded: same world, same weather). The Realm
//     Kit draws its sky, clouds, rain and snow (Graphics → Rain and snow); Far Wilds draws the blown dust of a dust storm,
//     the spindrift of a blizzard and the drifting lights of the strange light (each its own Graphics switch). The
//     weather changes how far monsters see you and which ones come out (js/rules/packs.js).
//
//   const SK = createSky({ app, W })   SK.frame(dt, hero, paused)   SK.packSky() (for packsNear)   SK.state()
//   SK.applyGfx(g)   SK.setInside(on)   SK.prepare()   SK.line() → the HUD's line
import * as THREE from 'three';
import { hourOf, darkness, isNight, nightBoost, weatherSlot, weatherAt, clockText, hasNight } from '../rules/sky.js';
import { ringAt, distanceOf } from '../rules/bands.js';

const FX = {
  // #363 (owner: "weird dirt wind, like brown snow"): thin pale streaks laid along the wind (long), not round flakes
  dust: { n: 1500, box: 44, size: 3, long: 14, colA: '#fff1d6', colB: '#ecd0a0', wind: 17, rise: 0.12, opacity: 0.5, add: false },
  blizzard: { n: 4000, box: 34, size: 0.2, colA: '#ffffff', colB: '#dce8f8', wind: 14, rise: -3.2, opacity: 0.85, add: false },
  strange: { n: 700, box: 60, size: 0.28, colA: '#b98aff', colB: '#62f0d8', wind: 0.6, rise: 0.35, opacity: 0.9, add: true },
  // C1: salt blown off the pans, ash drifting down, violet motes in the gloom
  salt: { n: 1500, box: 44, size: 2.8, long: 14, colA: '#fffaf0', colB: '#e8dfc8', wind: 16, rise: 0.12, opacity: 0.36, add: false },
  ash: { n: 2800, box: 36, size: 0.16, colA: '#4a4240', colB: '#8a7e7a', wind: 1.6, rise: -1.1, opacity: 0.7, add: false },
  gloom: { n: 900, box: 50, size: 0.3, colA: '#a07ae8', colB: '#5a3a9a', wind: 0.4, rise: 0.2, opacity: 0.8, add: true },
};
const GFX_OF = { dust: 'dust', blizzard: 'spindrift', strange: 'motes', salt: 'dust', ash: 'dust', gloom: 'motes' };

export function createSky({ app, W }) {
  const { D } = app;
  const fw = app.char.fw;
  fw.clock ??= 0;
  const wx = W.view.weather;
  const renderer = W.view.renderer, scene = W.view.scene;
  const baseExposure = renderer.toneMappingExposure || 1;
  // C3 (owner: "no shadows, looks placeholder"): less sky fill and a little more sun, so shadows read (data/sky.json light)
  if (D.sky.light) W.view.sky?.setBalance?.(D.sky.light);
  // C4 (lead: lakes a flat pale turquoise): the water's own colour brought down to match that stronger sun (data/sky.json water)
  if (D.sky.water?.body) W.view.water?.setBody?.(D.sky.water.body);
  // C5: the lake shore (a steady foam line, less see-through shallows, wet sand / mud above the waterline)
  if (D.sky.water?.shore) W.view.water?.setShore?.(D.sky.water.shore);
  if (D.sky.water?.shoreWet) W.view.look?.setShoreWet?.(D.sky.water.shoreWet);
  let g = { lantern: true, townLights: true, dust: true, spindrift: true, motes: true, weather: true };
  let inside = false, dark = 0, ringId = null, weather = null, slot = -1, said = '', forced = null, blightOn = false;

  // ------------------------------------------------------------------ the lantern (one light, made once; Graphics can drop it)
  let lantern = null;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffcf7a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.scale.setScalar(0.9); scene.add(glow);
  // C2 (owner: always day for now — data/sky.json dayNight false): no lantern, no town lights, the sun held still
  const NIGHT = hasNight(D);
  function setLantern(on) {
    if (!NIGHT) on = false;
    if (on && !lantern) { lantern = new THREE.PointLight('#ffc878', 0, 16, 1.4); scene.add(lantern); }
    else if (!on && lantern) { scene.remove(lantern); lantern.dispose?.(); lantern = null; }
  }

  // ------------------------------------------------------------------ town lights: warm windows and lamps, at night only
  const winG = new THREE.PlaneGeometry(0.9, 1.1);
  const winM = new THREE.MeshBasicMaterial({ color: '#ffb859', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const lampM = new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffc46a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const townGroups = new Map();
  function townLights(t) {
    const had = townGroups.get(t.id);
    // (built again while the town's houses were not up yet: their boxes come with them)
    if (had && (had.userData.windows || had.userData.tries > 6)) return had;
    if (had) { scene.remove(had); townGroups.delete(t.id); }
    const grp = new THREE.Group(); grp.name = `lights ${t.id}`;
    const boxes = W.view.towns.colliders(t.x, t.z, (t.R || 90) + 10).filter(b => !b.r && b.y1 - b.y0 > 2.4 && b.w > 2.5 && b.d > 2.5);
    const mats = [];
    for (const b of boxes) {
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
      // two windows on each long side, a door light on one short side
      const long = b.w >= b.d, half = (long ? b.d : b.w) / 2 + 0.05, len = long ? b.w : b.d;
      for (const side of [-1, 1]) for (const off of [-0.25, 0.25]) {
        const lx = long ? off * len : side * half, lz = long ? side * half : off * len;
        mats.push({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c, y: b.y0 + 1.7, yaw: (b.yaw || 0) + (long ? 0 : Math.PI / 2) });
      }
    }
    const inst = new THREE.InstancedMesh(winG, winM, Math.max(1, mats.length));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    mats.forEach((w, i) => { e.set(0, w.yaw, 0); q.setFromEuler(e); p.set(w.x, w.y, w.z); m4.compose(p, q, one); inst.setMatrixAt(i, m4); });
    inst.count = mats.length; inst.frustumCulled = false; grp.add(inst); grp.userData.windows = mats.length;
    // street lamps: a glow at each town post and round the middle
    const posts = (app.town?.posts || []).filter(pp => Math.hypot(pp.x - t.x, pp.z - t.z) < (t.R || 90) + 10);
    const spots = [...posts.map(pp => [pp.x, pp.z]), ...Array.from({ length: 8 }, (_, k) => [t.x + Math.cos(k * 0.785) * (t.R || 90) * 0.55, t.z + Math.sin(k * 0.785) * (t.R || 90) * 0.55])];
    for (const [x, z] of spots) { const sp = new THREE.Sprite(lampM); sp.position.set(x, W.ground(x, z) + 3.1, z); sp.scale.setScalar(2.4); grp.add(sp); }
    grp.userData.tries = (had?.userData.tries || 0) + 1;
    scene.add(grp);
    townGroups.set(t.id, grp);
    return grp;
  }

  // ------------------------------------------------------------------ dust, spindrift, strange motes: one points cloud round the camera
  const P = { geo: new THREE.BufferGeometry(), mesh: null, kind: null, amt: 0 };
  const N = 4000, seedA = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seedA[i * 3] = Math.random(); seedA[i * 3 + 1] = Math.random(); seedA[i * 3 + 2] = Math.random(); }
  P.geo.setAttribute('position', new THREE.BufferAttribute(seedA, 3));
  P.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const U = { uOff: { value: new THREE.Vector2() }, uLong: { value: 1 }, uCam: { value: new THREE.Vector3() }, uBox: { value: 40 }, uT: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0) }, uRise: { value: 0 }, uSize: { value: 0.2 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uAmt: { value: 0 }, uPx: { value: 500 } };
  const pm = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uLong; uniform vec2 uOff; varying vec2 vDir; uniform vec3 uCam; uniform float uBox, uT, uRise, uSize, uPx; uniform vec2 uWind; varying float vK; varying float vA;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 s = position;
        vec3 p = vec3(s.x * uBox, s.y * 14.0, s.z * uBox) + vec3(uOff.x, uRise * uT + sin(uT * 0.7 + s.x * 40.0) * 0.6, uOff.y);
        vec3 c = uCam - vec3(uBox * 0.5, 4.0, uBox * 0.5);
        p = c + mod(p - c, vec3(uBox, 14.0, uBox));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPx / max(1.0, -mv.z);
        vec4 ahead = projectionMatrix * modelViewMatrix * vec4(p + vec3(uWind.x, 0.0, uWind.y) * 0.02, 1.0);
        vec2 sd = (ahead.xy / ahead.w - gl_Position.xy / gl_Position.w) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
        vDir = uLong > 1.0 && length(sd) > 1e-5 ? normalize(sd) : vec2(1.0, 0.0);
        vK = s.z; vA = 1.0 - smoothstep(uBox * 0.2, uBox * 0.5, length(p.xz - uCam.xz));      // (edges in order: reversed ones are undefined in GLSL)
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uLong; varying vec2 vDir; uniform vec3 uA, uB; uniform float uAmt; varying float vK; varying float vA;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 d = gl_PointCoord - 0.5; d.y = -d.y; d = vec2(dot(d, vDir), dot(d, vec2(-vDir.y, vDir.x)) * uLong); float r = length(d); if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * uAmt * vA;
        gl_FragColor = vec4(mix(uA, uB, vK), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  P.mesh = new THREE.Points(P.geo, pm); P.mesh.frustumCulled = false; P.mesh.visible = false; P.mesh.renderOrder = 12; scene.add(P.mesh);

  function applyGfx(next) {
    g = { ...g, ...next };
    setLantern(g.lantern !== false);
    for (const grp of townGroups.values()) grp.visible = g.townLights !== false;
    slot = -1;          // the weather is set again (Rain and snow may have changed)
  }
  function setInside(on) {
    inside = on;
    glow.visible = !on; P.mesh.visible = false;
    for (const grp of townGroups.values()) grp.visible = !on && g.townLights !== false;
    if (lantern) lantern.intensity = 0;
    W.view.look?.setHandLight?.(0, 0, 0, 0);
    if (!on) slot = -1;
  }

  // ------------------------------------------------------------------ every frame
  let tAcc = 0, slowT = 0, lightK = 1;
  function frame(dt, hero, paused) {
    if (!paused) fw.clock += dt;
    const hour = hourOf(D, fw.clock);
    dark = darkness(D, hour);
    if (inside) return;
    // the realm's sky follows the clock (its own clock runs at the same pace; a jump after a dungeon is set at once)
    wx.setClock(paused || !NIGHT ? 0 : 86400 / (D.sky.day.minutes * 60));
    if (Math.abs(((wx.hours - hour + 36) % 24) - 12) > 0.1) wx.setTime(hour);
    // C1: a ring whose light never comes up all the way (the Gloamwood): a lower exposure and the lantern lit by day
    const RL = D.sky.ringLight?.[ringId] || null;
    lightK += ((RL?.light ?? 1) - lightK) * Math.min(1, dt * 0.6);
    const lampK = !NIGHT ? 0 : Math.max(dark, RL ? (RL.lantern || 0) * (1 - lightK) / Math.max(0.01, 1 - RL.light) : 0);
    renderer.toneMappingExposure = baseExposure * (1 - 0.5 * dark) * lightK;
    // the lantern: just above and in front of the hero's shoulder
    const hy = W.ground(hero.x, hero.z);
    if (lantern) { lantern.position.set(hero.x + Math.sin(hero.facing || 0) * 0.4, hy + 2.1, hero.z + Math.cos(hero.facing || 0) * 0.4); lantern.intensity = 3.2 * lampK; }
    // the ground round you, lit by the lantern (the Realm Kit ground's hand light: cheap, always on at night)
    W.view.look?.setHandLight?.(hero.x, hy + 2.1, hero.z, 15, lampK > 0.02 ? '#ffc070' : null, 2.4 * lampK);
    glow.position.set(hero.x + Math.sin(hero.facing || 0) * 0.45, hy + 1.6, hero.z + Math.cos(hero.facing || 0) * 0.45);
    glow.material.opacity = 0.85 * lampK;
    // towns: the near ones' lights, warm at night
    if ((slowT -= dt) <= 0) {
      slowT = 1;
      if (NIGHT) for (const t of app.town?.towns || []) { const near = Math.hypot(t.x - hero.x, t.z - hero.z) < (t.R || 90) + 600; if (near && g.townLights !== false) townLights(t).visible = true; else if (townGroups.has(t.id)) townGroups.get(t.id).visible = false; }
    }
    winM.opacity = 0.95 * dark; lampM.opacity = 0.9 * dark;
    // the weather of the ring you stand in
    const ring = ringAt(D, distanceOf(hero.x, hero.z, app.play?.start || W.start));
    const sl = weatherSlot(D, fw.clock);
    // C2: inside a corruption front the air is the blight's own (Realm Kit's blight weather, violet motes)
    if (!!app.fronts?.here !== blightOn) { blightOn = !blightOn; slot = -1; }
    if (ring.id !== ringId || sl !== slot) {
      const first = slot < 0 && !weather;
      ringId = ring.id; slot = sl;
      const w = forced ? { id: forced, ...D.sky.weather.kinds[forced] } : weatherAt(D, app.seed, ring.id, sl);
      const changed = w.id !== weather?.id;
      weather = w;
      wx.setMode(g.weather !== false ? (blightOn ? D.corruption.look.weather : w.realm) : 'clear');
      if (changed && !first && w.id !== said) { said = w.id; app.toast(weatherWords(w, ring), w.brings.length ? 'bad' : '', 3200); }
    }
    // our own particles for this weather (each with its own switch)
    const fxK = blightOn ? D.corruption.look.motes : weather?.fx, on = fxK && g[GFX_OF[fxK]] !== false;
    const want = on ? 1 : 0;
    P.amt += (want - P.amt) * Math.min(1, dt * 0.8);
    if (on && P.kind !== fxK) { P.kind = fxK; const F = FX[fxK]; U.uBox.value = F.box; U.uSize.value = F.size; U.uLong.value = F.long || 1; U.uA.value.set(F.colA); U.uB.value.set(F.colB); U.uRise.value = F.rise; pm.blending = F.add ? THREE.AdditiveBlending : THREE.NormalBlending; pm.needsUpdate = false; P.geo.setDrawRange(0, Math.round(Math.min(N, F.n) * (W.quality === 'low' ? 0.45 : 1))); }
    P.mesh.visible = P.amt > 0.02 && !!P.kind;
    if (P.mesh.visible) {
      const F = FX[P.kind];
      tAcc += dt;
      const a = (wx.here?.angle ?? 0), wind = F.wind * (0.6 + 0.4 * Math.min(1.5, wx.here?.wind ?? 1));
      U.uWind.value.set(Math.sin(a) * wind, Math.cos(a) * wind);
      // (#363: how far the wind has carried them, added up a frame at a time: time × wind made every speck jump whenever
      // the wind shifted a little, which read as brown snow)
      U.uOff.value.set((U.uOff.value.x + U.uWind.value.x * dt) % F.box, (U.uOff.value.y + U.uWind.value.y * dt) % F.box);
      U.uT.value = tAcc % 600; U.uAmt.value = P.amt * F.opacity * (P.kind === 'strange' ? 0.6 + 0.4 * dark : 1);
      U.uCam.value.copy(W.view.camera.position);
      U.uPx.value = innerHeight / (2 * Math.tan((W.view.camera.fov * Math.PI / 180) / 2)) * Math.min(2, renderer.getPixelRatio());
    }
  }

  function weatherWords(w, ring) {
    const where = ring.name;
    const k = { rain: `Rain sets in over ${where}.`, storm: `A thunderstorm breaks over ${where}.`, fog: `Fog rolls into ${where}.`, dust: `A dust storm sweeps across ${where}: monsters see less far.`, snow: `Snow falls on ${where}.`, blizzard: `A blizzard howls across ${where}: you can barely see.`, strange: `A strange light rises over ${where}.`, saltwind: `A salt wind blows across ${where}: monsters see less far.`, ashfall: `Ash falls over ${where}: monsters see less far.`, gloom: `The gloom thickens over ${where}: you can barely see.`, clear: `The sky clears over ${where}.`, cloudy: `Clouds gather over ${where}.` }[w.id] || `${w.label} over ${where}.`;
    return w.brings.length ? `${k} Other things come out in it.` : k;
  }

  /** For the packs (js/rules/packs.js): night, and the weather of each ring right now. */
  function packSky() {
    const night = isNight(D, hourOf(D, fw.clock)), sl = weatherSlot(D, fw.clock);
    return { night: night && !inside, weatherOf: id => (inside ? null : forced ? { id: forced, ...D.sky.weather.kinds[forced] } : weatherAt(D, app.seed, id, sl)) };
  }
  /** The HUD's line: the time, the weather, what the night means. */
  function line() {
    const hour = hourOf(D, fw.clock), night = isNight(D, hour), NB = nightBoost(D, night);
    const parts = NIGHT ? [clockText(hour)] : [];
    if (!inside && weather) parts.push(weather.label);
    if (inside) parts.push('Underground');
    const fl = !inside && app.fronts?.line?.(); if (fl) parts.push(fl);
    else if (night) parts.push(`Night: monsters +${NB.levels} levels, better loot`);
    return { text: parts.join(' · '), night: night && !inside, weather: inside ? null : weather?.id };
  }
  async function prepare() {
    setLantern(g.lantern !== false);
    P.mesh.visible = true; U.uAmt.value = 0;
    try { await app.world.ov.warm(P.mesh, { hidden: true }); } catch { /* a warm-up only */ }
    P.mesh.visible = false;
  }
  return {
    frame, packSky, line, applyGfx, setInside, prepare,
    get dark() { return dark; }, get weather() { return weather; }, get lanternOn() { return !!lantern; },
    state: () => ({ hour: Math.round(hourOf(D, fw.clock) * 100) / 100, dark: Math.round(dark * 100) / 100, night: isNight(D, hourOf(D, fw.clock)), weather: weather?.id || null, realm: wx.mode, fx: P.mesh.visible ? P.kind : null, lantern: !!lantern, inside, townLights: [...townGroups.values()].filter(x => x.visible).length, windows: [...townGroups.values()].reduce((n, x) => n + (x.userData.windows || 0), 0) }),
    /** Tests and the game eye: a weather everywhere (null = each ring its own again). */
    forceWeather(id) { forced = id && D.sky.weather.kinds[id] ? id : null; slot = -1; },
    /** Tests and the game eye: set the hour now. */
    setHour(h) { const secsPerHour = D.sky.day.minutes * 60 / 24; const cur = hourOf(D, fw.clock); fw.clock += ((((h - cur) % 24) + 24) % 24) * secsPerHour; wx.setTime(h); slot = -1; },
  };
}

function dotTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
