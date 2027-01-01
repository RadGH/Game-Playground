// Moving through a window with a controller or arrow keys. Each player has their own place in it, so nobody blocks anybody (not the page's focus).
// A thing that can be picked: [data-k] a name that stays the same when the window is drawn again; data-a / -x / -y = what A (left click), X (right click), Y do; data-la/-lx/-ly = what they are called.
export class Nav {
  constructor(root) { this.root = root; this.k = null; this.mem = {}; }
  get scope() { return this.root.querySelector('.ask') ?? this.root; }
  list() { return [...this.scope.querySelectorAll('[data-k]')].filter(e => e.offsetParent && !e.closest('[hidden]')); }
  get el() { return this.k && this.scope.querySelector(`[data-k="${CSS.escape(this.k)}"]`); }
  set(e, quiet) { const o = this.root.querySelector('.foc'); if (o !== e) o?.classList.remove('foc'); if (!e) { this.k = null; return; } this.k = e.dataset.k; e.classList.add('foc'); if (!quiet) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.moved?.(e); }
  // after the window was drawn again
  keep(first) { let e = this.el; if (!e || !e.offsetParent) e = (first && this.scope.querySelector(first)) || this.scope.querySelector('[data-first]') || this.list()[0]; this.set(e, true); }
  move(dx, dy) { const c = this.el, l = this.list(); if (!c) { this.set(l[0]); return true; } const r = c.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; let b = null, bd = Infinity; for (const e of l) { if (e === c) continue; const q = e.getBoundingClientRect(), ex = (q.left + q.right) / 2, ey = (q.top + q.bottom) / 2, f = dx ? dx > 0 ? q.left - r.right : r.left - q.right : dy > 0 ? q.top - r.bottom : r.top - q.bottom, along = dx ? (ex - x) * dx : (ey - y) * dy; if (along <= 2 || f < -Math.min(r.width, r.height, q.width, q.height) * .5) continue; const gap = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), mid = dx ? Math.abs(ey - y) : Math.abs(ex - x), d = Math.max(0, f) + gap * 2.6 + mid * .35; if (d < bd) { bd = d; b = e; } } if (b) { this.set(b); return true; } return false; }
}
