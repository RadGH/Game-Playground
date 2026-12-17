// Hero creator (its own screen — lessons rule 13), on Tabard's own options since R2 (2026-12-16; the models are
// Oathwild's creator, prototypes/oathwild/js/client/screens/creator.js, and the Tabard dressing room): the live 3D Tabard
// hero (wearing the class's starter kit) stays in view on phone and desktop; beside/below it a name with a random-name
// button, then four tabs of ‹ › rows — Class (the four classes with their numbers, their one spell and their Defend),
// Body (body, skin, banner), Face (eyes, brows, marks, beard, paint, lips, eye paint, age) and Hair (style, colour,
// extras). The rows edit the hero's Tabard appearance preset directly (the look the save keeps and online sends); on
// the Face and Hair tabs the camera glides in to the head and shoulders. Tapping a row's value opens the whole list.
// Works by mouse, thumb, keyboard and controller (the pad walks the buttons).
import { heroStats, starterGear, baseOf, BLOCK_KINDS } from '../sim/items.js';
import { icon } from './icons.js';
import { pic, defendPic } from './pictures.js';
import { esc, CLASS_NAMES, spellText, spellCharge, kitText, itemName, slotGives, SLOT_NAMES } from './text.js';
import { rankedSpell } from '../sim/spells.js';
import { HAIR, HAIR_COLOURS, randomPreset, randomName } from './looks.js';
import { newHero } from '../save.js';
import { readTraveller, writeTraveller, withLook, normalizePreset, cleanMarks, MARK_KIND, BANNER_SLOTS } from '../../../../avatar-3d/tabard/js/preset.js';
import { FACE_OPTIONS } from '../../../../avatar-3d/tabard/js/face.js';
import { generateBanner, paintBanner } from '../../../../avatar-3d/tabard/js/banner.js';
import { soloParty } from './party.js';
import { openSheet } from './kit.js';
import { hp as n } from '../../../../shared/format.js';

const CLASS_ORDER = ['vanguard', 'duelist', 'arcanist', 'warden'];
const CLASS_ICON = { vanguard: 'heavy', duelist: 'hundred_cuts', arcanist: 'fire_bolt', warden: 'block' };
const TABS = [['class', 'Class'], ['body', 'Body'], ['face', 'Face'], ['hair', 'Hair']];
const BODY = [['male', 'Masculine'], ['female', 'Feminine']];
const BANNER_ON = [['offhand', 'Shield'], ['back', 'Cape'], ['tabard', 'Tabard'], ['chest', 'Crest']];

export function creatorScreen(app, opts = {}) {
  const { data } = app;
  const st = { cls: opts.cls || 'vanguard', tab: 'class', name: randomName(Math.random, app.save.heroes.map(h => h.name)), p: randomPreset(), spin: true, bannerN: 0 };
  let preview = null, disposed = false;
  // the traveller kept by the Tabard dressing room or another game on this site (avatar-3d/tabard/js/preset.js)
  const traveller = readTraveller();
  const F = FACE_OPTIONS;

  app.ui.innerHTML = `<section class="wr-screen wr-creator">
    <header class="wr-bar"><button type="button" class="wr-icon-btn" data-back aria-label="Back">${icon('back')}</button><h2>New hero</h2><div class="wr-grow"></div>
      <button type="button" class="wr-icon-btn" data-act="menu" aria-label="Menu">${icon('menu')}</button></header>
    <div class="wr-creator-body">
      <div class="wr-creator-stage">
        <canvas class="wr-preview" aria-label="Your hero"></canvas>
        <div class="wr-stage-tools">
          <button type="button" class="wr-btn wr-small" data-act="spin" aria-pressed="true">${icon('swap')}<span>Turn</span></button>
          <button type="button" class="wr-btn wr-small" data-act="random">${icon('dice')}<span>Random look</span></button>
          ${traveller ? `<button type="button" class="wr-btn wr-small" data-act="traveller">${icon('check')}<span>My saved look</span></button>` : ''}
        </div>
        <p class="wr-stage-cls"></p>
      </div>
      <div class="wr-creator-panel">
        <label class="wr-name-row"><span>Name</span><input type="text" maxlength="16" autocomplete="off" spellcheck="false" aria-label="Hero name"><button type="button" class="wr-icon-btn" data-act="rname" aria-label="Random name">${icon('dice')}</button></label>
        <div class="wr-tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" class="wr-tab" data-tab="${id}">${label}</button>`).join('')}</div>
        <div class="wr-tab-body"></div>
        <!-- phones: Set off is pinned to the bottom over an opaque bar; rows scroll UNDER it (not an overlap), so the text check skips the bar (2026-11-21) -->
        <div class="wr-creator-foot" data-lint-skip><button type="button" class="wr-btn wr-big wr-primary" data-act="create">${icon('check')}<span><b>Set off</b><small class="wr-create-sub"></small></span></button></div>
      </div>
    </div>
  </section>`;
  const root = app.ui.firstElementChild;
  const nameIn = root.querySelector('input'), body = root.querySelector('.wr-tab-body'), canvas = root.querySelector('.wr-preview');
  nameIn.value = st.name;
  nameIn.addEventListener('input', () => { st.name = nameIn.value; sub(); });
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });

  // ---------------------------------------------------------- the live 3D Tabard hero
  const gearOf = cls => starterGear(data.items, cls);
  const refresh = () => {
    st.p = normalizePreset(st.p);
    try { preview?.setHero({ cls: st.cls, gear: gearOf(st.cls), preset: st.p }); } catch (e) { console.warn(e); }
    root.querySelector('.wr-stage-cls').textContent = `${CLASS_NAMES[st.cls]}`;
  };
  if (app.render?.createPreview) {
    app.render.createPreview(canvas, { data, quality: app.settings.quality }).then(p => {
      if (disposed) { p.dispose?.(); return; }
      preview = p; p.setAnim('idle'); refresh(); frame();
    }).catch(e => console.warn('[wyrmroad] preview', e?.message));
  }

  // ---------------------------------------------------------- rows
  const optRow = (key, label, list, cur, { note = '', disabled = false } = {}) => {
    const i = Math.max(0, list.findIndex(o => o[0] === cur));
    return `<div class="wr-row${disabled ? ' wr-row-off' : ''}" data-row="${key}">
      <span class="wr-row-label">${esc(label)}</span>
      <button type="button" class="wr-step" data-step="-1" aria-label="Previous ${esc(label)}" ${disabled ? 'disabled' : ''}>${icon('back')}</button>
      <button type="button" class="wr-row-value" data-list="${key}" ${disabled ? 'disabled' : ''}>${esc(disabled && note ? note : list[i][1])}</button>
      <button type="button" class="wr-step" data-step="1" aria-label="Next ${esc(label)}" ${disabled ? 'disabled' : ''}>${icon('next')}</button>
    </div>`;
  };
  const swatches = (key, label, list, cur) => `<div class="wr-row wr-row-swatch" data-row="${key}"><span class="wr-row-label">${esc(label)}</span>
    <div class="wr-swatches" role="radiogroup" aria-label="${esc(label)}">${list.map(([c, nm]) => `<button type="button" class="wr-swatch${c === cur ? ' on' : ''}" role="radio" aria-checked="${c === cur}" aria-label="${esc(nm)}" data-swatch="${key}" data-v="${c}" style="--sw:${c}"></button>`).join('')}</div></div>`;
  const toggle = (key, label, list, cur) => `<div class="wr-row" data-row="${key}"><span class="wr-row-label">${esc(label)}</span>
    <div class="wr-toggle">${list.map(([v, nm]) => `<button type="button" class="${v === cur ? 'on' : ''}" data-toggle="${key}" data-v="${v}" aria-pressed="${v === cur}">${esc(nm)}</button>`).join('')}</div></div>`;

  // the preset's fields, as rows (Tabard's FACE_OPTIONS ids and names; looks.js HAIR for the hair styles)
  const face = () => st.p.face;
  const marksNow = () => cleanMarks(face().marks);
  const markChoices = (m, i) => { const kind = v => MARK_KIND[v] || v, others = m.filter((_, j) => j !== i).map(kind); return F.extras.filter(([v]) => v === 'none' || v === m[i] || !others.includes(kind(v))); };
  const FIELDS = {
    body: { list: BODY, get: () => st.p.body, set: v => { st.p.body = v; if (v === 'female') face().beard = 'none'; }, label: 'Body' },
    skin: { list: F.skin, get: () => st.p.skin, set: v => { st.p.skin = v; }, label: 'Skin' },
    eyes: { list: F.eyes, get: () => face().eyes, set: v => { face().eyes = v; }, label: 'Eyes' },
    eyeColor: { list: F.eyeColor, get: () => face().eyeColor, set: v => { face().eyeColor = v; }, label: 'Eye colour' },
    brows: { list: F.brows, get: () => face().brows, set: v => { face().brows = v; }, label: 'Brows' },
    // up to three face marks (a second / third row once the one before is set; a row offers only marks whose kind the
    // others don't wear)
    ...Object.fromEntries([0, 1, 2].map(i => ['mark' + i, { get list() { return markChoices(marksNow(), i); }, get: () => marksNow()[i] || 'none',
      set: v => { const m = marksNow(); if (v === 'none') m.splice(i, 1); else m[i] = v; face().marks = cleanMarks(m); },
      label: ['Face marks', 'Second mark', 'Third mark'][i] }])),
    facialHair: { list: F.facialHair, get: () => face().beard, set: v => { face().beard = v; }, label: 'Beard' },
    paint: { list: F.paint, get: () => face().paint.id, set: v => { face().paint = { ...face().paint, id: v }; }, label: 'Face paint' },
    paintColor: { list: F.paintColor, get: () => face().paint.color, set: v => { face().paint = { ...face().paint, color: v }; }, label: 'Paint colour' },
    lips: { list: F.lips, get: () => face().lips, set: v => { face().lips = v; }, label: 'Lips' },
    eyePaint: { list: F.eyePaint, get: () => face().eyePaint.id, set: v => { face().eyePaint = { ...face().eyePaint, id: v }; }, label: 'Eye paint' },
    eyePaintColor: { list: F.eyePaintColor, get: () => face().eyePaint.color, set: v => { face().eyePaint = { ...face().eyePaint, color: v }; }, label: 'Eye paint colour' },
    age: { list: F.age, get: () => face().age, set: v => { face().age = v; }, label: 'Age' },
    hair: { list: HAIR, get: () => st.p.hair?.id || 'bald', set: v => { st.p.hair = { color: st.p.hair?.color || HAIR_COLOURS[1][0], id: v }; }, label: 'Style' },
    hairColor: { list: HAIR_COLOURS, get: () => st.p.hair?.color, set: v => { st.p.hair = { id: st.p.hair?.id || 'short', color: v }; }, label: 'Colour' },
    hairExtra: { list: F.hairExtra, get: () => st.p.hairExtra.id, set: v => { st.p.hairExtra = { ...st.p.hairExtra, id: v }; }, label: 'Hair extras' },
    hairExtraColor: { list: F.hairExtraColor, get: () => st.p.hairExtra.color, set: v => { st.p.hairExtra = { ...st.p.hairExtra, color: v }; }, label: 'Extras colour' },
  };

  /** The class's one spell: what it does at level 1, how it charges, what it gains with level (round 3). */
  function spellRow(C, s) {
    const S = rankedSpell(data.classes, C.spell, 1), ranks = data.classes.spellRanks?.[C.spell] || [];
    return `<li>${pic(C.spell)}<div><b>${esc(S.name)}</b><small>${esc(spellCharge(S, app.T))}</small><p>${esc(spellText(S, s.spell, s.spell))}</p>${ranks.length ? `<p class="wr-dim">${ranks.map(r => `Level ${n(r.level)}: ${esc(r.grow.replace(/^[^:]+: /, ''))}`).join(' · ')}</p>` : ''}</div></li>`;
  }
  /** Defend: block with a shield, else a dodge roll; then the upgrades this Defend gets by level. */
  function defendRows(C, s, block) {
    const first = block ? 'Hold to block: frontal blows are cut by most of their damage; block just as one lands to stagger the attacker.'
      : 'Tap to roll out of the way: nothing can hit you for a moment. Roll just as a blow lands and your next Light is a counter strike.';
    const ups = (C.kit?.defend || []).filter(k => k.on === (block ? 'block' : 'dodge') && !k.needs);
    return `<li>${pic(defendPic(block ? 'block' : 'dodge'), { fallback: block ? 'block' : 'dodge' })}<div><b>${block ? 'Block' : 'Dodge'}</b><small>From the start</small><p>${esc(first)}</p></div></li>`
      + ups.map(k => `<li>${pic(k.id, { fallback: k.kind })}<div><b>${esc(k.name)}</b><small>Level ${n(k.level)}</small><p>${esc(kitText(k, s.power))}</p></div></li>`).join('');
  }
  function classTab() {
    const C = data.classes.classes[st.cls], s = heroStats(data.classes, data.items, { cls: st.cls, level: 1, gear: gearOf(st.cls) });
    const g = gearOf(st.cls), block = BLOCK_KINDS.has(g.offhand ? baseOf(data.items, g.offhand)?.offKind : C.offhand);
    const kit = { cls: st.cls, level: 1, gear: g };
    return `<div class="wr-class-pick" role="radiogroup" aria-label="Class">${CLASS_ORDER.map(c => `<button type="button" class="wr-class-btn${c === st.cls ? ' on' : ''}" role="radio" aria-checked="${c === st.cls}" data-cls="${c}">${icon(CLASS_ICON[c])}<span>${CLASS_NAMES[c]}</span></button>`).join('')}</div>
      <div class="wr-class-detail">
        <p class="wr-class-line">${esc(C.line)}</p>
        <div class="wr-class-nums">
          <div><span>${icon('heart')}Health</span><b>${n(s.hp)}</b></div>
          <div><span>${icon('spell')}Spell power</span><b>${n(s.spell)}</b></div>
          <div><span>${icon('attack')}Power</span><b>${n(s.power)}</b></div>
          <div><span>${icon('block')}Defence</span><b>${n(s.def)}</b></div>
        </div>
        <h4>Starting gear</h4>
        <ul class="wr-class-kit">${['armour', 'weapon', 'offhand', 'trinket'].map(s => `<li${g[s] ? ` data-icon-base="${esc(g[s].base)}" data-icon-px="40"` : ''}>${icon(s)}<div><small>${esc(SLOT_NAMES[s])}</small><b>${g[s] ? esc(itemName(data.items, g[s])) : 'Found on the road'}</b><span>${esc(slotGives(data, kit, s))}</span></div></li>`).join('')}</ul>
        <p class="wr-class-note">${icon('info')}<span>Gear changes your buttons: an off hand decides Block or Dodge (shields, bucklers and ward foci block), and a trinket can change your spell or swap it for another.</span></p>
        <h4>Spell</h4>
        <ul class="wr-spell-list">${spellRow(C, s)}</ul>
        <h4>Defend: ${block ? 'Block' : 'Dodge'}</h4>
        <ul class="wr-spell-list">${defendRows(C, s, block)}</ul>
      </div>`;
  }
  /** The banner (Tabard heraldry): none, or one drawn from your hero's name; a new one on each tap; where it shows. */
  function bannerRows() {
    const has = !!st.p.banner;
    return `<div class="wr-row wr-row-banner" data-row="banner"><span class="wr-row-label">Banner</span>
        <canvas class="wr-banner-pic" width="60" height="72" aria-hidden="true"${has ? '' : ' hidden'}></canvas>
        <div class="wr-toggle"><button type="button" class="${has ? '' : 'on'}" data-banner="none" aria-pressed="${!has}">None</button>
        <button type="button" class="${has ? 'on' : ''}" data-banner="new" aria-pressed="${has}">${has ? 'Another' : 'Make one'}</button></div></div>`
      + (has ? `<div class="wr-row" data-row="bannerOn"><span class="wr-row-label">Shows on</span><div class="wr-toggle">${BANNER_ON.map(([v, nm]) => { const on = st.p.bannerOn.includes(v); return `<button type="button" class="${on ? 'on' : ''}" data-banner-on="${v}" aria-pressed="${on}">${nm}</button>`; }).join('')}</div></div>` : '');
  }
  function paintBannerPic() {
    const c = body.querySelector('.wr-banner-pic'); if (!c || !st.p.banner) return;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    try { paintBanner(g, st.p.banner, { x: 4, y: 2, w: c.width - 8, h: c.height - 4, shape: 'heater', shade: true }); } catch (e) { console.warn('[wyrmroad] banner', e?.message); }
  }
  function draw() {
    root.querySelectorAll('.wr-tab').forEach(t => { const on = t.dataset.tab === st.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    const fp = face();
    if (st.tab === 'class') { body.innerHTML = classTab(); app.render?.paintItemIcons(body, data); }   // (R5: the starting gear's own pictures)
    else if (st.tab === 'body') body.innerHTML = toggle('body', 'Body', BODY, st.p.body) + swatches('skin', 'Skin', F.skin, st.p.skin) + bannerRows();
    else if (st.tab === 'face') body.innerHTML = optRow('eyes', 'Eyes', F.eyes, fp.eyes) + swatches('eyeColor', 'Eye colour', F.eyeColor, fp.eyeColor) + optRow('brows', 'Brows', F.brows, fp.brows)
      + [0, 1, 2].filter(i => i <= marksNow().length).map(i => optRow('mark' + i, FIELDS['mark' + i].label, FIELDS['mark' + i].list, FIELDS['mark' + i].get())).join('')
      + optRow('facialHair', 'Beard', F.facialHair, fp.beard)
      + optRow('paint', 'Face paint', F.paint, fp.paint.id) + (fp.paint.id !== 'none' ? swatches('paintColor', 'Paint colour', F.paintColor, fp.paint.color) : '')
      + optRow('lips', 'Lips', F.lips, fp.lips)
      + optRow('eyePaint', 'Eye paint', F.eyePaint, fp.eyePaint.id) + (fp.eyePaint.id !== 'none' ? swatches('eyePaintColor', 'Eye paint colour', F.eyePaintColor, fp.eyePaint.color) : '')
      + optRow('age', 'Age', F.age, fp.age);
    else body.innerHTML = optRow('hair', 'Style', HAIR, FIELDS.hair.get()) + swatches('hairColor', 'Colour', HAIR_COLOURS, st.p.hair?.color)
      + optRow('hairExtra', 'Hair extras', F.hairExtra, st.p.hairExtra.id)
      + (st.p.hairExtra.id !== 'none' ? swatches('hairExtraColor', 'Extras colour', F.hairExtraColor, st.p.hairExtra.color) : '');
    paintBannerPic();
    sub();
  }
  const sub = () => { root.querySelector('.wr-create-sub').textContent = `${(st.name || '').trim() || 'Name your hero'} · ${CLASS_NAMES[st.cls]}`; };
  /** Face and Hair: the camera glides in to the head and shoulders, the hero faces you and stands still. Class and Body: the whole body turning. */
  function frame() {
    const close = st.tab === 'face' || st.tab === 'hair';
    root.querySelector('.wr-creator-stage').classList.toggle('wr-stage-close', close);
    const b = root.querySelector('[data-act="spin"]');
    b.setAttribute('aria-pressed', st.spin); b.classList.toggle('on', st.spin);
    if (!preview) return;
    preview.setFocus(close ? 'face' : 'body');
    preview.spin(st.spin);
    if (!st.spin) preview.setYaw(close ? 0.18 : 0.35);
  }
  function setField(key, v) { FIELDS[key].set(v); draw(); refresh(); }

  root.addEventListener('click', async e => {
    const t = e.target;
    const tab = t.closest('[data-tab]'); if (tab) { const was = st.tab; st.tab = tab.dataset.tab; app.audio.play('ui.tab'); if (was !== st.tab) st.spin = !(st.tab === 'face' || st.tab === 'hair'); draw(); frame(); root.querySelector('.wr-creator-panel').scrollTop = 0; return; }
    const cls = t.closest('[data-cls]');
    if (cls) { st.cls = cls.dataset.cls; app.audio.play('ui.click'); draw(); refresh(); return; }
    const stp = t.closest('[data-step]');
    if (stp) { const key = stp.closest('[data-row]').dataset.row, Fd = FIELDS[key], i = Fd.list.findIndex(o => o[0] === Fd.get()); setField(key, Fd.list[(i + +stp.dataset.step + Fd.list.length) % Fd.list.length][0]); return; }
    const sw = t.closest('[data-swatch]'); if (sw) return setField(sw.dataset.swatch, sw.dataset.v);
    const tg = t.closest('[data-toggle]'); if (tg) return setField(tg.dataset.toggle, tg.dataset.v);
    const bn = t.closest('[data-banner]');
    if (bn) {
      if (bn.dataset.banner === 'none') st.p.banner = null;
      else { st.bannerN++; st.p.banner = generateBanner(`${(st.name || 'hero').trim()} ${st.bannerN}`, { name: st.name }); }
      app.audio.play('ui.click'); draw(); refresh(); return;
    }
    const bo = t.closest('[data-banner-on]');
    if (bo) { const v = bo.dataset.bannerOn, on = st.p.bannerOn.includes(v); st.p.bannerOn = BANNER_SLOTS.filter(s => (s === v ? !on : st.p.bannerOn.includes(s))); app.audio.play('ui.click'); draw(); refresh(); return; }
    const ls = t.closest('[data-list]'); if (ls) return pickList(ls.dataset.list);
    const b = t.closest('[data-act], [data-back]'); if (!b) return;
    if (b.hasAttribute('data-back')) return app.go(app.save.heroes.length ? 'heroes' : 'title');
    switch (b.dataset.act) {
      case 'menu': app.openMenu(); break;
      case 'spin': st.spin = !st.spin; frame(); break;
      case 'random': { const { banner, bannerOn } = st.p; st.p = randomPreset(); st.p.banner = banner; st.p.bannerOn = bannerOn; app.audio.play('ui.click'); draw(); refresh(); break; }   // a new face keeps the banner
      case 'traveller': if (traveller) {
        st.p = normalizePreset({ ...traveller, slots: {} });   // its body, face, hair and banner over this class's clothes
        if (traveller.name) st.name = nameIn.value = traveller.name.slice(0, 16);
        app.audio.play('ui.click'); app.note(traveller.banner ? 'Your saved look, banner included.' : 'Your saved look.'); draw(); refresh(); sub();
      } break;
      case 'rname': st.name = nameIn.value = randomName(Math.random, [st.name]); sub(); break;
      case 'create': create(); break;
    }
  });
  function pickList(key) {
    const Fd = FIELDS[key];
    const sh = openSheet({ title: Fd.label, body: `<div class="wr-pick-grid">${Fd.list.map(([v, nm]) => `<button type="button" class="wr-pick${v === Fd.get() ? ' on' : ''}" data-v="${esc(v)}">${esc(nm)}</button>`).join('')}</div>` });
    sh.body.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; setField(key, b.dataset.v); sh.close(); });
    setTimeout(() => sh.body.querySelector('.on')?.focus({ preventScroll: true }), 40);
  }
  function create() {
    const name = (st.name || '').trim();
    if (!name) { nameIn.focus(); app.note('Give your hero a name first.'); return; }
    if (st.busy) return; st.busy = true;
    const h = newHero(data, { name, cls: st.cls, preset: normalizePreset({ ...st.p, slots: {} }) });
    app.save.heroes.push(h); app.save.lastHero = h.id; app.saveNow();
    writeTraveller(withLook(readTraveller(), h.preset));   // the next game (or the dressing room) offers this hero's looks
    app.audio.play('equip');
    if (opts.onDone) return opts.onDone(h);
    app.party = soloParty(h);
    app.go('map', { heroId: h.id, fresh: true });
  }
  root.querySelector('.wr-creator-stage').hidden = false;
  draw(); refresh();
  app.view.setChapter('millbrook'); app.view.scenic(true);
  setTimeout(() => root.querySelector('.wr-tab.on')?.focus({ preventScroll: true }), 40);
  return () => { disposed = true; preview?.dispose?.(); };
}
