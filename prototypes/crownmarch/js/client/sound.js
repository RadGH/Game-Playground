// Crownmarch — sound (R12): the sim's events and the page's buttons played through the shared Sound Lab (sfx/js/sfx.js,
// real CC0 recordings, one loudness for all). Every sound is what happens IN the world (lessons rule 88: no jingles or
// game-show stings) — a saw biting wood, a hammer on a site, a bowstring, a tower's bolt, stone falling when a building
// is lost, a bell for a new age, a war horn when the Black Keep sends a war band, the crackle of a house fire.
//
//   const sound = createSound({ app, settings, focus: () => [x, z], view: () => metres, screenX: ([x, z]) => 0..1 | null })
//   units.on(sound.event)          every sim event (the bridge picks what is heard)
//   sound.update(dt)               each frame (the town / wild bed follows where the camera looks)
//   sound.setLevel('off' | 'low' | 'medium' | 'full')
//
// Keeping a battle of 300 from turning into noise: only what happens near where the camera looks is heard (farther than
// twice the view's reach: nothing), quieter with distance, panned by where it is on the screen; the same sound starts at
// most once every 90 ms and at most 6 start in one frame; your own town's events (an age, a lost building) are heard
// from anywhere. The Sound Lab loads after the first tap or key (browsers start audio only after a gesture).
const LEVELS = { off: 0, low: 0.35, medium: 0.65, full: 1 };

/** What a missile sounds like when it leaves (the sim's missile kinds). */
const SHOT = { arrow: 'arrow.shot', bolt: 'arrow.shot', stone: 'fragment.crash.small', boulder: 'fragment.crash.small', ball: 'tower.shot', shell: 'explosion.small', rocket: 'explosion.small', ray: 'wand.bolt', plasma: 'magic.missile', missile: 'explosion.small', spark: 'spell.lightning.launch', fire: 'spell.fire.launch', magic: 'magic.missile', dread: 'spell.shadow.launch' };
/** A death by the dead's family (foes.json): beasts growl their last, stone and water things crumble, the rest are people. */
const DEATH = { wolves: 'death.beast', prowlers: 'death.beast', drakes: 'death.beast', trolls: 'death.beast', bog: 'death.beast', minotaurs: 'death.beast', wardens: 'death.construct', dead: 'death.construct' };

export function createSound({ app, settings, focus, view = () => 80, screenX = () => 0.5, rows = {} }) {
  let sfx = null, loading = null, level = LEVELS[settings.sound] ?? LEVELS.medium, bed = null, bedAt = 0;
  const last = new Map();
  let frameN = 0, started = 0;
  function load() {
    if (sfx || loading || !level) return loading;
    loading = import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ volume: level })).then(s => { sfx = s; sfx.setBusVolume('ambience', 0.45); }).catch(e => { console.warn('crownmarch: no sound', e); });
    return loading;
  }
  // (browsers start audio only after a gesture: the library loads on the first tap / key)
  const wake = () => { load(); sfx?.wake?.(); };
  addEventListener('pointerdown', wake, { passive: true }); addEventListener('keydown', wake);

  /** Play `id` at world spot `at` (null = no place: heard as is). mine = your own town's news (heard from anywhere). */
  function play(id, at = null, { gain = 1, mine = false, gap = 90 } = {}) {
    if (!sfx || !level || !id || started >= 6) return;
    let g = gain, pan = 0;
    if (at) {
      const f = focus(), d = Math.hypot(at[0] - f[0], at[1] - f[1]), reach = Math.max(60, view() * 2);
      if (d > reach && !mine) return;
      g *= mine ? Math.max(0.5, 1 - d / reach) : Math.max(0, 1 - d / reach) ** 1.5;
      const sx = screenX(at); if (sx != null) pan = Math.max(-0.8, Math.min(0.8, (sx - 0.5) * 1.6));
    }
    if (g < 0.05) return;
    const now = performance.now(); if (now - (last.get(id) || 0) < gap) return;
    last.set(id, now); started++;
    sfx.cue(id, { gain: g, pan });
  }
  const isMine = s => s != null && s === app.seat;
  const unitAt = id => { const r = app.units?.byId?.get(id); return r ? [r.x, r.z] : null; };

  function event(ev) {
    if (!sfx || !level) return;
    switch (ev.t) {
      case 'shot': play(SHOT[ev.k] || 'arrow.shot', ev.a, { gain: ev.tower ? 0.7 : 0.5, gap: 70 }); break;
      case 'boom': play(ev.r > 6 ? 'explosion.large' : 'explosion.small', ev.at, { gain: 0.8 }); break;
      case 'died': {
        if (ev.why !== 'killed') break;
        const at = ev.at, row = rows[ev.kind] || {};
        play(row.structure ? 'stone.crumble' : DEATH[row.family] || 'death.humanoid', at, { gain: 0.45, gap: 120 });
        play('melee.hit', at, { gain: 0.35, gap: 60 });
        break;
      }
      case 'b+': if (isMine(ev.b?.seat)) play('build.place', ev.b ? [ev.b.x, ev.b.z] : null, { gain: 0.7 }); break;
      case 'built': play('build.done', ev.at, { gain: 0.6, mine: isMine(ev.seat) }); break;
      case 'b-': if (ev.why !== 'pulled') play(ev.why === 'fire' ? 'fire.whoosh' : 'fragment.crash.large', ev.at, { gain: 0.8, mine: isMine(ev.seat) }); break;
      case 'fire+': play('fire.whoosh', ev.at, { gain: 0.7, mine: isMine(app.town?.buildings?.get(ev.b)?.seat) }); break;
      case 'wood': play('wood.chop', ev.at, { gain: 0.35, gap: 250 }); break;
      case 'tree': if (ev.felled) play('fragment.crash.medium', null, { gain: 0.25, gap: 400 }); break;
      case 'trained': if (isMine(ev.seat)) play('equip', ev.at, { gain: 0.5 }); break;
      case 'gate': play('door.grind', unitAt(ev.id) || app.town?.buildings?.get(ev.id) && [app.town.buildings.get(ev.id).x, app.town.buildings.get(ev.id).z], { gain: 0.5 }); break;
      case 'age': if (isMine(ev.seat)) play('bell.toll', null, { gain: 0.8 }); break;
      case 'researched': if (isMine(ev.seat)) play('hvf.bell', null, { gain: 0.5 }); break;
      case 'unpacked': if (isMine(ev.seat)) play('build.place', ev.at, { gain: 0.8 }); break;
      // the Black Keep's war bands and great armies: a war horn from the Keep, heard by all; a rebel war band: a drum
      case 'wave': if (ev.army) play('hvf.horn', null, { gain: ev.army === 'big' ? 0.9 : 0.6, gap: 4000 }); break;
      case 'rebelBand': play('arena.horn', ev.at, { gain: 0.5, gap: 4000 }); break;
      case 'obelisk': play(ev.phase === 'broken' ? 'stone.crumble' : 'quake.rumble', ev.phase === 'up' ? null : ev.at, { gain: 0.8 }); break;
      case 'rebelCamp': if (ev.phase === 'down') play('fire.whoosh', ev.at, { gain: 0.8 }); break;
      case 'levelup': if (isMine(ev.seat)) play('levelup', null, { gain: 0.7 }); break;
      case 'revived': if (isMine(ev.seat)) play('revive', ev.at, { gain: 0.7 }); break;
      case 'heal': play('heal', ev.at, { gain: 0.3, gap: 300 }); break;
      case 'stun': play('status.stun.apply', ev.at, { gain: 0.4, gap: 200 }); break;
      case 'taunt': play('crowd.roar', ev.at, { gain: 0.4, gap: 1500 }); break;
      case 'bought': case 'sold': if (isMine(ev.seat)) play('coin', null, { gain: 0.7 }); break;
      case 'wonder': play(ev.kind === 'star' ? 'meteor.fall' : 'quake.rumble', ev.at, { gain: 1, mine: true }); break;
      case 'bossWarn': play(ev.k === 'judge' ? 'spell.shadow.launch' : 'spell.arcane.launch', ev.at, { gain: 0.7, gap: 500 }); break;
      case 'victory': play('victory.horn', null, { gain: 1, gap: 0 }); break;
      case 'defeat': play('defeat.horn', null, { gain: 1, gap: 0 }); break;
      case 'rats': if (isMine(ev.seat)) play('animal.pig.oink', null, { gain: 0.4 }); break;
    }
  }
  /** Each frame: the bed — the town's sounds over a town (where buildings stand near the camera), the woods' in the wild. */
  function update(dt) {
    frameN++; started = 0;
    if (!sfx || !level) return;
    if ((bedAt -= dt) > 0) return;
    bedAt = 2;
    const want = app.mode === 'play' ? (app.nearTown?.() ? 'ambience.town' : 'ambience.forest') : app.mode === 'title' ? 'ambience.forest' : null;
    if (want !== bed) { bed = want; if (want) sfx.ambience(want); else sfx.stopLoops(); }
  }
  function setLevel(name) {
    level = LEVELS[name] ?? LEVELS.medium;
    if (!level) { sfx?.setMuted(true); return; }
    if (sfx) { sfx.setMuted(false); sfx.setVolume(level); } else load();
  }
  /** A button pressed on the page (the shared ui click, quiet). */
  const ui = (what = 'click') => { if (sfx && level) sfx.cue(what === 'error' ? 'ui.error' : what === 'open' ? 'ui.open' : 'ui.click', { gain: 0.5 }); };
  return { event, update, setLevel, ui, play, get ready() { return !!sfx; } };
}
