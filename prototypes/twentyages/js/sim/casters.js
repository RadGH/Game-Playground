// What enemy leaders and the stranger monsters cast by themselves while they fight. One row per power: how often (seconds), how far, and what happens.
// Times have two numbers: for ordinary units and for heroes.
const time = (t, a, b) => t.hero ? b : a, ground = o => !o.fly;
export const CASTS = {
  A044: { cd: 60, r: 300, does(W, u, t) { W.emit('fx', { k: 'coil', x: R(u.x), y: R(u.y), x2: R(t.x), y2: R(t.y), id: u.id }); W.damage(u, t, 4 * (u.stats?.str ?? 10), 'spells', 'sure'); } },
  A083: { cd: 5, r: 600, free: 'cripple', does(W, u, t) { W.buff(t, 'cripple', time(t, 30, 10), { swift: -.5, haste: -.25, might: -.25 }); W.curse(t, 'cripple'); } },
  A0AO: { cd: 5, r: 600, free: 'curse', does(W, u, t) { W.buff(t, 'curse', time(t, 30, 10), { miss: .5 }); W.curse(t, 'curse'); } },
  A0AB: { cd: 60, r: 800, does(W, u) { W.buff(u, 'frenzy', 30, { haste: .5 }); W.curse(u, 'frenzy'); } },
  A0B8: { cd: 300, r: 1000, friends: true, does(W, u) { const l = []; W.near(u.x, u.y, 1000, o => { if (!o.bld && W.ally[u.own][o.own] && o.hp < o.max * .5) l.push(o); }); if (!l.length) return false; for (const o of l.sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, 2)) W.mend(o, o.max); } },
  A08Y: { cd: 10, r: 600, does(W, u, t) { t.slow = W.time + time(t, 15, 5); t.slowBy = .35; if (t.buffs) for (const k of ['strength', 'bless', 'potion', 'banner', 'horn']) delete t.buffs[k]; W.curse(t, 'purge'); } },
  A0A9: { cd: 60, r: 600, does(W, u, t) { const { x, y } = t; W.emit('fx', { k: 'meteor', x: R(x), y: R(y), r: 300 }); W.around(u, x, y, 300, o => { if (!o.boss && ground(o)) o.stun = Math.max(o.stun, W.time + 5); }); for (let i = 1; i <= 10; i++) W.after(i, 'scorch', { by: u.id, own: u.own, x, y }); } },
  A03K: { cd: 5, r: 600, free: 'slowed', does(W, u, t) { W.buff(t, 'slowed', time(t, 30, 10), { swift: -.5, haste: -.5 }); W.curse(t, 'slow'); } },
  A08Q: { cd: 7.5, r: 600, does(W, u, t) { const l = []; W.near(u.x, u.y, 600, o => { if (!o.bld && !o.boss && W.hostile(u.own, o.own) && !(o.stun > W.time) && !(o.hurt > W.time - 1)) l.push(o); }); const o = l[0]; if (!o) return false; o.stun = W.time + time(o, 30, 5); o.asleep = true; W.curse(o, 'sleep'); } },
  A0A8: { cd: 20, r: 600, does(W, u) { W.buff(u, 'frenzy', 20, { haste: 1.25, swift: .25 }); W.curse(u, 'frenzy'); } },
  A0BP: { cd: 10, r: 700, does(W, u, t) { const a = Math.atan2(t.y - u.y, t.x - u.x), c = Math.cos(a), s = Math.sin(a); W.emit('fx', { k: 'impale', x: R(u.x), y: R(u.y), x2: R(u.x + c * 600), y2: R(u.y + s * 600) }); W.around(u, u.x + c * 300, u.y + s * 300, 400, o => { if (o.fly || o.bld) return; const dx = o.x - u.x, dy = o.y - u.y, along = dx * c + dy * s, off = Math.abs(dy * c - dx * s); if (along < 0 || along > 600 + o.r || off > 100 + o.r) return; if (!o.boss) o.stun = Math.max(o.stun, W.time + time(o, 10, 2)); W.damage(u, o, 2000, 'spells', 'sure'); }); } },
  A08T: { cd: 10, r: 1000, does(W, u) { W.emit('fx', { k: 'howl', x: R(u.x), y: R(u.y), r: 1000 }); W.around(u, u.x, u.y, 1000, o => { if (!o.bld) W.buff(o, 'howl', 10, { might: -.25 }); }); } },
  A0BL: { cd: 10, r: 250, does(W, u) { W.emit('fx', { k: 'slam', x: R(u.x), y: R(u.y), r: 250 }); W.around(u, u.x, u.y, 250, o => { if (!o.bld && ground(o)) W.buff(o, 'slammed', time(o, 10, 3), { swift: -.5, haste: -.25 }); }); } },
  A08X: { cd: 30, r: 500, does(W, u, t) { W.emit('fx', { k: 'frost', x: R(u.x), y: R(u.y), x2: R(t.x), y2: R(t.y), id: u.id }); t.stun = Math.max(t.stun, W.time + time(t, 2.5, .5)); } },
  // hired soldiers
  A004: { cd: 5, r: 750, does(W, u) { W.around(u, u.x, u.y, 750, o => { if (!o.bld && W.canHit(o, u) && !o.boss) { o.target = u.id; o.chase = true; o.route = null; } }); W.emit('fx', { k: 'taunt', x: R(u.x), y: R(u.y), r: 300 }); } },
  A09H: { cd: 30, r: 750, does(W, u) { W.around(u, u.x, u.y, 750, o => { if (!o.bld) W.buff(o, 'chant', 30, { might: .1 }); }, true); W.curse(u, 'chant'); } },
  S005: { cd: 1, r: 500, does(W, u) { W.around(u, u.x, u.y, 500, o => { if (!o.bld) W.buff(o, 'dread', 1.6, { swift: -.25, haste: -.25 }); }); } },
};
const R = Math.round, LIST = new WeakMap();
const castsOf = d => { let l = LIST.get(d); if (!l) LIST.set(d, l = (d.abilities ?? []).filter(a => CASTS[a])); return l; };
export const casters = {
  around(u, x, y, r, fn, friends = false) { this.near(x, y, r, o => { if (!o.safe && (friends ? this.ally[u.own][o.own] : this.hostile(u.own, o.own))) fn(o); }); },
  curse(t, k) { this.emit('fx', { k, x: R(t.x), y: R(t.y), id: t.id, on: t.id }); },
  scorch(b) { const u = this.units.get(b.by) ?? null; this.emit('fx', { k: 'fire', x: R(b.x), y: R(b.y), r: 300 }); this.around(b, b.x, b.y, 300, o => { if (!o.fly) this.damage(u, o, o.max * .03, 'spells', 'sure'); }); },
  castTick(u, foe) { // once a second for whoever is fighting
    const l = castsOf(u.d); if (!l.length || !foe || u.stun > this.time || u.in) return; const at = u.castAt ??= {}, d = Math.hypot(foe.x - u.x, foe.y - u.y) - foe.r;
    for (const k of l) { const C = CASTS[k]; if (at[k] > this.time || d > C.r) continue; if (!C.friends && foe.bld && ['A083', 'A0AO', 'A08Y', 'A0A8', 'A03K', 'A0BP', 'A08X', 'A0BL', 'A08T'].includes(k)) continue; if (C.free && foe.buffs?.[C.free]?.till > this.time) continue; if (C.does(this, u, foe) === false) continue; at[k] = this.time + C.cd; if (!['S005'].includes(k)) break; }
  },
};
