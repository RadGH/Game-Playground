// Far Wilds — the windows behind ☰: the menu, Settings (sound, camera shake, Graphics, Controls), Graphics (game-standards
// §16.4: a preset and a switch per costly feature, the frame rate limit, render scale and the frame time readout, saved
// on this device), Controls (the UI Kit's key table, rebindable) and How to play. Report a bug and Send a lag report are
// the UI Kit's own windows; What's new and Credits the shared ones.
import { icon } from './icons.js';
import { esc } from '../../../../uikit/js/windows.js';
import { bindingTableHtml, wireBindingTable } from '../../../../uikit/js/rebind.js';

export const QUALITY_NAMES = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' };
const QUALITY_NOTES = {
  low: 'No sun shadows, no edge smoothing, lighter grass and clouds. Easiest on a phone.',
  medium: 'Sun shadows from trees and hills, smooth edges, fuller grass and clouds.',
  high: 'The sharpest picture and the finest clouds. For a computer.',
};
export const GFX = [
  ['shadows', 'Shadows', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'Real shadows from the sun: people, monsters, trees, rocks and buildings near you, the hills far off. Low (phones) a sharp map round you; Medium and High reach further and finer. Soft shadows under every body stay on at Off and at night. Changing it reloads the world (your hero is saved first).'],
  ['scale', 'Render scale', [[0.5, '50%'], [0.75, '75%'], [1, '100%']], 'Fewer pixels drawn: a softer picture, much faster on a phone.'],
  ['weather', 'Rain and snow', [[false, 'Off'], [true, 'On']], 'Rain, snow and the clouds of each ring\'s weather. Off keeps the sky clear (the weather still counts: monsters see less in fog, dust and snow).'],
  ['dust', 'Dust storms', [[false, 'Off'], [true, 'On']], 'Blown dust in the Red Breaks\' dust storms. One draw; off saves a little on a phone.'],
  ['spindrift', 'Blizzard spindrift', [[false, 'Off'], [true, 'On']], 'Driving snow in the High Cold\'s blizzards, on top of the snowfall.'],
  ['motes', 'Strange light', [[false, 'Off'], [true, 'On']], 'The drifting lights of the Far Wilds\' strange weather.'],
  ['lantern', 'Lantern light', [[false, 'Off'], [true, 'On']], 'Your lantern lights the people and monsters round you at night (one real light: the costliest switch here on a phone). Off: the ground round you still glows.'],
  ['townLights', 'Town lights', [[false, 'Off'], [true, 'On']], 'Lit windows and street lamps in the towns at night.'],
  ['debris', 'Debris', [[false, 'Off'], [true, 'On']], 'Chunks of stone, ice, bone and bark fly from big hits and bounce on the ground (one draw, a fixed number of pieces).'],
  ['marks', 'Ground marks', [[false, 'Off'], [true, 'On']], 'Scorch, frost, cracks and stains stay where spells land and fade over half a minute (one draw).'],
  ['tumble', 'Thrown bodies', [[false, 'Off'], [true, 'On']], 'Small monsters killed by a big blow are thrown, tumbling, and bounce where they land (up to six at once).'],
  ['hitStop', 'Hit pause', [[false, 'Off'], [true, 'On']], 'The world stops for a blink on your big hits and slows for a moment on an Ultimate. Off if it bothers you.'],
  ['shake', 'Camera shake', [[false, 'Off'], [true, 'On']], 'The camera shakes on big hits and blasts, and widens for a moment on an Ultimate. Same as Settings → Camera shake.'],
  ['monsters', 'Monsters awake at once', [[10, '10'], [18, '18'], [26, '26']], 'How many monsters move and fight near you at a time.'],
  ['fps', 'Frame rate limit', [[30, '30'], [60, '60'], [0, 'No limit']], 'Fewer frames a second keeps a phone cooler.'],
  ['frameTime', 'Show frame time', [[false, 'Off'], [true, 'On']], 'A small readout in the corner: the usual and the slow frame in milliseconds, draw calls and triangles.'],
];
export const GFX_DEFAULTS = { shadows: null, debris: true, marks: true, tumble: true, hitStop: true, scale: 1, weather: true, dust: true, spindrift: true, motes: true, lantern: true, townLights: true, monsters: 18, fps: 60, frameTime: false };

const row = (act, ico, label, extra = '') => `<button type="button" class="fw-row" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
const seg = (attr, values, names, cur) => `<div class="fw-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v]}</button>`).join('')}</div>`;

export function openMenu(app) {
  const inPlay = app.mode === 'play';
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'fw-menu',
    render(body) {
      body.innerHTML = `<div class="fw-rows">
        ${inPlay ? row('resume', 'play', 'Back to the wilds') + row('bag', 'bag', 'Bag and gear') + row('loadout', 'skill', 'Your spells') + row('map', 'map', 'Map') + `<div class="fw-row-pair">${row('portal', 'portal', app.base?.atHome() && app.char.fw.portal ? 'Portal back' : 'Portal home')}${row('base', 'home', 'Your base')}</div>` + `<div class="fw-row-pair">${row('skills', 'glide', 'Travel skills')}${row('artifacts', 'relic', 'Artifacts')}</div>` + row('companions', 'paw', 'Companions') + `<div class="fw-row-pair">${row('materials', 'herb', 'Materials')}${row('collection', 'set', 'Collection')}</div>` : ''}
        ${inPlay ? row('season', 'spark', `Season: ${app.seasons?.theme?.name || ''}`, app.seasons ? `<em class="fw-row-sub">${app.seasons.total} points</em>` : '') : ''}
        <div class="fw-row-pair">${row('achievements', 'trophy', 'Achievements')}${row('leaderboard', 'board', 'Leaderboards')}</div>
        ${row('help', 'skill', 'How to play')}
        ${row('settings', 'gear', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="fw-dot" ${app.unread() > 0 ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="fw-row-pair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${inPlay ? row('title', 'home', 'Save and go to the title') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (['resume', 'title', 'bag', 'map', 'loadout', 'achievements', 'leaderboard', 'skills', 'artifacts', 'companions', 'materials', 'collection', 'season', 'base', 'portal'].includes(act)) app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act, { from: 'menu' });
      };
    },
  });
}

export function openSettings(app) {
  const s = app.settings;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'fw-settings',
    render(body) {
      const q = app.quality;
      body.innerHTML = `
        <section class="fw-set"><h3>Sound</h3>${seg('data-sound', [true, false], { true: 'On', false: 'Off' }, s.sound)}</section>
        <section class="fw-set"><h3>Camera shake</h3>${seg('data-shake', [true, false], { true: 'On', false: 'Off' }, s.shake)}</section>
        <section class="fw-set"><h3>Graphics</h3><p class="fw-dim">${QUALITY_NAMES[s.quality]}${s.quality === 'auto' ? ` (${QUALITY_NAMES[q]} on this device)` : ''}. ${QUALITY_NOTES[q] || ''}</p><button type="button" class="uk-btn" data-open="graphics">Graphics settings</button></section>
        <section class="fw-set"><h3>Controls</h3><p class="fw-dim">Keys, mouse and controller buttons.</p><button type="button" class="uk-btn" data-open="controls">Controls</button></section>
        <section class="fw-set" data-lbset></section>`;
      app.boards?.mountSettings(body.querySelector('[data-lbset]'));        // C1: the leaderboard: join / leave, name, Remove my scores, Privacy & data (Leaderboard Kit)
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.open === 'graphics') { openGraphics(app); return; }
        if (b.dataset.open === 'controls') { openControls(app); return; }
        if (b.dataset.sound) app.setSetting('sound', b.dataset.sound === 'true');
        if (b.dataset.shake) app.setSetting('shake', b.dataset.shake === 'true');
        app.windows.find('settings')?.render();
      };
    },
  });
}

export function openGraphics(app) {
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'fw-settings',
    render(body) {
      const s = app.settings, g = { ...GFX_DEFAULTS, ...s.gfx, shake: s.shake !== false };
      const q = app.quality;
      body.innerHTML = `
        <section class="fw-set"><h3>Preset</h3>${seg('data-preset', ['auto', 'low', 'medium', 'high'], QUALITY_NAMES, s.quality)}
          <p class="fw-dim">${s.quality === 'auto' ? `Auto picks for this device: ${QUALITY_NAMES[q]}. ` : ''}${QUALITY_NOTES[s.quality === 'auto' ? q : s.quality]}${app.mode === 'play' ? ' A new preset reloads the world (your hero is saved first).' : ''}</p></section>
        ${GFX.filter(([k]) => app.D.sky?.dayNight !== false || !['lantern', 'townLights'].includes(k)).map(([k, label, names, note]) => `<section class="fw-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, names.map(n => n[0]), Object.fromEntries(names.map(n => [String(n[0]), n[1]])), g[k])}<p class="fw-dim">${note}</p></section>`).join('')}`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.preset) { app.setSetting('quality', b.dataset.preset); return; }
        if (b.dataset.g) {
          const k = b.dataset.g, raw = b.dataset.v;
          const v = raw === 'true' ? true : raw === 'false' ? false : Number.isNaN(Number(raw)) ? raw : Number(raw);
          if (k === 'shake') { app.setSetting('shake', v); app.windows.find('graphics')?.render(); return; }
          app.setSetting('gfx', { ...GFX_DEFAULTS, ...app.settings.gfx, [k]: v });
          app.windows.find('graphics')?.render();
        }
      };
    },
  });
}

export function openControls(app) {
  const B = app.B;
  return app.windows.open({
    id: 'controls', title: 'Controls', size: 'narrow', cls: 'fw-settings fw-controls',
    render(body) {
      const b = app.controls.bindings;
      body.innerHTML = `<p class="fw-dim">On a phone: the stick on the left, Attack, Skill, Jump and Dodge on the right; drag anywhere else to turn the camera. With a mouse: drag with the middle button to turn the camera.</p>
        ${bindingTableHtml({ B, bindings: b, prefix: 'uk' })}`;
      wireBindingTable(body, { B, bindings: b, onChange: () => { B.save(b); app.controls.reload(); app.windows.find('controls')?.render(); } });
    },
  });
}

export function openHelp(app) {
  const d = app.controls.state.device, touch = d === 'touch', pad = d === 'pad';
  const line = (ico, head, text) => `<li>${icon(ico, 24)}<div><b>${head}</b><span>${text}</span></div></li>`;
  const L = app.char ? app.play?.loadout : null;
  const name = id => (id && app.rules.spells[id]?.base?.name) || '';
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'narrow', cls: 'fw-help',
    render(body) {
      body.innerHTML = `<ul class="fw-helplist">
        ${line('attack', 'Attack', `${touch ? 'Tap' : pad ? 'Press X' : 'Click (or J)'} to swing. The third swing in a row is your finisher${L ? ` (${esc(name(L.finisher))})` : ''}. Hold it for a heavy blow.`)}
        ${line('skill', 'Skill', `${touch ? 'Tap' : pad ? 'Press Y' : 'Right-click (or K)'} for ${L ? esc(name(L.tap)) : 'your quick spell'} at the nearest foe. Hold to aim ${L ? esc(name(L.hold)) : 'your big spell'}${touch ? ' (drag off the button)' : pad ? ' with the right stick' : ' at the cursor'}, let go to cast: it lands where you put the mark, even if you walk on.`)}
        ${line('flask', 'Mana', 'Spells are held back by mana and cast time, not by waits. Every blow with your weapon gives mana back, and a kill gives more.')}
        ${line('dodge', 'Dodge', `${touch ? 'Tap Dodge' : pad ? 'Press LB' : 'Shift (or L)'}: a quick move nothing can hit, in your class's own style.`)}
        ${line('ult', 'Ultimate', `Fills as you fight. When it is full its button shows${touch ? '' : pad ? ' (RB)' : ' (R)'}${L ? `: ${esc(name(L.ult))}` : ''}.`)}
        ${line('skull', 'Danger', 'The further from Hearthstead, the stronger the monsters. Their level is over their heads.')}
        ${line('bag', 'Loot', 'Walk over gold and gear to pick it up. Open the bag to wear it.')}
        ${line('talk', 'Towns', `Every town has a Combat, a Magic and a Faith trainer (change class, learn talents), a smith who buys what you carry, an inn and a bounty board. ${touch ? 'The Use button' : pad ? 'B' : 'F'} talks to whoever is in reach.`)}
        ${line('stone', 'Waystones', 'Touch a waystone to light it. From any lit stone you can travel to another, and change which spells sit on your buttons.')}
        ${line('glide', 'Jump and glide', `Run off a ledge and you fall; ${touch ? 'the Jump button' : pad ? 'A' : 'Space'} jumps, and jumps far when you run at a drop. In the air the same button opens your glider: steer with the ${touch ? 'stick' : pad ? 'left stick' : 'keys'}, and rising air at the foot of cliffs lifts you. Press it again to fold the glider.`)}
        ${line('climb', 'Climb', 'Jump against a cliff or a wall climbs it. Push into the wall to go up, away from it to let go. Your stamina shows over your head.')}
        ${line('swim', 'Swim and sail', 'Deep water takes your breath: get to the shore before it runs out. Rowing boats wait on lake and sea shores: Use gets in and goes ashore.')}
        ${line('paw', 'Animals', 'Every wild animal has a favourite food that grows near it or drops from monsters. Carry some, walk up and Use to feed it: it is yours. Mounts are ridden with Use, each with its own skill.')}
        ${line('ride', 'Riding', `The stable master in any town sells a horse from level ${app.D.travel.stable.level}. ${touch ? 'The Mount button' : pad ? 'D-pad down' : 'G'} calls it from anywhere, and gets you off again.`)}
        ${line('relic', 'Artifacts and skills', 'Gliding, climbing, swimming, sailing and riding get better as you use them (☰ Travel skills). An artifact on high ground in every ring adds to them for good.')}
        ${line('trophy', 'Achievements', 'Earned on this device for every hero. Some open things: slay a dragon and the Dragon Knight class opens.')}
      </ul>`;
    },
  });
}
