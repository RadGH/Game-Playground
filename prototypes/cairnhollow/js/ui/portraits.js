// Cairnhollow — faces for cards and lists, rendered from each person's own Tabard body as it stands in the world
// (no 2D avatars: the picture is the 3D model). One picture at a time, cached per person for a while.
import * as THREE from 'three';

export function createPortraits(app) {
  const cache = new Map();         // id → { url, at }
  const queue = [];
  let rig = null, busy = false;
  async function next() {
    if (busy || !queue.length) return;
    const id = queue.shift();
    const body = app.people.bodyOf(id);
    if (!body) { if (queue.length < 30) setTimeout(() => { queue.push(id); next(); }, 1500); return; }
    busy = true;
    try {
      if (!rig) { const { createPortraitRig } = await import('../../../../avatar-3d/tabard/js/portrait.js'); rig = createPortraitRig({ THREE, renderer: app.view.renderer }); }
      const scale = body.group.scale.clone(); body.group.scale.setScalar(1);
      const lod = body.lodLevel; body.setLodDistance?.(0);
      const canvas = rig.render(body, { w: 128, h: 128, crop: 'head', yaw: 16, tilt: 4, frame: 'none', background: ['#4a3a2a', '#1e1712'], expression: 'smile' });
      body.group.scale.copy(scale); void lod;
      cache.set(id, { url: canvas.toDataURL('image/png'), at: performance.now() });
    } catch (e) { console.warn('[cairnhollow] portrait', e?.message || e); }
    busy = false;
    setTimeout(next, 60);
  }
  return {
    want(id) { const c = cache.get(id); if (c && performance.now() - c.at < 60000) return; if (!queue.includes(id)) { queue.push(id); next(); } },
    img(id) { const c = cache.get(id); return c ? `<img src="${c.url}" alt="">` : null; },
    url: id => cache.get(id)?.url || null,
  };
}
