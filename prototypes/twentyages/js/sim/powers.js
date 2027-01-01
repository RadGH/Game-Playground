// What special units and buildings do by themselves: the Emperor's court, healers, hospitals, explosions, missiles.
const EMPEROR = 13, WAIT = 300, MACHINE = /tank|catapult|cannon|wagon|vehicle|bomb|zapper|artillery|mortar|missile/;
// What goes off when it dies: [radius, damage] rings, the inner one first. Friend and foe alike, only what stands on the ground.
export const BOOM = { 'nuclear-missile': [[500, 25000], [1000, 10000]], 'nuclear-power-plant': [[500, 10000], [1000, 5000]], 'fusion-reactor': [[750, 25000], [1250, 10000]], bomb: [[750, 10000]], zapper: [[300, 2500]] };
export const LAUNCH = { 'missile-silo': 'nuclear-missile', 'black-hole-device': 'hole' };
export const powers = {
  boom(b) { // the blast's own maker gets the credit
    const from = { id: b.id, own: b.own, d: {}, traits: {}, dead: true, bld: true, kills: -1e9 }; this.emit('boom', { x: Math.round(b.x), y: Math.round(b.y), r: b.rings.at(-1)[0], big: b.rings.at(-1)[0] >= 1000 ? 1 : 0 });
    this.near(b.x, b.y, b.rings.at(-1)[0], (o, d) => { if (o.fly || o.dead) return; const e = Math.max(0, d - o.r), k = b.rings.find(r => e <= r[0]); if (k) this.damage(from, o, k[1], 'spells', 'plain'); });
  },
  blowUp(u) { if (BOOM[u.type]) this.kill(u); },
  launch(u, x, y) {
    if (!LAUNCH[u.type] || u.site || u.up) return 'Nothing to launch'; if (this.players[u.own].powerOut) return 'No power'; if (u.ready > this.time) return `Ready in ${Math.ceil(u.ready - this.time)} s`; u.ready = this.time + WAIT; const name = this.players[u.own].name; this.emit('launch', { x: Math.round(u.x), y: Math.round(u.y) });
    if (u.type === 'missile-silo') { this.spawn('nuclear-missile', u.own, u.x, u.y, { aimAt: [x, y], face: Math.atan2(y - u.y, x - u.x) }); this.tell(null, `${name} has launched a nuclear missile!`, 'warn', [Math.round(x), Math.round(y)]); }
    else { (this.holes ??= []).push({ own: u.own, id: u.id, x, y, till: this.time + 10 }); this.tell(null, `${name} has opened a black hole!`, 'warn', [Math.round(x), Math.round(y)]); } return '';
  },
  powersTick() {
    for (const u of this.list) if (u.aimAt && !u.dead) { const [x, y] = u.aimAt, dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy); if (d <= 120) { u.x = x; u.y = y; this.kill(u); } else { u.x += dx / d * 120; u.y += dy / d * 120; } }
    if (this.tickN % 10) return; const T = this.time;
    if (this.holes?.length) { this.holes = this.holes.filter(h => h.till > T); for (const h of this.holes) { this.emit('hole', { x: Math.round(h.x), y: Math.round(h.y), r: 400 }); const from = { id: h.id, own: h.own, d: {}, traits: {}, dead: true, bld: true, kills: -1e9 }; this.near(h.x, h.y, 400, o => { if (!o.dead) this.damage(from, o, 1000, 'spells', 'plain'); }); } }
    for (const u of [...this.list]) { if (u.dead || u.site || u.in) continue; const t = u.traits, foe = u.target && this.units.get(u.target); if (foe) this.castTick(u, foe);
      if (t.ward1) this.near(u.x, u.y, 300, o => { if (o.bld || o.fly || o.hp >= o.max && o.mana >= o.maxMana || !this.ally[u.own][o.own] || MACHINE.test(o.type)) return; o.hp = Math.min(o.max, o.hp + o.max * .01); o.mana = Math.min(o.maxMana, o.mana + o.maxMana * .01); });
      if (t.lead) this.near(u.x, u.y, 1500, o => { if (o.bld || !this.ally[u.own][o.own]) return; this.buff(o, 'lead', 1.5, { swift: 1 }); if (o.regen > 0) o.hp = Math.min(o.max, o.hp + o.regen); });
      if (t.rage && foe) this.buff(u, 'berserk', 2, { haste: .5, swift: .3 });
      if (t.bond && !(u.bondAt > T)) { const hurt = []; this.near(u.x, u.y, 1000, o => { if (!o.bld && o.hp < o.max - 200 && this.ally[u.own][o.own]) hurt.push(o); }); if (hurt.length) { u.bondAt = T + 45; let n = 5000; for (const o of hurt.sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, 10)) { this.mend(o, n); n *= .75; } } }
      if (t.fervor && foe && !(u.fervorAt > T)) { let who = null; this.near(u.x, u.y, 600, o => { if (!who && !o.bld && o.d.weapon && o.target && this.ally[u.own][o.own] && !(o.buffs?.fervor?.till > T)) who = o; }); if (who) { u.fervorAt = T + 20; this.buff(who, 'fervor', 60, { might: .25, arm: 600 }); } }
      if (u.boss && foe && !(u.callAt > T)) { u.callAt = T + 30; for (let i = 0; i < 3; i++) { const a = u.face + (i - 1) * .9, o = this.spawn('emperors-royal-advisor', EMPEROR, u.x + Math.cos(a) * 300, u.y + Math.sin(a) * 300, { until: T + 120, quiet: true }); this.start(o, { t: 'attack-move', x: foe.x, y: foe.y }); } this.tell(null, 'The Emperor calls his advisors to his side!', 'warn'); }
    }
  },
};
