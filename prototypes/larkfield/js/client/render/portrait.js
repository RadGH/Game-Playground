// Larkfield — the talking portrait (PLAN §3.13, §4.1 portrait_rig; Lead L4). The REAL speaker model, drawn by the main
// renderer every frame while a dialog is open (so gestures play and nothing flickers): a second camera framing them
// waist-up from the front-left, a key + fill + rim light that only the portrait sees (three.js layer 1; people.js puts
// every body on layer 1 as well as the world's layer 0), a soft almanac-paper backdrop, then the same pixel-art palette
// pass as the world at a finer cell (`pixel.portraitCellFactor` × the world's cell), blown up into the rectangle the
// dialog layout gives (js/client/ui/talk.js talkLayout(w, h).portrait, CSS pixels from the top-left) — the DOM box sits
// on top of it, never the other way round. UI text never goes through the filter.
//
//   const pr = createPortrait(renderer, { px, tune, scene })
//   pr.draw(person, rect, frame?)  after R.frame(): person = people.get(id) (its group + tabard); rect = { x, y, w, h } CSS px;
//                              frame = { height, dist, side } (default waist-up: 1.36 m, 2.6 m, 0.8 m; the creator's whole body: 0.9, 5, 1.2)
//   pr.warm(person)            once while loading: builds the portrait's programs (rule 29)
import * as THREE from 'three';

const BLIT = /* glsl */`
  uniform vec2 uSrc; uniform vec4 uRect; uniform float uCell;
  void main() {
    vec2 p = (gl_FragCoord.xy - uRect.xy) / uCell;            // cells inside the rectangle
    gl_FragColor = vec4(texture2D(tColor, (floor(p) + 0.5) / uSrc).rgb, 1.0);
  }`;
const BACK_TOP = new THREE.Color('#e9dcc0'), BACK_LOW = new THREE.Color('#c9b48e');

export function createPortrait(three, { px, tune = () => null, scene } = {}) {
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  camera.layers.set(1);
  const key = new THREE.DirectionalLight('#ffe8cc', 2.4), fill = new THREE.HemisphereLight('#e8eeff', '#6a5848', 1.25), rim = new THREE.DirectionalLight('#b8ccff', 1.2);
  for (const l of [key, fill, rim]) { l.layers.set(1); l.castShadow = false; }
  key.name = 'portrait key'; rim.name = 'portrait rim';
  // in the world scene from the start (so they are in every program from loading on); layer 1 = only the portrait sees them
  scene.add(key, key.target, fill, rim, rim.target);
  const blit = px.P.pass(BLIT, { uSrc: { value: new THREE.Vector2(1, 1) }, uRect: { value: new THREE.Vector4() }, uCell: { value: 2 } });
  const fwd = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3();

  function frame(person, F = {}) {
    const H = F.height ?? 1.36, D = F.dist ?? 2.6, SIDE = F.side ?? 0.8;
    const g = person.group;
    g.updateMatrixWorld(true);
    const yaw = g.rotation.y;
    fwd.set(Math.sin(yaw), 0, Math.cos(yaw));                 // the way the person faces
    side.set(fwd.z, 0, -fwd.x);
    at.copy(g.position).add(new THREE.Vector3(0, H, 0));
    camera.position.copy(at).addScaledVector(fwd, D).addScaledVector(side, SIDE).add(new THREE.Vector3(0, 0.12, 0));
    camera.lookAt(at.x, at.y + 0.04, at.z);
    key.position.copy(camera.position).addScaledVector(side, 2).add(new THREE.Vector3(0, 2, 0)); key.target.position.copy(at);
    rim.position.copy(at).addScaledVector(fwd, -3).add(new THREE.Vector3(0, 2, 0)); rim.target.position.copy(at);
    key.target.updateMatrixWorld(); rim.target.updateMatrixWorld();
  }

  function render(person, rect, F) {
    const L = px.layout, dpr = L.dpr;
    const factor = tune('pixel.portraitCellFactor') ?? 0.5;
    const cell = Math.max(2, Math.round(L.pix * factor));      // device pixels per portrait cell (finer than the world)
    const dw = Math.round(rect.w * dpr), dh = Math.round(rect.h * dpr);
    const lw = Math.max(8, Math.ceil(dw / cell)), lh = Math.max(8, Math.ceil(dh / cell));
    frame(person, F);
    camera.aspect = lw / lh; camera.updateProjectionMatrix();
    const src = px.P.target('lf-portrait', { w: lw, h: lh, depth: true, nearest: true });
    const pic = px.P.target('lf-portrait-pal', { w: lw, h: lh, nearest: true, float: false });
    three.setRenderTarget(src);
    // the backdrop: warm paper, a little lighter at the top (two clears would cost a pass; one colour is enough)
    three.setClearColor(BACK_TOP.clone().lerp(BACK_LOW, 0.35).convertSRGBToLinear(), 1); three.clear();
    three.render(scene, camera);
    px.P.U.uNear.value = camera.near; px.P.U.uFar.value = camera.far; px.P.U.uOrtho.value = 0;
    px.palettise(src, pic, [0, 0]);
    // into the rectangle on screen (device pixels, bottom-left origin for the viewport)
    const H = three.domElement.height;
    const x = Math.round(rect.x * dpr), y = H - Math.round((rect.y + rect.h) * dpr);
    three.setRenderTarget(null);
    three.setViewport(x, y, dw, dh); three.setScissor(x, y, dw, dh); three.setScissorTest(true);
    px.P.from(pic);
    blit.uniforms.uSrc.value.set(lw, lh); blit.uniforms.uRect.value.set(x, y, dw, dh); blit.uniforms.uCell.value = cell;
    px.P.quad.material = blit; three.render(px.P.quad, px.P.cam);
    three.setScissorTest(false); three.setViewport(0, 0, three.domElement.width, three.domElement.height);
  }

  return {
    camera,
    draw(person, rect, F) { if (person && rect && rect.w > 4 && rect.h > 4) render(person, rect, F); },
    warm(person) { if (person) render(person, { x: 0, y: 0, w: 64, h: 64 }); },
  };
}
