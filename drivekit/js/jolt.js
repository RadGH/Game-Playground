// Drive Kit — loads Jolt Physics (JoltPhysics.js, MIT, vendor/jolt/) once, on first use.
//
//   const J = await loadJolt()        the Jolt module (single-thread WASM build: no cross-origin headers needed)
//   joltLoadMs()                      how long the download + compile took (ms; 0 until loaded)
//
// The single-thread build is ~0.75 MB of WebAssembly + ~0.14 MB of JavaScript gzipped. It runs in the browser and in
// Node (the tests) from the same file.
let J = null, loading = null, loadMs = 0;

export function loadJolt() {
  if (J) return Promise.resolve(J);
  loading ??= (async () => {
    const t0 = performance.now();
    const mod = await import('../../vendor/jolt/jolt-physics.wasm.js');
    J = await mod.default();
    loadMs = performance.now() - t0;
    return J;
  })();
  return loading;
}
export const joltLoadMs = () => loadMs;
