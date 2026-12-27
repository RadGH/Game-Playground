// Mine Town windows: the ☰ menu, Settings, Graphics (game-standards 16.4: a preset, a switch per costly part, the
// frame-time readout) and How to play. Report a bug and Send a lag report are the UI Kit's own windows; What's new and
// Credits are the shared ones.
import { icon } from './icons.js';
import { SETTING_CHOICES, GFX_CHOICES } from '../save.js';
import { structText, costText } from './hud.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { sound: { off: 'Off', soft: 'Soft', full: 'Full' }, quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', custom: 'Custom' }, fps: { 30: '30', 60: '60', 120: '120', 0: 'No limit' }, onoff: { false: 'Off', true: 'On' } };
const QUALITY_NOTES = { low: 'Plain light, few flying bits, no sky detail, fewer pixels. Everything you need to see is still drawn.', medium: 'Soft light, glows, water that moves, the sky and the town\'s people.', high: 'Everything, with the most dust and sparks.' };

export function openMenu(app) {
  const play = app.mode === 'play';
  const row = (act, ico, label, extra = '') => `<button type="button" class="mt-mrow" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'mt-menu',
    render(body) {
      body.innerHTML = `<div class="mt-mrows">
        ${play ? row('resume', 'play', 'Back to the mine') : ''}
        ${play ? row('town', 'town', 'The town') + row('map', 'map', 'The map') : ''}
        ${row('help', 'help', 'How to play')}
        ${row('settings', 'settings', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="mt-dot" ${app.unread ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="mt-mpair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${play ? `<div class="mt-mpair">${row('export', 'save', 'Save to a file')}${row('import', 'load', 'Load a file')}</div>` : row('import', 'load', 'Load a mine from a file')}
        ${play ? row('title', 'home', 'Save and go to the title') : ''}
      </div>`;
      body.onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act; app.windows.find('menu')?.close(); if (act !== 'resume') app.act(act, { from: 'menu' }); };
    },
  });
}

const GFX = [
  ['light', 'Light', { plain: 'Plain', soft: 'Soft' }, 'Soft blends the light between tiles; Plain lights each tile whole.'],
  ['glow', 'Glow', { false: 'Off', true: 'On' }, 'Lamps, lava, crystals and lit windows shine round their edges.'],
  ['particles', 'Dust and chips', { few: 'Few', normal: 'Normal', many: 'Many' }, 'Chips from the pick, dust from falls, smoke and sparks.'],
  ['water', 'Moving water and lava', { false: 'Off', true: 'On' }, 'Ripples on water, bubbles in lava.'],
  ['detail', 'Rock edges', { false: 'Off', true: 'On' }, 'Shaded, ragged edges where rock meets open ground.'],
  ['sky', 'Sky', { false: 'Off', true: 'On' }, 'Sun, moon, stars, clouds and the far hills.'],
  ['life', 'Town life', { false: 'Off', true: 'On' }, 'People on the street and smoke from chimneys.'],
  ['scale', 'Render scale', { 0.5: '50%', 0.75: '75%', 1: '100%' }, 'Fewer pixels drawn: a softer picture, quicker on a phone.'],
];
export function openGraphics(app) {
  const seg = (attr, values, names, cur) => `<div class="mt-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'mt-settings',
    render(body) {
      const s = app.settings, now = app.graphicsNow(), q = app.view.quality, eff = app.view.gfx;
      body.innerHTML = `
        <section class="mt-set"><h3>Preset</h3>${seg('data-preset', SETTING_CHOICES.quality, NAMES.quality, s.quality)}<p class="mt-dim">${s.quality === 'auto' ? `Auto picks for this device (now ${NAMES.quality[q]}) and steps down if frames get slow. ` : ''}${s.quality === 'custom' ? `Your switches below, on top of ${NAMES.quality[now.base]}.` : QUALITY_NOTES[q] || ''}</p></section>
        ${GFX.map(([k, label, names, note]) => `<section class="mt-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, GFX_CHOICES[k], names, eff[k])}<p class="mt-dim">${note}</p></section>`).join('')}
        <section class="mt-set"><h3>Frame rate limit</h3>${seg('data-fps', SETTING_CHOICES.fps, NAMES.fps, s.fps)}</section>
        <section class="mt-set"><h3>Show frame time</h3>${seg('data-ft', [false, true], NAMES.onoff, s.frameTime)}<p class="mt-dim">A small readout: the usual and the slow frame in milliseconds, and how many pictures were drawn.</p></section>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.preset) app.setSetting('quality', b.dataset.preset);
        else if (b.dataset.g) { const k = b.dataset.g, raw = b.dataset.v, v = raw === 'true' ? true : raw === 'false' ? false : k === 'scale' ? Number(raw) : raw; app.settings.gfx = s.quality === 'custom' ? { ...s.gfx, base: s.gfx.base || q, [k]: v } : { base: q, [k]: v }; app.setSetting('quality', 'custom'); }
        else if (b.dataset.fps) app.setSetting('fps', Number(b.dataset.fps));
        else if (b.dataset.ft) app.setSetting('frameTime', b.dataset.ft === 'true');
        else return;
        app.windows.find('graphics')?.render();
      };
    },
  });
}

export function openSettings(app) {
  const seg = (key, values, names = NAMES[key]) => `<div class="mt-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.settings[key]) === String(v)}">${names[v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'mt-settings',
    render(body) {
      const s = app.settings, q = app.view.quality;
      body.innerHTML = `
        <section class="mt-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="mt-set"><h3>Graphics</h3><p class="mt-dim">${NAMES.quality[s.quality]}${s.quality === 'auto' ? `: ${NAMES.quality[q]} on this device` : ''}. ${s.quality === 'custom' ? 'Your own switches.' : QUALITY_NOTES[q] || ''}</p><button type="button" class="mt-wide-btn" data-gfx>${icon('settings', 18)}<span>Graphics settings</span></button></section>
        <section class="mt-set"><h3>Screen shake</h3>${seg('shake', [false, true], NAMES.onoff)}<p class="mt-dim">When rock falls, something blasts or the miner lands hard.</p></section>
        <section class="mt-set"><h3>Button hints</h3>${seg('hints', [false, true], NAMES.onoff)}<p class="mt-dim">The key or controller button on each button.</p></section>`;
      body.onclick = e => {
        if (e.target.closest('[data-gfx]')) { openGraphics(app); return; }
        const b = e.target.closest('[data-set]'); if (!b) return;
        const k = b.dataset.set, raw = b.dataset.v; app.setSetting(k, raw === 'true' ? true : raw === 'false' ? false : raw);
        app.windows.find('settings')?.render();
      };
    },
  });
}

/** How to play: the controls for the device in hand, the hazards with their tells and answers, then every structure
 *  with its numbers (from the data, so it can never disagree with the game). */
export function openHelp(app) {
  const d = app.hud.dev, touch = d === 'touch', pad = d === 'pad', D = app.D;
  const line = (ico, head, text) => `<li>${icon(ico, 22)}<div><b>${head}</b><span>${text}</span></div></li>`;
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'wide', cls: 'mt-help',
    render(body) {
      const rock = k => D.rocks.find(r => r && r.key === k);
      body.innerHTML = `<ul class="mt-helplist">
        ${line('depth', 'Dig', touch ? 'Push the stick into rock: down, sideways or up. Tap a tile beside the miner to dig just that one.' : pad ? 'Push the left stick into rock: down, sideways or up.' : 'Hold A, D, S or W (or the arrows) into rock. Click a tile beside the miner to dig just that one.')}
        ${line('bag', 'Carry', `Walk over lumps to pick them up. ${touch ? 'Drop' : pad ? 'X' : 'Space'} empties the bag where you stand. Walk into the depot in the yard to hand everything in.`)}
        ${line('turn', 'Get about', `He walks, steps up one tile and climbs ladders. He cannot jump. Lay ladders, ride a hoist, or cut steps: ${touch || pad ? 'push the stick up and sideways together' : 'hold W and A or D together'} and he digs a stair and climbs it.`)}
        ${line('build', 'Build', touch ? 'Build opens the pieces. Tap or drag where a piece goes; two fingers move and zoom the picture.' : pad ? 'Y opens the pieces: LB and RB pick one, the right stick moves the cursor, A places, X removes.' : 'B opens the pieces. Click or drag where one goes; R turns it, X removes, right-click removes too.')}
        ${line('info', 'Look', touch ? 'Tap any tile to see what it is: the rock, how long it takes to dig, how a machine is doing.' : 'Click any tile to see what it is: the rock, how long it takes to dig, how a machine is doing.')}
        ${line('town', 'The town', 'Orders pay best. Projects put up buildings that unlock new pieces, works and outfitting. Four of them open the next era.')}
      </ul>
      <h3 class="mt-h3">Lumps</h3>
      <p class="mt-p">A lump is a real thing: it falls, lies in heaps (${app.tuning.pileCap} to a tile, then it spills sideways) and rides whatever it lands in. Gravity is free haulage: dig so that ore falls toward the foot of the hoist.</p>
      <h3 class="mt-h3">Hazards</h3>
      <ul class="mt-rules">
        <li><b>Soft roof</b><span>Soil spans ${rock('soil').span} tiles, clay ${rock('clay').span}, shale ${rock('shale').span}, rubble ${rock('rubble').span}. Wider than that it cracks and creaks for some seconds, then falls. A timber prop under it holds it.</span></li>
        <li><b>Gravel</b><span>Falls the moment it is undercut.</span></li>
        <li><b>Water</b><span>Damp, dripping rock has water behind it. It runs to the lowest place. A pump with a pipe to the surface fills the town's tank.</span></li>
        <li><b>Gas</b><span>Stained rock has gas behind it. It rises, and a flame (a torch, a candle lamp, a steam engine) sets it off. A way to the sky, a fan, lanterns and the safety lamp deal with it.</span></li>
        <li><b>Heat</b><span>Below ${Math.round(app.tuning.heatFrom * 2)} m the rock is hot: a heat bar fills and the miner slows until he cools. Coolers, heat gear and standing in water help.</span></li>
        <li><b>Lava</b><span>Glowing rock has lava behind it. Water turns it to obsidian.</span></li>
      </ul>
      <p class="mt-p">Nothing kills the miner. A fall of rock or a blast knocks him down for a moment and spills half his bag.</p>
      <h3 class="mt-h3">Pieces</h3>
      <ul class="mt-pieces">${D.structs.map(s => `<li><img src="${app.hud.pic(s.key)}" alt="" width="40" height="40"><div><b>${esc(s.name)}</b><span>${esc(structText(app, s))} ${esc(costText(app, s.cost))}.${s.need ? ` Comes with the ${esc(D.project[s.need].name)}.` : ''}</span></div></li>`).join('')}</ul>`;
    },
  });
}
