// Hero creator (its own screen — lessons rule 13): the live 3D hero (wearing the class's starter kit) stays in view on
// phone and desktop; beside/below it a name with a random-name button, then four tabs of ‹ › rows — Class (the four
// classes with their numbers, their one spell and their Defend), Face, Hair, Body. Tapping a row's value opens the whole list. Works by
// mouse, thumb, keyboard and controller (the pad walks the buttons). Starting points: Oddhaven creator.js + design.js
// (rows, tabs, body always visible) and Tumblefair editor.js (character visible on phones).
import { heroStats, starterGear, baseOf } from '../sim/items.js';
import { icon } from './icons.js';
import { esc, CLASS_NAMES, spellText, spellCharge, kitText, itemName, holdLine } from './text.js';
import { rankedSpell } from '../sim/spells.js';
import { LOOK, randomLook, randomName, classLook } from './looks.js';
import { newHero } from '../save.js';
import { readTraveller, writeTraveller, withLook, cleanMarks, MARK_KIND } from '../../../../avatar-3d/tabard/js/preset.js';
import { lookFromPreset, presetFromLook } from '../render/tabard-look.js';
import { soloParty } from './party.js';
import { openSheet } from './kit.js';
import { hp as n } from '../../../../shared/format.js';

const CLASS_ORDER = ['vanguard', 'duelist', 'arcanist', 'warden'];
const CLASS_ICON = { vanguard: 'heavy', duelist: 'hundred_cuts', arcanist: 'fire_bolt', warden: 'block' };
const TABS = [['class', 'Class'], ['face', 'Face'], ['hair', 'Hair'], ['body', 'Body']];

export function creatorScreen(app, opts = {}) {
  const { data } = app;
  const st = { cls: opts.cls || 'vanguard', tab: 'class', name: randomName(Math.random, app.save.heroes.map(h => h.name)), look: null, spin: true };
  st.look = randomLook(data.classes, st.cls);
  let preview = null, disposed = false;
  // the traveller kept by the Tabard dressing room or another game on this site (avatar-3d/tabard/js/preset.js)
  const traveller = readTraveller();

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

  // ---------------------------------------------------------- the live 3D hero
  const gearOf = cls => starterGear(data.items, cls);
  const refresh = () => { try { preview?.setLook(st.look, st.cls, gearOf(st.cls)); } catch (e) { console.warn(e); } root.querySelector('.wr-stage-cls').textContent = `${CLASS_NAMES[st.cls]}`; };
  if (app.render?.createPreview) {
    // High detail (settings.models 'hd'): the Tabard hero, with its own face and hair layers (every row below changes it)
    app.render.createPreview(canvas, { data, quality: app.settings.quality, models: app.settings.models === 'hd' ? 'hd' : 'legacy' }).then(p => {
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
    <div class="wr-swatches" role="radiogroup" aria-label="${esc(label)}">${list.map(([c, n]) => `<button type="button" class="wr-swatch${c === cur ? ' on' : ''}" role="radio" aria-checked="${c === cur}" aria-label="${esc(n)}" data-swatch="${key}" data-v="${c}" style="--sw:${c}"></button>`).join('')}</div></div>`;
  const toggle = (key, label, list, cur, { note = '', disabled = false } = {}) => `<div class="wr-row${disabled ? ' wr-row-off' : ''}" data-row="${key}"><span class="wr-row-label">${esc(label)}</span>
    <div class="wr-toggle">${list.map(([v, n]) => `<button type="button" class="${v === cur ? 'on' : ''}" data-toggle="${key}" data-v="${v}" aria-pressed="${v === cur}" ${disabled ? 'disabled' : ''}>${esc(n)}</button>`).join('')}</div>${disabled && note ? `<span class="wr-row-note">${esc(note)}</span>` : ''}</div>`;

  const marksNow = () => cleanMarks(Array.isArray(st.look.extras?.list) ? st.look.extras.list : st.look.extras?.id);
  const markChoices = (m, i) => { const kind = v => MARK_KIND[v] || v, others = m.filter((_, j) => j !== i).map(kind); return LOOK.extras.filter(([v]) => v === 'none' || v === m[i] || !others.includes(kind(v))); };
  const FIELDS = {
    eyes: { list: LOOK.eyes, get: () => st.look.eyes.id, set: v => { st.look.eyes.id = v; }, label: 'Eyes' },
    brows: { list: LOOK.brows, get: () => st.look.brows.id, set: v => { st.look.brows.id = v; }, label: 'Brows' },
    // Tabard O16a: up to three face marks (a second / third row once the one before is set; a row offers only marks whose
    // kind the others don't wear), face paint + colour, lips, eye paint + colour, age
    ...Object.fromEntries([0, 1, 2].map(i => ['mark' + i, { get list() { return markChoices(marksNow(), i); }, get: () => marksNow()[i] || 'none',
      set: v => { const m = marksNow(); if (v === 'none') m.splice(i, 1); else m[i] = v; const c = cleanMarks(m); st.look.extras = { id: c[0] || 'none', ...(c.length > 1 ? { list: c } : {}) }; },
      label: ['Face marks', 'Second mark', 'Third mark'][i] }])),
    paint: { list: LOOK.paint, get: () => st.look.paint?.id || 'none', set: v => { if (v === 'none') delete st.look.paint; else st.look.paint = { color: LOOK.paintColor[0][0], ...(st.look.paint || {}), id: v }; }, label: 'Face paint' },
    paintColor: { list: LOOK.paintColor, get: () => st.look.paint?.color, set: v => { st.look.paint = { ...st.look.paint, color: v }; }, label: 'Paint colour' },
    lips: { list: LOOK.lips, get: () => st.look.lips?.color || 'none', set: v => { if (v === 'none') delete st.look.lips; else st.look.lips = { color: v }; }, label: 'Lips' },
    eyePaint: { list: LOOK.eyePaint, get: () => st.look.eyePaint?.id || 'none', set: v => { if (v === 'none') delete st.look.eyePaint; else st.look.eyePaint = { color: LOOK.eyePaintColor[0][0], ...(st.look.eyePaint || {}), id: v }; }, label: 'Eye paint' },
    eyePaintColor: { list: LOOK.eyePaintColor, get: () => st.look.eyePaint?.color, set: v => { st.look.eyePaint = { ...st.look.eyePaint, color: v }; }, label: 'Eye paint colour' },
    age: { list: LOOK.age, get: () => st.look.age?.id || 'none', set: v => { if (v === 'none') delete st.look.age; else st.look.age = { id: v }; }, label: 'Age' },
    facialHair: { list: LOOK.facialHair, get: () => st.look.facialHair.id, set: v => { st.look.facialHair.id = v; }, label: 'Beard' },
    hair: { list: LOOK.hair, get: () => st.look.hair.id, set: v => { st.look.hair.id = v; }, label: 'Style' },
    skin: { list: LOOK.skin, get: () => st.look.skin.color, set: v => { st.look.skin.color = v; st.look.body.skin = v; }, label: 'Skin' },
    eyeColor: { list: LOOK.eyeColor, get: () => st.look.eyes.color, set: v => { st.look.eyes.color = v; }, label: 'Eye colour' },
    hairColor: { list: LOOK.hairColor, get: () => st.look.hair.color, set: v => { st.look.hair.color = v; }, label: 'Colour' },
    hairExtra: { list: LOOK.hairExtra, get: () => st.look.hairExtra?.id || 'none', set: v => { st.look.hairExtra = { color: LOOK.hairExtraColor[0][0], ...(st.look.hairExtra || {}), id: v }; }, label: 'Hair extras' },
    hairExtraColor: { list: LOOK.hairExtraColor, get: () => st.look.hairExtra?.color, set: v => { st.look.hairExtra = { id: 'none', ...(st.look.hairExtra || {}), color: v }; }, label: 'Extras colour' },
    // the form alone shapes the body (masculine flat, feminine round — js/render/actors.js bodyShape): no separate chest row
    form: { list: LOOK.form, get: () => st.look.body.form, set: v => { st.look.body.form = v; delete st.look.body.chestSize; }, label: 'Body form' },
  };

  /** The class's one spell: what it does at level 1, how it charges, what it gains with level (round 3). */
  function spellRow(C, s) {
    const S = rankedSpell(data.classes, C.spell, 1), ranks = data.classes.spellRanks?.[C.spell] || [];
    return `<li>${icon(C.spell)}<div><b>${esc(S.name)}</b><small>${esc(spellCharge(S, app.T))}</small><p>${esc(spellText(S, s.spell, s.spell))}</p>${ranks.length ? `<p class="wr-dim">${ranks.map(r => `Level ${n(r.level)}: ${esc(r.grow.replace(/^[^:]+: /, ''))}`).join(' · ')}</p>` : ''}</div></li>`;
  }
  /** Defend: block with a shield, else a dodge roll; then the upgrades this Defend gets by level. */
  function defendRows(C, s, block) {
    const first = block ? 'Hold to block: frontal blows are cut by most of their damage; block just as one lands to stagger the attacker.'
      : 'Tap to roll out of the way: nothing can hit you for a moment. Roll just as a blow lands and your next Light is a counter strike.';
    const ups = (C.kit?.defend || []).filter(k => k.on === (block ? 'block' : 'dodge') && !k.needs);
    return `<li>${icon(block ? 'block' : 'dodge')}<div><b>${block ? 'Block' : 'Dodge'}</b><small>From the start</small><p>${esc(first)}</p></div></li>`
      + ups.map(k => `<li>${icon(k.kind)}<div><b>${esc(k.name)}</b><small>Level ${n(k.level)}</small><p>${esc(kitText(k, s.power))}</p></div></li>`).join('');
  }
  function classTab() {
    const C = data.classes.classes[st.cls], s = heroStats(data.classes, data.items, { cls: st.cls, level: 1, gear: gearOf(st.cls) });
    const g = gearOf(st.cls), block = (g.offhand ? baseOf(data.items, g.offhand)?.offKind : C.offhand) === 'shield';
    return `<div class="wr-class-pick" role="radiogroup" aria-label="Class">${CLASS_ORDER.map(c => `<button type="button" class="wr-class-btn${c === st.cls ? ' on' : ''}" role="radio" aria-checked="${c === st.cls}" data-cls="${c}">${icon(CLASS_ICON[c])}<span>${CLASS_NAMES[c]}</span></button>`).join('')}</div>
      <div class="wr-class-detail">
        <p class="wr-class-line">${esc(C.line)}</p>
        <div class="wr-class-nums">
          <div><span>${icon('heart')}Health</span><b>${n(s.hp)}</b></div>
          <div><span>${icon('spell')}Spell power</span><b>${n(s.spell)}</b></div>
          <div><span>${icon('attack')}Power</span><b>${n(s.power)}</b></div>
          <div><span>${icon('block')}Defence</span><b>${n(s.def)}</b></div>
        </div>
        <p class="wr-class-gear">${icon('weapon')}<span>${esc(itemName(data.items, g.weapon))} · ${esc(holdLine(data.items, g.weapon))}${g.offhand ? ` + ${esc(itemName(data.items, g.offhand))}` : ''}</span></p>
        <h4>Spell</h4>
        <ul class="wr-spell-list">${spellRow(C, s)}</ul>
        <h4>Defend: ${block ? 'Block' : 'Dodge'}</h4>
        <ul class="wr-spell-list">${defendRows(C, s, block)}</ul>
      </div>`;
  }
  function draw() {
    root.querySelectorAll('.wr-tab').forEach(t => { const on = t.dataset.tab === st.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    if (st.tab === 'class') body.innerHTML = classTab();
    else if (st.tab === 'face') body.innerHTML = swatches('skin', 'Skin', LOOK.skin, st.look.skin.color) + optRow('eyes', 'Eyes', LOOK.eyes, st.look.eyes.id)
      + swatches('eyeColor', 'Eye colour', LOOK.eyeColor, st.look.eyes.color) + optRow('brows', 'Brows', LOOK.brows, st.look.brows.id)
      + [0, 1, 2].filter(i => i <= marksNow().length).map(i => optRow('mark' + i, FIELDS['mark' + i].label, FIELDS['mark' + i].list, FIELDS['mark' + i].get())).join('')
      + optRow('facialHair', 'Beard', LOOK.facialHair, st.look.facialHair.id)
      + optRow('paint', 'Face paint', LOOK.paint, FIELDS.paint.get()) + (st.look.paint?.id ? swatches('paintColor', 'Paint colour', LOOK.paintColor, st.look.paint.color) : '')
      + optRow('lips', 'Lips', LOOK.lips, FIELDS.lips.get())
      + optRow('eyePaint', 'Eye paint', LOOK.eyePaint, FIELDS.eyePaint.get()) + (st.look.eyePaint?.id ? swatches('eyePaintColor', 'Eye paint colour', LOOK.eyePaintColor, st.look.eyePaint.color) : '')
      + optRow('age', 'Age', LOOK.age, FIELDS.age.get());
    else if (st.tab === 'hair') body.innerHTML = optRow('hair', 'Style', LOOK.hair, st.look.hair.id) + swatches('hairColor', 'Colour', LOOK.hairColor, st.look.hair.color)
      + optRow('hairExtra', 'Hair extras', LOOK.hairExtra, st.look.hairExtra?.id || 'none')
      + (st.look.hairExtra?.id && st.look.hairExtra.id !== 'none' ? swatches('hairExtraColor', 'Extras colour', LOOK.hairExtraColor, st.look.hairExtra.color) : '');
    else body.innerHTML = toggle('form', 'Body form', LOOK.form, st.look.body.form);
    sub();
  }
  const sub = () => { root.querySelector('.wr-create-sub').textContent = `${(st.name || '').trim() || 'Name your hero'} · ${CLASS_NAMES[st.cls]}`; };
  /** Face and Hair: the hero faces you, still, framed on the head and shoulders. Class and Body: the whole body turning. */
  function frame() {
    const close = st.tab === 'face' || st.tab === 'hair';
    root.querySelector('.wr-creator-stage').classList.toggle('wr-stage-close', close);
    const b = root.querySelector('[data-act="spin"]');
    b.setAttribute('aria-pressed', st.spin); b.classList.toggle('on', st.spin);
    if (!preview) return;
    preview.spin(st.spin);
    if (!st.spin) preview.setYaw(close ? 0.18 : 0.35);
  }
  function setField(key, v) { FIELDS[key].set(v); draw(); refresh(); }

  root.addEventListener('click', async e => {
    const t = e.target;
    const tab = t.closest('[data-tab]'); if (tab) { const was = st.tab; st.tab = tab.dataset.tab; app.audio.play('ui.tab'); if (was !== st.tab) st.spin = !(st.tab === 'face' || st.tab === 'hair'); draw(); frame(); root.querySelector('.wr-creator-panel').scrollTop = 0; return; }
    const cls = t.closest('[data-cls]');
    if (cls) { st.cls = cls.dataset.cls; st.look.body.build = data.classes.classes[st.cls].look.body?.build; app.audio.play('ui.click'); draw(); refresh(); return; }
    const stp = t.closest('[data-step]');
    if (stp) { const key = stp.closest('[data-row]').dataset.row, F = FIELDS[key], i = F.list.findIndex(o => o[0] === F.get()); setField(key, F.list[(i + +stp.dataset.step + F.list.length) % F.list.length][0]); return; }
    const sw = t.closest('[data-swatch]'); if (sw) return setField(sw.dataset.swatch, sw.dataset.v);
    const tg = t.closest('[data-toggle]'); if (tg) return setField(tg.dataset.toggle, tg.dataset.v);
    const ls = t.closest('[data-list]'); if (ls) return pickList(ls.dataset.list);
    const b = t.closest('[data-act], [data-back]'); if (!b) return;
    if (b.hasAttribute('data-back')) return app.go(app.save.heroes.length ? 'heroes' : 'title');
    switch (b.dataset.act) {
      case 'menu': app.openMenu(); break;
      case 'spin': st.spin = !st.spin; frame(); break;
      case 'random': { const { banner, bannerOn } = st.look; st.look = randomLook(data.classes, st.cls); if (banner) Object.assign(st.look, { banner, bannerOn }); app.audio.play('ui.click'); draw(); refresh(); break; }   // a new face keeps the banner
      case 'traveller': if (traveller) {
        st.look = lookFromPreset(traveller, randomLook(data.classes, st.cls));   // its body, face, hair and banner over this class's clothes
        if (traveller.name) st.name = nameIn.value = traveller.name.slice(0, 16);
        app.audio.play('ui.click'); app.note(traveller.banner ? 'Your saved look, banner included.' : 'Your saved look.'); draw(); refresh(); sub();
      } break;
      case 'rname': st.name = nameIn.value = randomName(Math.random, [st.name]); sub(); break;
      case 'create': create(); break;
    }
  });
  function pickList(key) {
    const F = FIELDS[key];
    const sh = openSheet({ title: F.label, body: `<div class="wr-pick-grid">${F.list.map(([v, n]) => `<button type="button" class="wr-pick${v === F.get() ? ' on' : ''}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div>` });
    sh.body.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; setField(key, b.dataset.v); sh.close(); });
    setTimeout(() => sh.body.querySelector('.on')?.focus({ preventScroll: true }), 40);
  }
  async function create() {
    const name = (st.name || '').trim();
    if (!name) { nameIn.focus(); app.note('Give your hero a name first.'); return; }
    if (st.busy) return; st.busy = true;
    // the hero's looks as a Tabard preset, with the Tabard items its Chibi parts are drawn with (when that data loads)
    const kit = await import('../render/hd.js').then(m => m.loadHdKit()).catch(() => null);
    const preset = presetFromLook(kit?.H || null, st.look, kit ? { items: { items: kit.H.items } } : null);
    const h = newHero(data, { name, cls: st.cls, look: st.look, preset });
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
