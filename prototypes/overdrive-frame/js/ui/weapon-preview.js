// "Watch it fire" (owner report #118: "a 2-5 second clip of the weapon firing at a group of enemies … to understand
// how a weapon actually fires before making a purchase"). Not a recording: the real mission rules run a short scene
// on the test range — your own frame with this weapon fitted, holding fire on a swarm pack charging in with a trooper
// squad behind — and the game's own renderer, effects and sounds draw it, so every mod, element and bounce shows
// exactly as it will in a mission. The scene restarts every LOOP seconds. Opened from a weapon card's button (dealer,
// workshop, assembly bay); one sheet at a time, Esc / B / Close shuts it.
import { createMission, stepMission } from '../sim/mission.js';
import { buildMissionDef } from '../sim/missiondef.js';
import { makeMech } from '../sim/mech.js';
import { arm } from '../sim/weapons.js';
import { mechStats, weaponSpec, RARITY_BY_ID } from '../sim/loadout.js';
import { View } from '../render/view.js';
import { TILE_W } from '../../../../citykit/js/iso.js';
import { makeEventFx } from '../render/events.js';
import { esc } from './itemcard.js';
import { play as sound } from '../../../../citykit/js/world/sound.js';

const STEP = 1 / 30, LOOP = 5, LEAD_IN = 0.6;
const PACK = [[0, 0], [0.35, 0.2], [-0.35, 0.15], [0.2, -0.3], [-0.25, -0.35], [0.55, -0.1], [-0.6, -0.05], [0.1, 0.45], [-0.1, -0.6]];   // swarmers round the pack's middle (tiles)
const BACK = [[0.7, -1.3], [-0.7, -1.4]];                                                                                          // a trooper squad either side, behind
const NONE = i => arm({ id: 'none', kind: 'none', dmg: 0, rate: 1, range: 1, speed: 1 }, i);

/** The slot this weapon goes in for the preview: a shoulder weapon on the right shoulder, anything else the right arm. */
const slotOf = part => (part.mount === 'shoulder' ? 3 : 1);

/** Open the preview sheet for one weapon item ({ id, rarity, rolls, mods }). */
export function openWeaponPreview(screens, item) {
  const g = screens.g, part = g.P[item.id]; if (!part || part.slot !== 'weapon') return;
  document.querySelector('.of-wpreview')?.remove();
  const el = document.createElement('div'); el.className = 'of-pause of-wpreview'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${part.name} firing`);
  const r = RARITY_BY_ID[item.rarity || 'common'];
  el.innerHTML = `<div class="of-pause-card of-wpreview-card">
    <header><div><small style="color:${r?.colour || '#c9ced6'}">${esc(r?.label || '')} weapon</small><h2>${esc(part.name)}</h2></div><button type="button" class="of-btn of-small" data-a="close">Close</button></header>
    <div class="of-wpreview-stage"><canvas aria-label="${esc(part.name)} firing at a swarm pack on the test range"></canvas><i class="of-wpreview-bar"></i></div>
    <p class="of-dim">On your frame, at a swarm pack with troopers behind. Plays on a loop.</p></div>`;
  // the sheet under it (the dealer, the workshop, the assembly bay) is hidden from screen readers and can't take focus
  const under = [...document.querySelectorAll('.of-pause')].filter(x => !x.inert);
  for (const u of under) { u.inert = true; u.setAttribute('aria-hidden', 'true'); }
  document.body.append(el); screens.pad.pushLayer(el);
  const cv = el.querySelector('canvas'), bar = el.querySelector('.of-wpreview-bar');
  const run = new PreviewRun(g, item, part, cv);
  const close = () => { run.stop(); el.remove(); screens.pad.popLayer(); for (const u of under) { u.inert = false; u.removeAttribute('aria-hidden'); } sound('ui.close', { global: true, gain: 0.4 }); };
  el.querySelector('[data-a="close"]').addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target === el) close(); });
  run.onLoop = k => { bar.style.transform = `scaleX(${k.toFixed(3)})`; };
  sound('ui.open', { global: true, gain: 0.4 });
  return { close, run };
}

/** The scene itself: a mission on the range map stepped at 30 a second, restarted every LOOP seconds. */
export class PreviewRun {
  constructor(g, item, part, canvas) {
    this.g = g; this.item = item; this.part = part; this.cv = canvas; this.slot = slotOf(part);
    const base = g.build();
    this.build = { ...base, weapons: [0, 1, 2, 3].map(i => (i === this.slot ? item : null)) };   // only this weapon: nothing else fires
    this.view = new View(canvas, g.sprites, { zoom: 1.7 });
    this.view.night = 0.3; this.view.mechDrawer = g.mechArt.draw;
    this.fxOf = makeEventFx(this.view, { localId: () => this.mech?.id, vol: 0.45, pan: x => Math.max(-1, Math.min(1, (this.view.P(x, 0).sx - this.view.W / 2) / (this.view.W / 2))),
      deathSprite: kind => { const K = g.KINDS[kind], a = g.sprites.animOf(K.recipe, 'die'); if (!a) return null; const n = g.sprites.frames(K.recipe, a), sp = g.sprites.facing(K.recipe, { seed: 1 }, (Math.random() * 16) | 0, a, n - 1); return sp ? { img: sp.day, ax: sp.ax, ay: sp.ay, w: sp.w, h: sp.h, scale: 1 / g.sprites.scale } : null; } });
    this._bake();
    this.reset();
    this.last = performance.now(); this.running = true; this.raf = requestAnimationFrame(this.frame);
    this.onResize = () => this.view.resize(); addEventListener('resize', this.onResize);
  }

  /** The pictures the scene needs first: the frame's standing/walking/firing poses and the pack's walk + death. */
  _bake() {
    const g = this.g, jobs = [...g.mechArt.prebakeSteps(this.build, 'load')];
    for (const k of ['swarmer', 'trooper']) {
      const K = g.KINDS[k], walk = g.sprites.animOf(K.recipe, 'walk'), die = g.sprites.animOf(K.recipe, 'die');
      for (let d = 0; d < 16; d++) { for (let f = 0; f < g.sprites.frames(K.recipe, walk); f++) jobs.push(() => g.sprites.facing(K.recipe, { seed: 1 }, d, walk, f, true)); if (die) jobs.push(() => g.sprites.facing(K.recipe, { seed: 1 }, d, die, g.sprites.frames(K.recipe, die) - 1, true)); }
    }
    this.jobs = jobs;
  }

  reset() {
    const g = this.g, st = mechStats(this.build, g.P, g.C);
    const weapons = [0, 1, 2, 3].map(i => (i === this.slot ? arm(weaponSpec(this.part, this.item, st), i) : NONE(i)));
    const range = weapons[this.slot].spec.range || 4;
    const d = Math.max(2.6, Math.min(8, range * 0.7));                        // the pack starts inside the weapon's reach
    const start = { x: 5.5, z: 25.6 }, cx = 5.5, cz = start.z - d;
    const enemies = [...PACK.map(([x, z]) => ({ kind: 'swarmer', x: cx + x, z: cz + z })), ...BACK.map(([x, z]) => ({ kind: 'trooper', x: cx + x, z: cz + z }))];
    this.def = buildMissionDef({ id: 'preview', name: 'Weapon preview', map: { kind: 'range', seed: 1 }, enemies, waves: [], comms: [] });
    this.mech = makeMech({ id: 'm-pv', x: start.x, z: start.z, stats: st, weapons, paint: this.build.paint, name: '' });
    this.mech.build = this.build; this.mech.hp = this.mech.hpMax = 1e9;    // the scene is about the gun: the frame never goes down
    this.S = createMission(this.def, { kinds: g.KINDS, T: g.T, players: [{ id: 'pv', mech: this.mech }], seed: 11 });
    this.S.localPid = 'pv';
    this.mech.x = start.x; this.mech.z = start.z; this.mech.aim = this.mech.face = -Math.PI / 2;
    this.view.cam.x = cx; this.view.cam.z = (start.z + cz) / 2; this.view.decals = []; this.view.numbers = [];
    // pack and frame both in the picture: the gap between them (plus a tile each side) fills ~70% of the width
    this.view.zoom = Math.max(0.7, Math.min(2.6, (this.view.W || 640) * 0.7 / ((d + 2) * TILE_W / 2)));
    this.time = 0; this.acc = 0; this.prev = new Map();
  }

  lerp = o => { const p = this.prev.get(o.id); if (!p) return o; const a = this.alpha || 0; return { x: p[0] + (o.x - p[0]) * a, z: p[1] + (o.z - p[1]) * a, y: (p[2] ?? 0) + ((o.y ?? 0) - (p[2] ?? 0)) * a }; };

  /** The frame's hands on the controls: aim at the nearest of the pack, hold the trigger once the lead-in is over. */
  _input() {
    const m = this.mech; let best = null, bd = Infinity;
    for (const e of this.S.enemies) { if (e.dead || e.hidden || e.state === 'warn') continue; const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < bd) { bd = d; best = e; } }
    const fire = [false, false, false, false]; fire[this.slot] = this.time > LEAD_IN && !!best;
    return { mx: 0, mz: 0, ax: best ? best.x : m.x, az: best ? best.z : m.z - 3, fire, boost: false, jump: false, jumpPressed: false, qb: false, lockOnPressed: false };
  }

  frame = now => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.cv.isConnected) return this.stop();
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    // bake what the scene needs before it runs (a few pictures a frame), then keep the queue moving
    if (this.jobs.length) { const t0 = performance.now(); do { try { this.jobs.shift()(); } catch { /* skipped */ } } while (this.jobs.length && performance.now() - t0 < 14); this._drawWait(); return; }
    this.g.sprites.work(6);
    this.acc += dt; let n = 0;
    while (this.acc >= STEP && n < 4) {
      this.prev.clear();
      for (const m of this.S.mechs) this.prev.set(m.id, [m.x, m.z, m.y]);
      for (const e of this.S.enemies) if (!e.dead) this.prev.set(e.id, [e.x, e.z, e.flying || 0]);
      const ev = stepMission(this.S, { pv: this._input() }, STEP);
      for (const e of ev) { if (e.type === 'fire' && e.slot != null) this.g.mechArt.fired(e.id, e.slot); this.fxOf(e, this.S); }
      this.acc -= STEP; n++; this.time += STEP;
    }
    if (n === 4) this.acc = 0;
    this.alpha = Math.min(1, this.acc / STEP);
    this.view.draw(this.S, this.lerp, this.mech, dt, this.time);
    this.onLoop?.(Math.min(1, this.time / LOOP));
    if (this.time >= LOOP) this.reset();
  };

  /** While the first pictures bake: the range floor's colour and a line saying so (a second or two on a phone). */
  _drawWait() {
    const c = this.view.ctx; c.setTransform(this.view.dpr, 0, 0, this.view.dpr, 0, 0);
    c.fillStyle = '#14171e'; c.fillRect(0, 0, this.view.W, this.view.H);
    c.fillStyle = '#c9ced6'; c.font = '600 14px "Chakra Petch", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Setting up the range…', this.view.W / 2, this.view.H / 2);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); removeEventListener('resize', this.onResize); }
}
