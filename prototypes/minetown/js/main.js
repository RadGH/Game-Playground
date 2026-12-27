// Mine Town: start-up, the frame loop and the game round the simulation: the title, digging and building input,
// what happened this step turned into pictures, sound and words, the windows, saving. Rules live in js/sim (pure,
// fixed-step), the picture in js/render, screens in js/ui. Plan: docs/PLAN.md.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { ask, tell } from '../../../shared/dialog.js';
import { fmt } from '../../../shared/format.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { createSim, DT } from './sim/sim.js';
import { buildDefs, W, H, G, N, YARD } from './sim/defs.js';
import { createView } from './render/view.js';
import { dayOf } from './render/town.js';
import { createHud } from './ui/hud.js';
import { openMenu, openSettings, openGraphics, openHelp } from './ui/menu.js';
import { openTown, openMap, townSig } from './ui/townui.js';
import { nextGoal } from './ui/goals.js';
import { icon } from './ui/icons.js';
import { createInput } from './input.js';
import { createAudio } from './audio/audio.js';
import { createSaves, exportText, importText } from './save.js';

const BUILD = 'r0';
const THEME = { bg: '#14110e', shade: 'rgba(10, 8, 6, .66)', panel: '#241d17', panel2: '#30271f', line: '#4a3d30', ink: '#f3ead8', dim: '#b5a68f', accent: '#ffb547', accentInk: '#1d1200',
  good: '#7de69a', bad: '#ff7a62', focus: '#8fd3ff', radius: '14px', font: "'Barlow', system-ui, sans-serif", head: "'Barlow Condensed', 'Barlow', system-ui, sans-serif" };
const coarse = matchMedia('(pointer: coarse)').matches;
const app = { mode: 'boot', build: { on: false, tool: null, dir: 1, cat: 'way', hand: false }, cursor: -1, unread: 0, sim: null, frames: [], banners: [] };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => { console.error(err); const t = document.getElementById('boot-text'); if (t) t.textContent = 'Mine Town could not start on this browser.'; });

async function boot() {
  stopPageZoom(); applyTheme(THEME);
  const say = t => { const el = document.getElementById('boot-text'); if (el) el.textContent = t; };
  const get = name => fetch(new URL(`../data/${name}`, import.meta.url)).then(r => r.json());
  const [materials, structures, town] = await Promise.all([get('materials.json'), get('structures.json'), get('town.json')]);
  const data = app.data = { materials, structures, town };
  const T = app.tuning = await loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'minetown' });
  app.D = buildDefs(data);
  app.saves = createSaves(); app.settings = app.saves.settings();
  app.persist = () => app.saves.writeSettings(app.settings);

  say('Painting the rock');
  await new Promise(r => setTimeout(r, 30));
  const canvas = document.getElementById('view');
  let hud = null;
  const view = app.view = createView(canvas, { D: app.D, reserve: () => hud?.reserve() || { top: 0, bottom: 0 } });
  const lag = app.lag = createLagMeter(app, { renderer: null });
  const audio = app.audio = createAudio(app);
  const windows = app.windows = createWindows({ closeIcon: '×' });
  // a toast never sits over an open window (lessons rule 15): it waits and shows once the window is closed
  const rawToast = createToasts(), waiting = [];
  const toast = app.toast = (text, kind = '', ms) => { if (app.overlay && app.overlay()) { if (!waiting.some(w => w[0] === text)) waiting.push([text, kind, ms]); if (waiting.length > 4) waiting.shift(); } else rawToast(text, kind, ms); };
  const flushToasts = () => { if (waiting.length && !app.overlay()) { const w = waiting.shift(); rawToast(w[0], w[1], w[2]); } };
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'minetown' });
  const credits = createCredits({ game: 'minetown', made: 'Mine Town by Radley Sustaire, built with Claude. Every rock, machine, building and the miner are painted in code; sound from the Sound Lab.' });
  const reporter = createReporter({ game: 'minetown', context: () => ({ build: BUILD, mode: app.mode, state: eyeState(), settings: app.settings, quality: view.quality, lag: lag.summary() }) });
  app.overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = app.overlay(); uiRoot.toggleAttribute('inert', on); if (on) uiRoot.setAttribute('aria-hidden', 'true'); else uiRoot.removeAttribute('aria-hidden'); document.body.classList.toggle('mt-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });

  // ---- the mine: the saved one, or a fresh one behind the title
  const startSim = (save, seed = null) => { const sim = app.sim = createSim({ data, tuning: T, seed: seed ?? (Math.random() * 4294967296) >>> 0, save }); view.setSim(sim); app.build.on = false; app.build.tool = null; view.ghost = null; app.dirty = false; return sim; };
  startSim(app.saves.game());
  hud = app.hud = createHud(app);
  const input = app.input = createInput({ canvas, app });
  app.onDevice = d => { hud.setDevice(d); if (windows.find('help')) windows.find('help').render(); };
  news.onUnread(n => { app.unread = n; hud.newsDot(n); });

  // ---- settings
  const autoQuality = () => app.autoQuality || (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high');
  const startQuality = () => { const q = app.settings.quality; return q === 'auto' ? autoQuality() : q === 'custom' ? app.settings.gfx.base || autoQuality() : q; };
  app.graphicsNow = () => (app.settings.quality === 'custom' ? { ...app.settings.gfx, base: startQuality() } : { base: startQuality() });
  let gfxSig = '';
  const applySettings = () => { const s = app.settings, g = app.graphicsNow(), sig = JSON.stringify(g); if (sig !== gfxSig) { gfxSig = sig; view.setGraphics(g); } hud.frameTime(!!s.frameTime); view.shakeOn = !!s.shake; document.body.classList.toggle('mt-nohints', !s.hints); audio.setVolume(); };
  app.setSetting = (k, v) => { app.settings[k] = v; if (k === 'quality') app.autoQuality = null; if (k === 'sound' && v !== 'off') audio.unlock(); applySettings(); app.persist(); };
  applySettings();
  view.cam.zoom = app.settings.zoom || (coarse ? 44 : 54);
  app.zoomed = () => { app.settings.zoom = Math.round(view.cam.zoom); clearTimeout(app.zoomT); app.zoomT = setTimeout(app.persist, 800); };

  // ---- saving
  const saveGame = () => { if (!app.sim) return false; const g = app.sim.serialize(); g.at = Date.now(); app.dirty = false; return app.saves.writeGame(g); };
  app.saveGame = saveGame;
  /** Said once on this device (a first-time hint), then never again. */
  const once = (key, text, kind = '', ms = 5200) => { if (app.settings.told[key]) return; app.settings.told[key] = 1; app.persist(); toast(text, kind, ms); };
  const banner = (head, text) => { app.banners.push({ head, text }); };
  function showBanner() {
    if (!app.banners.length || app.overlay() || document.querySelector('.mt-banner')) return;
    const b = app.banners.shift(), el = document.createElement('div'); el.className = 'mt-banner'; el.innerHTML = `<b></b><span></span>`; el.firstChild.textContent = b.head; el.lastChild.textContent = b.text;
    document.body.append(el); setTimeout(() => el.classList.add('out'), 4200); setTimeout(() => el.remove(), 5000);
  }

  // ---- what happened in a step: the picture, the sound, the words
  function onEvents(evs) {
    if (!evs.length) return;
    view.events(evs); audio.events(evs, app.D);
    const D = app.D, K = app.sim.K, dev = hud.dev;
    for (const e of evs) switch (e.type) {
      case 'dug': case 'placed': case 'removed': case 'cavein': case 'blast': case 'built': case 'upgraded': case 'coins': case 'deliver': case 'made': app.dirty = true; break;
      default: break;
    }
    for (const e of evs) switch (e.type) {
      case 'toohard': { const r = D.rocks[e.rock], need = D.upgrade.pick.levels.find(l => l.hard >= r.hard - 1); toast(`${r.name} is too hard for the ${K.lvl('pick').name.toLowerCase()}.${need ? ` The ${need.name.toLowerCase()} cuts it (Town, Outfitter).` : ''}`, 'bad', 4200); break; }
      case 'slowrock': toast(`${D.rocks[e.rock].name}: slow going with the ${K.lvl('pick').name.toLowerCase()}. A better pick cuts it properly.`, '', 4200); break;
      case 'dug': if (e.by === 'miner' && app.sim.S.stats.deepest >= 2) once('ladders', `To get back up: lay ladders (${dev === 'touch' ? 'Build' : dev === 'pad' ? 'Y' : 'B'}), or ${dev === 'keys' || dev === 'mouse' ? 'hold W and A or D together' : 'push the stick up and sideways'} to cut steps.`, '', 8000); break;
      case 'bagfull': once('bagfull', 'The bag is full. Climb out and walk into the depot in the yard.', '', 5200); break;
      case 'creak': once('creak', `The roof is creaking. Put a timber prop under it (${dev === 'touch' ? 'Build' : dev === 'pad' ? 'Y' : 'B'}, then Ways).`, 'bad', 7000); break;
      case 'cavein': once('cavein', 'A fall of rock. Props stop the next one.', 'bad', 5000); break;
      case 'canary': toast('The canary is upset: gas is near. Keep flames away from it.', 'bad', 5000); break;
      case 'overheat': toast('Too hot: the miner slows until he cools. Go up, stand in water, or build a cooler.', 'bad', 5000); break;
      case 'knock': once('knock', 'Knocked down: half the bag is on the floor.', 'bad', 5000); break;
      case 'blast': if (e.gas) once('gasblast', 'Gas, set off by a flame. Stained rock has gas behind it: lanterns and the safety lamp are safe, a way to the sky lets it out.', 'bad', 9000); break;
      case 'nofuel': toast('An engine is out of coal.', 'bad', 4000); break;
      case 'newgood': if (D.good[e.key].ore || D.good[e.key].made) toast(`First ${D.good[e.key].name.toLowerCase()} in the yard: ${fmt(K.price(e.key))} coins each.`, 'good', 3600); break;
      case 'coins': view.float(`+${fmt(e.n)}`, view.cam.x, view.cam.y - 3, '#ffd76a'); break;
      case 'upgraded': toast(`${D.upgrade[e.key].name}: ${D.upgrade[e.key].levels[e.lv].name}`, 'good', 3200); break;
      case 'built': { const p = D.project[e.key]; if (p.era) banner(D.town.eras[p.era - 1].name, D.town.eras[p.era - 1].text); else if (p.end) banner('The Beacon is lit', 'The whole valley can see it. The town is finished; the mine is yours.'); else toast(`${p.name} built. ${p.gives || ''}`, 'good', 5200); break; }
      case 'cartlost': toast('A cart lost its rail. Its price is back in the yard.', '', 3600); break;
      case 'wreck': if (e.why !== 'blast' || e.st) once('wreck', 'Something you built was wrecked. Falls, blasts and lava do that.', 'bad', 5000); break;
      case 'drop': if (e.n) view.float(`${e.n} dropped`, app.sim.S.miner.x, app.sim.S.miner.y - 1.2, '#f3ead8'); break;
      case 'shatter': once('shatter', 'Quartz shatters if it falls 4 tiles. Chutes, belts and buckets carry it whole.', 'bad', 7000); break;
      default: break;
    }
  }
  /** The first time each hazard is a few tiles away, say what the stain on the rock means (nothing bites unannounced). */
  function nearHazards() {
    const S = app.sim.S, mc = app.sim.minerCell(), mx = mc % W, my = (mc / W) | 0; let gas = false, water = false, lava = false;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = mx + dx, y = my + dy; if (x < 0 || y < G || x >= W || y >= H) continue; const c = y * W + x; if (S.gas[c] >= 2) gas = true; if (S.fluid[c] >= 4) { if (S.ftype[c] === 1) water = true; else lava = true; } }
    if (gas) once('gasnear', app.sim.K.lvl('lamp').flame ? 'Stained rock: gas behind it. A flame sets it off, and your candle is one. Go round it, or come back with the safety lamp.' : 'Stained rock: gas behind it. Torches and steam engines would set it off.', 'bad', 9000);
    if (water) once('waternear', 'Damp, dripping rock: water behind it. Break through and it runs down into your workings.', '', 8000);
    if (lava) once('lavanear', 'Glowing rock: lava behind it. Keep clear, or bring water to it.', 'bad', 8000);
  }
  /** Play on at full speed (tests): the events reach the picture and the HUD as in play. */
  app.advance = (seconds, mx = 0, my = 0) => { const S = app.sim; S.setInput(mx, my); for (let i = 0; i < seconds * 30; i++) { view.capture(); onEvents(S.step()); } S.setInput(0, 0); };

  // ---- building
  const tools = () => app.D.structs.filter(s => s.cat === app.build.cat && app.sim.K.unlocked(s.key)).map(s => s.key);
  app.paintLine = () => app.build.tool === 'remove' || !!app.D.struct[app.build.tool]?.line;
  app.hover = c => {
    const B = app.build; app.cursor = c;
    if (!B.on || !B.tool || c < 0) { view.ghost = null; hud.tip(); return; }
    if (B.tool === 'remove') view.ghost = { key: null, c, dir: 1, ok: false, why: '' };
    else { const r = app.sim.K.canPlace(B.tool, c); view.ghost = { key: B.tool, c, dir: tipDir(B.tool, c), ok: r.ok, why: r.why }; }
    hud.tip();
  };
  /** A hoist beside the depot tips toward it without being told. */
  const tipDir = (key, c) => { const S = app.sim.S; if (!app.D.struct[key]?.hoist) return app.build.dir; return S.struct[c + 1] === 30 ? 1 : S.struct[c - 1] === 30 ? -1 : app.build.dir; };
  let whyAt = 0;
  app.buildAt = (c, how) => {
    const B = app.build; if (c < 0 || !B.tool) return false;
    if (B.tool === 'remove') return app.removeAt(c, how === 'drag');
    const r = app.sim.K.canPlace(B.tool, c);
    if (!r.ok) { if (how !== 'drag' && r.why && performance.now() - whyAt > 900) { whyAt = performance.now(); toast(r.why, 'bad', 2600); } app.hover(c); return false; }
    app.sim.act('place', B.tool, c, tipDir(B.tool, c)); app.hover(c); return true;
  };
  app.removeAt = (c, quiet = false) => { const name = app.sim.act('remove', c); if (name && !quiet) view.float(`${name} removed`, (c % W) + 0.5, ((c / W) | 0) + 0.2, '#f3ead8'); if (hud.cardCell === c) hud.inspect(-1); return !!name; };
  app.tapCell = c => {
    if (c < 0) return;
    const S = app.sim.S, mc = app.sim.minerCell(), dx = (c % W) - (mc % W), dy = ((c / W) | 0) - ((mc / W) | 0);
    if (!app.build.on && S.tile[c] !== 0 && Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && S.seen[c]) { view.follow(); app.sim.act('digAt', c); hud.inspect(-1); return; }
    hud.inspect(hud.cardCell === c ? -1 : c);
  };
  app.moveCursor = (dx, dy) => { let c = app.cursor >= 0 ? app.cursor : app.sim.minerCell(); const x = Math.max(0, Math.min(W - 1, (c % W) + dx)), y = Math.max(0, Math.min(H - 1, ((c / W) | 0) + dy)); c = y * W + x; view.cam.free = true; view.cam.x += (x + 0.5 - view.cam.x) * 0.5; view.cam.y += (y + 0.5 - view.cam.y) * 0.5; if (app.build.tool) app.hover(c); else { app.cursor = c; hud.inspect(c); } };
  app.afterTownAct = () => { hud.sig = ''; hud.traySig = ''; };

  // ---- moving between screens, and every button
  app.go = mode => { app.mode = mode; hud.show(mode); view.resize(); if (mode === 'play') { view.follow(); hud.sig = ''; hud.setDevice(input.device === 'mouse' && coarse ? 'touch' : input.device); } };
  const inPlay = () => app.mode === 'play' && !app.overlay();
  const setBuild = on => { const B = app.build; B.on = on; if (!on) { B.tool = null; B.hand = false; view.ghost = null; } else { hud.inspect(-1); if (!tools().length) B.cat = 'way'; } hud.traySig = ''; hud.tray(); };
  app.act = (name, d = {}) => {
    audio.unlock();
    switch (name) {
      case 'back': if (app.overlay()) return false; if (hud.cardCell >= 0) { hud.inspect(-1); return true; } if (app.build.on) { if (app.build.tool) { app.build.tool = null; view.ghost = null; hud.traySig = ''; hud.tray(); } else setBuild(false); return true; } return app.act('menu', d);
      case 'menu': if (d.from === 'key' && app.overlay()) return false; if (windows.count()) { windows.closeAll(); return true; } if (document.querySelector(SHARED_DIALOGS)) return false; audio.tick(); openMenu(app); return true;
      case 'help': return openHelp(app);
      case 'settings': return openSettings(app);
      case 'graphics': return openGraphics(app);
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': return openReport({ reporter, open: windows.open, sendIcon: icon('bug', 18) });
      case 'lag': return openLagReport({ reporter, lag, open: windows.open, renderer: null, settings: { ...app.settings, qualityNow: view.quality, canvas: `${canvas.width}x${canvas.height}`, zoom: Math.round(view.cam.zoom) }, frameCap: app.settings.fps, extra: () => ({ draws: view.draws, particles: view.parts.length, lumps: app.sim.S.items.length }) });
      case 'continue': audio.tick(); app.go('play'); return true;
      case 'newgame': {
        const fresh = () => { app.saves.clearGame(); startSim(null, d.seed ?? null); app.go('play'); saveGame(); };   // (d.seed: a test asks for a known world)
        if (!app.saves.game()) { audio.tick(); fresh(); return true; }
        return ask({ title: 'Start a new mine?', text: 'The mine you have now is replaced. Save it to a file first (☰, Save to a file) if you want to keep it.', ok: 'Start again', cancel: 'Keep my mine', danger: true }).then(y => { if (y) fresh(); });
      }
      case 'title': saveGame(); windows.closeAll(); setBuild(false); app.go('title'); return true;
      case 'export': { saveGame(); const g = app.saves.game(); if (!g) return false; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText(g)], { type: 'application/json' })); a.download = `mine-town-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Saved to a file in your downloads', 'good'); return true; }
      case 'import': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; const g = importText(await f.text()); if (!g) { tell({ title: 'That file is not a mine', text: 'Pick a file saved from Mine Town (☰, Save to a file).' }); return; } const y = !app.saves.game() || await ask({ title: 'Load this mine?', text: 'It replaces the mine on this device.', ok: 'Load it', cancel: 'Cancel', danger: true }); if (!y) return; try { startSim(g); saveGame(); app.go('play'); toast('Mine loaded', 'good'); } catch (err) { console.error(err); startSim(app.saves.game()); tell({ title: 'That file could not be loaded', text: 'It may be from a newer version of the game.' }); } }; inp.click(); return true; }
      default: break;
    }
    if (app.mode !== 'play') return false;
    switch (name) {
      case 'town': windows.find('menu')?.close(); audio.tick(); return openTown(app, d.tab || windows.find('town')?.tab || nextGoal(app.sim).tab || 'orders');
      case 'map': audio.tick(); return openMap(app);
      case 'goal': { const g = nextGoal(app.sim, hud.dev); if (g.tab) return openTown(app, g.tab); toast(g.sub, '', 4200); return true; }
      case 'inspectClose': hud.inspect(-1); return true;
      case 'removeAt': return app.removeAt(d.c);
      case 'flip': case 'force': { const ok = app.sim.act(name, d.c); hud.cardSig = ''; return ok; }
      case 'filter': { const ok = app.sim.act('filter', d.c, d.good); hud.cardSig = ''; return ok; }
      default: break;
    }
    if (!inPlay()) return false;
    const B = app.build;
    switch (name) {
      case 'drop': view.follow(); return app.sim.act('drop');
      case 'use': view.follow(); return app.sim.act('use');
      case 'centre': view.follow(); hud.sig = ''; return true;
      case 'zoomin': view.zoomBy(1.2); app.zoomed(); return true;
      case 'zoomout': view.zoomBy(1 / 1.2); app.zoomed(); return true;
      case 'build': audio.tick(); setBuild(!B.on); return true;
      case 'cat': B.cat = d.key; B.tool = null; view.ghost = null; hud.traySig = ''; hud.tray(); return true;
      case 'tool': { if (!B.on) setBuild(true); const def = app.D.struct[d.key]; if (!def) return false; if (!app.sim.K.unlocked(d.key)) { toast(`${def.name} comes with the ${app.D.project[def.need].name} (Town, Projects).`, '', 3600); return false; } B.tool = B.tool === d.key ? null : d.key; B.hand = false; hud.inspect(-1); if (app.cursor >= 0 && hud.dev !== 'touch') app.hover(app.cursor); else view.ghost = null; hud.traySig = ''; hud.tray(); return true; }
      case 'turn': { if (!B.on) return false; B.dir = -B.dir; if (app.cursor >= 0) app.hover(app.cursor); hud.traySig = ''; hud.tray(); return true; }
      case 'removeTool': { if (!B.on) setBuild(true); B.tool = B.tool === 'remove' ? null : 'remove'; B.hand = false; view.ghost = null; hud.traySig = ''; hud.tray(); return true; }
      case 'hand': B.hand = !B.hand; hud.traySig = ''; hud.tray(); return true;
      case 'padA': return B.on ? app.buildAt(app.cursor >= 0 ? app.cursor : app.sim.minerCell(), 'tap') : app.act('use');
      case 'padX': return B.on ? app.removeAt(app.cursor) : app.act('drop');
      case 'padLB': case 'padRB': { if (!B.on) return app.act(name === 'padRB' ? 'zoomin' : 'zoomout'); const all = app.D.structs.filter(s => app.sim.K.unlocked(s.key)), i = all.findIndex(s => s.key === B.tool), nx = all[(i + (name === 'padRB' ? 1 : all.length - 1) + (i < 0 && name === 'padLB' ? 1 : 0)) % all.length]; B.cat = nx.cat; B.tool = nx.key; app.hover(app.cursor >= 0 ? app.cursor : app.sim.minerCell()); hud.traySig = ''; hud.tray(); return true; }
      default: return false;
    }
  };
  addEventListener('pointerdown', () => audio.unlock(), true);
  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, busy: () => inPlay(), back: () => { const w = windows.top(); if (w) { w.close(); return true; } return false; } });
  tunePanel({ game: 'minetown', tuning: T });
  document.addEventListener('visibilitychange', () => { audio.hush(document.hidden); if (document.hidden && app.mode === 'play') saveGame(); });
  addEventListener('pagehide', () => { if (app.mode === 'play') saveGame(); });
  addEventListener('resize', () => view.resize());

  // ---- frames: the simulation at a fixed 30 a second, drawn between its steps
  let last = performance.now(), acc = 0, slowSince = 0, saveAt = last, uiAt = 0, ftAt = 0;
  const recent = [];
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = app.mode !== 'play' ? 30 : app.settings.fps || 1000;
    if (now - last < 1000 / cap - 3) { lag.skip(); return; }
    const raw = now - last, dt = Math.min(0.1, Math.max(0.001, raw / 1000)); last = now;
    lag.begin(now);
    const S = app.sim;
    input.frame(dt);
    if (app.mode === 'play' && !document.hidden) {
      S.setInput(input.mx, input.my);
      if (input.mx || input.my) view.follow();
      acc += dt; let n = 0;
      while (acc >= DT && n < 5) { view.capture(); onEvents(S.step()); acc -= DT; n++; }
      if (n === 5) acc = 0;
      hud.update();
      if (now - uiAt > 200) { uiAt = now; hud.tray(); hud.card(); const w = windows.find('town'); if (w) { const s = townSig(app); if (s !== w.data.sig) { if (w.data.sig != null) w.render(); w.data.sig = s; } } showBanner(); flushToasts(); nearHazards(); const m = S.S.miner; audio.bed(Math.floor(m.y) - G, dayOf(S.S.time, T.dayLength).night, true); }
      if (now - saveAt > 20000) { saveAt = now; if (app.dirty || S.S.tick % 3 === 0) saveGame(); }
    } else if (now - uiAt > 500) { uiAt = now; audio.bed(0, 0, false); }
    lag.mid();
    view.draw(app.mode === 'play' ? Math.min(1, acc / DT) : 1, dt);
    lag.end();
    if (app.settings.frameTime && now - ftAt > 500) { ftAt = now; const s = lag.summary(); hud.setFrameText(`${fmt(s.frameMs?.median ?? raw, { decimals: 1 })} ms usual · ${fmt(s.frameMs?.p95 ?? raw, { decimals: 1 })} ms slow · ${view.draws} pictures · ${view.parts.length} bits · ${S.S.items.length} lumps`); }
    if (app.settings.quality === 'auto' && !document.hidden && raw < 250 && app.mode === 'play') {
      recent.push(raw); if (recent.length > 90) recent.shift();
      const mid = recent.length >= 60 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : 0, limit = Math.max(24, 1000 / (app.settings.fps || 60) + 7);
      if (mid > limit) slowSince ||= now; else slowSince = 0;
      if (slowSince && now - slowSince > 2500 && view.quality !== 'low') { app.autoQuality = view.quality === 'high' ? 'medium' : 'low'; applySettings(); recent.length = 0; slowSince = 0; toast('Picture quality lowered to keep things smooth'); }
    }
    app.frames.push(raw); if (app.frames.length > 600) app.frames.shift();
  }
  hud.setDevice(coarse ? 'touch' : 'mouse');
  app.go('title');
  document.getElementById('boot')?.remove();
  requestAnimationFrame(frame);
}

/** What the game looks like to a test or to a bug report: small, plain numbers. */
function eyeState() {
  const sim = app.sim; if (!sim) return { mode: app.mode };
  const S = sim.S, m = S.miner, t = S.town;
  return { mode: app.mode, build: app.build.on ? app.build.tool || 'on' : null, tick: S.tick, miner: { x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, anim: m.anim, bag: m.bagW, heat: Math.round(m.heat) }, depth: Math.round((m.y - G) * 2), coins: t.coins, era: sim.K.era(), built: Object.keys(t.built).length,
    dug: S.stats.dug, delivered: S.stats.delivered, deepest: S.stats.deepest * 2, lumps: S.items.length, structs: S.objs.size, carts: S.carts.length, goal: nextGoal(sim).key, zoom: Math.round(app.view.cam.zoom), cam: [Math.round(app.view.cam.x * 10) / 10, Math.round(app.view.cam.y * 10) / 10] };
}
void N; void YARD;
