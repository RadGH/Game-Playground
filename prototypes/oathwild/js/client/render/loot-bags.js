// A small loot sack on the ground where a body still holds loot for you (owner report #161, 2026-11-27: "you can search
// bodies that disappeared, should leave a bag behind you can loot"). The body plays its death, lies a moment and sinks
// away (actors.js CORPSE_SECONDS); the server keeps the loot for combat.json corpseSeconds. So once the body has gone, the
// painted loot sack (data/art.json 'loot-sack') marks the spot until the loot is taken or runs out. Reward chests are
// drawn by their own views and are skipped here.
// Rarity glow (owner report #172, 2026-11-28: "rarity indicator chest and loot bags"): a body / bag and a world chest
// that holds gear for you glows on the ground in the colour of the best item inside (the item colours, css/oathwild.css
// --common/--magic/--rare/…), and magic or better also sends up a soft beam (taller for better things). Gold or goods
// only: no glow. The server sends the colour per player (server/world.js: lb[5], cb). The prompt takes the same colour.
//   const bags = createLootBags(scene, { art, heightAt });  bags.sync(S.lootBoxes)  bags.syncChests([{ id, x, z, best }])  bags.clear()
// The sack's GLB loads once; every bag is a clone sharing its geometry and materials, so removing one disposes nothing.
// The glow's geometry, textures and per-rarity materials are made once and kept (never disposed: no shader rebuilds).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CORPSE_SECONDS } from './actors.js';

const ROOT = new URL('../../../../../', import.meta.url);     // the playground folder
let sackP = null;

// ---------------------------------------------------------------- the rarity glow
const RANK = ['normal', 'magic', 'rare', 'set', 'legendary', 'unique'];          // js/rules/loot.js RARITY_ORDER
const VAR = { normal: '--common', magic: '--magic', rare: '--rare', set: '--set', legendary: '--legendary', unique: '--unique' };
const FALLBACK = { normal: '#e9e2d0', magic: '#6fa8ff', rare: '#f1d35a', set: '#6fe08a', legendary: '#ff9a3c', unique: '#d9a86a' };
const BEAM_H = { magic: 3.2, rare: 4.6, set: 5.6, legendary: 6.5, unique: 6.5 };   // metres; white has no beam
let glowKit = null;
function rarityColour(r) {
  let v = '';
  try { v = getComputedStyle(document.documentElement).getPropertyValue(VAR[r] || '--common').trim(); } catch { /* no page (tests) */ }
  return new THREE.Color(v || FALLBACK[r] || FALLBACK.normal);
}
function gradientTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = kind === 'disc' ? g.createRadialGradient(32, 32, 0, 32, 32, 32) : g.createLinearGradient(0, 64, 0, 0);
  if (kind === 'disc') { grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); }
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function kit() {
  if (glowKit) return glowKit;
  const disc = new THREE.PlaneGeometry(1, 1); disc.rotateX(-Math.PI / 2);
  const beam = new THREE.CylinderGeometry(0.16, 0.24, 1, 14, 1, true); beam.translate(0, 0.5, 0);
  const discTex = gradientTexture('disc'), beamTex = gradientTexture('beam');
  const mats = new Map();
  const mat = (r, which) => {
    const k = `${r}|${which}`;
    if (!mats.has(k)) {
      mats.set(k, new THREE.MeshBasicMaterial({
        map: which === 'disc' ? discTex : beamTex, color: rarityColour(r), transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, opacity: which === 'disc' ? 0.9 : 0.55,
      }));
    }
    return mats.get(k);
  };
  return (glowKit = { disc, beam, mat });
}
/** A glow (ground disc + a beam for magic or better) in rarity `r`'s colour, `size` metres across. */
export function makeGlow(r, size) {   // (exported for Deepmark's ground drops: prototypes/deepmark/js/client/drops.js)
  const K = kit(), g = new THREE.Group(); g.name = `loot-glow-${r}`;
  const d = new THREE.Mesh(K.disc, K.mat(r, 'disc')); d.scale.set(size, 1, size); d.position.y = 0.06; d.renderOrder = 2; g.add(d);
  const h = BEAM_H[r];
  if (h) { const b = new THREE.Mesh(K.beam, K.mat(r, 'beam')); b.scale.set(size / 1.6, h, size / 1.6); b.renderOrder = 2; g.add(b); }
  g.userData.rarity = r;
  return g;
}

export function createLootBags(scene, { art, heightAt }) {
  const row = (art?.scenery || []).find(a => a.id === 'loot-sack');
  const bags = new Map();      // container id -> { seen, holder, glow }
  const chests = new Map();    // chest id -> glow group
  const root = new THREE.Group(); root.name = 'loot-bags'; scene.add(root);
  /** Keep a glow in step with a rarity: made, recoloured or removed. → the glow (or null). */
  function setGlow(glow, best, x, z, size) {
    const r = RANK.includes(best) ? best : null;
    if (glow && glow.userData.rarity === r) return glow;
    if (glow) root.remove(glow);
    if (!r) return null;
    const g = makeGlow(r, size);
    g.position.set(x, heightAt(x, z), z);
    root.add(g);
    return g;
  }
  const sack = () => sackP ??= (row?.file ? new GLTFLoader().loadAsync(new URL(row.file, ROOT).href).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material?.map) o.material.map.colorSpace = THREE.SRGBColorSpace; } });
    return g.scene;
  }).catch(() => null) : Promise.resolve(null));
  function show(b, x, z) {
    const holder = new THREE.Group();
    holder.position.set(x, heightAt(x, z), z);
    holder.rotation.y = ((x * 12.9898 + z * 78.233) % 6.283);   // each sack lies its own way
    root.add(holder); b.holder = holder;
    sack().then(m => {
      if (!b.holder) return;      // taken before the model arrived
      if (m) { const c = m.clone(true); c.scale.setScalar(row.scale || 1); holder.add(c); }
      else holder.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.9 })));
    });
  }
  // a glow drawn deep under the world for the first few updates of play (once the world and its lights are in), so
  // its shaders are built then and not when the first monster drops loot mid-fight (lag reports #197/#206/#207)
  let warmLeft = -1, warmG = null;
  function warmUp() {
    if (warmLeft === 0) return;
    if (warmLeft < 0) { warmG = makeGlow('magic', 0.01); warmG.position.set(0, -500, 0); warmG.traverse(o => { o.frustumCulled = false; }); root.add(warmG); warmLeft = 6; return; }
    if (--warmLeft === 0) { root.remove(warmG); warmG = null; }
  }
  return {
    /** Match the bags to the loot containers the server lists (S.lootBoxes); a bag shows once its body has gone. */
    sync(boxes) {
      warmUp();
      const now = performance.now(), live = new Set();
      for (const box of boxes || []) {
        if (box.kind === 'chest') continue;
        live.add(box.id);
        let b = bags.get(box.id);
        if (!b) bags.set(box.id, b = { seen: now, holder: null, glow: null });
        if (!b.holder && now - b.seen >= (CORPSE_SECONDS - 1) * 1000) show(b, box.x, box.z);
        b.glow = setGlow(b.glow, box.best, box.x, box.z, 1.9);     // from the first moment: the body lies on it, then the sack
      }
      for (const [id, b] of bags) if (!live.has(id)) { if (b.holder) root.remove(b.holder); if (b.glow) root.remove(b.glow); b.holder = b.glow = null; bags.delete(id); }
    },
    /** World chests that hold something for me now ([{ id, x, z, best }]); a chest left out has nothing (or refills). */
    syncChests(list) {
      const live = new Set();
      for (const c of list || []) { live.add(c.id); const g = setGlow(chests.get(c.id) || null, c.best, c.x, c.z, 2.4); if (g) chests.set(c.id, g); else chests.delete(c.id); }
      for (const [id, g] of chests) if (!live.has(id)) { root.remove(g); chests.delete(id); }
    },
    /** What glows now (tests and game-eye): [{ id, kind: 'bag'|'chest', rarity }] */
    get glows() {
      const out = [];
      for (const [id, b] of bags) if (b.glow) out.push({ id, kind: 'bag', rarity: b.glow.userData.rarity });
      for (const [id, g] of chests) out.push({ id, kind: 'chest', rarity: g.userData.rarity });
      return out;
    },
    clear() { for (const b of bags.values()) { if (b.holder) root.remove(b.holder); if (b.glow) root.remove(b.glow); } bags.clear(); for (const g of chests.values()) root.remove(g); chests.clear(); },
    dispose() { this.clear(); scene.remove(root); },
    get count() { let n = 0; for (const b of bags.values()) if (b.holder) n++; return n; },
  };
}
