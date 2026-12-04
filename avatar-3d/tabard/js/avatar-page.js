// Tabard review page — the Avatar tab (round G, G12, 2026-12-03): the character in a portrait frame, as a game's
// dialog box, party frame or nameplate would show it (js/portrait.js). Fine-tune the turn, tilt, lens, zoom, crop and
// frame; step through every armour set and every helmet to check none is cut off; "Every set" lays them all out.
//   ?tab=avatar&ap=dialog|party|nameplate&aset=<set id>|look&ahelm=<head item>|none&abody=male|female
//   &ayaw=&atilt=&afov=&azoom=&acrop=face|head|bust&aframe=gilded|round|plate|none&agrid=1
//   &aexpr=smile|angry|surprised|sad|closed&amouth=half|open|talk   (P1c: the face, js/face.js EXPRESSIONS)
import * as THREE from 'three';
import { createTabard } from './tabard.js';
import { createPortraitRig, PORTRAIT_PRESETS, PORTRAIT_FRAMES, PORTRAIT_CROPS } from './portrait.js';
import { EXPRESSION_OPTIONS } from './face.js';
import { resolvePreset } from './preset.js';
import { fmt } from '../../../shared/format.js';

const MOUTHS = [['closed', 'Closed', 0], ['half', 'Half open', 0.45], ['open', 'Open', 1], ['talk', 'Talking', null]];
const PRESET_NAMES = { dialog: 'Dialog', party: 'Party frame', nameplate: 'Nameplate' };
const SLIDERS = [   // [key, label, min, max, step, unit]
  ['yaw', 'Turn', -70, 70, 1, '°'], ['tilt', 'Tilt', -20, 35, 1, '°'], ['fov', 'Lens', 10, 60, 1, '°'], ['zoom', 'Zoom', 0.6, 1.8, 0.02, '×'],
];

export function avatarPage({ D, view, T, $, chipsInto, clearStage, loading, setTick, getPreset }) {
  const q = new URLSearchParams(location.search);
  const num = (k, d) => (q.has(k) && Number.isFinite(+q.get(k)) ? +q.get(k) : d);
  const SETS = Object.entries(D.items.sets).filter(([id]) => id !== 'bare');
  const HEADS = Object.entries(D.items.items).filter(([, it]) => it.slot === 'head');
  const P0 = PORTRAIT_PRESETS[q.get('ap')] ? q.get('ap') : 'dialog';
  const av = {
    preset: P0, body: q.get('abody') === 'female' ? 'female' : 'male',
    set: q.get('aset') === 'look' ? 'look' : D.items.sets[q.get('aset')] ? q.get('aset') : 'stormvane' in D.items.sets ? 'stormvane' : SETS[0][0],
    helm: q.get('ahelm') || 'set',     // 'set' = the set's own; 'none'; or a head item id
    o: { ...PORTRAIT_PRESETS[P0], yaw: num('ayaw', PORTRAIT_PRESETS[P0].yaw), tilt: num('atilt', PORTRAIT_PRESETS[P0].tilt), fov: num('afov', PORTRAIT_PRESETS[P0].fov),
      zoom: num('azoom', PORTRAIT_PRESETS[P0].zoom), crop: PORTRAIT_CROPS[q.get('acrop')] ? q.get('acrop') : PORTRAIT_PRESETS[P0].crop,
      frame: PORTRAIT_FRAMES[q.get('aframe')] ? q.get('aframe') : PORTRAIT_PRESETS[P0].frame },
    grid: q.get('agrid') === '1', actor: null, busy: null, again: false,
    expr: EXPRESSION_OPTIONS.some(([k]) => k === q.get('aexpr')) ? q.get('aexpr') : 'neutral',
    mouth: MOUTHS.some(([k]) => k === q.get('amouth')) ? q.get('amouth') : 'closed', talkTimer: 0,
  };
  const rig = createPortraitRig({ THREE, renderer: view.renderer });
  T.portrait = { rig, state: av };

  function url() {
    const u = new URL(location.href);
    const put = { ap: av.preset, abody: av.body, aset: av.set, ahelm: av.helm === 'set' ? null : av.helm, ayaw: av.o.yaw, atilt: av.o.tilt, afov: av.o.fov, azoom: av.o.zoom, acrop: av.o.crop, aframe: av.o.frame, agrid: av.grid ? 1 : null, aexpr: av.expr === 'neutral' ? null : av.expr, amouth: av.mouth === 'closed' ? null : av.mouth };
    for (const [k, v] of Object.entries(put)) if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v);
    history.replaceState(null, '', u);
  }
  const itemsFor = (setId, helm) => {
    let items, look = null, body = av.body, display = {};
    if (setId === 'look') { const r = resolvePreset(getPreset(), { data: D }); items = r.items; look = r.look; body = r.body || body; display = { showHelm: r.showHelm, showCape: r.showCape, faceOpen: r.faceOpen }; }
    else items = [...D.items.sets[setId].items];
    if (helm !== 'set') { items = items.filter(id => D.items.items[id]?.slot !== 'head'); if (helm !== 'none' && D.items.items[helm]) items.push(helm); }
    return { items, look, body, display };
  };
  /** Stand the character in the idle pose, hair and cloth settled (the same moment every time). */
  function pose(a) {
    a.play('idle', 0); a._mixer.setTime(0.5); a.layers.hair?.settle();
    for (let i = 0; i < 40; i++) a.update(1 / 30);
  }
  async function dressActor() {
    const { items, look, body, display } = itemsFor(av.set, av.helm);
    if (av.actor && av.actor.body !== body) { av.actor.dispose?.(); av.actor = null; }
    if (!av.actor) {
      av.actor = await createTabard({ body, items, look, clip: 'idle', calm: 0.6, ...display });
      T.actors = [av.actor];
    } else {
      for (const s of Object.keys(av.actor.worn)) if (!items.some(id => D.items.items[id].slot === s)) await av.actor.equip(s, null);
      for (const id of items) await av.actor.equip(D.items.items[id].slot, id);
      if (look) await av.actor.setLook(look);
      av.actor.setDisplay?.({ showHelm: true, showCape: true, faceOpen: false, ...display });
    }
    await av.actor.layers.hair?.ready;
    pose(av.actor);
  }

  // ---- drawing (one at a time: a change while drawing draws again when it is done)
  async function draw() {
    if (av.busy) { av.again = true; return av.busy; }
    av.busy = (async () => {
      try {
        do { av.again = false; av.grid ? await drawGrid() : await drawOne(); } while (av.again);
      } finally { av.busy = null; talk(); }
    })();
    return av.busy;
  }
  async function drawOne() {
    await dressActor();
    const box = $('#av-view'); box.classList.remove('grid');
    const main = rig.render(av.actor, { ...av.o, ...faceOpts() });
    main.className = 'av-main'; main.setAttribute('role', 'img');
    main.setAttribute('aria-label', `${PRESET_NAMES[av.preset]} portrait: ${setName(av.set)}`);
    fitMain(main);
    // the other two sizes beside it, with the same turn / tilt, each in its own crop and frame
    const side = Object.keys(PORTRAIT_PRESETS).filter(k => k !== av.preset).map(k => {
      const P = PORTRAIT_PRESETS[k], c = rig.render(av.actor, { ...P, yaw: av.o.yaw, tilt: av.o.tilt, ...faceOpts() });
      c.className = 'av-small'; c.style.width = `${P.w}px`; c.style.maxWidth = '100%';   // its own size: inline on purpose
      const f = document.createElement('figure'); const cap = document.createElement('figcaption'); cap.textContent = PRESET_NAMES[k]; f.append(c, cap); return f;
    });
    const fig = document.createElement('figure'); fig.className = 'av-main-fig'; const cap = document.createElement('figcaption');
    cap.textContent = `${PRESET_NAMES[av.preset]} · ${setName(av.set)}${av.helm !== 'set' ? ' · ' + helmName(av.helm) : ''}`; fig.append(main, cap);
    const aside = document.createElement('div'); aside.className = 'av-side'; aside.append(...side);
    box.replaceChildren(fig, aside);
    const m = rig.measure(av.actor, av.o);
    T.portrait.last = { expression: av.expr, mouth: av.mouth, set: av.set, helm: av.helm, preset: av.preset, w: main.width, h: main.height, crop: m, ink: inked(main) };
    drawPanel();
  }
  /** The face for the picture: the chosen expression and mouth (Talking: a new opening every ~0.12 s, see talk()). */
  function faceOpts(open) {
    const m = MOUTHS.find(x => x[0] === av.mouth);
    return { expression: av.expr, mouthOpen: open ?? (m[2] ?? 0) };
  }
  /** Talking: redraw only the big picture with the mouth opening and closing. */
  function talk() {
    clearTimeout(av.talkTimer);
    if (av.mouth !== 'talk' || av.grid || T.tab !== 'avatar') return;
    const levels = [0, 0.35, 0.7, 1, 0.5]; let i = 0;
    const step = () => {
      if (av.mouth !== 'talk' || av.grid || T.tab !== 'avatar' || !av.actor || av.busy) { if (av.mouth === 'talk' && T.tab === 'avatar') av.talkTimer = setTimeout(step, 200); return; }
      const old = $('#av-view canvas.av-main'); if (!old) return;
      const c = rig.render(av.actor, { ...av.o, ...faceOpts(levels[i++ % levels.length]) });
      c.className = old.className; c.style.width = old.style.width; c.setAttribute('role', 'img'); c.setAttribute('aria-label', old.getAttribute('aria-label'));
      old.replaceWith(c);
      av.talkTimer = setTimeout(step, 90 + Math.random() * 90);
    };
    av.talkTimer = setTimeout(step, 120);
  }
  function fitMain(c) {   // as big as the stage allows, keeping its shape
    const wrap = $('#av-view'), W = wrap.clientWidth - 24, H = wrap.clientHeight - 24, k = av.o.w / av.o.h;
    const narrow = W < 560;
    const w = Math.max(120, Math.min(narrow ? W : W * 0.62, (narrow ? H * 0.62 : H - 30) * k));
    c.style.width = `${Math.round(w)}px`;   // fitted to the stage: inline on purpose
  }
  /** How much of the picture is the character (not background): tests check the portrait is drawn. */
  function inked(c) {
    const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, tot = 0;
    for (let i = 0; i < d.length; i += 64) { tot++; const s = d[i] + d[i + 1] + d[i + 2]; if (s > 260) n++; }
    return n / tot;
  }
  async function drawGrid() {
    const box = $('#av-view'); box.classList.add('grid');
    const list = [...SETS.map(([id]) => id)];
    const tiles = [];
    box.replaceChildren();
    T.portrait.grid = [];
    for (const [i, id] of list.entries()) {
      loading(true, `Framing every set… ${i + 1} of ${list.length}`);
      const keep = av.set; av.set = id; await dressActor(); av.set = keep;
      const c = rig.render(av.actor, { ...av.o, scale: 1.25, ...faceOpts() });
      c.className = 'av-tile';
      const f = document.createElement('figure'); const cap = document.createElement('figcaption'); cap.textContent = setName(id);
      f.append(c, cap); tiles.push(f); box.append(f);
      T.portrait.grid.push({ set: id, crop: rig.measure(av.actor, av.o) });
    }
    loading(false);
    drawPanel();
  }

  // ---- side panel
  const setName = id => (id === 'look' ? 'Your saved look' : D.items.sets[id]?.name || id);
  const helmName = id => (id === 'set' ? "The set's own" : id === 'none' ? 'No helmet' : D.items.items[id]?.name || id);
  function stepper(el, list, cur, pick, name) {
    const i = Math.max(0, list.indexOf(cur));
    const mk = (txt, aria, d) => { const b = document.createElement('button'); b.className = 'tb-chip av-step'; b.textContent = txt; b.setAttribute('aria-label', aria); b.addEventListener('click', () => pick(list[(i + d + list.length) % list.length])); return b; };
    const mid = document.createElement('span'); mid.className = 'av-step-name';
    const nm = document.createElement('b'); nm.textContent = name(cur); const n = document.createElement('small'); n.textContent = `${fmt(i + 1, { decimals: 0 })} of ${fmt(list.length, { decimals: 0 })}`;
    mid.append(nm, n);
    el.replaceChildren(mk('‹', 'Previous', -1), mid, mk('›', 'Next', 1));
  }
  function drawPanel() {
    chipsInto($('#av-preset'), Object.entries(PRESET_NAMES), k => k === av.preset, k => { av.preset = k; av.o = { ...PORTRAIT_PRESETS[k] }; url(); draw(); });
    chipsInto($('#av-body'), [['male', 'Man'], ['female', 'Woman']], k => k === av.body, k => { av.body = k; url(); draw(); });
    stepper($('#av-set'), ['look', ...SETS.map(([id]) => id)], av.set, id => { av.set = id; av.grid = false; url(); draw(); }, setName);
    stepper($('#av-helm'), ['set', 'none', ...HEADS.map(([id]) => id)], av.helm, id => { av.helm = id; av.grid = false; url(); draw(); }, helmName);
    chipsInto($('#av-expr'), EXPRESSION_OPTIONS, k => k === av.expr, k => { av.expr = k; url(); draw(); });
    chipsInto($('#av-mouth'), MOUTHS.map(([k, n]) => [k, n]), k => k === av.mouth, k => { av.mouth = k; url(); draw(); });
    chipsInto($('#av-crop'), Object.entries(PORTRAIT_CROPS), k => k === av.o.crop, k => { av.o.crop = k; url(); draw(); });
    chipsInto($('#av-frame'), Object.entries(PORTRAIT_FRAMES), k => k === av.o.frame, k => { av.o.frame = k; url(); draw(); });
    for (const [k, , , , , unit] of SLIDERS) {
      const inp = $(`#av-${k}`), out = $(`#av-${k}-out`); if (!inp) continue;
      inp.value = av.o[k]; out.textContent = `${fmt(av.o[k], { decimals: k === 'zoom' ? 2 : 0 })}${unit}`;
    }
    $('#av-grid').textContent = av.grid ? 'Back to one' : 'Every set';
    $('#av-grid').classList.toggle('on', av.grid);
  }
  let wired = false;
  function wire() {
    if (wired) return; wired = true;
    for (const [k, , , , , unit] of SLIDERS) {
      const inp = $(`#av-${k}`); if (!inp) continue;
      inp.addEventListener('input', () => { av.o[k] = +inp.value; $(`#av-${k}-out`).textContent = `${fmt(av.o[k], { decimals: k === 'zoom' ? 2 : 0 })}${unit}`; url(); draw(); });
    }
    $('#av-reset').addEventListener('click', () => { av.o = { ...PORTRAIT_PRESETS[av.preset] }; url(); draw(); });
    $('#av-grid').addEventListener('click', () => { av.grid = !av.grid; url(); draw(); });
    $('#av-save').addEventListener('click', () => {
      const c = $('#av-view canvas.av-main'); if (!c) return;
      const a = document.createElement('a'); a.download = `portrait-${av.preset}-${av.set}.png`; a.href = c.toDataURL('image/png'); a.click();
    });
    let t = 0; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (T.tab === 'avatar' && !av.grid) { const c = $('#av-view canvas.av-main'); if (c) fitMain(c); } }, 120); });
  }

  async function showAvatar() {
    clearStage(); loading(true, 'Framing the portrait…');
    setTick(null);
    wire();
    av.actor = null;                                 // clearStage() let go of the last one (it is in T.actors)
    await draw();
    loading(false);
  }
  return { showAvatar };
}
