// Cairnhollow — the artefacts on show, drawn in 3D on their stands (R3 open item): treasures and instruments turn slowly
// in glass display cases, weapons and tools hang on weapon racks, armour sits on armour stands. Each kind is a small
// model made in code (lathed goblets, a lute's round body, a crown of points…) in its own material — gold, iron, steel,
// oak, birch, granite, jewelled; legendary pieces glow softly.
//   const tr = createTreasures({ scene, mirror, data }) · tr.update(dt, viewLevel)
import * as THREE from 'three';
import { W, D, TILE, LEVEL, idx, xOf, yOf, zOf } from '../sim/consts.js';
import { CARD } from '../sim/world.js';

const at = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];
const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const MAT = {
  gold: std(0xe2b04a, 0.9, 0.28), iron: std(0x9aa3ad, 0.85, 0.42), steel: std(0xd2d9e2, 0.92, 0.22), oak: std(0x8a5a32, 0, 0.72),
  birch: std(0xdcc9a4, 0, 0.66), granite: std(0x9a958c, 0, 0.82), leather: std(0x6a3e22, 0, 0.8), cloth: std(0xa8322e, 0, 0.85),
  gem: std(0x58b8ff, 0.2, 0.08, { emissive: 0x1a5aff, emissiveIntensity: 0.55 }), ruby: std(0xff4a5a, 0.2, 0.08, { emissive: 0xb0102a, emissiveIntensity: 0.5 }),
  dark: std(0x3a2a1e, 0, 0.8), bone: std(0xe8dfc8, 0, 0.6),
};
const glass = new THREE.MeshStandardMaterial({ color: 0xd6ecff, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false });
/** The main and the trim material by what it is made of. */
function mats(material) {
  switch (material) {
    case 'gold': case 'gilded': return [MAT.gold, MAT.gold];
    case 'gold-chased': return [MAT.steel, MAT.gold];
    case 'jewelled': return [MAT.gold, MAT.gem];
    case 'steel': return [MAT.steel, MAT.iron];
    case 'iron': return [MAT.iron, MAT.dark];
    case 'birchwood': return [MAT.birch, MAT.iron];
    case 'granite': return [MAT.granite, MAT.iron];
    default: return [MAT.oak, MAT.iron];
  }
}
const mesh = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; return m; };
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** One artefact as a small model; origin at its base, its face toward +z. Sizes are true to life (metres). */
function model(a) {
  const [m, t] = mats(a.material), g = new THREE.Group();
  const handle = (len, mat = MAT.oak, r = 0.018) => mesh(new THREE.CylinderGeometry(r, r * 1.1, len, 8), mat, 0, len / 2, 0);
  switch (a.kind) {
    case 'goblet': g.add(mesh(lathe([[0, 0], [0.07, 0], [0.07, 0.012], [0.015, 0.03], [0.012, 0.11], [0.03, 0.13], [0.065, 0.17], [0.07, 0.22], [0.064, 0.22], [0.058, 0.17], [0.02, 0.135]]), m)); if (t !== m) g.add(mesh(new THREE.TorusGeometry(0.068, 0.006, 6, 20), t, 0, 0.2, 0, Math.PI / 2)); break;
    case 'tankard': g.add(mesh(lathe([[0, 0], [0.075, 0], [0.07, 0.19], [0.064, 0.19], [0.064, 0.01], [0, 0.01]]), m), mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14, Math.PI), t, 0.075, 0.1, 0, 0, 0, -Math.PI / 2)); for (const y of [0.03, 0.16]) g.add(mesh(new THREE.TorusGeometry(0.072, 0.006, 6, 20), t, 0, y, 0, Math.PI / 2)); break;
    case 'brooch': g.add(mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 24), m, 0, 0.08, 0), mesh(new THREE.OctahedronGeometry(0.03), a.material === 'jewelled' ? MAT.ruby : MAT.gem, 0, 0.08, 0.01), mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6), t, 0, 0.08, 0, 0, 0, 0.6)); break;
    case 'ring': g.add(mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 24), m, 0, 0.05, 0), mesh(new THREE.OctahedronGeometry(0.016), MAT.gem, 0, 0.09, 0)); break;
    case 'statuette': g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.04, 16), t, 0, 0.02, 0), mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 10), m, 0, 0.13, 0), mesh(new THREE.SphereGeometry(0.03, 12, 10), m, 0, 0.245, 0), mesh(new THREE.ConeGeometry(0.05, 0.12, 10), m, 0, 0.1, 0)); break;
    case 'music box': g.add(mesh(new THREE.BoxGeometry(0.2, 0.1, 0.14), m, 0, 0.05, 0), mesh(new THREE.BoxGeometry(0.2, 0.02, 0.14), t, 0, 0.13, -0.05, -0.7), mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.04, 6), MAT.gold, 0.11, 0.06, 0, 0, 0, Math.PI / 2)); break;
    case 'lute': { const body = mesh(new THREE.SphereGeometry(0.16, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.2, 0, -Math.PI / 2); body.scale.set(1, 1.25, 0.5); g.add(body, mesh(new THREE.BoxGeometry(0.05, 0.36, 0.025), MAT.dark, 0, 0.53, 0.01), mesh(new THREE.BoxGeometry(0.06, 0.1, 0.03), t, 0, 0.75, -0.01, 0.5), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16), MAT.dark, 0, 0.24, 0.07, Math.PI / 2)); break; }
    case 'drum': g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 20, 1, true), m, 0, 0.11, 0), mesh(new THREE.CylinderGeometry(0.158, 0.158, 0.004, 20), MAT.bone, 0, 0.222, 0)); for (const y of [0.01, 0.215]) g.add(mesh(new THREE.TorusGeometry(0.162, 0.01, 6, 22), t, 0, y, 0, Math.PI / 2)); break;
    case 'horn': { const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.2, 0.05, 0), new THREE.Vector3(-0.05, 0.12, 0), new THREE.Vector3(0.12, 0.1, 0), new THREE.Vector3(0.2, 0.22, 0)]); g.add(mesh(new THREE.TubeGeometry(curve, 20, 0.022, 8), m), mesh(new THREE.ConeGeometry(0.06, 0.1, 14, 1, true), t, 0.22, 0.26, 0, 0, 0, Math.PI)); break; }
    case 'crown': g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24, 1, true), m, 0, 0.03, 0)); for (let k = 0; k < 8; k++) { const r = (k / 8) * Math.PI * 2; g.add(mesh(new THREE.ConeGeometry(0.018, 0.07, 6), m, Math.sin(r) * 0.1, 0.095, Math.cos(r) * 0.1), mesh(new THREE.OctahedronGeometry(0.013), k % 2 ? MAT.ruby : MAT.gem, Math.sin(r) * 0.102, 0.035, Math.cos(r) * 0.102)); } break;
    case 'shield': g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 28), m, 0, 0.34, 0, Math.PI / 2), mesh(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), t, 0, 0.34, 0.02, Math.PI / 2), mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 32), t, 0, 0.34, 0)); break;
    case 'helm': g.add(mesh(new THREE.SphereGeometry(0.13, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m, 0, 0.06, 0), mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.06, 20, 1, true), t, 0, 0.04, 0), mesh(new THREE.BoxGeometry(0.025, 0.12, 0.02), t, 0, 0.02, 0.135)); break;
    case 'sword': g.add(mesh(new THREE.BoxGeometry(0.05, 0.7, 0.008), m, 0, 0.55, 0), mesh(new THREE.ConeGeometry(0.025, 0.08, 4), m, 0, 0.94, 0, 0, Math.PI / 4), mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), t, 0, 0.19, 0), handle(0.17, MAT.leather, 0.016), mesh(new THREE.SphereGeometry(0.025, 10, 8), t, 0, 0.0, 0)); break;
    case 'spear': g.add(handle(1.6, MAT.oak, 0.016), mesh(new THREE.ConeGeometry(0.035, 0.22, 4), m, 0, 1.7, 0, 0, Math.PI / 4)); break;
    case 'axe': case "woodsman's axe": g.add(handle(a.kind === 'axe' ? 0.75 : 0.85), mesh(new THREE.BoxGeometry(0.2, 0.14, 0.02), m, 0.08, a.kind === 'axe' ? 0.66 : 0.76, 0)); if (a.kind === 'axe') g.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.02), m, -0.06, 0.66, 0)); break;
    case 'warhammer': g.add(handle(0.8), mesh(new THREE.BoxGeometry(0.22, 0.11, 0.11), m, 0, 0.78, 0), mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), t, 0, 0.86, 0)); break;
    case 'pick': g.add(handle(0.8), mesh(new THREE.BoxGeometry(0.5, 0.05, 0.04), m, 0, 0.78, 0), mesh(new THREE.ConeGeometry(0.025, 0.1, 4), m, 0.28, 0.78, 0, 0, 0, -Math.PI / 2)); break;
    case 'chisel': g.add(handle(0.12, MAT.oak, 0.014), mesh(new THREE.BoxGeometry(0.025, 0.14, 0.008), m, 0, 0.19, 0)); break;
    case 'adze': g.add(handle(0.45), mesh(new THREE.BoxGeometry(0.04, 0.03, 0.16), m, 0, 0.44, 0.06)); break;
    case 'ladle': g.add(handle(0.36, t === MAT.iron ? MAT.oak : t, 0.01), mesh(new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m, 0, 0.0, 0)); break;
    case 'brewing paddle': g.add(handle(0.7), mesh(new THREE.BoxGeometry(0.1, 0.3, 0.02), m, 0, 0.82, 0)); break;
    default: g.add(mesh(new THREE.IcosahedronGeometry(0.08), m, 0, 0.08, 0));
  }
  // legendary: a soft halo and warm glow
  if (a.quality === 'legendary') {
    g.traverse(o => { if (o.isMesh && (o.material === MAT.gold || o.material === MAT.steel)) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x6a4412); o.material.emissiveIntensity = 0.35; } });
    g.add(halo());
  }
  return g;
}
let haloTex = null;
function halo() {
  if (!haloTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,220,140,0.55)'); gr.addColorStop(0.5, 'rgba(255,200,110,0.18)'); gr.addColorStop(1, 'rgba(255,200,110,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); haloTex = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(0.9, 0.9, 1); s.position.y = 0.25; return s;
}

export function createTreasures({ scene, mirror, data }) {
  const group = new THREE.Group(); group.name = 'treasures'; scene.add(group);
  let sig = '', spinning = [];
  const facingFor = (c) => {
    for (let k = 0; k < 4; k++) { const [dx, dz] = CARD[k], x = xOf(c) + dx, z = zOf(c) + dz; if (x < 0 || z < 0 || x >= W || z >= D || mirror.g.mat[idx(x, yOf(c), z)]) return Math.atan2(-dx, -dz); }
    return ((c * 2654435761) >>> 0) % 4 * Math.PI / 2;
  };
  function clear() { for (const o of [...group.children]) { group.remove(o); o.traverse(x => { if (x.isMesh) x.geometry.dispose(); }); } spinning = []; }
  function build(view) {
    clear();
    const F = data.furniture.items;
    for (const a of mirror.arts || []) {
      if (!a.shown || a.lost || !a.stand || a.standCell < 0 || yOf(a.standCell) > view) continue;
      const it = mirror.itemAt?.get(a.standCell); if (!it || !it.built) continue;
      const kind = F[it.kind]?.display, [x, y, z] = at(a.standCell), f = facingFor(a.standCell);
      const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = f;
      const m = model(a);
      if (kind === 'treasure') {
        // on the case's top, under glass, turning slowly
        // long things lie across the case; the rest stand
        const lying = a.kind === 'lute' || a.kind === 'horn' || a.kind === 'brewing paddle' || a.kind === 'ladle' || a.kind === 'adze';
        const big = a.kind === 'drum' ? 0.9 : lying ? 0.62 : 1.6;
        const pivot = new THREE.Group(); pivot.position.y = 0.9; holder.add(pivot); spinning.push(pivot);
        m.scale.setScalar(big); if (lying) { m.rotation.z = -Math.PI / 2; m.position.set(-0.3, 0.1, 0); } pivot.add(m);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.64), glass); gl.position.y = 1.2; gl.renderOrder = 2; holder.add(gl);
      } else if (kind === 'weapon') {
        // hung on the rack's front, upright (tools and long arms lean)
        const tall = a.kind === 'spear' ? 0.62 : 1;
        m.scale.setScalar(tall * 1.15); m.position.set(0, 0.3, 0.3); m.rotation.z = a.kind === 'sword' ? 0 : 0.12; holder.add(m);
      } else {
        // armour: a helm on top, a shield in front
        if (a.kind === 'helm') { m.scale.setScalar(1.45); m.position.y = 1.78; } else { m.scale.setScalar(1.15); m.position.set(0, 0.5, 0.42); m.rotation.x = -0.1; }
        holder.add(m);
      }
      group.add(holder);
    }
  }
  return {
    update(dt, view) {
      const s = view + '|' + (mirror.arts || []).map(a => `${a.id}:${a.stand}:${a.standCell}:${a.shown}`).join(',') + '|' + (mirror.items?.length || 0) + ':' + (mirror.items || []).filter(it => it.built).length;
      if (s !== sig) { sig = s; build(view); }
      for (const m of spinning) m.rotation.y += dt * 0.5;
    },
  };
}
