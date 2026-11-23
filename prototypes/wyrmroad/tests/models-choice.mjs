// Browser tests that start on the title screen answer the first-start question (js/ui/models.js) before the page loads:
//   await chooseModels(pageOrContext, 'legacy' | 'hd')     // only when the device has not chosen yet
// tests/walk.mjs answers it on screen instead (the question is one of the screens it walks).
export function chooseModels(target, models = 'legacy') {
  return target.addInitScript(m => {
    try {
      const k = 'wyrmroad.settings.v1', s = JSON.parse(localStorage.getItem(k) || '{}') || {};
      if (!s.models) { s.models = m; localStorage.setItem(k, JSON.stringify(s)); }
    } catch { /* a blocked store: the question shows */ }
  }, models);
}
