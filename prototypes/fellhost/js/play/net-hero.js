// Fellhost — your hero in an ONLINE battle (docs/NETCODE.md): the same interface as js/sim/hero.js createHero, but
// nothing here touches the battle. Your hero is moved here at once (predicted) and sent to the server ten times a
// second; spells go to the server as one of its spell kinds and come back as stamped inputs that every page applies
// the same way. The looks (wind-up, the area) are drawn at once on your page; the hits come from the battle itself.
//
//   const h = createNetHero(net, { cls, stats, T })   h.step(input, dt) each frame · h.state() · h.drain() · h.pos
import { SPELL } from '../net/battle-net.js';

const TAU = Math.PI * 2;
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

/** A class ability → the server's spell kinds (chain nova fire dodge heal strike). */
export function spellKind(a) {
  if (a.kind === 'chain') return 'chain';
  if (a.kind === 'heal') return 'heal';
  if (a.kind === 'around') return 'nova';
  return 'fire';                               // swings, lines, charges, bolts and ground blasts: a cone ahead online
}

export function createNetHero(net, { cls, stats, T }) {
  const B = net.battle, b = B.b, slot = B.me;
  const me = b.groups[slot.hero].heroS;
  const looks = [];
  let x = me.x, z = me.z, yaw = me.yaw, vx = 0, vz = 0, mana = stats.mana, basicCd = 0, dodgeCd = 0, dodgeLeft = 0, dodgeDir = [0, 0], casting = 0;
  const cds = cls.abilities.map(() => 0);
  const mounted = !!me.def.mount;
  B.onSnap = (sx, sz) => { x = sx; z = sz; };          // the server clamped a move: back to where it says

  function step(input, dt) {
    basicCd = Math.max(0, basicCd - dt); dodgeCd = Math.max(0, dodgeCd - dt); casting = Math.max(0, casting - dt);
    for (let k = 0; k < cds.length; k++) cds[k] = Math.max(0, cds[k] - dt);
    if (!me.alive) return;
    mana = Math.min(stats.mana, mana + T.manaRegen * dt);
    if (input.yaw != null) yaw += wrapA(input.yaw - yaw) * Math.min(1, dt * 14);
    if (dodgeLeft > 0) { const sp = T.dodgeDistance / T.dodgeTime; x += dodgeDir[0] * sp * dt; z += dodgeDir[1] * sp * dt; dodgeLeft -= dt; }
    else {
      const want = (mounted ? T.heroRideSpeed : T.heroRunSpeed) * (casting > 0 ? 0.35 : 1);
      const mx = input.mx || 0, mz = input.mz || 0, ml = Math.min(1, Math.hypot(mx, mz));
      const tvx = ml > 0.05 ? mx / Math.hypot(mx, mz) * want * ml : 0, tvz = ml > 0.05 ? mz / Math.hypot(mx, mz) * want * ml : 0;
      const acc = (mounted ? 14 : 30) * dt;
      vx += Math.max(-acc, Math.min(acc, tvx - vx)); vz += Math.max(-acc, Math.min(acc, tvz - vz));
      x += vx * dt; z += vz * dt;
      if (input.yaw == null && Math.hypot(vx, vz) > 0.5) yaw += wrapA(Math.atan2(vx, vz) - yaw) * Math.min(1, dt * 10);
    }
    for (const s of b.soldiers) {
      if (s === me || !s.alive || s.fled) continue;
      const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
      const d = Math.hypot(dx, dz), m = me.r + s.r; if (d < m && d > 1e-4) { x = s.x + dx / d * m; z = s.z + dz / d * m; }
    }
    net.sendHero(Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round(yaw * 1000) / 1000);
    if (input.dodge && mounted) looks.push({ k: 'refuse', why: 'mounted' });      // F1.8: no dodge on horseback
    else if (input.dodge && dodgeCd <= 0) {
      let dx = input.mx || 0, dz = input.mz || 0; const l = Math.hypot(dx, dz);
      if (l < 0.1) { dx = -Math.sin(yaw); dz = -Math.cos(yaw); } else { dx /= l; dz /= l; }
      dodgeDir = [dx, dz]; dodgeLeft = T.dodgeTime; dodgeCd = Math.max(T.dodgeCooldown, SPELL.dodge.cd);
      net.sendCast('dodge');
      looks.push({ k: 'dodge', x, z, dir: dodgeDir });
    }
    if (input.cast != null && cls.abilities[input.cast]) {
      const k = input.cast, a = cls.abilities[k], kind = spellKind(a), cost = (a.mana != null ? a.mana : Math.round(a.mp * T.manaCostMult));
      if (cds[k] > 0) looks.push({ k: 'refuse', why: 'cooldown', slot: k });
      else if (mana < cost) looks.push({ k: 'refuse', why: 'mana', slot: k });
      else {
        mana -= cost; cds[k] = Math.max(a.cooldown, SPELL[kind].cd); casting = 0.35;
        const aim = input.aim || { x: x + Math.sin(yaw) * 14, z: z + Math.cos(yaw) * 14 };
        net.sendCast(kind, aim, yaw);
        looks.push({ k: 'cast', slot: k, id: a.id, name: a.name, element: a.element, kind: a.kind, wind: 0, x, z, yaw });
        const P = SPELL[kind];
        if (kind === 'nova') looks.push({ k: 'impact', shape: 'ring', x, z, radius: P.radius, element: a.element, hits: 0, explode: true });
        else if (kind === 'fire') looks.push({ k: 'impact', shape: 'line', x, z, yaw, length: P.length, width: Math.tan(P.angle) * P.length, element: a.element, hits: 0 });
        else if (kind === 'heal') looks.push({ k: 'heal', x, z });
      }
    }
    if (input.attack && basicCd <= 0 && casting <= 0) {
      basicCd = Math.max(T.basicEvery, SPELL.strike.cd);
      net.sendCast('strike', null, yaw);
      looks.push({ k: 'swing', x, z, yaw, hits: 0 });
    }
  }
  return {
    step, me, get pos() { return { x, z, yaw, vx, vz }; },
    state: () => ({ x, z, yaw, hp: me.hp, max: me.max, alive: me.alive, mana, maxMana: stats.mana, cds: cds.slice(), maxCds: cls.abilities.map((a) => Math.max(a.cooldown, SPELL[spellKind(a)].cd)), costs: cls.abilities.map(a => (a.mana != null ? a.mana : Math.round(a.mp * T.manaCostMult))), basicCd, dodgeCd, casting, mounted }),
    drain: () => looks.splice(0, looks.length),
  };
}
