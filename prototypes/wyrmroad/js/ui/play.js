// Playing a chapter: the street in its own band under the HUD rows (view in the .wr-stage box), the session (local, or
// the online one handed over by js/ui/online.js) ticked every frame with each player's device, the HUD, touch
// controls, sound, and every fight event folded into the save (loot to that player's bag, gold, experience, levels).
// Esc / Start / ☰ pause (online: the menu opens but the fight goes on). Won → results; lost → retry from the last
// fight or back to the map.
import { createLocalSession } from '../game.js';
import { applyEvents, chapterCleared } from '../save.js';
import { placeShort, esc } from './text.js';
import { readersFor, COLORS } from './party.js';
import { createHud } from './hud.js';
import { createTouchControls } from '../input/touch.js';
import { sellPrice } from './peddler.js';
import { icon } from './icons.js';
import { anySheet, openSheet } from './kit.js';
import { soundEvents } from '../audio.js';
import { releaseHold, chooseSpot } from '../sim/brawl.js';
import { choiceOf, optionOf, grantChoice, choiceItem, effectText, effectGood } from '../sim/choices.js';
import { openChoice } from './choice.js';
import { BAG_SIZE } from '../save.js';
import { keyLabel } from '../input/bindings.js';
import { openBossScene } from './bossscene.js';
import { hintScheme } from './party.js';
import { logEvent } from './insights.js';
import { pickTip } from './tips.js';
import { defendKind } from '../sim/brawl.js';

/** Online: the party is the room's heroes — this device's keep their saved hero, the rest are drawn from the room. */
function onlineParty(session, mine) {
  return session.G.heroes.map((h, i) => (session.localPids.includes(h.pid)
    ? { pid: h.pid, device: 'solo', heroId: mine, color: COLORS[i % 4] }
    : { pid: h.pid, device: 'remote', remote: true, color: COLORS[i % 4], bot: { name: h.name, cls: h.cls, level: h.level, gear: h.gear || {}, preset: h.preset || null } }));
}

export function playScreen(app, opts = {}) {
  const { data, T } = app;
  const chapters = data.chapters.chapters;
  let party = opts.party || app.party || [];
  let session = opts.session || null;
  if (session) {
    // online: this device's players keep their saved hero; everyone else is drawn from the room (nothing saved for them)
    party = onlineParty(session, opts.heroId || app.save.lastHero);
  }
  const chIndex = Math.max(0, chapters.findIndex(c => c.id === (opts.chapter || session?.G?.ch?.id))), ch = chapters[chIndex];
  const heroOfPid = pid => { const s = party.find(x => x.pid === pid); return s && !s.bot ? app.hero(s.heroId) : null; };
  if (!session) {
    const heroes = party.map(s => {
      const h = s.bot || app.hero(s.heroId);
      return { pid: s.pid, name: h.name, cls: h.cls, level: h.level, xp: h.xp, gear: h.gear, preset: h.preset || null, flags: s.bot ? {} : h.story?.flags || {}, ctrl: s.bot ? 'bot' : 'player' };
    });
    session = createLocalSession({ data, T, chapter: ch.id, heroes, section: opts.section || 0, seed: (Math.random() * 1e9) >>> 0 });
  }
  app.session = session;
  app.view.setLocalPids(session.localPids);   // xp / gold labels over this device's own heroes only (render 7794c9bf)
  const G = session.G;
  const start = { levels: Object.fromEntries(party.map(s => [s.pid, (s.bot || app.hero(s.heroId))?.level || 1])), best: Object.fromEntries(party.map(s => [s.pid, s.bot ? null : app.hero(s.heroId)?.best?.[ch.id] || null])), section: G.secI };
  const found = {};                 // pid → items found this run
  // the insights log (R9.10): a chapter started — how many heroes, which classes (never a name)
  logEvent('start', { chapter: ch.id, section: G.secI, heroes: party.filter(s => !s.bot).length, bots: party.filter(s => s.bot && !s.remote).length, cls: G.heroes[0]?.cls || '', online: !!session.online });

  // a touch player, or one player on a touch screen
  const touchSlot = party.find(s => s.device === 'touch') || (party.length && party.filter(s => !s.bot).length === 1 && matchMedia('(pointer: coarse)').matches ? party.find(s => s.device === 'solo' && !s.bot) || null : null);
  app.ui.innerHTML = `<section class="wr-play${touchSlot ? ' wr-touch-on' : ''}${party.filter(s => !s.bot).length > 2 ? ' wr-play-many' : ''}">
    <div class="wr-hud-top"><div class="wr-panels"></div><button type="button" class="wr-icon-btn wr-pause-btn" data-act="pause" aria-label="Menu">${icon('menu')}</button></div>
    <div class="wr-stage" aria-label="${ch.name}"><div class="wr-stage-top"><div class="wr-hud-info"></div>${opts.watch ? `<p class="wr-watch-pill">${icon('play')}<span>Watching</span></p>` : ''}</div>
      <div class="wr-stage-cover" role="status"><div class="wr-spinner"></div><p><small>${esc(placeShort(data, ch.id))}</small><b>${esc(ch.name)}</b></p><p class="wr-cover-tip"></p></div></div>
    <div class="wr-touch-band"></div>
  </section>`;
  const root = app.ui.firstElementChild, stage = root.querySelector('.wr-stage');
  app.viewBox(stage);
  const ro = new ResizeObserver(() => app.viewBox(stage)); ro.observe(stage); ro.observe(root.querySelector('.wr-hud-top'));
  app.view.scenic(false);
  // the street is built behind a cover and shown only when it is ready (#104: a flash of the last chapter showed
  // first); the fight does not run while it is covered
  const cover = root.querySelector('.wr-stage-cover');
  { // R9.9: a tip while the street is built, in the words of this device's buttons
    const mine = G.heroes.find(h => session.localPids.includes(h.pid)), slot = party.find(s => s.pid === mine?.pid);
    const tip = pickTip(data, { scheme: slot ? hintScheme(slot, app.input.last) : 'kbm', defend: mine ? defendKind(G, mine) : 'dodge', heroes: G.heroes.length, act: ch.act || 1 });
    const el = cover.querySelector('.wr-cover-tip'); if (el) { el.textContent = tip; el.hidden = !tip; }
  }
  let ready = false, shownFrames = 0;
  (async () => {
    try { await app.view.setChapter(ch.id); } catch (e) { console.warn(e); }
    for (let i = 0; i < 600 && app.view.loading; i++) await new Promise(r => setTimeout(r, 30));   // a build already under way (the map started it)
    // R10: the faces of the people at this chapter's choice spots, drawn behind the cover (the Spell button shows the face
    // when you walk up — never a portrait build mid-fight); the same size the choice card asks for, so it is cached once
    try { const G0 = session.G; for (const p of G0?.props || []) if (p.type === 'spot' && p.who) await app.portrait({ who: p.who }, 160); } catch { /* a face is a nicety */ }
    ready = true;
  })();
  app.audio.ambience(ch.id);

  // online: this device's player always has controls, even while waiting to walk in mid-chapter (session.waiting)
  const readers = readersFor(app.input, session.online ? session.localPids.map(pid => ({ pid, device: 'solo' })) : party.filter(s => !s.remote));
  let touch = null;
  if (touchSlot) {
    const r = readers[touchSlot.pid];
    const tr = r.touch || (r.kind === 'touch' ? r : null);
    if (tr) touch = createTouchControls(root.querySelector('.wr-touch-band'), tr);
  }
  const hud = createHud(app, session, party, root);
  app.hud = hud;
  let menu = null, endT = 0, ended = null, saveClock = 0;

  const pan = x => Math.max(-1, Math.min(1, (x - G.camX) / (T.viewWidth / 2)));
  function pause() {
    if (menu || ended) return;
    if (!session.online) session.pause();
    menu = app.openMenu({ onClose: () => { menu = null; if (!session.online && !ended && !app.staleAsked) session.resume(); } });
  }
  root.querySelector('[data-act="pause"]').addEventListener('click', pause);

  // the story scene before an Act II/III boss: the fight holds (G.hold) until it is read. Locally the reader releases it;
  // online the host's device does (server/room.js `release`), guests read along and the scene closes as the boss walks in
  let bscene = null;
  function bossScene(e) {
    if (bscene?.open) return;
    const me = party.find(s => !s.bot && !s.remote), leadHero = me && G.heroes.find(h => h.pid === me.pid);
    const host = !session.online || session.isHost?.();
    bscene = openBossScene(app, { host: stage, sceneId: e.scene, lead: leadHero ? { name: leadHero.name, hero: { cls: leadHero.cls, gear: leadHero.gear || {}, preset: leadHero.preset || null } } : null, canSkip: host,
      scheme: me ? hintScheme(me, app.input.last) : 'kb', flags: leadHero?.flags || {},
      onDone: () => { if (!session.online) releaseHold(session.G); else if (host) session.release?.(); } });
    app.bossScene = bscene;
  }
  app.testBossScene = id => bossScene({ scene: id || ch.bossScene });   // tests + the screen walk

  // R7: a choice in the street (a spot: the ferry's toll-man, the Blood Bell, Grell at his boat). The hero who used it
  // answers on the choice card; locally the street holds still meanwhile, online it goes on. A choice that changes the
  // chapter is the host's online. The save's side (gold, gear) follows the sim's 'chosen' event (chosen() below).
  let cx = null, cxPid = null, cxMx = {};
  function spotUsed(e) {
    if (cx?.open || !e.choice) return;
    const slot = party.find(x => x.pid === e.pid && !x.bot && !x.remote); if (!slot) return;
    const C = choiceOf(data, e.choice); if (!C) return;
    if (session.online && C.world && !session.isHost?.()) { hud.toast?.(`${icon('people')}<b>The host answers this one</b> <span>for the party</span>`, '#eaa94c'); return; }
    const h = heroOfPid(e.pid) || { name: G.heroes.find(x => x.pid === e.pid)?.name || 'Hero', gold: 0, story: {} };
    const pr = G.props.find(p => p.id === e.prop), optional = !pr || pr.sec == null;   // a fight's spot must be answered; one along the road can wait
    if (!session.online) session.pause();
    cxPid = e.pid; cxMx = {};
    cx = openChoice(app, { choiceId: e.choice, hero: h, host: stage, scheme: hintScheme(slot, app.input.last), ownKeys: false, canCancel: optional,
      onPick: pick => { cx = null; if (session.online) session.choose?.(e.choice, pick); else chooseSpot(session.G, e.pid, e.choice, pick); if (!session.online && !menu) session.resume(); },
      onCancel: () => { cx = null; if (!session.online && !menu) session.resume(); } });
  }
  /** The sim took an answer: this device's hero pays / gets what the option says (once for gains), and the HUD says so. */
  function chosen(e) {
    const h = heroOfPid(e.pid), o = optionOf(data, e.choice, e.pick); if (!o) return;
    if (h) {
      logEvent('choice', { choice: e.choice, pick: e.pick, chapter: ch.id });
      const res = grantChoice(data, h, e.choice, e.pick, { makeItem: spec => choiceItem(data, spec, h, ch.id) });
      for (const it of res.items) { if (h.bag.length >= BAG_SIZE) h.gold += sellPrice(data.items, it); else h.bag.push(it); (found[e.pid] ||= []).push(it); }
      app.saveNow();
    }
    const lines = [...(o.gains || []), ...(o.costs || [])].filter(x => x.boon || x.gold != null).map(x => `<span class="${effectGood(x) ? 'wr-cx-gain' : 'wr-cx-cost'}">${esc(effectText(data, x))}</span>`).join(' ');
    hud.toast?.(`${icon('star')}<b>${esc(o.label)}</b> ${lines}`, '#eaa94c', null, 'wr-toast-choice');
  }
  app.testSpot = (choice, pick) => { const h = G.heroes.find(x => session.localPids.includes(x.pid)); return h ? chooseSpot(G, h.pid, choice, pick) : false; };   // tests

  let heroCount = G.heroes.length;
  app.loop = dt => {
    if (session.closed) { try { app.view.update(G, 1, dt); } catch { /* fine */ } return; }   // the server ended play: online.js takes the screen
    if (session.online && G.heroes.length !== heroCount) {
      // someone walked in mid-chapter (maybe us): rebuild the party so their panel shows and their loot is saved
      heroCount = G.heroes.length; party = onlineParty(session, opts.heroId || app.save.lastHero); app.party = party; hud.rebuild(party);
    }
    const inputs = {};
    const busy = anySheet();
    for (const [pid, r] of Object.entries(readers)) {
      const inp = r.read();
      if (cx?.open) {
        // the choice card takes the buttons of the hero who opened it: stick left / right looks, Light / Spell picks, Defend is "Not now"
        if (pid === cxPid && !busy) {
          const dir = Math.abs(inp.mx) > 0.5 ? Math.sign(inp.mx) : Math.abs(inp.mz) > 0.5 ? Math.sign(inp.mz) : 0;
          if (dir && dir !== cxMx[pid]) cx.move(dir); cxMx[pid] = dir;
          if (inp.attack || inp.spell) cx.pick(); else if (inp.defend && !r._defWas) cx.cancel(); else if (inp.pause) cx.cancel();
          r._defWas = !!inp.defend;
        }
        inputs[pid] = { mx: 0, mz: 0 }; continue;
      }
      if (bscene?.open && !busy) {
        // the scene takes the buttons: Light / Spell read on, Esc / Start skips (the host's choice online)
        if (inp.attack || inp.spell) bscene.next(); else if (inp.pause) bscene.skip();
        inputs[pid] = { mx: 0, mz: 0 }; continue;
      }
      if (inp.pause && !busy) pause();
      inputs[pid] = busy ? { mx: 0, mz: 0 } : inp;
    }
    if (busy && !session.online && !session.paused) session.pause();
    app.lastInputs = inputs;           // game-eye + tests: what each player's devices said this frame
    if (!ready || shownFrames < 2) {
      // still building: the view draws the new street under the cover for two frames (camera placed, shaders warm)
      // before it lifts; online the room goes on regardless (its session keeps its own clock)
      if (ready) { try { app.view.update(G, 1, dt); } catch (e) { console.error(e); } if (++shownFrames >= 2) { cover.classList.add('wr-cover-off'); setTimeout(() => { cover.hidden = true; }, 400); } }
      if (!session.online) { hud.update(0); return; }
    }
    const { events, alpha } = session.tick(dt * (app.speed || 1), inputs);   // app.speed: tests run the clock faster
    try { app.view.update(G, alpha, dt); if (events.length) app.view.handle(events); } catch (e) { console.error(e); }
    // R5 music: the fight music while a fight holds the screen, the boss music while a boss stands, else the street's bed
    app.audio.musicFight?.(G.phase === 'fight' ? (G.foes.some(f => f.team !== 0 && data.enemies.bosses[f.kind] && f.state !== 'dead' && f.state !== 'gone') ? 'boss' : 'combat') : null);
    if (events.length) {
      app.recent = (app.recent || []).concat(events.map(e => ({ ...e, item: undefined, at: G.t }))).slice(-300);   // for game-eye + tests
      soundEvents(G, events, pan);
      const notes = applyEvents(app.save, data, heroOfPid, events, { salvage: it => sellPrice(data.items, it) });
      for (const e of events) if (e.type === 'loot' && heroOfPid(e.pid)) (found[e.pid] ||= []).push(e.item);
      hud.handle(events); for (const nt of notes) hud.note(nt);
      for (const e of events) {
        if (e.type === 'bossScene') bossScene(e);
        else if (e.type === 'use' && e.choice) spotUsed(e);
        else if (e.type === 'chosen') chosen(e);
        else if ((e.type === 'boss' || e.type === 'fight') && bscene?.open && session.online && !session.isHost?.()) bscene.close();   // the host let the boss in
      }
      for (const e of events) {
        // online: online.js shows the closing scene / results / the host's retry and writes the story progress itself
        if (e.type === 'chapterClear' && !ended && !session.online) { ended = 'won'; endT = performance.now() + 2200; }
        if (e.type === 'chapterLost' && !ended && !session.online) { ended = 'lost'; endT = performance.now() + 1600; start.lostAt = e.section; }
      }
    }
    hud.update(dt);
    spotHint();
    if (touch) touch.sync(G, G.heroes.find(h => h.pid === touchSlot.pid));
    if (!session.paused) for (const s of party) { const h = heroOfPid(s.pid); if (h) h.playTime += dt; }
    saveClock += dt; if (saveClock > 10) { saveClock = 0; app.saveNow(); }
    if (ended && ended !== 'done' && performance.now() >= endT) {   // real time: a slow frame rate never stretches the pause
    const how = ended; ended = 'done'; finish(how); }
  };

  // a choice in the street that holds the fight: say who to talk to and with which button
  let hintEl = null;
  function spotHint() {
    const sp = G.phase === 'fight' ? G.props.find(p => p.type === 'spot' && p.sec === G.secI && !p.used) : null;
    if (!sp || cx?.open) { if (hintEl) { hintEl.remove(); hintEl = null; } return; }
    if (!hintEl) {
      hintEl = document.createElement('div'); hintEl.className = 'wr-spot-hint';
      const me = party.find(x => !x.bot && !x.remote), sc = me ? hintScheme(me, app.input.last) : 'kb', key = sc === 'touch' ? 'the Spell button' : sc === 'pad' ? 'Y' : keyLabel(sc, 'spell') || 'E';
      const who = sp.who ? data.story.speakers[sp.who]?.name : null, C = choiceOf(data, sp.choice);
      hintEl.textContent = `${C?.title || 'A choice'}: walk to ${who || 'it'} and press ${key}`;
      stage.append(hintEl);
    }
  }

  function finish(how) {
    app.loop = () => { try { app.view.update(G, 1, 1 / 60); } catch { /* fine */ } };
    if (how === 'won') {
      const roads = {};          // pid → { finale, was } : an ending found, and the road a hero was put on (co-op)
      for (const s of party) {
        const h = heroOfPid(s.pid); if (!h) continue;
        const was = { ...(h.story?.choices || {}) };
        roads[s.pid] = { ...chapterCleared(data, h, ch.id, G.stats.time), was, now: { ...h.story.choices } };
      }
      app.saveNow();
      const result = {
        chapter: ch.id, chIndex, time: G.stats.time, kills: G.stats.kills, online: !!session.online,
        rows: party.map(s => {
          const h = s.bot || app.hero(s.heroId), e = G.heroes.find(x => x.pid === s.pid);
          return { pid: s.pid, bot: !!s.bot, heroId: s.heroId, name: h.name, cls: h.cls, color: s.color, damage: G.stats.damage[s.pid] || 0, kills: e?.kills || 0,
            xp: e?.xpGained || 0, gold: e?.gold || 0, from: start.levels[s.pid], to: s.bot ? e?.level : h.level, items: found[s.pid] || [], lives: e?.lives ?? 0, spec: s.bot && !s.remote ? app.heroSpec(s.bot) : null, best: start.best[s.pid] || null,
            finale: roads[s.pid]?.finale || null, roadChanged: !!roads[s.pid] && roads[s.pid].was.act1 !== roads[s.pid].now.act1 && !!roads[s.pid].was.act1 };
        }),
      };
      app.go('results', { result, leadId: opts.leadId || party.find(s => !s.bot)?.heroId, party });
      return;
    }
    app.saveNow();
    lost();
  }
  function lost() {
    logEvent('lost', { chapter: ch.id, section: start.lostAt ?? G.secI, time: Math.round(G.stats.time), online: !!session.online });
    const sec = start.lostAt ?? G.secI;
    let picked = false;
    const sh = openSheet({ title: 'The road beat you this time', cls: 'wr-lost', closeLabel: 'Back to the map', body: `
      <p class="wr-lost-lead">Everyone is out of lives. Whatever you found and every level you gained are kept.</p>
      <div class="wr-lost-acts">
        <button type="button" class="wr-btn wr-big wr-primary" data-act="retry">${icon('swap')}<span><b>Try the last fight again</b><small>Fight ${sec + 1} of ${ch.sections.length}, full lives</small></span></button>
        <button type="button" class="wr-btn wr-big" data-act="map">${icon('map')}<span><b>Chapter map</b><small>Change your gear, then come back</small></span></button>
      </div>`,
      onClose: () => { if (!picked && app.screen === 'play') app.go('map', { heroId: opts.leadId || party.find(s => !s.bot)?.heroId }); } });
    sh.body.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      picked = true;
      if (b.dataset.act === 'retry') app.go('play', { ...opts, session: null, section: sec, party });
      else app.go('map', { heroId: opts.leadId || party.find(s => !s.bot)?.heroId });
    });
  }
  app.leaveChapter = () => { logEvent('leave', { chapter: ch.id, section: G.secI, time: Math.round(G.stats.time), online: !!session.online }); session.leave(); app.saveNow(); if (session.online) { app.go('title'); return; } app.go('map', { heroId: opts.leadId || party.find(s => !s.bot)?.heroId }); };

  return () => {
    ro.disconnect(); hud.destroy(); touch?.destroy();
    for (const r of Object.values(readers)) r.release();
    try { session.leave(); } catch { /* fine */ }
    bscene?.close(); app.bossScene = null; app.testBossScene = null; cx?.close(); hintEl?.remove(); app.testSpot = null;
    app.session = null; app.leaveChapter = null; app.hud = null;
    app.saveNow();
    app.audio.ambience(null); app.audio.musicFight?.(null);
  };
}
