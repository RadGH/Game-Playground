// Dig and Haul: the "what next" line under the top bar. One short goal from where the game stands, said once in the
// HUD (never a toast), and what tapping it opens. The numbers come from the sim's own data.
import { W, G } from '../sim/defs.js';

export function nextGoal(sim, dev = 'keys') {
  const S = sim.S, K = sim.K, D = sim.D, st = S.stats, touch = dev === 'touch', pad = dev === 'pad';
  const lumpName = k => D.lumps[D.lumpId[k]].name.toLowerCase();
  if (!st.dug) return { key: 'dig', text: 'Drive into the ground', sub: touch ? 'Push the stick down: the machine drills whatever it runs into.' : pad ? 'Push the stick down: the machine drills whatever it runs into.' : 'Hold S or the down arrow: the machine drills whatever it runs into.' };
  if (!st.delivered && !S.lumps) return { key: 'ore', text: 'Find some ore', sub: 'The glinting rock a few tiles down. Drill it and it drops as lumps.' };
  if (!st.delivered && !st.placed) return { key: 'rig', text: 'Lumps only count at HQ', sub: `${touch ? 'Tap Build' : pad ? 'Press Y' : 'Press B'}: lay a belt under the lumps, a lift up the shaft, and a belt to the yellow intake.` };
  if (!st.delivered) return { key: 'first', text: 'Get a lump to the intake', sub: 'A lift tips into the tile beside its top. Tap any piece to see why it has stopped.' };
  if (st.delivered < 10) return { key: 'ten', text: `Bring 10 lumps home (${st.delivered} of 10)`, sub: 'Every lump that reaches HQ pays, and goes into stock for upgrades.' };
  const next = K.hqNext();
  if (!next) return { key: 'done', text: 'The deep is yours', sub: 'HQ is complete. Keep the lines running.', act: 'hq' };
  // the signal's reach, said when the machine is stood at its edge
  const m = S.m; if (m.y >= G && m.y + 1 < 148 && !S.sig[(m.y + 1) * W + m.x] && !S.relays.length) return { key: 'relay', text: 'The signal ends here', sub: `${touch ? 'Build' : pad ? 'Y' : 'B'}, then a relay: it carries the signal ${K.val('relay')} tiles on.` };
  const miss = []; if (S.hq.credits < next.credits) miss.push(`${next.credits - S.hq.credits} more credits`);
  for (const [k, n] of Object.entries(next.mats || {})) if ((S.hq.stock[k] || 0) < n) miss.push(`${n - (S.hq.stock[k] || 0)} more ${lumpName(k)}`);
  if (!miss.length) return { key: 'hqready', text: `Build HQ up: the ${next.name}`, sub: 'Everything it needs is in stock. Open HQ.', act: 'hq', ready: true };
  return { key: `hq${S.hq.level}`, text: `Next: the ${next.name}`, sub: `Needs ${miss.join(', ')}.`, act: 'hq' };
}
