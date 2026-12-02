import * as THREE from 'three';
import { canUse } from './plan.js';
import { interpolate, platformAt, platformModes } from './session.js';

const GOLD = 0xf6c277;
const MINT = 0x79e5c6;
const RED = 0xe98875;
const PINE = 0x526748;
const STONE = 0x797d80;
const TIMBER = 0x947657;
const vector = point => new THREE.Vector3(...point);

export function createView(canvas, labels) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const top = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const follow = new THREE.PerspectiveCamera(52, 1, 0.1, 1000);
  scene.add(new THREE.HemisphereLight(0xe6ecff, 0x6e5744, 2));
  const sun = new THREE.DirectionalLight(0xffe0ba, 2.1);
  sun.position.set(-35, 60, 32);
  scene.add(sun);
  const world = new THREE.Group();
  scene.add(world);
  const materials = new Map();
  const solid = color => {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    return materials.get(color);
  };

  function mesh(parent, geometry, color, at) {
    const object = new THREE.Mesh(geometry, solid(color));
    object.position.set(...at);
    parent.add(object);
    return object;
  }
  const box = (parent, size, color, at) => mesh(parent, new THREE.BoxGeometry(...size), color, at);
  const slab = (parent, a, b, width, color) => {
    const direction = vector(b).sub(vector(a));
    if (direction.lengthSq() < 0.0001) return;
    const center = vector(a).addScaledVector(direction, 0.5);
    center.y -= 0.16;
    const surface = box(parent, [width, 0.28, direction.length() + 0.07], color, center.toArray());
    surface.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize());
  };
  let plan, areaGroups, linkGroups, markers, hero, bounds, assetGroup, mapLabels, disposableAssets = [];

  function setPlan(next) {
    for (const asset of disposableAssets) asset.dispose();
    disposableAssets = [];
    assetGroup?.clear();
    world.traverse(object => {
      object.geometry?.dispose();
      if (object.isLine) object.material.dispose();
    });
    world.clear();
    plan = next;
    areaGroups = new Map();
    linkGroups = new Map();
    markers = new Map();
    mapLabels = new Map();
    labels.replaceChildren();
    scene.background = new THREE.Color(plan.environment === 'woodland' ? 0x293b34 : 0x202731);
    const woodland = plan.environment === 'woodland';
    if (woodland) {
      box(world, [190, 2, 190], 0x394b40, [0, -5.8, 0]);
      const creek = box(world, [8, 0.1, 170], 0x356574, [13, -4.75, 0]);
      creek.rotation.y = -0.22;
    }
    bounds = new THREE.Box3();
    for (const area of plan.areas) {
      const group = new THREE.Group();
      world.add(group);
      areaGroups.set(area.id, group);
      const label = document.createElement('span');
      label.textContent = area.name;
      labels.append(label);
      mapLabels.set(area.id, label);
      const [x, y, z] = area.at, [w, d] = area.size;
      const interior = area.kind === 'interior';
      const floor = interior ? STONE : PINE;
      box(group, [w, interior ? 0.7 : y + 5, d], floor,
        [x, interior ? y - 0.35 : (y - 5) / 2, z]);
      box(group, [w * 0.96, 0.5, d * 0.96], interior ? 0x494b51 : 0x384437, [x, y - 0.74, z]);
      bounds.expandByPoint(new THREE.Vector3(x - w / 2, y, z - d / 2));
      bounds.expandByPoint(new THREE.Vector3(x + w / 2, y, z + d / 2));
      if (interior) {
        for (const dx of [-0.43, 0.43]) for (const dz of [-0.43, 0.43]) {
          box(group, [1.2, 3, 1.2], 0x545861, [x + w * dx, y + 1.5, z + d * dz]);
        }
      } else if (area.kind === 'camp') {
        box(group, [2.5, 0.25, 2.5], TIMBER, [x, y + 0.13, z]);
      }
      if (area.id === plan.exit) {
        const ring = mesh(group, new THREE.TorusGeometry(1.25, 0.16, 8, 32), MINT, [x, y + 0.1, z]);
        ring.rotation.x = -Math.PI / 2;
      }
    }
    for (const link of plan.links) {
      const group = new THREE.Group();
      world.add(group);
      const width = link.width ?? 3;
      const platform = platformModes.has(link.mode)
        ? box(group, [width, 0.45, width], TIMBER, link.path[0]) : null;
      if (platform || link.mode === 'jump' || link.mode === 'portal') {
        const points = link.path.map(vector);
        const material = platform ? new THREE.LineBasicMaterial({ color: GOLD }) :
          new THREE.LineDashedMaterial({ color: link.mode === 'portal' ? MINT : GOLD, dashSize: 0.8, gapSize: 0.5 });
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
        line.computeLineDistances();
        group.add(line);
      } else {
        for (let i = 1; i < link.path.length; i++) slab(group, link.path[i - 1], link.path[i],
          width, plan.environment === 'woodland' ? TIMBER : STONE);
      }
      const gateAt = link.gateAt === undefined ? interpolate(link.path, 0.5) : link.path[link.gateAt];
      const gate = link.requires?.length && link.mode !== 'jump'
        ? box(group, [width, 2.4, 0.55], RED, [gateAt[0], gateAt[1] + 1.2, gateAt[2]]) : null;
      if (gate) {
        const from = link.path[link.gateAt === undefined ? 0 : Math.max(0, link.gateAt - 1)];
        const to = link.path[link.gateAt ?? link.path.length - 1];
        gate.rotation.y = Math.atan2(to[0] - from[0], to[2] - from[2]);
      }
      linkGroups.set(link.id, { group, gate, platform });
    }
    for (const area of plan.areas) {
      if (!plan.objectives.some(objective => objective.area === area.id)) continue;
      const [x, y, z] = area.at;
      markers.set(area.id, mesh(areaGroups.get(area.id), new THREE.OctahedronGeometry(0.92), GOLD, [x + 2, y + 2.2, z]));
    }
    assetGroup = new THREE.Group();
    world.add(assetGroup);
    hero = new THREE.Group();
    const body = mesh(hero, new THREE.CapsuleGeometry(0.43, 0.8, 5, 8), MINT, [0, 0.9, 0]);
    body.scale.set(1, 1, 0.8);
    mesh(hero, new THREE.SphereGeometry(0.32, 10, 8), 0xc5dfcc, [0, 1.83, 0]);
    world.add(hero);
  }

  async function loadAssets(expected) {
    if (!expected.assets.length) return;
    const [{ makeProp }, { createHouseKit }, { makeTree }] = await Promise.all([
      import('../../biomekit/js/build.js'), import('../../housekit/js/housekit.js'), import('../../treekit/js/kit.js'),
    ]);
    if (plan !== expected) return;
    const houseKit = await createHouseKit();
    if (plan !== expected) return;
    for (const asset of expected.assets) {
      const [x, y, z] = asset.at;
      let object;
      if (asset.kit === 'biomekit') {
        object = makeProp(asset.kind, { seed: asset.seed, size: asset.size, quality: 'medium' });
        object.position.set(x, y, z);
      } else if (asset.kit === 'treekit') {
        object = await makeTree(asset.kind, { seed: asset.seed, height: asset.size, quality: 'low' });
        if (plan !== expected) {
          object.userData.dispose?.();
          return;
        }
        disposableAssets.push({ dispose: () => object.userData.dispose?.() });
        object.position.set(x, y, z);
      } else if (asset.kit === 'housekit' && asset.kind === 'fence') {
        const built = houseKit.build({ seed: asset.seed, fences: [
          { a: [x - asset.size / 2, z], b: [x + asset.size / 2, z], kind: 'rail' },
        ] }, { groundAt: () => y, shadows: false });
        disposableAssets.push(built);
        object = built.group;
      }
      if (object) {
        object.userData.area = asset.area;
        assetGroup.add(object);
      }
    }
  }

  const lookAt = new THREE.Vector3();
  function render(session, mode, level) {
    if (!plan) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    const { state } = session;
    const mask = mode === 'map' && level !== 'all';
    const visible = new Set(plan.areas.filter(area => !mask || area.level === level).map(area => area.id));
    for (const [id, group] of areaGroups) group.visible = visible.has(id);
    for (const object of assetGroup.children) object.visible = visible.has(object.userData.area);
    for (const link of plan.links) {
      const { group, gate, platform } = linkGroups.get(link.id);
      group.visible = (visible.has(link.from) || visible.has(link.to)) && (link.mode !== 'jump' || state.jump);
      if (gate) gate.visible = !canUse(link, state.done, session.options());
      if (platform) platform.position.set(...interpolate(link.path, platformAt(link, state.time).progress));
    }
    for (const [id, marker] of markers) {
      marker.visible = plan.objectives.some(objective => objective.area === id && !state.done.has(objective.id));
      marker.rotation.y = state.time;
    }
    hero.visible = visible.has(state.area);
    const old = hero.position.clone();
    hero.position.set(...state.at);
    const movement = hero.position.clone().sub(old);
    if (movement.lengthSq() > 0.0001 && Math.hypot(movement.x, movement.z) > 0.001) {
      const desired = Math.atan2(movement.x, movement.z);
      const turn = Math.atan2(Math.sin(desired - hero.rotation.y), Math.cos(desired - hero.rotation.y));
      hero.rotation.y += turn * 0.22;
    }
    labels.hidden = mode === 'follow';
    if (mode === 'follow') {
      follow.aspect = w / h;
      follow.updateProjectionMatrix();
      const angle = hero.rotation.y;
      follow.position.copy(hero.position).add(new THREE.Vector3(-Math.sin(angle) * 8, 5.8, -Math.cos(angle) * 8));
      lookAt.copy(hero.position).add(new THREE.Vector3(Math.sin(angle) * 3, 1.5, Math.cos(angle) * 3));
      follow.lookAt(lookAt);
      renderer.render(scene, follow);
      return;
    }
    const frame = mask ? new THREE.Box3() : bounds;
    if (mask) for (const area of plan.areas) {
      if (!visible.has(area.id)) continue;
      const [x, y, z] = area.at, [aw, ad] = area.size;
      frame.expandByPoint(new THREE.Vector3(x - aw / 2, y, z - ad / 2));
      frame.expandByPoint(new THREE.Vector3(x + aw / 2, y, z + ad / 2));
    }
    frame.getCenter(lookAt);
    const span = frame.getSize(new THREE.Vector3());
    const half = Math.max(span.z / 2 + 5, (span.x / 2 + 5) * h / w);
    top.left = -half * w / h;
    top.right = -top.left;
    top.top = half;
    top.bottom = -half;
    top.position.set(lookAt.x, bounds.max.y + 165, lookAt.z);
    top.up.set(0, 0, -1);
    top.lookAt(lookAt);
    top.updateProjectionMatrix();
    top.updateMatrixWorld();
    for (const area of plan.areas) {
      const label = mapLabels.get(area.id);
      label.hidden = !visible.has(area.id);
      const [x, y, z] = area.at;
      const projected = new THREE.Vector3(x, y, z + area.size[1] * 0.22).project(top);
      label.style.left = `${(projected.x + 1) * 50}%`;
      label.style.top = `${(1 - projected.y) * 50}%`;
    }
    renderer.render(scene, top);
  }

  return { setPlan, render, loadAssets };
}
