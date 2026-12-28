// Dig and Haul windows: the ☰ menu, Settings, Graphics (game-standards 16.4: a preset, a switch per costly part, the
// frame-time readout) and How to play. Report a bug and Send a lag report are the UI Kit's own windows; What's new and
// Credits are the shared ones.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { SETTING_CHOICES, GFX_CHOICES } from '../save.js';
import { pieceText } from './hud.js';
import { W, G } from '../sim/defs.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { sound: { off: 'Off', soft: 'Soft', full: 'Full' }, quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', custom: 'Custom' }, fps: { 30: '30', 60: '60', 120: '120', 0: 'No limit' }, onoff: { false: 'Off', true: 'On' } };
const QUALITY_NOTES = { low: 'Plain light, no glow, few chips, a flat sky, fewer pixels. Everything you need to see is still drawn.', medium: 'Soft light, glows, the sky and its hills, bands in the rock.', high: 'Everything, with the sharpest rock and the most dust and chips.' };

export function openMenu(app) {
  const play = app.mode === 'play';
  const row = (act, ico, label, extra = '') => `<button type="button" class="dh-mrow" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'dh-menu',
    render(body) {
      const S = app.sim.S, lost = play && S.m.y >= G && !S.sig[S.m.y * W + S.m.x];
      body.innerHTML = `<div class="dh-mrows">
        ${play ? row('resume', 'play', 'Back to the claim') : ''}
        ${play ? row('hq', 'hq', 'HQ and upgrades') + row('map', 'map', 'The map') : ''}
        ${play ? row('recall', 'winch', 'Winch the machine home', `<em>${lost ? 'free' : `${fmt(Math.min(app.tuning.recallCost, S.hq.credits))} credits`}</em>`) : ''}
        ${row('board', 'trophy', 'Leaderboards')}
        ${row('help', 'help', 'How to play')}
        ${row('settings', 'settings', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="dh-dot" ${app.unread ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="dh-mpair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${play ? `<div class="dh-mpair">${row('export', 'save', 'Save to a file')}${row('import', 'load', 'Load a file')}</div>` : row('import', 'load', 'Load a claim from a file')}
        ${play ? row('title', 'home', 'Save and go to the title') : ''}
      </div>`;
      body.onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act; app.windows.find('menu')?.close(); if (act !== 'resume') app.act(act, { from: 'menu' }); };
    },
  });
}

const GFX = [
  ['light', 'Light', { plain: 'Plain', soft: 'Soft' }, 'Soft: a finer light map, and hot rock, crystal and starglass light the rock round them. Plain: the machine, lamps and relays only.'],
  ['glow', 'Glow', { false: 'Off', true: 'On' }, 'Lamps, relays, hot rock, the headlamp and HQ\'s lights shine round their edges.'],
  ['particles', 'Chips and dust', { few: 'Few', normal: 'Normal', many: 'Many' }, 'Chips from the drill, dust from falls, sparks from a blast.'],
  ['sky', 'Sky', { false: 'Off', true: 'On' }, 'Sun, clouds, far hills, trees that sway.'],
  ['detail', 'Bands in the rock', { false: 'Off', true: 'On' }, 'Wavy bands of strata across the whole cut.'],
  ['scale', 'Render scale', { 0.5: '50%', 0.75: '75%', 1: '100%' }, 'Fewer pixels drawn: a softer picture, quicker on a phone.'],
];
export function openGraphics(app) {
  const seg = (attr, values, names, cur) => `<div class="dh-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'dh-settings',
    render(body) {
      const s = app.settings, now = app.graphicsNow(), q = app.view.quality, eff = app.view.gfx;
      body.innerHTML = `
        <section class="dh-set"><h3>Preset</h3>${seg('data-preset', SETTING_CHOICES.quality, NAMES.quality, s.quality)}<p class="dh-dim">${s.quality === 'auto' ? `Auto picks for this device (now ${NAMES.quality[q]}) and steps down if frames get slow. ` : ''}${s.quality === 'custom' ? `Your switches below, on top of ${NAMES.quality[now.base]}.` : QUALITY_NOTES[q] || ''}</p></section>
        ${GFX.map(([k, label, names, note]) => `<section class="dh-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, GFX_CHOICES[k], names, eff[k])}<p class="dh-dim">${note}</p></section>`).join('')}
        <section class="dh-set"><h3>Frame rate limit</h3>${seg('data-fps', SETTING_CHOICES.fps, NAMES.fps, s.fps)}</section>
        <section class="dh-set"><h3>Show frame time</h3>${seg('data-ft', [false, true], NAMES.onoff, s.frameTime)}<p class="dh-dim">A small readout: the usual and the slow frame in milliseconds, how many pictures were drawn, and how many lumps are in the claim.</p></section>`;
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
  const seg = (key, values, names = NAMES[key]) => `<div class="dh-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.settings[key]) === String(v)}">${names[v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'dh-settings',
    render(body) {
      const s = app.settings, q = app.view.quality;
      body.innerHTML = `
        <section class="dh-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="dh-set"><h3>Mood drone</h3>${seg('music', [false, true], NAMES.onoff)}<p class="dh-dim">A low chord under the game that changes with the layer.</p></section>
        <section class="dh-set"><h3>Graphics</h3><p class="dh-dim">${NAMES.quality[s.quality]}${s.quality === 'auto' ? `: ${NAMES.quality[q]} on this device` : ''}. ${s.quality === 'custom' ? 'Your own switches.' : QUALITY_NOTES[q] || ''}</p><button type="button" class="dh-wide-btn" data-gfx>${icon('settings', 18)}<span>Graphics settings</span></button></section>
        <section class="dh-set"><h3>Screen shake</h3>${seg('shake', [false, true], NAMES.onoff)}<p class="dh-dim">When gravel falls, a charge goes off or the machine lands hard.</p></section>
        <section class="dh-set"><h3>Button hints</h3>${seg('hints', [false, true], NAMES.onoff)}<p class="dh-dim">The key or controller button on each button.</p></section>
        <section class="dh-set" data-lbset></section>`;
      app.lbui?.mountSettings(body.querySelector('[data-lbset]'));        // the leaderboard: join / leave, name, remove my scores (Leaderboard Kit)
      body.onclick = e => {
        if (e.target.closest('[data-gfx]')) { openGraphics(app); return; }
        const b = e.target.closest('[data-set]'); if (!b) return;
        const k = b.dataset.set, raw = b.dataset.v; app.setSetting(k, raw === 'true' ? true : raw === 'false' ? false : raw);
        app.windows.find('settings')?.render();
      };
    },
  });
}

/** How to play: the controls for the device in hand, how hauling works with the live numbers, each layer's trouble and
 *  its answer, then every piece with its picture (from the data, so it can never disagree with the game). */
export function openHelp(app) {
  const d = app.hud.dev, touch = d === 'touch', pad = d === 'pad', D = app.D, K = app.sim.K, T = app.tuning;
  const line = (ico, head, text) => `<li>${icon(ico, 22)}<div><b>${head}</b><span>${text}</span></div></li>`;
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'wide', cls: 'dh-help',
    render(body) {
      body.innerHTML = `<ul class="dh-helplist">
        ${line('drill', 'Dig', touch ? 'Push the stick into rock and the machine drills it. It moves a tile at a time.' : pad ? 'Push the left stick into rock and the machine drills it. It moves a tile at a time.' : 'Hold W, A, S or D (or the arrows) into rock and the machine drills it. It moves a tile at a time.')}
        ${line('up', 'Climb', `Up needs a ladder in the tile, or the thrusters. The machine can always hop one tile and hang for a moment: push up, then sideways, to climb a step.`)}
        ${line('coin', 'Lumps', 'Ore drops as lumps. The machine cannot pick them up: there is no bag. A lump pays only when it reaches a yellow intake at HQ.')}
        ${line('build', 'Build', touch ? 'Build opens the pieces, and the stick still drives. Tap a tile to place one; drag to lay a run (belts run the way you drag; a drag that starts on a belt turns every belt it crosses to the bar\'s way, free). Lay as I drive puts the picked piece down along the way you drive. The info button on each piece tells you all about it. Two fingers, or Move, pan and zoom.' : pad ? 'Y opens the pieces, and the left stick still drives: LB and RB pick one, the right stick moves the cursor, A places, X takes down, L3 lays the piece as you drive, R3 tells you all about it.' : 'B opens the pieces, and the keys still drive. Click to place, drag to lay a run (belts run the way you drag; a drag that starts on a belt turns every belt it crosses to the bar\'s way, free). L lays the piece as you drive, I tells you all about it. R turns a piece, X takes down, right-click takes down too.')}
        ${line('target', 'Look', `${touch ? 'Tap' : 'Click'} any tile or piece: what it is, how long it takes to drill, why a piece has stopped, its switches.`)}
        ${line('hq', 'HQ', 'Lumps pay credits and go into stock. Credits buy pieces; upgrades take credits and stock. Building HQ up opens the next tier.')}
      </ul>
      <h3 class="dh-h3">Getting it home</h3>
      <ul class="dh-rules">
        <li><b>Belts</b><span>${fmt(10 / K.val('beltspeed'), { decimals: 1 })} tiles a second, one lump per third of a tile. Feed one faster than that and lumps pile up and spill off it.</span></li>
        <li><b>Lifts</b><span>${K.val('buckets')} to a bucket, ${fmt(K.val('liftspeed'), { decimals: 1 })} tiles a second, as tall as you stack them. Lumps go in at the open bottom, or from a belt, chute or tube ending against its side at any height. A lift stops while the tile it tips into is full.</span></li>
        <li><b>Gravity is free</b><span>Lumps fall, and roll off each other. Dig so the ore drops onto your line, and use chutes to bring spills back to it.</span></li>
        <li><b>The signal</b><span>The machine cannot leave it and nothing runs outside it. A relay carries it ${fmt(K.val('relay'), { decimals: 1 })} tiles further, if it stands inside the signal itself.</span></li>
        <li><b>Taking down</b><span>A piece gives back its whole price, so move your line as often as you like.</span></li>
        <li><b>Rubble</b><span>Hard rock drops rubble, worth ${fmt(K.price(D.lumpId.rubble))}. It takes up the same room on a line as ore.</span></li>
      </ul>
      <h3 class="dh-h3">The layers</h3>
      <ul class="dh-rules">${D.layers.map(L => `<li><b>${esc(L.name)}, from ${fmt((L.from + 1) * 3)} m</b><span>${esc(L.problem)}</span></li>`).join('')}
        <li><b>Answers</b><span>Gravel falls as ${T.gravelLumps} rubble a tile: dig beside it, or sort the rubble out. Clay swallows a lying lump in ${fmt(T.mudTime)} s: put belts and chutes down first, or dig the clay floor out and lay platforms. Belts within 2 tiles of hot rock burn out in ${fmt(T.burnTime)} s: use chutes, platforms and tubes there, or steel belts. Heavy lumps need heavy buckets.</span></li>
      </ul>
      <h3 class="dh-h3">Pieces</h3>
      <ul class="dh-pieces">${D.pieces.map(p => `<li><img src="${app.hud.pic(p.key)}" alt="" width="44" height="44"><div><b>${esc(p.name)}</b><span>${esc(pieceText(app, p))} ${fmt(p.cost)} credits.${p.need ? ' An upgrade at HQ.' : ''}</span></div></li>`).join('')}</ul>`;
    },
  });
}
