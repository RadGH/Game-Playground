// A job in your hands: what the big button does on the site, the needle, the marked target, the hint. The rules are in the sim; this
// only says what you could do, and sends the same step the sim would have run (`work` in js/sim/work.js). promptFor() is pure.
import { promptFor, needle, quality } from '../world/job-kit.js';
import { clockText } from './mood.js';

const hhmm = h => `${String(h % 24).padStart(2, '0')}:00`;
const compass = (dx, dz) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];

export function createJobHands({ town, hands, timber, hud, say, sfx, truckAt, clip }) {
  const T = timber.T;
  let prompt = null, seconds = 0, last = null, flash = 0;
  const self = {
    prompt: () => prompt,
    get phase() { return prompt?.timed ? needle(seconds, self.period()) : null; },
    period() { const k = town.roster.work; return prompt?.timed === 'lever' ? k.pullSeconds * 2 : k.swingSeconds * 1.5; },
    label: () => prompt?.label ?? null,
    get seconds() { return seconds; },
    /** The big button. True if the job took the press. */
    use() {
      if (!prompt?.cmd) return false;
      const c = { kind: 'work', who: hands.me, ...prompt.cmd };
      hands.syncNow();
      if (prompt.timed) { const q = quality(self.phase); c.q = q; last = q; flash = 0.5; hud.jobPress(q >= town.roster.work.okAt); clip(prompt.timed === 'swing' ? 'lifeChop' : 'lifeLever'); if (prompt.timed === 'swing') { timber.hit(prompt.cmd.tree); sfx('wood.chop'); } else sfx('lever.pull'); }
      else if (prompt.cmd.verb === 'pull') { clip('lifeLever'); sfx('lever.pull'); } else clip('lifeLift');
      town.cmd(c);
      return true;
    },
    event(e) {
      if (e.who !== hands.me || (e.owner !== undefined && e.owner !== town.owner)) return;
      if (e.kind === 'work.done') { if (!e.ok && e.verb === 'pull' && !e.miss) say('Not lined up. Wait for it.'); else if (e.miss) say('Missed. Wait till it lines up.'); else if (e.down) say('Timber!'); else if (e.verb === 'unload') say(`${e.planks} boards handed over.`); else if (e.verb === 'load') say('Loaded. Get in the truck.'); }
      else if (e.kind === 'shift.in') say('Clocked in.');
      else if (e.kind === 'shift.out') { hud.note('Shift over', [`Paid ${e.pay} coins`, ...(e.hands ? ['Hands-on rate: a quarter more for the work you did yourself'] : [])], 7000); sfx('coin'); }
    },
    frame(dt) {
      seconds += dt; flash = Math.max(0, flash - dt);
      const r = town.roster, me = hands.on ? r.people[hands.me] : null, chain = me?.job ? r.jobs[me.job]?.chain : null, row = me ? town.mirror.people.get(hands.me) : null;
      if (!chain || !row) { prompt = null; timber.mark(null); hud.job(null); return; }
      const p = hands.pos, at = [p.x, p.z], site = town.mirror.site, job = r.jobs[me.job], sh = job.shifts[me.shift ?? 0];
      if (!row.sh && chain !== 'haul') {
        prompt = null; timber.mark(null);
        hud.job({ hint: `Shift ${hhmm(sh[0])} to ${hhmm(sh[1])} at ${chain === 'forest' ? 'Wend Wood' : 'Wend Mill'}`, title: job.title });
        return;
      }
      const truck = chain === 'haul' ? truckAt(me) : null;
      prompt = promptFor({ chain, me: at, carry: row.cy ?? null, site, T, k: r.work, who: hands.me, truck });
      if (!row.sh && chain === 'haul' && !truck?.inCab && !truck?.load) prompt = { hint: `Shift ${hhmm(sh[0])} to ${hhmm(sh[1])} at Wend Mill` };
      const tg = prompt?.target;
      timber.mark(tg?.[0] ?? null, tg?.[1]);
      const away = tg && !prompt.label ? Math.hypot(tg[0] - at[0], tg[1] - at[1]) : 0;
      hud.job({ title: job.title, hint: prompt?.hint ?? '', where: away > 12 ? `${Math.round(away)} m ${compass(tg[0] - at[0], tg[1] - at[1])}` : '', needle: prompt?.timed ? self.phase : null, zone: prompt?.timed ? r.work.okAt : 0, clock: clockText });
    },
    state: () => ({ prompt: prompt && { label: prompt.label ?? null, timed: prompt.timed ?? null, hint: prompt.hint, target: prompt.target ?? null }, phase: self.phase, last }),
  };
  return self;
}
