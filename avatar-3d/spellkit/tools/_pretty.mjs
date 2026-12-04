// The kit's JSON layout for visual data: a layer (has "type"), a short array or a short object on one line, the rest
// indented — so a diff shows one changed layer as one changed line. Every tool that writes visuals uses it.
export function pretty(v, ind = '') {
  const one = JSON.stringify(v);
  if (v === null || typeof v !== 'object') return one;
  const small = one.length < 110 || (!Array.isArray(v) && 'type' in v) || (Array.isArray(v) && v.every(x => typeof x !== 'object'));
  if (small) return one.replace(/":/g, '": ').replace(/,(?=["\[{\d-])/g, ', ');
  const next = ind + '  ';
  if (Array.isArray(v)) return '[\n' + v.map(x => next + pretty(x, next)).join(',\n') + '\n' + ind + ']';
  return '{\n' + Object.entries(v).map(([k, x]) => next + JSON.stringify(k) + ': ' + pretty(x, next)).join(',\n') + '\n' + ind + '}';
}
