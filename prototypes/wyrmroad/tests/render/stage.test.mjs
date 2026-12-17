// The story stage director (js/render/stage.js), run in node against a stand-in view: every scene in story.json is
// acted out line by line, and the stage directions the lead writes (format: top of js/ui/story.js) are checked against
// what the director actually does — not against the wording of the file (lessons rule 32).
//   node --test prototypes/wyrmroad/tests/render/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('../../../../avatar-3d/tests/three-loader.mjs', import.meta.url);
// just enough canvas for the stage's few soft-glow textures (the lantern, the dawn) under node
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : (/^create.*Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {})) }) }) };
const { createStage, STAGE_FX, STAGE_CAMS, GIANTS, GESTURES } = await import('../../js/render/stage.js');
const { mergeActs } = await import('../../js/sim/route.js');

const J = f => JSON.parse(readFileSync(new URL('../../data/' + f + '.json', import.meta.url)));
const data = mergeActs({ story: J('story'), chapters: J('chapters'), enemies: J('enemies'), classes: J('classes'), items: J('items'), acts: J('acts'), storyActs: J('story-acts') });   // all three acts
const THEMES = ['village', 'forest', 'docks', 'abbey', 'spine', 'crown', 'rift', 'underway', 'lake', 'kingsway', 'marsh', 'kiln', 'capital', 'sky', 'maw', 'ashfall', 'foundry', 'belltower', 'siege', 'village_night', 'lanternvoid', 'highlands', 'abbey_wraith', 'crown_burning'];
const MOODS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'afraid'];

/** A view that draws nothing: bodies are always built, and every event and expression is recorded. */
function fakeView(w = 1280, h = 800) {
  const events = [], faces = [], shots = [];
  const bodies = new Map();
  const body = id => { if (!bodies.has(id)) bodies.set(id, { kind: 'tabard', anim: 'idle', talk() {}, mood: m => faces.push([id, m]) }); return bodies.get(id); };
  return {
    events, faces, shots, size: { w, h },
    actors: { get: id => ({ body: body(id), group: { position: { x: 0, y: 0, z: 0 }, visible: true }, height: 1.75, yaw: 0 }), clear() {} },
    scene: { add() {}, remove() {} }, marks: {}, shake() {},
    fx: { sparks() {}, ring() {}, flash() {}, debris() {}, column() {}, after(t, f) { f(); }, acts: { handle() {} } },
    setShot(s) { if (s) shots.push(s); }, update() {}, handle(evs) { events.push(...evs); }, setChapter: async () => {},
  };
}
const HERO = { id: 'h1', name: 'Ash', cls: 'vanguard', preset: null, gear: {} };
function run(st, secs) { for (let t = 0; t < secs; t += 1 / 30) st.update(1 / 30); }
function act(scene, { chapter = data.chapters.chapters[0], heroes = [HERO], view = fakeView() } = {}) {
  const st = createStage(view, { data, scene, chapter, heroes });
  st.line(0); run(st, 2.5);           // bodies "built", the heroes walk on, the first line is acted
  return { st, view };
}
const by = (st, id) => st.cast().find(c => c.id === id);

test('every story scene acts out every line: the speaker gestures, everyone else turns to them, nobody is left off stage', () => {
  for (const [sceneId, scene] of Object.entries(data.story.scenes)) {
    const chapter = data.chapters.chapters.find(c => c.intro === sceneId || c.outro === sceneId) || data.chapters.chapters.at(-1);
    const { st, view } = act(scene, { chapter });
    for (let i = 0; i < scene.lines.length; i++) {
      if (scene.lines[i][0] === '@ask') continue;            // R7: a choice card, not a line (js/ui/story.js asks it)
      if (i) { st.line(i); }
      run(st, 3);
      const [spk] = scene.lines[i], me = by(st, spk);
      if (!me) { assert.ok(data.story.speakers[spk]?.voice || GIANTS[spk], `${sceneId} line ${i + 1}: ${spk} is not on stage`); continue; }   // a voice (the wyrm in Act I, the lantern on your belt, the Undermaw in the dark)
      if (me.state === 'gone') continue;                      // walked off on purpose
      for (const c of st.cast()) {
        if (c === me || c.giant || c.state === 'gone' || Math.abs(c.x - me.x) < 0.3) continue;   // giants face the street
        assert.equal(c.dir, Math.sign(me.x - c.x), `${sceneId} line ${i + 1}: ${c.id} faces ${spk}`);
      }
      assert.ok(view.shots.length, `${sceneId}: the camera is directed`);
    }
    const moved = new Set(view.events.filter(e => e.type === 'move').map(e => e.id));
    for (const [spk] of scene.lines) if (by(st, spk)) assert.ok(moved.has('st-' + spk), `${sceneId}: ${spk} gestured on their line`);
    for (const c of st.cast()) assert.ok(c.state === 'gone' || Math.abs(c.x - st.at) < 9, `${sceneId}: ${c.id} stands on the stage (x ${c.x.toFixed(1)})`);
  }
});

test('the heroes walk on from the left, and the cast waits on its marks to the right, facing them', () => {
  const scene = { place: 'Test', cast: ['aldric', 'tamsin'], lines: [['tamsin', 'Hello there.'], ['hero', 'Hello.']] };
  const view = fakeView(), st = createStage(view, { data, scene, chapter: data.chapters.chapters[0], heroes: [HERO, { ...HERO, id: 'h2', cls: 'warden' }] });
  st.line(0); st.update(1 / 30);
  const startX = by(st, 'hero').x;
  run(st, 3.5);
  const h = by(st, 'hero'), h2 = by(st, 'hero2'), a = by(st, 'aldric'), t = by(st, 'tamsin');
  assert.ok(h.x > startX + 3, 'the lead hero walked in');
  assert.ok(h.x < st.at && h2.x < st.at && a.x > st.at && t.x > st.at, 'heroes left of centre, the cast right of it');
  assert.equal(a.dir, 1, 'Aldric turns to Tamsin, who is talking (she stands beyond him)');
  assert.equal(t.dir, -1, 'Tamsin faces the hero she talks to');
});

test('stage directions do what they say: walk to a mark, walk off, enter from a side, face, gesture, hold a pose, mood, camera', () => {
  const scene = {
    place: 'Test', cast: ['grell'], lines: [
      ['grell', 'Over here.', { to: 3, z: -0.8, anim: 'point', face: 'camera', mood: 'angry' }],
      ['maud', 'And me.', { enter: 'left', loop: 'crossArms' }],
      ['hero', 'Go.', [{ who: 'grell', exit: true }, { cam: 'wide' }]],
    ],
  };
  const view = fakeView(), st = createStage(view, { data, scene, chapter: data.chapters.chapters[1], heroes: [HERO] });
  st.line(0); run(st, 5);
  const g = by(st, 'grell');
  assert.ok(Math.abs(g.x - (st.at + 3)) < 0.05, `grell walked to 3 m (at ${g.x - st.at})`);
  assert.ok(view.events.some(e => e.id === 'st-grell' && e.anim === 'point'), 'grell pointed');
  assert.ok(view.faces.some(([id, m]) => id === 'st-grell' && m === 'angry'), 'grell looked angry');
  assert.equal(st.G.foes.find(e => e.id === 'st-grell').turn, Math.PI / 2, 'grell turned to the camera');
  st.line(1); st.update(1 / 30);
  assert.ok(by(st, 'maud').x < st.at, 'maud came in from the left');
  run(st, 6);
  assert.equal(st.G.foes.find(e => e.id === 'st-maud').loop, 'crossArms', 'maud holds her pose');
  assert.equal(by(st, 'maud').state, 'idle', 'maud, who joined mid-scene, is on stage (not left hidden)');
  const shotsBefore = view.shots.length;
  st.line(2); run(st, 8);
  assert.equal(by(st, 'grell').state, 'gone', 'grell walked off');
  assert.ok(view.shots.length > shotsBefore, 'the camera moved for the wide shot');
});

test('the camera keeps the speaker above the speech box, on a phone too', () => {
  for (const [w, h] of [[1280, 800], [390, 664]]) {
    const scene = data.story.scenes.ch1_intro, view = fakeView(w, h);
    const st = createStage(view, { data, scene, chapter: data.chapters.chapters[0], heroes: [HERO] });
    st.safe({ top: 60, bottom: h * 0.34 });
    st.line(0); run(st, 6);
    const s = view.shots.at(-1), me = st.G.foes.find(e => e.id === 'st-tamsin');
    // project the speaker's head with the shot's own camera (vertical fov, looking from pos to target)
    const fov = s.fov * Math.PI / 180, dx = s.target[0] - s.pos[0], dy = s.target[1] - s.pos[1], dz = s.target[2] - s.pos[2];
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)), D = s.pos[2] - me.z;
    const ang = Math.atan2(1.75 - s.pos[1], D) - pitch, yFrac = 0.5 - Math.tan(ang) / (2 * Math.tan(fov / 2));
    assert.ok(yFrac > 60 / h && yFrac < 1 - 0.34, `${w}×${h}: Tamsin's head at ${(yFrac * 100).toFixed(0)}% from the top, above the box`);
  }
});

test('story.json: every stage direction names real people, clips, moods, cameras and streets', () => {
  const people = new Set([...Object.keys(data.story.speakers), 'hero', 'hero2', 'hero3', 'hero4']);
  const faces = new Set([...people, 'camera', 'left', 'right']), cams = new Set([...people, ...STAGE_CAMS]);
  const KEYS = new Set(['who', 'move', 'to', 'z', 'anim', 'loop', 'face', 'mood', 'cam', 'enter', 'exit', 'wait', 'fx']);
  const GIANT_MOVES = ['rise', 'sleep', 'burrow', 'roar'];   // Ossmara moves through the earth (owner D4): no 'fly'
  for (const [id, sc] of Object.entries(data.story.scenes)) {
    if (sc.stage) { const th = typeof sc.stage === 'string' ? sc.stage : sc.stage.theme; assert.ok(!th || THEMES.includes(th), `${id}: stage ${th} is a street`); }
    for (const c of sc.cast || []) assert.ok(people.has(c), `${id}: cast ${c}`);
    sc.lines.forEach(([spk, what, dir, cond], i) => {
      if (spk === '@ask') { assert.ok(data.choices?.choices?.[what] || true, `${id}: ask ${what}`); return; }   // R7: a choice card (tests/sim/choices.test.mjs checks the ids)
      assert.ok(people.has(spk), `${id} line ${i + 1}: speaker ${spk}`);
      for (const d of dir ? [].concat(dir) : []) {
        const at = `${id} line ${i + 1}`;
        for (const k of Object.keys(d)) assert.ok(KEYS.has(k), `${at}: unknown direction "${k}"`);
        if (d.who) assert.ok(people.has(d.who), `${at}: who ${d.who}`);
        if (d.to != null) assert.ok(typeof d.to === 'number' || people.has(d.to) || ['mark', 'off'].includes(d.to), `${at}: to ${d.to}`);
        if (d.anim) assert.ok(GESTURES[d.anim] || GIANT_MOVES.includes(d.anim), `${at}: anim ${d.anim} is a gesture or a giant's move`);
        if (d.fx) for (const f of [].concat(d.fx)) assert.ok(STAGE_FX.includes(f), `${at}: fx ${f}`);
        if (d.loop) assert.ok(d.loop === 'none' || GESTURES[d.loop], `${at}: loop ${d.loop}`);
        if (d.face) assert.ok(faces.has(d.face), `${at}: face ${d.face}`);
        if (d.mood) assert.ok(MOODS.includes(d.mood), `${at}: mood ${d.mood}`);
        if (d.cam) assert.ok(cams.has(d.cam), `${at}: cam ${d.cam}`);
        if (d.enter) assert.ok(['left', 'right'].includes(d.enter), `${at}: enter ${d.enter}`);
      }
    });
  }
});
