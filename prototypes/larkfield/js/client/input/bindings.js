// Larkfield — THE binding table (PLAN §3.7; Lead L5), from data/bindings.json (Thousandvale input/bindings.js shape:
// one list of actions, every way of pressing one hangs off its row). Pure: no DOM, no storage — node-tested
// (tests/client/bindings.test.mjs: every key and pad button has ONE owner in each context, rule 34).
//
//   const B = createBindings(json, overrides?)     overrides = { actionId: 'KeyCode' } (Settings → Controls, saved by app)
//   B.actions → [{ id, label, group, keys, pad, mouse, touch, hold, axis, ctx }]
//   B.actionForKey(code, ctx = 'play') · B.actionForPad(btn, ctx) · B.actionForMouse(which, ctx)
//   B.conflicts() → [{ kind: 'key' | 'pad', code, ctx, actions }]   (empty = good)
//   B.rebind(actionId, code) → { ok, swapped? }   the key moves; whoever had it gets the old key (never two owners)
//   B.overrides() → what to save
export const PAD_BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'home'];
export const PAD_INDEX = Object.fromEntries(PAD_BUTTONS.map((n, i) => [n, i]));
/** Move keys: which way each pushes, in screen terms (x right, y up the screen = north). */
export const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export function createBindings(json, overrides = {}) {
  const actions = Object.entries(json).filter(([k]) => !k.startsWith('_')).map(([id, a]) => ({
    id, label: a.label, group: a.group, keys: [...(a.keys || [])], pad: [...(a.pad || [])], mouse: a.mouse || null,
    touch: a.touch || null, padNote: a.padNote || null, keyNote: a.keyNote || null, hold: !!a.hold, axis: !!a.axis, ctx: a.ctx || ['play'],
  }));
  const byId = new Map(actions.map(a => [a.id, a]));
  const own = {};
  for (const [id, code] of Object.entries(overrides || {})) if (byId.has(id) && !byId.get(id).axis) apply(id, code);
  function apply(id, code) {
    const a = byId.get(id), old = a.keys[0] ?? null;
    const other = actions.find(b => b !== a && b.keys.includes(code) && b.ctx.some(c => a.ctx.includes(c)));
    if (other) { const i = other.keys.indexOf(code); if (old) other.keys[i] = old; else other.keys.splice(i, 1); own[other.id] = other.keys[0] ?? null; }
    if (a.keys.length) a.keys[0] = code; else a.keys.push(code);
    own[id] = code;
    return other ? other.id : null;
  }
  const find = (pick, v, ctx) => actions.find(a => a.ctx.includes(ctx) && pick(a).includes(v)) || null;
  return {
    actions, get: id => byId.get(id) || null,
    actionForKey: (code, ctx = 'play') => find(a => a.keys, code, ctx),
    actionForPad: (btn, ctx = 'play') => find(a => a.pad, btn, ctx),
    actionForMouse: (which, ctx = 'play') => find(a => (a.mouse ? [a.mouse] : []), which, ctx),
    conflicts() {
      const out = [];
      for (const ctx of ['play', 'menu']) {
        for (const [kind, pick] of [['key', a => a.keys], ['pad', a => a.pad], ['mouse', a => (a.mouse ? [a.mouse] : [])]]) {
          const seen = new Map();
          for (const a of actions) if (a.ctx.includes(ctx)) for (const c of pick(a)) { if (!seen.has(c)) seen.set(c, []); seen.get(c).push(a.id); }
          for (const [code, ids] of seen) if (ids.length > 1) out.push({ kind, code, ctx, actions: ids });
        }
      }
      return out;
    },
    rebind(id, code) {
      const a = byId.get(id);
      if (!a || a.axis) return { ok: false, why: 'This one can’t be changed' };
      if (MOVE_KEYS[code]) return { ok: false, why: 'Those keys move you' };
      const swapped = apply(id, code);
      return { ok: true, ...(swapped ? { swapped } : {}) };
    },
    overrides: () => ({ ...own }),
  };
}
