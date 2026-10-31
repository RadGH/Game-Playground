// A pretend mobile line: a TCP proxy with a fixed delay each way and a cap on bytes a second, counting everything that crosses it. Real bytes on the wire, squeezed or not.
//   const line = createSlowLine({ port, to, delayMs: 60, downKBs: 180, upKBs: 90 });  line.bytes  line.reset()  line.close()
import net from 'node:net';

export function createSlowLine({ port, to, host = '127.0.0.1', delayMs = 60, downKBs = 180, upKBs = 90 }) {
  const bytes = { down: 0, up: 0 }, socks = new Set();
  /** Bytes wait in order, leave no earlier than `delay` after they came, and no faster than the cap. */
  function pipe(from, into, count, rate) {
    const q = []; let free = 0, timer = null;
    const pump = () => { timer = null; const now = performance.now(); while (q.length && q[0].at <= now && free <= now) { const b = q.shift(); if (!into.destroyed) into.write(b.d); free = Math.max(free, now) + b.d.length / (rate * 1024) * 1000; } if (q.length) timer = setTimeout(pump, Math.max(1, Math.max(q[0].at, free) - now)); };
    from.on('data', d => { bytes[count] += d.length; q.push({ d, at: performance.now() + delayMs }); if (!timer) timer = setTimeout(pump, delayMs); });
    from.on('close', () => { setTimeout(() => into.destroy(), delayMs + 20); });
    from.on('error', () => {});
  }
  const server = net.createServer(a => {
    a.setNoDelay(true);
    const b = net.connect(to, host); b.setNoDelay(true); socks.add(a); socks.add(b);
    pipe(a, b, 'up', upKBs); pipe(b, a, 'down', downKBs);
  }).listen(port, '127.0.0.1');
  return { bytes, reset() { bytes.down = 0; bytes.up = 0; }, close() { for (const s of socks) s.destroy(); server.close(); } };
}
