// Toasts: a short message near the top of the screen (lessons rule 42: two on screen at most, the same text never
// twice at once — a repeat only keeps the one showing up longer). From Oathwild's kit.js toast.
//
//   const toast = createToasts({ box: 'ow-toasts', item: 'ow-toast' })   (kit defaults: uk-toasts / uk-toast)
//   toast('Saved', 'good', 2600)       kinds are classes on the item: info · good · bad (the game's CSS colours them)
//   toast(text, kind, ms, key)         (2026-12-17) a toast with the same key REPLACES the one showing instead of stacking
//                                      ("level 25" then "level 26" = one toast); no key = the text is the key

/** Pure queue rule (unit-tested): what a new toast does to the list showing now. */
export function planToast(showing, text, max = 2) {
  if (!text) return { action: 'none', drop: [] };
  if (showing.includes(text)) return { action: 'extend', drop: [] };
  const drop = showing.length >= max ? showing.slice(0, showing.length - max + 1) : [];
  return { action: 'add', drop };
}

export function createToasts({ box: boxCls = 'uk-toasts', item = 'uk-toast', max = 2, ms: defaultMs = 2600, host = null } = {}) {
  let box = null;
  const live = new Map();
  // (2026-12-28) a toast fades out instead of vanishing (its slot frees at once: the queue rule is unchanged)
  function drop(t) { const x = live.get(t); if (!x) return; clearTimeout(x.timer); live.delete(t); delete x.el.dataset.text; x.el.classList.add('uk-toast-out'); setTimeout(() => x.el.remove(), 260); }
  return function toast(text, kind = 'info', ms = defaultMs, key = null) {
    if (!text) return;
    if (!box || !box.isConnected) { box = document.createElement('div'); box.className = boxCls; box.setAttribute('role', 'status'); (host || document.body).append(box); }
    if (key != null) for (const c of [...box.children]) if (c.dataset.key === String(key) && c.dataset.text !== text) drop(c.dataset.text);
    const plan = planToast([...box.children].filter(c => c.dataset.text != null).map(c => c.dataset.text), text, max);
    if (plan.action === 'extend') { const t = live.get(text); clearTimeout(t.timer); t.timer = setTimeout(() => drop(text), ms); return; }
    for (const t of plan.drop) drop(t);
    const el = document.createElement('div');
    el.className = `${item} ${kind}`;
    el.textContent = text;
    el.dataset.text = text;
    if (key != null) el.dataset.key = String(key);
    box.append(el);
    live.set(text, { el, timer: setTimeout(() => drop(text), ms) });
  };
}
