// Oathwild's music (K6): Sound Lab's music engine (sfx/js/music.js, the medieval set — every track CC0) driven by the
// game's own state, without touching the screens. It reads what the page already knows every half second and sends
// the engine requests; the engine picks the mood and does the cross-fades.
//
//   screen        title / heroes / creator / worlds → menu
//   place         a dungeon place (app.W.dungeon) → dungeon · in a town (the same test as the town ambience bed) → town
//                 · anywhere else (the arena too) → explore
//   time          app.view.night ≥ 0.6 → night (Oathwild has no night clock yet: this waits for one)
//   fight         my unit's "in combat" flag from the server (UF.fight, the one that draws the weapons) → combat;
//                 the engine holds it 6 s after the flag drops, so the gap between two packs stays fight music
//   boss          in a fight with a boss / champion alive within 45 m → boss; when that boss falls → the boss victory
//   stingers      level up (instead of the level-up sound effect), quest done (over its bell), defeat when I go down
//   ducking       under a talk window (dialog)
//   settings      musicOn / musicVolume (Settings → Sound), live through the app's 'settings' event
//
//   installMusic(app) → the engine, also at app.music (state() for tests: window.app.music.state())
import { Music } from '../../../../../sfx/js/music.js';
import { UF } from '../../net/protocol.js';
import { placeOf } from '../place.js';
import { findWin } from '../ui/kit.js';

const MENU_SCREENS = new Set(['title', 'chars', 'creator', 'worlds']);
const BOSS_RANKS = new Set(['boss', 'champion']);
const BOSS_RANGE = 45;

export async function installMusic(app) {
  const S0 = app.settings;
  const music = await Music.create({ set: 'medieval', volume: S0.musicVolume ?? 0.6, muted: S0.musicOn === false });
  app.music = music;
  const now = () => performance.now() / 1000;

  // ---- screens and settings
  const onScreen = name => { if (MENU_SCREENS.has(name)) music.request('screen', 'menu'); else music.release('screen', 0); };
  app.on('screen', onScreen);
  if (app.screenName) onScreen(app.screenName);
  app.on('settings', s => { music.setVolume(s.musicVolume ?? 0.6); music.setMuted(s.musicOn === false); });

  // ---- stingers: level up replaces the level-up sound effect; quest done plays over its bell
  let quietLevelUp = 0;
  app.on('leveled', () => { if (music.stinger('levelup')) quietLevelUp = now() + 0.5; });
  const sfx = app.sfx.bind(app);
  app.sfx = (id, opts) => {
    if (id === 'levelup' && now() < quietLevelUp) return;
    if (id === 'quest.complete') music.stinger('quest');
    return sfx(id, opts);
  };

  // ---- dialog: the bed dips while someone is talking to you
  app.on('windows', () => music.duck('talk', !!findWin('talk'), 'dialog'));

  // ---- the world, every half second
  let boss = null, wasDown = false;
  const inTown = (T, x, z) => {
    const b = T.biomeAt?.(x, z);
    if (b === 'village') return true;
    return Object.values(T.places || {}).some(p => p.kind === 'town' && Math.hypot(x - p.at[0], z - p.at[1]) < (p.radius || 40) + 10);
  };
  function poll() {
    try {
      const p = app.play;
      if (app.screenName !== 'play' || !p?.S) { music.release('fight', 0); music.release('boss', 0); boss = null; return; }
      const S = p.S, me = S.units?.get(S.meId), at = p.meState?.();
      // where
      const W = app.W, T = W?.terrain;
      const place = W?.dungeon ? 'dungeon' : placeOf(app) === 'arena' ? 'explore' : T && at && inTown(T, at.x, at.z) ? 'town' : 'explore';
      music.request('place', place);
      if (!W?.dungeon && (app.view?.night || 0) >= 0.6) music.request('time', 'night'); else music.release('time', 0);
      if (!me) return;
      // a fight, and a boss in it
      const fight = !!(me.fl & UF.fight);
      if (fight) music.request('fight', 'combat'); else music.release('fight');
      let near = null;
      if (fight) for (const u of S.units.values()) if (u.hostile && BOSS_RANKS.has(u.info?.rank) && u.hp > 0 && Math.hypot(u.x - me.x, u.z - me.z) < BOSS_RANGE) { near = u; break; }
      if (near) { boss = { id: near.id, frac: near.hp / Math.max(1, near.mh) }; music.request('boss', 'boss'); }
      else if (boss) {
        const u = S.units.get(boss.id);
        if (!u || u.hp <= 0) { if (boss.frac < 0.3 && !me.downed) music.stinger('victory.boss'); boss = null; music.release('boss', 0); }
        else if (!fight) { boss = null; music.release('boss'); }
      }
      if (me.downed && !wasDown) music.stinger('defeat');
      wasDown = !!me.downed;
    } catch (e) { console.warn('[music]', e); }
  }
  setInterval(poll, 500);
  return music;
}
