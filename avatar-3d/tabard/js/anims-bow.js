// The bow shot's timing and the archer's trunk, for js/anims-extra.js (owner 2026-12-03 after the A/B test: "B's posture
// — side-on — but it snaps back to a robotic stance too fast: hold longer, ease back to idle smoothly").
//   0.00–0.30 s  turn side-on and raise the bow          1.00–1.70 s  hold at full draw (aiming, a slow breath)
//   0.15–0.35 s  the draw hand finds the string          1.70 s       loose: the string hand flies back past the jaw
//   0.35–1.00 s  draw to the anchor under the cheekbone  1.78–2.20 s  follow-through held (bow arm still up)
//                                                        2.20–3.10 s  everything eases back to the idle's first frame
// The trunk is B's (anim-test/xhigh/retarget.js): hips 28° toward the draw side, chest a further 44–50°, head turned
// back 66–72° to look along the arrow — the bow shoulder points at the target, so the draw is a full one on a tall body.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const BOW = { seconds: 3.1, ease: 0.9, loose: 1.7 };
const ss = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const R = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * DEG, y * DEG, z * DEG, 'YXZ'));

/** Everything the clip needs at `t` seconds. */
export function bowPlan(t) {
  const on = ss(t, 0, 0.3), raise = ss(t, 0.05, 0.45);
  const pull = ss(t, 0.35, 1.0) * (1 - ss(t, BOW.loose, BOW.loose + 0.04));
  const loosed = ss(t, BOW.loose, BOW.loose + 0.08);
  const onString = ss(t, 0.15, 0.35);
  // Chibi's shoot (0.6 s) stretched: its draw over our draw, its hold through ours, its release over the follow-through
  const chibiU = t < 1.0 ? 0.6 * ss(t, 0, 1.0) : t < BOW.loose ? 0.6 + 0.02 * (t - 1) / (BOW.loose - 1) : Math.min(0.8, 0.62 + 0.18 * ss(t, BOW.loose, 2.2));
  const p = pull;
  const hips = R(3, -28, 0);
  const chest = hips.clone().multiply(R(-3, -(44 + 6 * p), -4));
  const head = chest.clone().multiply(R(10, 66 + 6 * p, 6));
  const breath = t > 1.0 && t < BOW.loose ? Math.sin((t - 1) * Math.PI * 2 / 1.4) * 0.6 * DEG : 0;
  return { on, raise, pull, loosed, onString, hook: loosed > 0.5 ? 0 : 1, chibiU, aimPitch: breath, trunk: { hips, chest, head } };
}
