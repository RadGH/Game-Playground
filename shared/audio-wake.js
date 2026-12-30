// Sound after a phone has been away. Leaving the tab or the app makes iOS stop a page's sound ('suspended' or
// 'interrupted'). It may start again only from inside a finished tap: touchend, pointerup, click or a key, NOT pointerdown.
// Sometimes it never comes back, or says 'running' while its clock stands still: then the owner builds a new context.
//
//   const wake = keepAudioAwake({ context: () => ctx, wanted: () => volume > 0, revive: () => { ...close it, build a new one } });
//
// context() may return null (no sound started yet). Works for one AudioContext; revive() must leave a new one in place.
const asleep = c => c.state === 'suspended' || c.state === 'interrupted';

export function keepAudioAwake({ context, revive, wanted = () => true, wait = 600, doc = document, win = window }) {
  let doubt = false, timer = 0;                                      // doubt: we have been away and have not heard the clock run since
  const resume = c => { try { c.resume()?.catch?.(() => {}); } catch { /* the check below deals with it */ } };
  const away = () => { doubt = true; clearTimeout(timer); const c = context(); if (c?.state === 'running') { try { c.suspend()?.catch?.(() => {}); } catch { /* already stopped */ } } };
  const back = () => { const c = context(); if (!doc.hidden && c && wanted() && asleep(c)) resume(c); };
  const touched = () => {
    const c = context(); if (doc.hidden || !c || !wanted()) return;
    if (asleep(c)) { doubt = true; resume(c); }
    if (!doubt) return;
    clearTimeout(timer); const from = c.currentTime;
    timer = setTimeout(() => {
      if (doc.hidden || context() !== c) return;
      if (c.state === 'running' && c.currentTime > from) { doubt = false; return; }
      revive(); const n = context(); if (n && asleep(n)) resume(n);          // (if this is too late for iOS, the next tap starts it)
    }, wait);
  };
  doc.addEventListener('visibilitychange', () => (doc.hidden ? away() : back()));
  win.addEventListener('pagehide', away); win.addEventListener('pageshow', back); win.addEventListener('focus', back);
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) win.addEventListener(ev, touched, { capture: true, passive: true });
  return { away, back, touched };
}
