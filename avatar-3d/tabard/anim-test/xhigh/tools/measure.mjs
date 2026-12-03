// Numbers for result.json, measured in the real Tabard runtime (a browser: createTabard + these clips through its own
// mixer, calm, hair and cloth), 120 samples a second.
//   node avatar-3d/tabard/anim-test/xhigh/tools/measure.mjs [port]
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [port = '8401'] = process.argv.slice(2);
const OUT = new URL('../result.json', import.meta.url);
const BODIES = ['male', 'female'];
const r1 = x => Math.round(x * 10) / 10, cm = x => r1(x * 100);
const stat = a => a.length ? { mean: r1(a.reduce((s, x) => s + x, 0) / a.length), max: r1(Math.max(...a)) } : null;
const v3 = a => ({ x: a[0], y: a[1], z: a[2] });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(...a);
function quatApply(q, v) {   // q = [x,y,z,w]
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

/** Foot sliding while planted. A foot is planted while its ball joint is within 1.2 cm of its lowest height in the
 *  cycle; the clip runs in place, so a planted ball should move back at the ground speed v. Slide = how far the ball
 *  moves in a frame that travels forward at v, summed over each contact (cm per stride, per foot). v: the clip's own
 *  design speed if it has one, else the best fit (median backward speed of the planted ball). */
function runStats(m, design) {
  const rows = m.rows, dt = m.duration / (rows.length - 1);
  const out = { cycle_s: r1(m.duration * 100) / 100 };
  const est = [];
  for (const s of ['l', 'r']) {
    const ys = rows.map(r => r.ball[s][1]), lo = Math.min(...ys);
    for (let i = 1; i < rows.length; i++) if (ys[i] < lo + 0.012 && ys[i - 1] < lo + 0.012) est.push(-(rows[i].ball[s][2] - rows[i - 1].ball[s][2]) / dt);
  }
  est.sort((a, b) => a - b);
  const vFit = est[Math.floor(est.length / 2)], v = design ?? vFit;
  out.ground_speed_m_s = r1(v * 10) / 10; out.best_fit_speed_m_s = r1(vFit * 10) / 10;
  const per = {}, planted = { l: [], r: [] };
  for (const s of ['l', 'r']) {
    const ys = rows.map(r => r.ball[s][1]), lo = Math.min(...ys);
    let slide = 0, contacts = 0, inC = false, frames = 0;
    for (let i = 1; i < rows.length; i++) {
      const on = ys[i] < lo + 0.012 && ys[i - 1] < lo + 0.012;
      if (on) { const a = rows[i - 1].ball[s], b = rows[i].ball[s]; slide += Math.hypot(b[0] - a[0], (b[2] + v * dt) - a[2]); frames++; if (!inC) contacts++; }
      inC = on; planted[s].push(ys[i] < lo + 0.012);
    }
    per[s] = { slide_cm_per_stride: cm(slide / Math.max(1, contacts)), contact_share: r1(frames / (rows.length - 1) * 100) / 100 };
  }
  out.foot_slide_while_planted = per;
  out.foot_slide_cm_per_stride = r1((per.l.slide_cm_per_stride + per.r.slide_cm_per_stride) / 2);
  let flight = 0; for (let i = 1; i < rows.length; i++) if (!planted.l[i - 1] && !planted.r[i - 1]) flight++;
  out.flight_share = r1(flight / (rows.length - 1) * 100) / 100;
  const py = rows.map(r => r.pelvis[1]);
  out.hip_bob_cm = cm(Math.max(...py) - Math.min(...py));
  const ank = rows.flatMap(r => [r.ankle.l[1], r.ankle.r[1]]), ankLo = Math.min(...ank);
  out.ankle_lift_max_cm = cm(Math.max(...ank) - ankLo);
  out.step_length_m = r1(v * m.duration / 2 * 100) / 100;
  out.steps_per_minute = Math.round(120 / m.duration);
  return out;
}
/** Planted feet in an attack: how far each ankle drifts on the ground over the clip (cm). */
const footDrift = m => Object.fromEntries(['l', 'r'].map(s => { const a = m.rows[0].ankle[s]; return [s, cm(Math.max(...m.rows.map(r => Math.hypot(r.ankle[s][0] - a[0], r.ankle[s][2] - a[2]))))]; }));
const poke = m => ({ weapon_hits_by_part: m.pokeHits, weapon_frames: m.rows.filter(r => r.pokeWeapon > 0).length, weapon_points_max: Math.max(0, ...m.rows.map(r => r.pokeWeapon || 0)), arm_frames: m.rows.filter(r => r.armPoke > 0).length, frames: m.rows.length });

const t0 = Date.now();
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const res = { measured: new Date().toISOString(), runtime: 'Tabard createTabard + addAnimTestClips (this folder), 120 samples/s, calm 0.6 faded out under the test clips', clips: {} };
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  const logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/anim-test/xhigh/index.html?clip=xh_run`);
  await page.waitForFunction(() => window.__xh?.ready, null, { timeout: 180000 });
  const M = o => page.evaluate(o => window.__xh.measure(o), o), PK = o => page.evaluate(o => window.__xh.poke(o), o);
  const LEATHER = ['jerkin_trail', 'gloves_trail', 'trousers_trail', 'boots_trail'];
  const CLOTH = ['robe_wanderer', 'wraps_wanderer', 'leggings_wanderer', 'shoes_wanderer'];
  const PLATE = ['cuirass_bulwark', 'gauntlets_bulwark', 'legplates_bulwark', 'sabatons_bulwark'];
  // ---- two-hander
  res.clips.xh_twohand = { from: 'Chibi 2.6 twinSlam (its two-hander attack: one great weapon in both hands)', weapon: 'fal:wraith-greatsword on Tabard pole_r + the left hand on the handle', bodies: {} };
  for (const body of BODIES) {
    const m = await M({ body, clip: 'xh_twohand' });
    const g = s => m.rows.map(r => r.grip[s].d * 100), on = s => m.rows.filter(r => r.grip[s].d < 0.03 && r.grip[s].t > 0 && r.grip[s].t < 1).length / m.rows.length;
    const cuff = await PK({ body, clip: 'xh_twohand', items: [...PLATE, 'fal:wraith-greatsword'], piece: 'geo_glovecuff_r' });
    res.clips.xh_twohand.bodies[body] = { duration_s: r1(m.duration * 100) / 100,
      hand_to_grip_cm: { right: stat(g('r')), left: stat(g('l')) }, on_handle_share: { right: r1(on('r') * 100) / 100, left: r1(on('l') * 100) / 100 },
      foot_drift_cm: footDrift(m), poke: { ...poke(m), glove_cuff_worst_share: r1(cuff.worst * 1000) / 1000 } };
  }
  // ---- dual
  for (const clip of ['xh_dual', 'xh_dual_r', 'xh_dual_l']) {
    res.clips[clip] = { from: { xh_dual: 'Chibi 2.6 dualCross', xh_dual_r: 'Chibi 2.6 dualSlashR', xh_dual_l: 'Chibi 2.6 dualSlashL' }[clip], weapon: 'sword_arming in each hand (right: its own socket; left: the same socket mirrored)', bodies: {} };
    for (const body of BODIES) {
      const m = await M({ body, clip });
      const g = s => m.rows.map(r => r.grip[s].d * 100);
      const entry = { duration_s: r1(m.duration * 100) / 100, hand_to_grip_cm: { right: stat(g('r')), left: stat(g('l')) }, foot_drift_cm: footDrift(m), poke: poke(m) };
      if (clip === 'xh_dual') { const cuff = await PK({ body, clip, items: [...PLATE, 'sword_arming'], piece: 'geo_glovecuff_r' }); entry.poke.glove_cuff_worst_share = r1(cuff.worst * 1000) / 1000; }
      res.clips[clip].bodies[body] = entry;
    }
  }
  // ---- bow
  res.clips.xh_bow = { from: 'Chibi 2.6 shoot (timing, stance, draw/loose phases) — re-timed to 1.7 s with a real hold; trunk turned side-on and arms by IK (see README)', weapon: 'bow_horn (fal Horn Recurve on Tabard palm_l), painted string replaced by a drawn one + an arrow', bodies: {} };
  for (const body of BODIES) {
    const m = await M({ body, clip: 'xh_bow' });
    const rows = m.rows, b = rows.map(r => r.bow);
    const first = b.findIndex(x => x.drawn), last = b.length - 1 - [...b].reverse().findIndex(x => x.drawn);
    const anchor = x => x.anchor;
    // hold: the drawn frames after the draw is complete (Chibi's draw ends at 0.6 of its clip = 0.52 of ours)
    const hold = b.filter((x, i) => x.drawn && rows[i].t / m.duration > 0.53 && rows[i].t / m.duration < 0.79);
    const arrowErr = hold.map(x => { const d = sub(x.rest, x.pinch), n = len(d); return Math.acos(Math.max(-1, Math.min(1, d[2] / n))) * 180 / Math.PI; });
    res.clips.xh_bow.bodies[body] = { duration_s: r1(m.duration * 100) / 100,
      bow_hand_to_bow_grip_cm: stat(b.map(x => x.lPalm * 100)),
      draw_hand_to_string_at_nock_cm: first >= 0 ? cm(len(sub(b[first].pinch, b[first].nock))) : null,
      draw_hand_to_anchor_during_hold_cm: stat(hold.map(x => len(sub(x.pinch, anchor(x))) * 100)),
      draw_length_cm: stat(hold.map(x => len(sub(x.rest, x.pinch)) * 100)),
      arrow_off_aim_during_hold_deg: stat(arrowErr),
      drawn_from_s: first >= 0 ? r1(rows[first].t * 100) / 100 : null, released_at_s: last >= 0 ? r1(rows[last].t * 100) / 100 : null,
      foot_drift_cm: footDrift(m), poke: poke(m) };
  }
  // ---- runs: old (library Jog_Fwd_Loop, Tabard's 'run') vs new
  res.clips.xh_run = { from: 'new — made for Tabard (the library run is unchanged)', bodies: {} };
  for (const body of BODIES) {
    const mo = await M({ body, clip: 'run', items: LEATHER }), mn = await M({ body, clip: 'xh_run', items: LEATHER });
    const po = await PK({ body, clip: 'run', items: CLOTH, piece: 'geo_robe' }), pn = await PK({ body, clip: 'xh_run', items: CLOTH, piece: 'geo_robe' });
    res.clips.xh_run.bodies[body] = {
      new: { ...runStats(mn, mn.runSpeed), robe_poke_worst_share: r1(pn.worst * 1000) / 1000, robe_poke_mean_share: r1(pn.mean * 1000) / 1000, arm_poke_frames: poke(mn).arm_frames },
      old_library_jog: { ...runStats(mo, null), robe_poke_worst_share: r1(po.worst * 1000) / 1000, robe_poke_mean_share: r1(po.mean * 1000) / 1000, arm_poke_frames: poke(mo).arm_frames },
    };
  }
  if (logs.length) res.page_errors = logs;
} finally { await browser.close(); }
res.measure_seconds = Math.round((Date.now() - t0) / 1000);
// keep the time-taken block (written by hand at the end of the work) if the file already has one
if (existsSync(OUT)) { try { const old = JSON.parse(readFileSync(OUT, 'utf8')); if (old.time_taken) res.time_taken = old.time_taken; if (old.notes) res.notes = old.notes; } catch { /* rewrite */ } }
writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
