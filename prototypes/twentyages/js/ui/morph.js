// Brings an element to new HTML by changing only what differs, so what is under the pointer, the keyboard focus, an open tooltip and a slider in the hand stay as they are.
export function morph(el, html) { const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); }
function kids(a, b) {
  const want = [...b.childNodes]; for (let i = 0; i < want.length; i++) { const x = a.childNodes[i], y = want[i]; if (!x) { a.append(y); continue; } if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { x.replaceWith(y); continue; } if (x.nodeType !== 1) { if (x.data !== y.data) x.data = y.data; continue; } attrs(x, y); kids(x, y); } while (a.childNodes.length > want.length) a.lastChild.remove();
}
function attrs(x, y) {
  for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) { x.setAttribute(name, value); if (name === 'value' && x.nodeName === 'INPUT') x.value = value; } for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) x.removeAttribute(name);
}
