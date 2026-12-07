// Deepmark — every hostile reads against the floor (owner 2026-12-06, iPhone, a dark cellar: "Can't see the rats they're
// the same color as the ground. We need to ensure characters have sufficient contrast. I was killed by something either
// off screen or invisible I couldn't find it"). Three cheap pieces, no extra pass over the bodies:
//   * a light rim + a share of their own colour as glow, written into the monsters' own materials (one shader patch,
//     shared uniforms; the program is built behind the loading screen with everything else)
//   * a red ring on the floor under every living hostile (the hero's is gold) — ONE instanced mesh, one draw
//   * a bright glowing head on every monster's shot in flight — ONE instanced mesh, one draw
//
//   const F = createFoeLook(view, { T, outdoor })   outdoor (round D3, the sunlit fields): rim and glow × foeRimOutdoor / foeLiftOutdoor
//   F.mark(group) → materials patched (a monster's body; safe to call again)
//   F.grow(actor)  → a small monster (a rat, a bat) drawn up to foeMinHeight tall (at most foeMaxGrow x): seen from
//                    a top-down camera on a phone, a 0.4 m rat was 20 px long. Drawing only; the rules are unchanged.
//   F.update(dt, units, { heightAt, heightOf(id), dying, projectiles, hostileId(id), ahead })   once a frame (ahead = s since the sim step)
//   F.dispose()
import * as THREE from 'three';

export const FOE = { dmRimK: { value: 1 }, dmLift: { value: 0.5 }, dmMin: { value: 0.2 }, dmRimCol: { value: new THREE.Color('#ffe2cc') } };
const patched = new WeakSet();

/** The rim + lift on one material (Lambert / Phong / Standard: they all have vViewPosition and the emissive step). */
function patch(m) {
  if (patched.has(m) || m.isShaderMaterial || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial)) return false;
  patched.add(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  if (prev) m.userData.dmPrev = prev;               // (the material's own patch, for a test's mask of the same shape)
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, FOE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float dmRimK; uniform float dmLift; uniform float dmMin; uniform vec3 dmRimCol;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float dmF = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    // its own colours, a dark one raised to at least dmMin brightness (same hue), glowing at dmLift; a thin light rim
    vec3 dmB = diffuseColor.rgb; float dmL = dot(dmB, vec3(0.2126, 0.7152, 0.0722));
    dmB = dmL < 0.06 ? mix(vec3(dmMin), dmB * (dmMin / 0.06), dmL / 0.06) : min(vec3(1.0), dmB * max(1.0, dmMin / dmL));   // (near-black — a bat's wings: a grey of that brightness)
    totalEmissiveRadiance += dmRimCol * (pow(dmF, 3.0) * dmRimK) + dmB * dmLift; }`);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|dmFoe`;
  m.needsUpdate = true;
  return true;
}

function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 10, 64, 64, 63);
  gr.addColorStop(0, 'rgba(120,10,6,0.30)'); gr.addColorStop(0.62, 'rgba(150,16,10,0.42)'); gr.addColorStop(0.78, 'rgba(255,70,48,0.95)');
  gr.addColorStop(0.9, 'rgba(110,8,6,0.85)'); gr.addColorStop(1, 'rgba(60,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(0.25, 'rgba(255,210,120,0.95)'); gr.addColorStop(0.6, 'rgba(255,90,40,0.45)'); gr.addColorStop(1, 'rgba(255,40,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createFoeLook(view, { T, outdoor = false }) {
  const MAX = 96, MAXB = 48;
  const discMat = new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, depthWrite: false, toneMapped: false, opacity: T.foeDisc ?? 0.85, polygonOffset: true, polygonOffsetFactor: -2 });
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(plane, discMat, MAX);
  discs.count = 0; discs.frustumCulled = false; discs.renderOrder = 2; discs.name = 'foe rings';
  const boltMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const bolts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), boltMat, MAXB);
  bolts.count = 0; bolts.frustumCulled = false; bolts.renderOrder = 4; bolts.name = 'foe shots';
  view.scene.add(discs, bolts);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  // (the glow is set against the picture's brightness: a sunlit town at exposure 1 gets as bright a monster as a cellar at 1.4)
  const sync = () => { const ex = Math.max(1, 1.4 / Math.max(0.5, view.renderer.toneMappingExposure || 1)); const o = outdoor ? { rim: T.foeRimOutdoor ?? 1, lift: T.foeLiftOutdoor ?? 1 } : { rim: 1, lift: 1 }; FOE.dmRimK.value = (T.foeRim ?? 0.8) * ex * o.rim; FOE.dmLift.value = (T.foeLift ?? 0.8) * ex * o.lift; FOE.dmMin.value = T.foeFloor ?? 0.22; discMat.opacity = T.foeDisc ?? 0.85; };
  sync();
  let t = 0;
  return {
    discs, bolts,
    grow(a) {
      if (!a?.body || a.dmGrown === a.body) return;
      a.dmGrown = a.body;
      const h = a.height || 1.6, want = T.foeMinHeight ?? 0.9;
      a.baseScale = h < want ? Math.min(T.foeMaxGrow ?? 1.7, want / h) : 1;
    },
    mark(group) { let n = 0; group?.traverse(o => { if (!o.isMesh || !o.material) return; for (const m of [].concat(o.material)) if (patch(m)) n++; }); return n; },
    update(dt, units, { heightAt, heightOf, dying, projectiles, hostileId, ahead = 0 }) {
      sync(); t += dt;
      let n = 0;
      if (discMat.opacity > 0) for (const u of units.values()) {
        if (!u.hostile || u.downed || dying.has(u.id) || n >= MAX) continue;
        const r = Math.max(1.15, Math.min(3.2, (heightOf(u.id) || 1.6) * 0.75));   // (heightOf: drawn height, grown included)
        P.set(u.x, (u.y ?? heightAt(u.x, u.z)) + 0.04, u.z); S.set(r, 1, r);
        M.compose(P, Q.identity(), S); discs.setMatrixAt(n++, M);
      }
      discs.count = n; discs.instanceMatrix.needsUpdate = true;
      // the shots in flight: a glowing head that faces the camera, a little pulse so it catches the eye
      let b = 0;
      const cq = view.camera.quaternion, s = 0.75 + 0.12 * Math.sin(t * 22);
      for (const p of projectiles || []) {
        if (b >= MAXB || !hostileId(p.owner)) continue;
        const x = p.x + (p.dx || 0) * (p.speed || 0) * ahead, z = p.z + (p.dz || 0) * (p.speed || 0) * ahead;   // (drawn between sim steps)
        P.set(x, heightAt(x, z) + 1.15, z); S.set(s, s, s);
        M.compose(P, cq, S); bolts.setMatrixAt(b++, M);
      }
      bolts.count = b; bolts.instanceMatrix.needsUpdate = true;
    },
    dispose() { discs.removeFromParent(); bolts.removeFromParent(); },
  };
}
