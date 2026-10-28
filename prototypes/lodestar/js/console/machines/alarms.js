// Alarm panel: jewel lamps RAID, FIRE, CONVOY, HQ, BASE + the klaxon (sounds while RAID or HQ blinks) with a guarded
// MUTE toggle, and a press-to-test button that lights every lamp. Pressing a lit lamp swings the scope to whatever lit
// it. Events light the lamps (§3.4: fire → FIRE, raidForming → RAID blink, convoyHit → CONVOY, baseAlarm → BASE…);
// M4 extends this file with the raid lamps' full behaviour.
import { machinePanel } from './panel.js';
import { createLamp } from '../lamp.js';

export function mountAlarms(C) {
  const { el, body } = machinePanel({ id: 'alarms', title: 'ALARMS', cls: 'machine-strip' });
  const row = document.createElement('div'); row.className = 'lamp-row';
  const lamps = new Map();
  for (const L of C.data.lamps) {
    const lamp = createLamp({ ...L, onPress: (id, st, where) => {
      C.room.play('press');
      if (where) C.scope.centreOn(where.x, where.y);
      else C.print({ who: 'Signals', text: st === 'off' ? `${L.label} LAMP IS DARK. NOTHING TO REPORT.` : `${L.label} LAMP LIT.` });
    } });
    lamps.set(L.id, lamp); row.append(lamp.el);
  }
  // the klaxon's own small panel (mute + lamp test): beside the lamps on a desk, in the TIME drawer on a phone
  const klax = machinePanel({ id: 'klaxon', title: 'KLAXON', cls: 'machine-strip' });
  const mute = document.createElement('button');
  mute.type = 'button'; mute.className = 'mute'; mute.setAttribute('aria-pressed', 'false'); mute.setAttribute('aria-label', 'Klaxon mute');
  mute.innerHTML = '<span class="mute-guard"></span><span class="mute-label">MUTE</span>';
  const test = document.createElement('button');
  test.type = 'button'; test.className = 'lamptest'; test.innerHTML = 'LAMP<br>TEST'; test.setAttribute('aria-label', 'Lamp test');
  const krow = document.createElement('div'); krow.className = 'klaxon-row';
  krow.append(mute, test); klax.body.append(krow);
  body.append(row);
  let muted = false, testing = false;
  function klaxonCheck() {
    const loud = !muted && [...lamps.values()].some(l => (l.id === 'raid' || l.id === 'hq') && l.state === 'blink');
    C.room.klaxon(loud);
    el.classList.toggle('klaxon', loud); klax.el.classList.toggle('klaxon', loud);
  }
  mute.addEventListener('click', () => { muted = !muted; mute.setAttribute('aria-pressed', String(muted)); mute.classList.toggle('on', muted); C.room.play('slap'); klaxonCheck(); });
  test.addEventListener('pointerdown', () => { testing = true; el.classList.add('testing'); C.room.play('press'); });
  const endTest = () => { if (testing) { testing = false; el.classList.remove('testing'); } };
  test.addEventListener('pointerup', endTest); test.addEventListener('pointerleave', endTest);
  test.addEventListener('click', e => { if (e.detail === 0) { el.classList.add('testing'); setTimeout(() => el.classList.remove('testing'), 900); } });
  return {
    el, klaxon: klax, lamps, get muted() { return muted; },
    set(id, st, at) { const l = lamps.get(id); if (!l || l.state === st) return; l.set(st, at); if (st !== 'off') C.room.play('lamp'); klaxonCheck(); },
    states: () => Object.fromEntries([...lamps].map(([k, l]) => [k, l.state])),
  };
}
