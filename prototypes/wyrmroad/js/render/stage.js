// STAGED STORY SCENES (owner #110: "The cinematics would be better if the characters were actually on screen moving
// around and interacting with each other"). A story scene is acted out in the chapter's own 3D street: the heroes walk
// in from the left, the scene's cast waits on its marks to the right, everyone faces whoever is talking, the speaker
// steps toward the one they talk to, gestures, and their mouth moves while the line is written out; the camera glides
// to frame the speaker (and the one they face, when the screen is wide enough) above the speech box. Lines can carry
// stage directions (the format is documented at the top of js/ui/story.js); a line without any still plays well.
//
//   const st = createStage(view, { data, scene, chapter, where: 'start' | 'end', heroes: [{ id, name, cls, look, gear }] });
//   await st.ready;                       // bodies built (the scenic establishing shot shows meanwhile)
//   st.line(i)                            // line i starts: directions + defaults
//   st.reveal(n)                          // n letters of the line are on screen (drives the speaker's mouth)
//   st.safe({ top, bottom })              // CSS px of the canvas covered at the top (place label) and bottom (speech box)
//   st.wide()                             // the choice: everyone in shot
//   st.update(dt)                         // every frame (draws the view)
//   st.dispose()                          // the camera goes back to the game, the stage actors leave
import * as THREE from 'three';
import { CHIBI_ANIMS, HERO_HEIGHT } from './actors.js';
import { CHIBI2_CLIP_SECONDS } from '../../../../avatar-3d/js/chibi2-motion.js';

/** Where a scene stands on each street when the scene says nothing: the chapter's start, or its end (the boss's ground). */
const STAGE_AT = {
  village: { start: 11, end: -14 },     // the start: the square by the empty bell-stone plinth; the end: on the mill bridge
  forest: { start: 24, end: -18 }, docks: { start: 30, end: -20 }, abbey: { start: 26, end: -18 },
  spine: { start: 28, end: -20 }, crown: { start: 22, end: -16 },          // crown's end: below the last chain
};
const WALK = 1.7, ENTER_FROM = 4.8;
const MOODS = new Set(['neutral', 'happy', 'sad', 'angry', 'surprised', 'afraid']);
/** Gestures a Chibi can make on a line (the clip names), and what a creature does instead. */
const CREATURE_ANIM = a => (/attack|slam|smash|point|cheer/.test(a) ? 'attack' : 'talk');
const ease = (cur, want, k) => cur + (want - cur) * k;

export function createStage(view, { data, scene, chapter, where = 'start', heroes = [] }) {
  const ch = chapter || data.chapters.chapters[0];
  const stageDef = typeof scene.stage === 'string' ? { theme: scene.stage } : (scene.stage || {});
  const theme = stageDef.theme || ch.theme;
  const chId = stageDef.theme && stageDef.theme !== ch.theme ? 'stage:' + stageDef.theme : ch.id;
  const len = ch.length || 160;
  const spot = STAGE_AT[theme] || { start: 14, end: -16 };
  const at = typeof stageDef.at === 'number' ? stageDef.at : (where === 'end' ? len + spot.end : spot.start);
  const Z0 = stageDef.z ?? 0.3;
  const G = {
    t: 0, camX: at, phase: 'walk', secI: 0, ch: { ...ch, id: chId }, T: null, cinematic: true,
    heroes: [], foes: [], props: [], shots: [], zones: [], quakeT: 0, over: false, outcome: null, events: [],
  };
  // ---------------------------------------------------------------------------------------- who is on stage
  const heroId = k => (k === 'hero' || /^hero\d$/.test(k) ? k : null);
  const who = new Map();          // stage id ('hero', 'hero2', 'aldric', …) → { e, mark, goal, … }
  const HERO_Z = [0.15, 1.05, -0.65, 1.75], CAST_Z = [0.15, -0.75, 0.95, -1.4];
  heroes.slice(0, 4).forEach((h, i) => {
    const id = i ? 'hero' + (i + 1) : 'hero';
    const mark = { x: at - 1.55 - i * 1.0, z: Z0 + HERO_Z[i] - 0.15 };
    const e = ent('st-' + id, { side: 'hero', cls: h.cls, look: h.look || {}, gear: h.gear || {}, x: mark.x - ENTER_FROM - i * 0.8, z: mark.z, dir: 1 });
    G.heroes.push(e);
    who.set(id, actor(id, e, mark, { goal: { ...mark }, hero: true, name: h.name }));
  });
  let castN = 0;
  function speakerSpec(id) {
    const sp = data.story.speakers?.[id];
    if (!sp || sp.voice) return null;
    if (sp.look) return { side: 'npc', lookDirect: sp.look, height: sp.height || HERO_HEIGHT };
    const foeId = sp.boss || sp.foe || id, def = data.enemies.bosses[foeId] || data.enemies.foes[foeId];
    return def ? { side: 'foe', kind: foeId, height: def.height } : null;
  }
  /** Put a cast member on stage: standing on their mark, or walking in from one side (`pre`: built now, enters later). */
  function addCast(id, { enter = null, pre = false } = {}) {
    if (who.has(id)) {
      const a = who.get(id);
      if (a.offstage && !pre) {                     // their entrance: from the side they were waiting on
        a.offstage = false;
        a.e.x = enter === 'left' ? at - ENTER_FROM : at + ENTER_FROM; a.e.px = a.e.x; a.goal = { ...a.mark };
      }
      return a;
    }
    const spec = speakerSpec(id); if (!spec) return null;
    const j = castN++, mark = { x: at + 1.55 + j * 1.25, z: Z0 + CAST_Z[j % 4] - 0.15 };
    const from = enter === 'left' ? at - ENTER_FROM : enter ? at + ENTER_FROM + j * 0.6 : null;
    const e = ent('st-' + id, { ...spec, x: pre ? at + ENTER_FROM + 2 : (from ?? mark.x), z: mark.z, dir: -1 });
    G.foes.push(e);
    return who.set(id, actor(id, e, mark, { goal: !pre && from != null ? { ...mark } : null, offstage: pre })).get(id);
  }
  function ent(eid, o) {
    return { id: eid, state: 'gone', anim: 'idle', y: 0, hp: 1, max: 1, invT: 0, freezeT: 0, burnT: 0, team: 0, turn: 0.62, ...o, px: o.x, py: 0, pz: o.z };
  }
  function actor(id, e, mark, o = {}) { return { id, e, mark, goal: null, then: [], delay: 0, faceTo: null, loop: null, stepped: false, ...o }; }
  for (const id of scene.cast || []) addCast(id);
  // anyone who speaks later (or is directed) but is not in the cast is built now, off stage, and walks in on their
  // first line (see line()) — so nobody waits on a body build mid-scene
  for (const [spk, , dir] of scene.lines) for (const id of [spk, ...[].concat(dir || []).map(d => d.who || d.move)]) if (id && !heroId(id) && !who.has(id) && speakerSpec(id)) addCast(id, { pre: true });

  // ---------------------------------------------------------------------------------------- the camera
  const shot = { pos: new THREE.Vector3(at, 2.2, Z0 + 11), target: new THREE.Vector3(at, 1.2, Z0), want: null, fov: 32, glide: 2.2 };
  const safeArea = { top: 56, bottom: 200 };
  let pending = false, introUntil = 0;
  let focus = null, readyFlag = false, shown = 0, lineText = '', lineI = -1, mouthT = 0;

  /** Frame these actors (bodies from `y0k`×height up) into the clear band between the place label and the speech box. */
  function frame(list, { tight = true, bias = null, pad = 0.45 } = {}) {
    const { w, h } = view.size || { w: 16, h: 9 };
    const A = Math.max(0.3, (w || 16) / (h || 9)), vf = THREE.MathUtils.degToRad(shot.fov), tv = Math.tan(vf / 2);
    const top = Math.min(0.3, safeArea.top / (h || 1)), bot = 1 - Math.min(0.6, safeArea.bottom / (h || 1));
    const band = Math.max(0.3, bot - top), fc = (top + bot) / 2;
    let x0 = Infinity, x1 = -Infinity, y1 = 0, zs = 0, n = 0;
    for (const a of list) { if (!a) continue; const p = a.e; x0 = Math.min(x0, p.x - pad); x1 = Math.max(x1, p.x + pad); y1 = Math.max(y1, (p.height || HERO_HEIGHT) + 0.18); zs += p.z; n++; }
    if (!n) return;
    const y0 = tight === 'mid' ? y1 * 0.1 : tight ? Math.max(0, y1 * 0.36) : -0.05;
    // leaning toward the speaker, but never so far that the one they talk to leaves the frame
    const cx = bias != null ? ease((x0 + x1) / 2, bias, 0.2) : (x0 + x1) / 2, span = 2 * Math.max(cx - x0, x1 - cx);
    const Dv = (y1 - y0) / (band * 2 * tv), Dh = span / (2 * tv * A * 0.86);
    const D = THREE.MathUtils.clamp(Math.max(Dv, Dh), tight ? 3.4 : 5, 22);
    const hh = D * tv, pitch = 0.07, yc = (y0 + y1) / 2;
    const camY = yc + (fc - 0.5) * 2 * hh + D * Math.tan(pitch);
    const z = zs / n;
    shot.want = { pos: [cx - 0.35, camY, z + D], target: [cx, camY - D * Math.tan(pitch), z] };
  }
  function wideShot() { frame([...who.values()].filter(a => !a.left && !a.offstage).map(a => (a.goal ? { ...a, e: { ...a.e, x: a.goal.x, z: a.goal.z } } : a)), { tight: false }); }
  function skyShot() {
    // the wyrm speaks: low and wide, looking up past everyone to its spine on the horizon
    const xs = [...who.values()].map(a => a.e.x), cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : at;
    shot.want = { pos: [cx - 1, 0.9, Z0 + 9.5], target: [cx + 2, 4.2, Z0 - 40] };
  }

  // ---------------------------------------------------------------------------------------- directions
  function resolve(k) { return who.get(k) || null; }
  function towardX(a, b, d) { return a.e.x + Math.sign(b.e.x - a.e.x || 1) * d; }
  function placeFor(a, to, z) {
    if (typeof to === 'number') return { x: at + to, z: z != null ? Z0 + z : a.e.z };
    if (to === 'mark') return { ...a.mark };
    if (to === 'off') return { x: a.e.x < at ? at - ENTER_FROM - 2 : at + ENTER_FROM + 2, z: a.e.z, off: true };
    const b = resolve(to);
    if (b && b !== a) { const side = Math.sign(a.e.x - b.e.x) || (a.hero ? -1 : 1); return { x: b.e.x + side * 1.15, z: b.e.z + 0.15 }; }
    return null;
  }
  /** One direction object (see story.js): who, to, z, anim, loop, face, mood, enter, exit, wait. */
  function direct(d, speakerId) {
    const id = d.who || d.move || speakerId;
    let a = resolve(id);
    if ((!a || a.offstage) && !heroId(id)) a = addCast(id, { enter: d.enter || 'right' });
    if (!a) return;
    a.delay = d.wait || 0;
    if (d.enter && a.e.state === 'gone' && !a.entered) { a.e.x = d.enter === 'left' ? at - ENTER_FROM : at + ENTER_FROM; a.goal = { ...a.mark }; }
    const p = d.exit ? placeFor(a, 'off') : d.to != null ? placeFor(a, d.to, d.z) : null;
    if (p) { a.goal = p; a.stepped = true; }
    if (d.face) a.faceTo = d.face;
    if (d.loop) a.loop = d.loop === 'none' ? null : d.loop;
    if (d.anim) a.then.push(d.anim);
    if (d.mood && MOODS.has(d.mood)) a.mood = d.mood;
  }
  /** What a line does with no directions: the speaker steps toward who they talk to and gestures; the rest listen. */
  function gestureFor(text, a) {
    const t = text.trim(), first = t.split(/[\s,.!?]/)[0].toLowerCase();
    if (['no', 'stop', 'never', 'enough', 'not'].includes(first)) return 'headShake';
    if (t.endsWith('?')) return a.hero ? 'shrug' : 'talk';
    if (/!$/.test(t) || /\b(look|there|that's|out)\b/i.test(t)) return 'point';
    return 'talk';
  }
  let lastOther = null, reframe = null;
  function line(i) {
    lineI = i;
    const ln = scene.lines[i]; if (!ln) return;
    if (!readyFlag || G.t < introUntil) { lineText = ln[1]; shown = 0; pending = true; return; }   // acted out once everyone is built and has walked on
    const [spk, text, dir] = ln;
    lineText = text; shown = 0;
    const dirs = dir ? (Array.isArray(dir) ? dir : [dir]) : [];
    // a speaker who is not on stage yet walks in (or is only a voice: the wyrm)
    let sa = resolve(spk);
    if ((!sa || sa.offstage) && !heroId(spk) && speakerSpec(spk)) sa = addCast(spk, { enter: dirs.find(d => (d.who || spk) === spk)?.enter || 'right' });
    if (sa && !sa.hero) lastOther = sa;
    const to = sa ? (sa.hero ? (lastOther || [...who.values()].find(a => !a.hero) || null) : resolve('hero')) : null;
    // everyone looks at the speaker; the speaker at who they talk to
    for (const a of who.values()) { if (a.offstage) continue; a.faceTo = a === sa ? (to ? to.id : null) : (sa ? sa.id : 'camera'); if (a !== sa && a.mood && !dirs.some(d => (d.who || spk) === a.id && d.mood)) a.mood = null; }
    if (sa) {
      sa.mood = null;
      const own = dirs.filter(d => (d.who || d.move || spk) === spk);
      if (!own.some(d => d.to != null || d.exit)) {
        // step toward the listener (once per turn of speaking); back to the mark when someone else had the floor
        if (to && !sa.stepped) { sa.goal = { x: towardX({ e: sa.mark }, to, 0.4), z: sa.mark.z }; sa.stepped = true; }
        for (const a of who.values()) if (a !== sa && a.stepped && !a.goal && !a.loop) { a.goal = { ...a.mark }; a.stepped = false; }
      }
      if (!own.some(d => d.anim)) sa.then.push(gestureFor(text, sa));
      if (!own.some(d => d.mood)) sa.mood = /!$/.test(text.trim()) ? (sa.hero ? 'surprised' : 'angry') : null;
      // a calm line from a friend gets a nod from the hero
      if (to && !sa.hero && to.hero && i % 3 === 2 && !/[!?]$/.test(text.trim())) { to.then.push('nod'); to.delay = Math.max(to.delay, 1.2); }
    }
    for (const d of dirs) direct(d, spk);
    // the camera
    const camDir = dirs.find(d => d.cam)?.cam || null;
    focus = sa;
    reframe = () => {
      if (!sa || camDir === 'sky') skyShot();
      else if (camDir === 'wide') wideShot();
      else if (camDir && camDir !== 'speaker' && camDir !== 'two' && resolve(camDir)) frame([resolve(camDir)], { tight: true });
      else {
        const narrow = (view.size?.w || 16) / (view.size?.h || 9) < 1.05;
        // where they will stand, not where they are mid-step: the shot is set once per line
        const at2 = a => (a?.goal ? { ...a, e: { ...a.e, x: a.goal.x, z: a.goal.z } } : a);
        // a narrow phone: the speaker from the shins up with room either side (the one they talk to at the edge)
        if (narrow && camDir !== 'two') frame([at2(sa)], { tight: 'mid', pad: 1.05 });
        else frame([at2(sa), at2(to)], { tight: true, bias: (sa.goal || sa.e).x });
      }
    };
    reframe();
  }

  // ---------------------------------------------------------------------------------------- per frame
  const bodyReady = a => { const ac = view.actors?.get(a.e.id); return !!(ac && ac.body && ac.body.kind !== 'stand'); };
  function faceDir(a) {
    const f = a.faceTo;
    if (f === 'camera') { a.e.turn = Math.PI / 2; return; }
    a.e.turn = 0.62;
    if (f === 'left') { a.e.dir = -1; return; } if (f === 'right') { a.e.dir = 1; return; }
    const b = f ? resolve(f) : null;
    if (b && Math.abs(b.e.x - a.e.x) > 0.05) a.e.dir = Math.sign(b.e.x - a.e.x);
  }
  function play(a, anim) {
    const body = view.actors?.get(a.e.id)?.body;
    const name = body?.kind === 'creature' ? CREATURE_ANIM(anim) : (CHIBI_ANIMS.includes(anim) ? anim : 'talk');
    const dur = Math.min(2.6, CHIBI2_CLIP_SECONDS[name] || 1.2);
    G.events.push({ type: 'move', id: a.e.id, anim: name, dur });
    a.busy = dur;
  }
  const MOUTH = { a: 'ah', o: 'o', u: 'o', e: 'ee', i: 'ee', y: 'ee', m: 'm', b: 'b', p: 'm', f: 'f', v: 'v' };
  function update(dt) {
    dt = Math.min(0.1, Math.max(0, dt));
    G.t += dt; G.events = [];
    if (!readyFlag) {
      // bodies still building: keep everyone hidden (no stand-in capsules on a story stage) and hold the wide shot
      // then the opening: a wide shot while the heroes walk on (1.4 s), and the first line is acted out
      if ([...who.values()].every(bodyReady)) { readyFlag = true; introUntil = G.t + 1.4; for (const a of who.values()) if (!a.left && !a.offstage) a.e.state = 'idle'; wideShot(); }
    }
    if (readyFlag && pending && G.t >= introUntil) { pending = false; line(lineI); }
    for (const a of who.values()) {
      const e = a.e; e.px = e.x; e.pz = e.z;
      if (!readyFlag || a.left) continue;
      if (a.offstage) continue;
      if (e.state === 'gone') { if (bodyReady(a)) e.state = 'idle'; else continue; }   // someone who joins mid-scene waits off stage until built
      if (a.delay > 0) { a.delay -= dt; continue; }
      if (a.goal) {
        const dx = a.goal.x - e.x, dz = a.goal.z - e.z, d = Math.hypot(dx, dz);
        if (d < 0.04) { e.x = a.goal.x; e.z = a.goal.z; if (a.goal.off) { a.left = true; e.state = 'gone'; } a.goal = null; a.entered = true; e.anim = 'idle'; }
        else { const k = Math.min(1, (WALK * dt) / d); e.x += dx * k; e.z += dz * k; e.anim = 'walk'; e.loop = null; e.turn = 0.35; if (Math.abs(dx) > 0.02) e.dir = Math.sign(dx); continue; }
      }
      faceDir(a);
      e.loop = a.loop;
      if (a.busy > 0) a.busy -= dt;
      else if (a.then.length) play(a, a.then.shift());
    }
    // the speaker's mouth follows the letters being written; everyone else's face rests (or holds its mood)
    mouthT -= dt;
    for (const a of who.values()) {
      const c = view.actors?.get(a.e.id)?.body?.chibi; if (!c) continue;
      const talking = a === focus && shown < lineText.length + 2 && readyFlag;
      if (talking && mouthT <= 0) {
        const ch2 = (lineText[Math.max(0, shown - 1)] || ' ').toLowerCase();
        c.setMouthShape?.(MOUTH[ch2] || (/[a-z]/.test(ch2) ? 'open' : 'closed'), /[a-z]/.test(ch2) ? 0.85 : 0);
      } else if (!talking) c.setMouthShape?.('closed', 0);
      c.setExpression?.(a.mood || 'neutral', a.mood ? 0.8 : 0);
    }
    if (mouthT <= 0) mouthT = 0.075;
    // glide the camera to its shot
    if (shot.want) {
      const k = 1 - Math.exp(-dt * shot.glide);
      shot.pos.lerp(new THREE.Vector3(...shot.want.pos), k); shot.target.lerp(new THREE.Vector3(...shot.want.target), k);
    }
    view.setShot({ pos: shot.pos.toArray(), target: shot.target.toArray(), fov: shot.fov });
    view.update(G, 1, dt);
    if (G.events.length) view.handle(G.events);
  }
  // the opening: everyone wide while the heroes walk on
  wideShot();
  shot.pos.set(...shot.want.pos); shot.target.set(...shot.want.target);
  shot.pos.x -= 2.5;
  return {
    G, at,
    ready: (async () => { await view.setChapter(chId); })(),
    /** Every body is built, the heroes have walked on and the lines are being acted (tests wait for this). */
    get acting() { return readyFlag && !pending && G.t >= introUntil; },
    line, update,
    reveal(n) { shown = n; },
    safe({ top, bottom }) { if (top != null) safeArea.top = top; if (bottom != null) safeArea.bottom = bottom; if (readyFlag) (reframe || wideShot)(); },
    wide() { focus = null; reframe = wideShot; wideShot(); },
    /** Who is on stage, where, facing which way, playing what (tests and the review page read this). */
    cast() { return [...who.values()].filter(a => !a.offstage).map(a => ({ id: a.id, x: a.e.x, z: a.e.z, dir: a.e.dir, anim: view.actors?.get(a.e.id)?.body?.anim || null, state: a.e.state, built: bodyReady(a) })); },
    dispose() {
      view.setShot(null);
      G.heroes.length = 0; G.foes.length = 0;
      view.actors?.clear();
    },
  };
}
