// Cairnhollow — the people: real Tabard bodies made from each person's generated look (race proportions, skin, hair,
// beard, face) dressed by their work (Tabard's trades wardrobe), with the far stand-in (one draw) past 30 m. A budget
// by quality: the people nearest the view get bodies first; the rest are the Folk 3D figure until a body is free.
// Raiders and lurkers are the Model Library's goblins and lizardfolk (js/render/monsters.js).
//   const folk = createPeople({ scene, mirror, quality, renderer, camera })
//   folk.update(dt, view, focus) · folk.posOf(id) → [x, y, z] (drawn: the camera and the bubbles follow it) · folk.bodyOf(id)
import * as THREE from 'three';
import { TILE, LEVEL, W, xOf, yOf, zOf, HOSTILE } from '../sim/consts.js';
import { createFolk3D } from '../../../../shared/folk3d.js';
import { createMonsters } from './monsters.js';
import { QUALITY } from './view.js';

const CLIP = { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', work: 'Interact', sit: 'Sitting_Idle_Loop', sitTalk: 'Sitting_Talking_Loop', talk: 'Idle_Talking_Loop', dance: 'Dance_Loop', attack: 'Sword_Attack', crouch: 'Crouch_Idle_Loop', down: 'Death01', pray: 'Crouch_Idle_Loop', play: 'Spell_Simple_Idle_Loop' };
const cellPos = c => [xOf(c) * TILE + 1, yOf(c) * LEVEL, zOf(c) * TILE + 1];

export function createPeople({ scene, mirror, quality = 'medium', renderer, camera }) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  const budget = (QUALITY[quality] || QUALITY.medium).bodies;
  const folk = createFolk3D({ THREE, parent: group, quality, tabard: { max: 0 }, shadows: quality !== 'low' });
  const monsters = createMonsters({ scene: group, quality });
  const P = new Map();          // id → { pos: Vector3, yaw, body, pending, want, clip, sig }
  let kit = null, kitLoading = null, building = 0, roster = '';
  const loadKit = () => kitLoading ||= Promise.all([import('../../../../avatar-3d/tabard/js/tabard.js'), import('../../../../avatar-3d/tabard/js/trades.js'), import('../../../../avatar-3d/tabard/js/preset.js')])
    .then(async ([T, TR, PR]) => { const [D, Wd] = await Promise.all([T.loadTabardData(), TR.loadTrades()]); kit = { T, TR, PR, D, W: Wd }; return kit; })
    .catch(e => { console.warn('[cairnhollow] Tabard not available', e); kit = false; return null; });
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

  /** Clothes by what they do: soldiers in guard gear, visitors by who they are, the rest by their best skill. */
  // a body is rebuilt when the clothes or the face change (grown up, grown old)
  const sigOf = p => jobOf(p) + '|' + (p.lookV || 0);
  function jobOf(p) { if (p.child) return 'villager'; if (p.rank) return p.jobLook; if (p.squad || p.kind === 'merc') return p.armed ? 'watch' : 'guard'; if (p.noble) return 'noble'; if (p.kind === 'visitor') return p.adventurer ? 'hunter' : (p.seedJob ||= ['trader', 'courier', 'merchant', 'shepherd', 'bard'][p.id % 5]); return p.jobLook || 'villager'; }
  async function build(e, p) {
    building++;
    try {
      const K = kit || await loadKit(); if (!K) { e.failed = true; return; }
      const look = p.look;
      const dress = K.TR.dressFor({ id: 'ch' + p.id, seed: p.id * 7919 + 13, job: jobOf(p), role: p.kind === 'visitor' ? 'villager' : 'worker' }, K.W, K.D.items, { sex: p.sex, tools: false, wealth: p.noble ? 5 : 'auto' });
      const body = await K.T.createTabard({ body: p.sex, items: dress.items, look: K.PR.tabardLook(K.PR.normalizePreset ? K.PR.normalizePreset(look) : look), clip: 'idle', calm: 0.6, clothDetail: 'low', texSize: quality === 'high' ? 'auto' : 512, lod: 'medium', pace: nextFrame });
      const [h, w] = look.scale || [1, 1];
      body.group.scale.set(w, h, w);
      body.group.traverse(o => { if (o.isMesh) { o.castShadow = quality !== 'low'; o.receiveShadow = true; } });
      if (e.dropped) { body.dispose?.(); return; }
      e.body = body; e.sig = sigOf(p); e.clip = null;
      e.root.add(body.group);
    } catch (err) { console.warn('[cairnhollow] a body failed', err?.message || err); e.failed = true; }
    finally { building--; }
  }
  function drop(e) { e.dropped = true; if (e.body) { e.root.remove(e.body.group); e.body.dispose?.(); e.body = null; } }

  const tmp = new THREE.Vector3();
  function target(p) {
    const a = cellPos(p.cell);
    if (p.next >= 0 && p.prog > 0) { const b = cellPos(p.next); return [a[0] + (b[0] - a[0]) * p.prog, a[1] + (b[1] - a[1]) * p.prog, a[2] + (b[2] - a[2]) * p.prog]; }
    // standing: a small offset by id so two people on one tile don't stand inside each other
    const o = ((p.id * 2654435761) >>> 0) % 1000 / 1000;
    return [a[0] + Math.cos(o * 6.28) * 0.45, a[1], a[2] + Math.sin(o * 6.28) * 0.45];
  }
  function clipFor(p, moving) {
    if (p.down) return 'down';
    if (moving) return p.task === 'fight' || p.task === 'flee' ? 'run' : 'walk';
    if (p.task === 'fight') return p.swing && mirror.tick - p.swing < 8 ? 'attack' : 'idle';
    switch (p.task) {
      case 'order': return 'work';
      case 'work': return p.job === 'music' ? 'play' : p.job === 'farm' ? 'crouch' : p.job === 'serve' ? 'talk' : p.job === 'train' ? 'attack' : 'work';
      case 'eat': case 'drink': return 'sit';
      case 'fun': return (p.id + Math.floor(mirror.day * 24)) % 3 === 0 ? 'dance' : 'sitTalk';
      case 'pray': return 'pray';
      case 'idle': return p.talking ? 'talk' : 'idle';
      case 'play': return (p.id + Math.floor(mirror.day * 48)) % 3 === 0 ? 'dance' : 'idle';
      case 'learn': return (p.id + Math.floor(mirror.day * 24)) % 2 ? 'crouch' : 'idle';
      default: return 'idle';
    }
  }

  return {
    group,
    posOf(id) { const e = P.get(id); return e ? [e.pos.x, e.pos.y, e.pos.z] : null; },
    bodyOf(id) { return P.get(id)?.body || null; },
    stats: () => ({ people: P.size, bodies: [...P.values()].filter(e => e.body).length, building }),
    update(dt, view, focus) {
      const list = mirror.people.filter(p => !p.held && p.cell >= 0 && !(p.gone && !p.dead) && p.kind !== 'engine');   // engines: js/render/engines.js
      const seen = new Set();
      const humans = [], monstersList = [];
      for (const p of list) {
        seen.add(p.id);
        let e = P.get(p.id);
        if (!e) { e = { pos: new THREE.Vector3(...target(p)), yaw: p.facing, root: new THREE.Group(), body: null }; e.root.name = 'person ' + p.id; group.add(e.root); P.set(p.id, e); }
        const [tx, ty, tz] = target(p);
        tmp.set(tx, ty, tz);
        const d = e.pos.distanceTo(tmp);
        if (d > 6) e.pos.copy(tmp); else e.pos.lerp(tmp, 1 - Math.exp(-dt * 10));
        e.moving = d > 0.05 && p.next >= 0;
        let want = p.facing; let dy = want - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * (1 - Math.exp(-dt * 8));
        e.hidden = yOf(p.cell) > view;
        e.p = p;
        (HOSTILE.has(p.kind) ? monstersList : humans).push(e);
      }
      for (const [id, e] of P) if (!seen.has(id)) { drop(e); group.remove(e.root); P.delete(id); }
      // bodies for the nearest, built one at a time
      const f = focus || [0, 0, 0];
      const ranked = humans.filter(e => !e.hidden).sort((a, b) => Math.hypot(a.pos.x - f[0], a.pos.z - f[2]) - Math.hypot(b.pos.x - f[0], b.pos.z - f[2]));
      ranked.forEach((e, i) => { e.want = i < budget; });
      for (const e of humans) if (e.hidden) e.want = false;
      for (const e of humans) if (!e.want && e.body && !e.keep) { /* keep built bodies unless far over budget */ if ([...P.values()].filter(x => x.body).length > budget + 6) drop(e), e.dropped = false; }
      if (!building) { const n = ranked.find(e => e.want && !e.body && !e.failed); if (n) { if (kit === null) loadKit(); n.dropped = false; build(n, n.p); } }
      // a body changes clothes when the job does (enlisted, hired)
      for (const e of humans) if (e.body && e.sig !== sigOf(e.p) && !building) { drop(e); e.dropped = false; }
      // place, pose
      const poses = [], ppl = [];
      for (const e of humans) {
        const p = e.p;
        e.root.position.copy(e.pos); e.root.rotation.set(0, e.yaw, 0);
        const sleeping = p.sleeping && !e.moving;
        e.root.visible = !e.hidden;
        if (e.body) {
          e.body.group.visible = !e.hidden;
          { const [sh, sw] = p.look?.scale || [1, 1]; e.body.group.scale.set(sw, sh, sw); }   // children grow day by day
          if (sleeping) { e.body.group.rotation.set(-Math.PI / 2, 0, 0); e.body.group.position.set(0, 0.62, -0.75); } else { e.body.group.rotation.set(0, 0, 0); e.body.group.position.set(0, 0, 0); }
          const c = sleeping ? 'idle' : clipFor(p, e.moving);
          if (c !== e.clip) { try { e.body.play(CLIP[c] || CLIP.idle, 0.25); } catch { e.body.play('Idle_Loop', 0.25); } e.clip = c; }
          if (camera) e.body.setLodDistance?.(camera.position.distanceTo(e.pos));
          e.body.update(dt);
        }
        // the cheap figure for anyone without a body yet
        poses.push({ x: e.pos.x, z: e.pos.z, heading: e.yaw, moving: e.moving, speed: 1.3, hidden: e.hidden || !!e.body });
        ppl.push({ id: p.id, seed: p.id * 131 + 7, job: jobOf(p) === 'guard' ? 'watch' : 'labourer', role: 'villager' });
      }
      const sig = ppl.map(x => x.id + x.job).join(',');
      if (sig !== roster) { roster = sig; folk.setPeople(ppl); }
      folk.update(dt, poses, null);
      // folk figures stand at y 0 in their own group: lift each to its floor through a per-instance y (groundAt)
      folk.group.children.forEach(m => { if (m.isInstancedMesh) { const a = m.instanceMatrix.array; let k = 0; for (const e of humans) { if (e.hidden || e.body) continue; a[k * 16 + 13] = e.pos.y; k++; } m.instanceMatrix.needsUpdate = true; } });
      monsters.update(dt, monstersList.map(e => ({ id: e.p.id, model: e.p.model, pos: e.pos, yaw: e.yaw, moving: e.moving, down: e.p.down || e.p.dead, attack: e.p.swing && mirror.tick - e.p.swing < 8, hidden: e.hidden })));
    },
  };
}
export const _W = W;
