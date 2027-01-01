// People, food, money, science and ages.
import * as R from './rules.js'; import { ageCost } from './options.js';
export const economy = {
  economyTick() {
    const n = this.tickN, each = fn => { for (const p of this.players) if (p.active && p.role === 'empire' && p.started && !p.out) fn(p); };
    if (n % 50 === 0) each(p => this.payday(p)); if (n % 75 === 0) this.homesGrow(each); if (n % 20 === 0) each(p => this.scienceTick(p)); if (n % 10 === 0) this.cheer();
  },
  foodMade(p) { let f = Math.floor(p.farms * (1000 + 500 * p.research.farming) * this.rule.harvest / 100); const k = this.gain(p, 'food'); if (k !== 1) f = Math.floor(f * k); if (this.places?.length) f += this.placeGain(p, 'food'); return p.profile === 'collector' ? f + Math.floor(f / 5) : f; },
  foodNeeded(p) { const n = Math.floor(p.citizens * p.rations * p.rations / 100), k = this.appetite(p); return k === 1 ? n : Math.floor(n * k); },
  incomeOf(p) { const h = Math.floor(p.happiness / 100), c = Math.floor(p.citizens * p.work.trade / 100), k = this.gain(p, 'gold'), G = Math.floor((5 + Math.floor(p.citizens * p.tax * h / 5000) + Math.floor(c * h * 6 / 3000) + Math.floor(c * h * p.tax / 3000)) * this.rule.income / 100), g = (k === 1 ? G : Math.floor(G * k)) + (this.places?.length ? this.placeGain(p, 'gold') : 0); return p.profile === 'collector' ? g + Math.floor(g / 5) : g; },
  woodOf(p) { const W = Math.floor((10 + Math.floor(Math.floor(p.citizens * p.work.industry / 100) / 5)) * this.rule.income / 100), k = this.gain(p, 'wood'), w = (k === 1 ? W : Math.floor(W * k)) + (this.places?.length ? this.placeGain(p, 'wood') : 0); return p.profile === 'collector' ? w + Math.floor(w / 5) : w; },
  payday(p) { // every 5 seconds
    if (this.rule.arsenal) this.tally(p); if (p.steward) this.stewardStep(p); const was = p.food, army = [...this.list].filter(u => u.own === p.id && !u.bld && !u.dead && !u.fly && u.type !== 'worker'), some = 1 + Math.floor(army.length / 10); p.starving = false; p.food += this.foodMade(p); const need = this.foodNeeded(p);
    if (p.food >= need) p.food -= need; else { p.food = 0; p.happiness -= 50; if (p.citizens > 0) { p.starving = true; this.tell(p.id, 'Your people are starving!', 'warn'); } for (const u of army.splice(0, some)) this.kill(u); }
    if (!p.starving && was > p.food * 1.1) this.tell(p.id, 'Food is dropping fast', 'food'); p.food = Math.min(1e9, p.food);
    if (p.happiness < 200 && army.length) { for (const u of army.splice(0, some)) this.rebel(u); this.tell(p.id, 'Some of your units are rebelling!', 'warn'); }
    const out = p.powerNeed > p.powerMade; if (out !== p.powerOut) { p.powerOut = out; this.tell(p.id, out ? 'Power offline! Powered buildings have stopped' : 'Power is back online', out ? 'warn' : 'good'); }
    p.happiness = Math.max(0, Math.min(1000, p.happiness + this.moodChange(p))); p.income = this.incomeOf(p); p.woodIncome = this.woodOf(p); const share = p.pay ?? 0; p.gold += Math.floor(p.income * (100 - share) / 100); p.wood += p.woodIncome; if (share && p.hired !== undefined) this.payHero?.(p);
    if (p.work.science > 0 && !p.project && p.citizens > 0 && (p.noProject = (p.noProject ?? 0) + 1) > 2) { p.noProject = 0; this.tell(p.id, 'People work in science, but no project is chosen', 'warn'); }
  },
  homesGrow(each) { // every 7.5 seconds
    each(p => { p.citizens = 0; }); const mine = new Map();
    for (const u of [...this.list]) { if (u.dead || u.site || !R.HOMES.includes(u.type)) continue; const p = this.players[u.own]; if (!p.active || p.out) continue; (mine.get(p.id) ?? mine.set(p.id, []).get(p.id)).push(u); p.citizens += Math.floor(u.mana); const step = R.HOMES.indexOf(u.type);
      if (u.mana >= u.maxMana - .01 && step < 6 && p.age >= R.HOME_AGE[step + 1]) { this.become(u, R.HOMES[step + 1]); } else if (u.mana < u.maxMana * .4 && step > 0) this.become(u, R.HOMES[step - 1]);
      let m = u.mana; if (p.food <= 0) m -= u.maxMana * .1; m += ((p.happiness / 250) + (p.work.relax / 7.5) - 15) * 4; if (p.starving) m -= 2 + u.maxMana * .1; if (this.lot === 'plague') m -= u.maxMana * .02 * this.force('plague'); if (this.lot === 'babies') m += u.maxMana * .03 * this.force('babies'); if (this.pol(p, 'openGates')) m += u.maxMana * .012; u.mana = Math.max(0, Math.min(u.maxMana, m)); }
    const pick = this.int(1, 40) - 1; if (this.rule.fires && this.time > this.grace && mine.has(pick)) { const h = mine.get(pick), u = h[this.int(0, h.length - 1)]; this.fire(u); }
  },
  become(u, type) { const share = u.hp / u.max; u.type = type; u.d = this.D[type]; this.restat(u, true); u.hp = u.max * share; u.r = u.d.cells * 16; this.emit('become', { id: u.id, utype: type }); },
  cheer() { // homes fill faster near a fire, a market, a church...
    const by = new Map(); for (const u of this.list) { const c = !u.dead && !u.site && u.own < 12 && R.CHEER[u.type]; if (c) (by.get(u.own) ?? by.set(u.own, []).get(u.own)).push([u, ...c]); }
    for (const u of this.list) { if (u.dead || u.site || !R.HOMES.includes(u.type)) continue; const got = {}; for (const [b, kind, r, n] of by.get(u.own) ?? []) if (Math.hypot(b.x - u.x, b.y - u.y) - u.r <= r && Math.abs(n) > Math.abs(got[kind] ?? 0)) got[kind] = n; let s = 0; for (const k in got) s += got[k]; u.cheer = s; if (s) u.mana = Math.max(0, Math.min(u.maxMana, u.mana + s)); }
  },
  fire(u) { const p = this.players[u.own]; this.tell(p.id, 'One of your houses has caught fire!', 'warn', [u.x, u.y]); u.burning = this.time + 30; u.fireLife = 8; u.fireman = this.list.filter(b => b.own === u.own && b.type === 'fire-department' && !b.site && !b.dead).length; this.emit('fire', { id: u.id }); this.burn(u); },
  burn(u) { if (u.dead || u.burning <= this.time) { u.burning = 0; return; } u.fireLife -= (u.fireman ?? 0) * .8; if (u.fireLife <= 0) { u.burning = 0; this.emit('fireout', { id: u.id }); return; } u.hp -= u.max * .04 * this.force('fires'); if (u.hp <= 0) this.kill(u); else this.after(1, 'burn', u); },

  // ---- science ---------------------------------------------------------------------------------------------------------
  researchCost(p, k) { const r = R.RESEARCH[k]; return r.base + r.step * p.research[k]; },
  offers(p) { const lab = this.list.some(u => u.own === p.id && u.type === 'science-laboratory' && !u.site && !u.dead); if (!lab) return []; const open = k => p.research[k] < R.RESEARCH[k].max, share = k => p.research[k] / R.RESEARCH[k].max, all = Object.keys(R.RESEARCH); return [...all.filter(k => R.RESEARCH[k].pool && open(k)).sort((a, b) => share(a) - share(b)).slice(0, 4), ...all.filter(k => !R.RESEARCH[k].pool && open(k) && (!R.RESEARCH[k].tech || p.age >= 13))]; },
  scienceTick(p) { // scientists cost gold; without it they stop
    if (!p.project) return; const c = p.project, pay = Math.floor(Math.floor(p.citizens * p.work.science / 100) / 25); if (pay > 0 && p.gold <= pay) { if (!(p.broke > this.time)) { p.broke = this.time + 40; this.tell(p.id, 'Science has stopped: not enough gold to pay the scientists', 'no'); } return; } p.gold -= pay; c.left -= this.rule.quick ? c.left : Math.floor(Math.floor(p.citizens * p.work.science / 100) / 20) * this.rule.science / 100 * this.gain(p, 'science'); if (c.left > 0) return; p.research[c.kind]++; p.project = null; this.tell(p.id, R.RESEARCH[c.kind].name + ' research complete', 'good'); this.emit('researched', { kind: c.kind }, p.id); this.restatOwner(p.id); if (this.rule.autoScience) { const next = this.offers(p).sort((a, b) => this.researchCost(p, a) - this.researchCost(p, b))[0]; if (next) this.study(p, next); } },
  study(p, kind) { if (p.project || !this.offers(p).includes(kind)) return false; const n = this.researchCost(p, kind); p.project = { kind, need: n, left: n }; return true; },
  setWork(p, kind, up) { // steps of 5%, taken from or given back to rest
    if (!['industry', 'trade', 'science'].includes(kind)) return false; const w = p.work; if (up ? w.relax < 5 : w[kind] < 5) return false; w[kind] += up ? 5 : -5; w.relax += up ? -5 : 5; return true;
  },
  nextAge(p) { return p.age >= 20 ? null : ageCost(this.rule, R.AGE_COST[p.age - 1]); },
};
