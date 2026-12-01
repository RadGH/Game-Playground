// Quest marks over people's heads, IN the 3D scene (owner #203/#204, 2026-12-01: "Change so quest markers don't show
// up through buildings and trees … I mean specifically the ! and ? marks"; #205: "Make the ! and ? icons a more bold
// (or even thicker) font because the question mark looks weird and the gold color gets muted by the text outline";
// #200: "Add a clear indicator for the main quest, to keep all side quests distinct").
//
// Each mark is a sprite drawn into the scene with the depth test on, so a house, a wall, a hill or a tree crown in
// front of the giver hides it like any other object. It keeps a steady size on screen (readable from 60 m) and bobs.
// The glyphs are drawn as thick shapes (not a font): a round-capped stroke 23 % of the width, the dark outline laid
// UNDER the gold (so the edge never eats the colour), a light-to-amber gradient and a soft glow.
//   side quest: a bare gold ! (a quest to take) or ? (one to hand in)
//   main story: the same glyph on a crimson seal with a gold rim — the story's colour everywhere (tracker, quest log,
//               map marker: css --story)
//
//   const marks = createQuestMarks(view)
//   marks.update(list, t, heightAt)   list = [{ id, x, z, mark: '!' | '?' | '', main }]   (every frame)
//   marks.list()                      what is shown now: [{ id, mark, main, x, y, z }]  (tests)
//   marks.dispose()
import * as THREE from 'three';

export const STORY_COLOUR = '#b3262a';
const W = 128, H = 160;

/** The glyph as a path: thick round-capped strokes (+ the dot as a filled circle) in a 128 × 160 box. */
function glyphPath(kind) {
  const p = new Path2D();
  if (kind === '!') { p.moveTo(64, 22); p.lineTo(64, 98); }
  else {   // a hook that opens to the left, comes round over the top and down into a short stem
    p.moveTo(34, 52);
    p.bezierCurveTo(34, 18, 94, 14, 96, 48);
    p.bezierCurveTo(98, 72, 64, 72, 64, 96);
  }
  return p;
}
function drawGlyph(g, kind, { scale = 1, cx = 64, cy = 80 } = {}) {
  g.save();
  g.translate(cx - 64 * scale, cy - 80 * scale); g.scale(scale, scale);
  const path = glyphPath(kind), dot = [64, 132, 15];
  const shape = (width, style) => {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = width; g.strokeStyle = style; g.stroke(path);
    g.beginPath(); g.arc(dot[0], dot[1], dot[2] + (width - 30) / 2, 0, Math.PI * 2); g.fillStyle = style; g.fill();
  };
  // 1. glow, 2. the dark outline UNDER everything, 3. gold body, 4. a thin light line down the front
  g.shadowColor = 'rgba(255, 196, 60, 0.9)'; g.shadowBlur = 18;
  shape(42, '#2b1700');
  g.shadowBlur = 0;
  const grad = g.createLinearGradient(0, 14, 0, 150);
  grad.addColorStop(0, '#fff6b0'); grad.addColorStop(0.35, '#ffd83a'); grad.addColorStop(1, '#f2a300');
  shape(30, grad);
  g.globalAlpha = 0.55; g.lineWidth = 6; g.strokeStyle = '#fffbe0'; g.lineCap = 'round';
  g.save(); g.translate(-6, -3); g.stroke(path); g.restore();
  g.restore();
}
function texture(kind, main) {
  const c = document.createElement('canvas'); c.width = main ? 160 : W; c.height = H;
  const g = c.getContext('2d');
  if (main) {
    // the story seal: a crimson disc with a gold rim behind a slightly smaller glyph
    const cx = 80, cy = 82, r = 70;
    g.shadowColor = 'rgba(0, 0, 0, 0.6)'; g.shadowBlur = 10;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    const disc = g.createRadialGradient(cx - 18, cy - 22, 8, cx, cy, r);
    disc.addColorStop(0, '#e0483c'); disc.addColorStop(0.7, STORY_COLOUR); disc.addColorStop(1, '#6e1014');
    g.fillStyle = disc; g.fill();
    g.shadowBlur = 0; g.lineWidth = 8; g.strokeStyle = '#f5c542'; g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = '#5a1206'; g.beginPath(); g.arc(cx, cy, r - 6, 0, Math.PI * 2); g.stroke();
    drawGlyph(g, kind, { scale: 0.74, cx, cy: cy + 2 });
  } else drawGlyph(g, kind);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, aspect: c.width / c.height };
}

export function createQuestMarks(view) {
  const group = new THREE.Group(); group.name = 'quest-marks';
  view.scene.add(group);
  const mats = new Map();
  const matFor = (mark, main) => {
    const k = `${mark}|${main ? 1 : 0}`;
    if (!mats.has(k)) {
      const { tex, aspect } = texture(mark, main);
      // depthTest ON (#203: hidden behind houses and trees), no depth write (marks never hide each other oddly), no fog
      // and no tone mapping (#205: the gold stays gold), a steady size on screen (sizeAttenuation off)
      mats.set(k, { m: new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false, fog: false, toneMapped: false, sizeAttenuation: false }), aspect });
    }
    return mats.get(k);
  };
  const live = new Map();
  return {
    update(list, t, heightAt) {
      const seen = new Set();
      const cam = view.camera;
      const k = 2 / (1 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));   // screen share → sprite scale
      for (const n of list) {
        if (!n.mark) continue;
        seen.add(n.id);
        let s = live.get(n.id);
        const want = `${n.mark}|${n.main ? 1 : 0}`;
        if (!s || s.k !== want) {
          if (s) group.remove(s.sprite);
          const { m, aspect } = matFor(n.mark, n.main);
          const sprite = new THREE.Sprite(m); sprite.renderOrder = 5; sprite.userData.aspect = aspect;
          group.add(sprite);
          s = { sprite, k: want, n };
          live.set(n.id, s);
        }
        s.n = n;
        const y = (heightAt?.(n.x, n.z) ?? 0) + 1.85 + 0.75 + Math.sin(t * 3.9 + n.x) * 0.08;
        s.sprite.position.set(n.x, y, n.z);
        // ~5.5 % of the screen's height near, ~4 % at 60 m (a main-story seal a little bigger)
        const d = Math.hypot(cam.position.x - n.x, cam.position.z - n.z);
        const share = (n.main ? 1.18 : 1) * THREE.MathUtils.lerp(0.058, 0.04, THREE.MathUtils.clamp((d - 8) / 50, 0, 1));
        const h = share * k;
        s.sprite.scale.set(h * s.sprite.userData.aspect, h, 1);
      }
      for (const [id, s] of live) if (!seen.has(id)) { group.remove(s.sprite); live.delete(id); }
    },
    list: () => [...live.entries()].map(([id, s]) => ({ id, mark: s.n.mark, main: !!s.n.main, x: s.sprite.position.x, y: s.sprite.position.y, z: s.sprite.position.z })),
    dispose() {
      view.scene.remove(group);
      for (const { m } of mats.values()) { m.map?.dispose(); m.dispose(); }
      mats.clear(); live.clear();
    },
  };
}
