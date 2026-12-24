// Deepmark — the guide (round D14, fresh eyes): one line on the HUD that says the hero's next step, and a gold pointer
// that shows where it is — at the screen's edge with the metres while it is off the screen, over the spot once it is in
// view (lessons rule 67: every objective shows where it is, on screen and off). js/rules/nextstep.js decides the step;
// this only draws it. A tap on the line opens the quest log at that quest; a tap on the pointer walks there.
//
//   const G = createGuide(app, hudRoot, { clearRect })     G.attach(P)   G.update()   G.state() (tests)
import { esc } from '../../../../uikit/js/windows.js';
import { nextStep } from '../rules/nextstep.js';

const CHEVRON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 5 L27 16 L6 27 L11.5 16 Z" fill="currentColor" stroke="#1a1206" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const KIND_WORD = { hand: 'Done', goal: 'Task', take: 'Work', road: 'Onward' };

export function createGuide(app, root, { clearRect }) {
  const line = document.createElement('button');
  line.type = 'button'; line.className = 'dm-guide'; line.hidden = true;
  line.innerHTML = `<i class="dm-g-arrow">${CHEVRON}</i><span class="dm-g-body"><small data-g="kind"></small><b data-g="text"></b></span><em data-g="dist"></em>`;
  const ptr = document.createElement('button');
  ptr.type = 'button'; ptr.className = 'dm-gptr'; ptr.hidden = true;
  ptr.innerHTML = `<i class="dm-gp-arrow">${CHEVRON}</i><span data-g="pd"></span>`;
  root.append(line, ptr);
  const $ = (el, k) => el.querySelector(`[data-g=${k}]`);
  let P = null, step = null, at = 0, shown = '', lastDist = '', mode = '';

  line.addEventListener('click', () => { if (step?.quest) app.quests?.(step.quest.id); else app.map?.(); });
  ptr.addEventListener('click', () => { if (P && step?.to) { P.input.moveTo = { x: step.to.x, z: step.to.z }; P.input.followTarget = null; } });

  function here() {
    const S = P.S, pl = P.place;
    return {
      kind: S.kind, id: S.kind === 'dungeon' ? S.owner : S.zone?.id, name: S.name, deep: !!S.deep, cleared: !!S.cleared,
      npcs: (P.npcs || []).filter(n => !n.captive).map(n => ({ id: n.id, name: n.name, x: n.x, z: n.z })),
      spots: (pl.spots || []).map(s => ({ id: s.id, name: s.name, x: s.x, z: s.z })),
      start: pl.start || null,
    };
  }
  function refresh() {
    step = P && !P.S.dead ? nextStep(app.D, app.TOWN, P.char, here(), { npcName: id => app.npcName?.(id) || null }) : null;
    // in a party the mates' frames stand under the hero's: the line sits under the last of them
    const party = root.querySelector('.dm-party:not([hidden])'), fr = party && root.querySelector('.dm-frames')?.getBoundingClientRect();
    const top = fr ? `${Math.round(fr.bottom + 8)}px` : '';
    if (line.style.top !== top) line.style.top = top;
    const key = step ? `${step.kind}|${step.text}` : '';
    if (key !== shown) {
      shown = key;
      line.hidden = !step;
      if (step) {
        $(line, 'kind').textContent = KIND_WORD[step.kind] || '';
        $(line, 'text').innerHTML = esc(step.text);
        line.dataset.kind = step.kind;
        line.setAttribute('aria-label', `Next: ${step.text}`);
        line.classList.remove('dm-g-new'); void line.offsetWidth; line.classList.add('dm-g-new');
      }
    }
  }
  return {
    attach(p) { P = p; step = null; shown = ''; at = 0; line.hidden = true; ptr.hidden = true; },
    /** Each frame: the step is read again twice a second (a quest taken, a boss beaten); the pointer follows the camera. */
    update() {
      if (!P) return;
      const now = performance.now();
      if (now - at > 500) { at = now; refresh(); }
      const busy = P.S.dead || app.windows.count() > 0 || document.body.classList.contains('dm-bossfight') || !!P.S.target;   // (a foe in the target's frame: the fight has the screen, the line alone stays)
      const to = step?.to;
      // a narrow phone in a fight: the target's frame takes the line's place
      const away = !!P.S.target && innerWidth <= 700; if (line.classList.contains('dm-g-away') !== away) line.classList.toggle('dm-g-away', away);
      if (!step || !to || busy) { if (!ptr.hidden) ptr.hidden = true; line.classList.toggle('dm-g-nodir', !to); if (step && !to && lastDist) { lastDist = ''; $(line, 'dist').textContent = ''; } return; }
      line.classList.remove('dm-g-nodir');
      const h = P.hero, dx = to.x - h.x, dz = to.z - h.z, dist = Math.hypot(dx, dz);
      const d = P.cam.screenDirs();
      let sx = dx * d.right.x + dz * d.right.z, sy = -(dx * d.up.x + dz * d.up.z);
      const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l;
      const ang = Math.atan2(sy, sx);
      const dtxt = dist >= 3 ? `${Math.round(dist)} m` : '';
      if (dtxt !== lastDist) { lastDist = dtxt; $(line, 'dist').textContent = dtxt; $(ptr, 'pd').textContent = dtxt; }
      line.querySelector('.dm-g-arrow').style.transform = `rotate(${ang.toFixed(3)}rad)`;
      // the pointer: over the spot when it is in view, else at the edge of the clear part of the screen, towards it
      const R = clearRect(), y = (P.walk?.y?.(to.x, to.z) || 0), p = P.cam.project(to.x, y + 3.4, to.z);
      const seen = p.on && p.x > R.l + 20 && p.x < R.r - 20 && p.y > R.t + 10 && p.y < R.b - 10;
      if (dist < 3) { if (!ptr.hidden) ptr.hidden = true; return; }
      if (ptr.hidden) ptr.hidden = false;
      const m = seen ? 'over' : 'edge';
      if (m !== mode) { mode = m; ptr.dataset.mode = m; }
      if (seen) {
        ptr.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
        ptr.querySelector('.dm-gp-arrow').style.transform = 'rotate(1.5708rad)';
      } else {
        const hs = P.cam.project(h.x, (h.y ?? 0) + 0.9, h.z);
        const cx = Math.min(R.r, Math.max(R.l, hs.x)), cy = Math.min(R.b, Math.max(R.t, hs.y)), pad = 40;
        const tx = sx > 0 ? (R.r - pad - cx) / sx : sx < 0 ? (R.l + pad - cx) / sx : 1e9;
        const ty = sy > 0 ? (R.b - pad - cy) / sy : sy < 0 ? (R.t + pad - cy) / sy : 1e9;
        const t = Math.max(0, Math.min(tx, ty));
        ptr.style.transform = `translate(${Math.round(cx + sx * t)}px, ${Math.round(cy + sy * t)}px) translate(-50%, -50%)`;
        ptr.querySelector('.dm-gp-arrow').style.transform = `rotate(${ang.toFixed(3)}rad)`;
      }
    },
    state: () => ({ step: step && { kind: step.kind, text: step.text, to: step.to, quest: step.quest?.id || null }, line: !line.hidden, pointer: ptr.hidden ? null : mode }),
  };
}
