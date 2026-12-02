// Larkfield — the mouse pointer hides while you play with keys or a pad and comes back when the mouse moves (Wyrmroad
// cursor.js, rule 71). One class on <html>: lf-no-cursor (css: `.lf-no-cursor, .lf-no-cursor * { cursor: none }`,
// set inline here so no stylesheet is needed).
//   const cur = createCursor(); cur.device(name)   name = keys | pad | mouse | touch
export function createCursor(root = document.documentElement) {
  let style = null, hidden = false;
  const set = on => {
    if (on === hidden) return; hidden = on;
    if (on && !style) { style = document.createElement('style'); style.textContent = '.lf-no-cursor, .lf-no-cursor * { cursor: none !important; }'; document.head.append(style); }
    root.classList.toggle('lf-no-cursor', on);
  };
  return { device(d) { set(d === 'keys' || d === 'pad'); } };
}
