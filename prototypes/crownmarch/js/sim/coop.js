// Crownmarch — playing together (R4): what one seat can do for another, the reference's diplomacy minus war (owner D3:
// co-op only). Pure, inside the sim (the room server runs it; solo has one seat and never calls it).
//
//   const C = createCoop(ctx)            ctx: the sim's parts (seats, works, heroes, events, time)
//   C.command(seat, msg) → { ok, reason }
//     { t: 'hire', hero }                an empire hires a hero player: pay starts at 5 % of its gold income
//     { t: 'fire' }                      lets its hired hero go (pay back to 0)
//     { t: 'pay', by: ±5 }               pay up or down in 5 % steps, 5–100 %
//     { t: 'giveFood', to, n }           food to another empire
//     { t: 'giveTp', to, n }             trade points to a hero player
//     { t: 'share', to, on }             let another player command your people and buildings (or stop)
//   C.canControl(by, owner)              may seat `by` command seat `owner`'s units and buildings?
//   C.paid(seat, E, income)              the empire's 5 s tick: the hired hero's pay is banked; every 10th tick he gets it
//   C.record(seat)                       the coop numbers for the page (trade points, who is hired, shares)
//
// The reference's rules, kept (ANALYSIS §6 and "Trade Points"): the empire's gold income is cut by the pay share
// (empire.js economyTick, E.payment); each tick banks floor(income × pay / 75) + 3 × pay XP and floor(pay / 25) trade
// points; every 10th tick (50 s) the hired hero gets the bank and it resets. Firing does not reset the bank (the
// reference: it goes to the next hero hired). Nothing stops two empires hiring the same hero. Food goes only to an
// empire, trade points only to a hero player; never to yourself, never more than you have, never below 0.
// Ours: hiring needs your town hall to stand (the reference's Hire button lives in the town hall); a hero player is a seat
// with a hero that has not fallen for good; amounts are whole numbers.
import { fmt } from '../../../../shared/format.js';

export const PAY = { start: 5, step: 5, min: 5, max: 100, every: 10 };

/** The bank after one 5 s tick of pay (pure: tests reproduce the reference's integer sums). */
export function bankPay(bank, income, pay) {
  const b = { counter: bank.counter + 1, xp: bank.xp + Math.floor(income * pay / 75) + pay * 3, tp: bank.tp + Math.floor(pay / 25) };
  if (b.counter >= PAY.every) return { bank: { counter: 0, xp: 0, tp: 0 }, out: { xp: b.xp, tp: b.tp } };
  return { bank: b, out: null };
}

export function createCoop(ctx) {
  const { seats, events } = ctx;
  const banks = new Map();             // empire seat → { counter, xp, tp } (kept when a hero is let go — the reference)
  const say = (seat, text, kind = 'info') => events.push({ t: 'say', seat, text, kind });
  const nameOf = s => seats[s]?.name || `Player ${s + 1}`;
  const isEmpire = s => !!ctx.works?.emp(s);
  const heroOf = s => ctx.heroes?.of(s) || null;
  const isHeroPlayer = s => { const h = heroOf(s); return !!h && !h.hd.fallen; };
  const seat = s => (Number.isInteger(s) && s >= 0 && s < seats.length ? seats[s] : null);
  const whole = n => (Number.isFinite(+n) ? Math.floor(+n) : NaN);

  function command(from, m) {
    const me = seat(from); if (!me) return { ok: false, reason: 'You have no seat.' };
    switch (m.t) {
      case 'hire': {
        if (!isEmpire(from)) return { ok: false, reason: 'Only an empire hires a hero.' };
        const em = ctx.works.emp(from);
        if (!ctx.works.town.hasHall(from)) return { ok: false, reason: 'Build a town hall first: heroes are hired there.' };
        if (me.hire != null) return { ok: false, reason: `You already pay ${nameOf(me.hire)}. Let them go first.` };
        const to = seat(m.hero); if (!to) return { ok: false, reason: 'No such player.' };
        if (m.hero === from) return { ok: false, reason: 'You cannot hire your own hero.' };
        if (!isHeroPlayer(m.hero)) return { ok: false, reason: `${nameOf(m.hero)} has no hero to hire.` };
        me.hire = m.hero; em.E.payment = PAY.start;
        if (!banks.has(from)) banks.set(from, { counter: 0, xp: 0, tp: 0 });
        events.push({ t: 'hired', seat: from, hero: m.hero, pay: PAY.start });
        say(from, `You hired ${nameOf(m.hero)}: they get ${PAY.start}% of your gold income as experience and trade points every 50 s.`, 'good');
        say(m.hero, `${nameOf(from)} hired your hero for ${PAY.start}% of their gold income.`, 'good');
        return { ok: true };
      }
      case 'fire': {
        if (me.hire == null) return { ok: false, reason: 'You have not hired a hero.' };
        const was = me.hire; me.hire = null;
        const em = ctx.works?.emp(from); if (em) em.E.payment = 0;
        events.push({ t: 'fired', seat: from, hero: was });
        say(from, `You let ${nameOf(was)} go.`, 'info');
        say(was, `${nameOf(from)} no longer pays your hero.`, 'bad');
        return { ok: true };
      }
      case 'pay': {
        const em = ctx.works?.emp(from);
        if (me.hire == null || !em) return { ok: false, reason: 'Hire a hero first.' };
        const by = Math.sign(+m.by || 0) * PAY.step;
        const next = Math.max(PAY.min, Math.min(PAY.max, em.E.payment + by));
        if (next === em.E.payment) return { ok: false, reason: by > 0 ? 'Already 100%: all your gold income goes to your hero.' : 'Pay is 5% at the least while you employ a hero.' };
        em.E.payment = next;
        events.push({ t: 'pay', seat: from, hero: me.hire, pay: next });
        return { ok: true, pay: next };
      }
      case 'giveFood': {
        const em = ctx.works?.emp(from);
        if (!em) return { ok: false, reason: 'Only an empire has food to give.' };
        const to = seat(m.to); if (!to) return { ok: false, reason: 'No such player.' };
        if (m.to === from) return { ok: false, reason: 'You cannot give food to yourself.' };
        const them = ctx.works.emp(m.to); if (!them) return { ok: false, reason: `${nameOf(m.to)} is not an empire.` };
        const n = whole(m.n);
        if (!(n >= 0)) return { ok: false, reason: 'Give 0 or more.' };
        if (n > em.E.food) return { ok: false, reason: `You have only ${fmt(Math.floor(em.E.food))} food.` };
        em.E.food -= n; them.E.food = Math.min(1e9, them.E.food + n);
        events.push({ t: 'gift', what: 'food', from, to: m.to, n });
        say(from, `${nameOf(m.to)} got your ${fmt(n)} food.`, 'good');
        say(m.to, `${nameOf(from)} gave you ${fmt(n)} food.`, 'good');
        return { ok: true };
      }
      case 'giveTp': {
        const to = seat(m.to); if (!to) return { ok: false, reason: 'No such player.' };
        if (m.to === from) return { ok: false, reason: 'You cannot give trade points to yourself.' };
        if (!heroOf(m.to)) return { ok: false, reason: `${nameOf(m.to)} is not a hero player.` };
        const n = whole(m.n);
        if (!(n >= 0)) return { ok: false, reason: 'Give 0 or more.' };
        if (n > (me.tp || 0)) return { ok: false, reason: `You have only ${fmt(me.tp || 0)} trade points.` };
        me.tp = (me.tp || 0) - n; to.tp = (to.tp || 0) + n;
        events.push({ t: 'gift', what: 'tp', from, to: m.to, n });
        say(from, `${nameOf(m.to)} got your ${fmt(n)} trade points.`, 'good');
        say(m.to, `${nameOf(from)} gave you ${fmt(n)} trade points.`, 'good');
        return { ok: true };
      }
      case 'share': {
        const to = seat(m.to); if (!to) return { ok: false, reason: 'No such player.' };
        if (m.to === from) return { ok: false, reason: 'You always command your own.' };
        const list = me.share || (me.share = []);
        const has = list.includes(m.to);
        if (m.on && has) return { ok: false, reason: `${nameOf(m.to)} can already command yours.` };
        if (!m.on && !has) return { ok: false, reason: `${nameOf(m.to)} cannot command yours.` };
        if (m.on) list.push(m.to); else list.splice(list.indexOf(m.to), 1);
        events.push({ t: 'share', from, to: m.to, on: !!m.on });
        say(from, m.on ? `${nameOf(m.to)} can now command your people and buildings.` : `${nameOf(m.to)} no longer commands yours.`, 'info');
        say(m.to, m.on ? `${nameOf(from)} lets you command their people and buildings.` : `${nameOf(from)} took back command of theirs.`, m.on ? 'good' : 'info');
        return { ok: true };
      }
    }
    return { ok: false, reason: 'Unknown order.' };
  }

  const canControl = (by, owner) => by === owner || (owner >= 0 && !!seats[owner]?.share?.includes(by));

  /** An empire's 5 s tick: the pay banked, paid out to the hired hero every 10th tick (50 s). */
  function paid(s, E, income) {
    const me = seats[s]; if (!me || me.hire == null || !(E.payment > 0)) return;
    const r = bankPay(banks.get(s) || { counter: 0, xp: 0, tp: 0 }, income, E.payment);
    banks.set(s, r.bank);
    if (!r.out) return;
    const hs = me.hire, h = heroOf(hs);
    if (h && !h.hd.fallen && r.out.xp > 0) ctx.heroes.give(h, r.out.xp);
    if (seats[hs]) seats[hs].tp = (seats[hs].tp || 0) + r.out.tp;
    events.push({ t: 'paid', seat: s, hero: hs, xp: r.out.xp, tp: r.out.tp });
    say(hs, `${nameOf(s)} paid your hero: ${fmt(r.out.xp)} experience${r.out.tp ? ` and ${fmt(r.out.tp)} trade points` : ''}.`, 'good');
  }

  /** What the page shows of the coop numbers for a seat. */
  function record(s) {
    const me = seats[s]; if (!me) return null;
    const em = ctx.works?.emp(s), bank = banks.get(s);
    return {
      tp: me.tp || 0,
      hire: me.hire != null ? { hero: me.hire, pay: em?.E.payment || 0, ticks: bank?.counter || 0, xp: bank?.xp || 0, tp: bank?.tp || 0 } : null,
      paidBy: seats.map((x, i) => (x.hire === s ? { seat: i, pay: ctx.works?.emp(i)?.E.payment || 0 } : null)).filter(Boolean),
      shares: [...(me.share || [])],
      sharedWithMe: seats.map((x, i) => (x.share?.includes(s) ? i : -1)).filter(i => i >= 0),
    };
  }

  return {
    command, canControl, paid, record, banks,
    saveState: () => ({ banks: [...banks] }),
    loadState(st) { banks.clear(); for (const [k, v] of st?.banks || []) banks.set(k, { ...v }); },
  };
}
