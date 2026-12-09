// Visual rigs built from the licensed GLBs. Driving and collision live in cars.js.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from './util.js';

const specs = {
  sport: {
    file: 'harbor-supercar.glb', name: 'Harbor supercar', yaw: Math.PI / 2,
    tire: /^Low-profile tyre carcass/, paint: 'paint',
    wheelPart: /^(Low-profile tyre|Barrel shadow|Brake caliper|Centre-lock|Continuous circumferential|Cross-drilled|Deep wheel barrel|Directional tread|Forged split-spoke|Machined alloy)/,
  },
  sedan: {
    file: 'traffic-sedan.glb', name: 'Traffic sedan', yaw: Math.PI / 2,
    tire: /^107 reused Sculpted_tyre/, paint: 'paint',
    wheelPart: /^(107 reused |Brake caliper|Brake rotor hat|Rotor drill recess|Siped tread blocks|Ventilated brake rotor)/,
  },
};

// Original Sunreach Bay bodies (tools/vehicles/build_vehicle.py) on CarConcept wheels (CC BY 4.0); credits in assets/vehicles/README.md
for (const [key, name] of [['suv', 'Sunreach SUV'], ['pickup', 'Sunreach pickup'], ['van', 'Sunreach courier van'], ['hatch', 'Sunreach hatchback']])
  specs[key] = { file: 'sunreach-' + key + '.glb', name, yaw: 0, tire: /^Wheel(Front|Rear)(L|R)Tire/, paint: 'Paint',
    wheelPart: /^Wheel(Front|Rear)(L|R)/, fixedPart: /BrakePad/ };

const templates = {};
const HOSTED = { 'harbor-supercar.glb': '/_blob/5358a0b71febc77681ba8913b7d79947', 'traffic-sedan.glb': '/_blob/14f397c0312335d317265434f65fbc61' };
export async function loadVehicleModels() {
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(specs).map(async ([key, spec]) => {
    // The published web build serves the models from its asset store; a local copy is served from assets/vehicles/.
    const urls = [HOSTED[spec.file], new URL('../assets/vehicles/' + spec.file, import.meta.url).href].filter(Boolean);
    for (const url of urls) {
      try {
        const { scene } = await loader.loadAsync(url);
        templates[key] = prepare(scene, spec); if (key === 'sedan') duskFinish(templates[key].root); return;
      } catch (error) {
        if (url === urls.at(-1)) console.warn('Using the procedural fallback for ' + spec.name, error);
      }
    }
  }));
}

const sourceName = part => part.userData.name || part.parent.userData.name || part.name || part.parent.name;

function prepare(model, spec) {
  model.rotation.y = spec.yaw;
  model.position.y = -new T.Box3().setFromObject(model, true).min.y;
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(part => { if (part.isMesh) parts.push(part); });
  // one axle per hub: a tyre made of several meshes (tread, sidewall) counts once
  const axles = [];
  for (const part of parts.filter(part => spec.tire.test(sourceName(part)))) {
    const bounds = new T.Box3().setFromObject(part, true), center = bounds.getCenter(new T.Vector3());
    if (axles.some(a => a.center.distanceTo(center) < .25)) continue;
    axles.push({ center, radius: (bounds.max.y - bounds.min.y) / 2, fixed: new Map(), rolling: new Map() });
  }
  if (axles.length !== 4) throw new Error('Expected four wheel groups.');
  axles.sort((a, b) => b.center.z - a.center.z || a.center.x - b.center.x);
  const coachwork = new Map();
  for (const part of parts) {
    let batches = coachwork;
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    geometry.applyMatrix4(part.matrixWorld);
    if (spec.wheelPart.test(sourceName(part))) {
      const center = new T.Box3().setFromObject(part, true).getCenter(new T.Vector3());
      const axle = axles.reduce((closest, candidate) =>
        candidate.center.distanceToSquared(center) < closest.center.distanceToSquared(center) ? candidate : closest);
      geometry.translate(-axle.center.x, -axle.center.y, -axle.center.z);
      batches = (spec.fixedPart ? spec.fixedPart.test(sourceName(part)) : sourceName(part).startsWith('Brake caliper')) ? axle.fixed : axle.rolling;
    }
    const attributes = Object.keys(geometry.attributes).sort().join(',');
    const key = part.material.uuid + attributes;
    if (!batches.has(key)) batches.set(key, { material: part.material, geometries: [] });
    batches.get(key).geometries.push(geometry);
  }
  const root = new T.Group();
  root.name = spec.name;
  addBatches(root, coachwork);
  axles.forEach(({ center, fixed, rolling }, index) => {
    const pivot = new T.Group(), spin = new T.Group();
    pivot.name = 'axle-' + index;
    spin.name = 'wheel-spin';
    pivot.position.copy(center);
    root.add(pivot);
    pivot.add(spin);
    addBatches(pivot, fixed);
    addBatches(spin, rolling);
  });
  return { root, spec, radius: axles[0].radius };
}

function addBatches(group, batches) {
  for (const { material, geometries } of batches.values()) {
    const mesh = new T.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// The traffic mix: styles whose model has loaded, by weight. Police and race cars choose their own.
const MIX = { sedan: .34, taxi: .14, suv: .18, pickup: .11, van: .11, hatch: .12 };
export function trafficStyle() {
  const ok = Object.keys(MIX).filter(k => templates[k === 'taxi' ? 'sedan' : k]);
  if (!ok.length) return Math.random() < .28 ? 'suv' : 'sedan';
  let r = Math.random() * ok.reduce((t, k) => t + MIX[k], 0);
  for (const k of ok) if ((r -= MIX[k]) <= 0) return k;
  return ok[0];
}

// Taxi: the traffic sedan in cab yellow with a lit roof sign.
const TAXI_YELLOW = 0xf2b51c;
let signParts = null;
function taxiSign() {
  if (signParts) return signParts;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#f7d046'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#141414'; g.font = 'bold 40px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 128, 34);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const face = new T.MeshStandardMaterial({ name: 'Taxi sign', map: t, emissive: 0xffe9a0, emissiveMap: t, emissiveIntensity: .7, roughness: .5 });
  const base = new T.MeshStandardMaterial({ name: 'Taxi sign base', color: 0x1b1b1d, roughness: .5 });
  const shape = new T.BoxGeometry(.72, .2, .26);
  return signParts = { shape, faceMats: [base, base, base, base, face, face], foot: new T.BoxGeometry(.5, .04, .22), base };
}

// Sedan and taxi finish for the dusk light: matte tyres, crisp glass highlights. Shared template materials, so
// every sedan gets them once. The paint coat is set per car below; the damage look still clones and changes glass.
function duskFinish(root) {
  const done = new Set();
  root.traverse(node => {
    const m = node.material; if (!node.isMesh || !m || done.has(m)) return; done.add(m);
    if (/^rubber/.test(m.name)) { m.clearcoat = 0; m.roughness = .92; m.metalness = 0; m.color.multiplyScalar(.85); }
    else if (/^glass/.test(m.name)) { m.roughness = .02; m.clearcoat = 1; m.clearcoatRoughness = 0; m.envMapIntensity = 1.6; m.specularIntensity = 1; }
    else if (/^chrome/.test(m.name)) { m.roughness = .1; m.envMapIntensity = 1.3; }
  });
}
export function makeVehicleModel(style, color) {
  if (typeof style === 'boolean') style = style ? 'sport' : 'sedan';
  const taxi = style === 'taxi', template = templates[taxi ? 'sedan' : style];
  if (!template) return null;
  if (taxi) color = TAXI_YELLOW;
  else if (style === 'van' && Math.random() < .7) color = 0xf2f2ee;   // courier vans come mostly in fleet white
  const root = template.root.clone();
  const paint = [];
  root.traverse(node => {
    if (!node.isMesh || node.material.name !== template.spec.paint) return;
    node.material = node.material.clone();
    node.material.name = 'Vehicle paint';
    // This texture carries the source finish colour. Use the game's paint colour for resprays.
    node.material.map = null;
    node.material.metalness = .34;
    node.material.roughness = .28;
    if (template === templates.sedan) {
      // glossy: a smooth clear coat over a slightly softer, flaked base that catches the low sun
      Object.assign(node.material, { metalness: .42, roughness: .36, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1.25 });
    }
    node.material.userData.base = { metalness: node.material.metalness, roughness: node.material.roughness, coat: node.material.clearcoat ?? 0 };
    paint.push(node.material);
  });
  function repaint(value) { for (const finish of paint) finish.color.setHex(value); }
  repaint(color);
  if (taxi) {
    // sit the sign on the roof: the highest point of the body, a little behind its middle
    const bounds = new T.Box3().setFromObject(template.root, true), z = (bounds.min.z + bounds.max.z) / 2 - .25, P = taxiSign();
    const sign = new T.Mesh(P.shape, P.faceMats); sign.position.set(0, bounds.max.y + .1, z); sign.castShadow = true;
    const foot = new T.Mesh(P.foot, P.base); foot.position.set(0, bounds.max.y - .005, z);
    root.add(sign, foot);
  }
  const wheels = [0, 1, 2, 3].map(i => {
    const pivot = root.getObjectByName('axle-' + i);
    return [pivot, pivot.getObjectByName('wheel-spin'), i < 2];
  });
  const damage = damageLook(root, paint);
  return { root, wheels, repaint, damage: damage.update, radius: template.radius,
    dispose() { for (const finish of paint) finish.dispose(); damage.dispose(); } };
}

// ---------- damage: dents, cracked glass and scuffed paint as a car loses health ----------
let crackTex = null;
function cracks() {
  if (crackTex) return crackTex;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = '#fff'; g.lineCap = 'round';
  // a few impact points, each with radial cracks and rings
  for (let k = 0; k < 5; k++) {
    const x = Math.random() * S, y = Math.random() * S, n = 9 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      let a = i / n * Math.PI * 2 + Math.random() * .3, px = x, py = y; g.lineWidth = 1.6; g.beginPath(); g.moveTo(px, py);
      for (let j = 0; j < 7; j++) { a += (Math.random() - .5) * .5; px += Math.cos(a) * 18; py += Math.sin(a) * 18; g.lineTo(px, py); }
      g.stroke();
    }
    for (let r = 10; r < 50; r += 14) { g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + Math.random() * 6, 0, Math.PI * 2); g.stroke(); }
  }
  crackTex = new T.CanvasTexture(c); crackTex.wrapS = crackTex.wrapT = T.RepeatWrapping; crackTex.repeat.set(2, 2);
  return crackTex;
}
function damageLook(root, paint) {
  const glass = [], body = [];
  root.traverse(node => { if (!node.isMesh) return; if (/^glass/i.test(node.material.name)) glass.push(node); else if (node.material.name === 'Vehicle paint') body.push(node); });
  const box = new T.Box3().setFromObject(root, true), len = box.max.z - box.min.z;
  let own = false, glassOwn = null, last = 100, dents = 0;
  function dent() {
    // the first hit gives this car its own copy of the body, so dents do not spread to other cars
    if (!own) { for (const m of body) m.geometry = m.geometry.clone(); own = true; }
    // centre the dent on the bodywork itself: a point on a front or rear corner, between sill and shoulder
    const front = Math.random() < .6, H = box.max.y - box.min.y, m0 = body[Math.floor(Math.random() * body.length)];
    root.updateMatrixWorld(true);
    const rel0 = new T.Matrix4().copy(root.matrixWorld).invert().multiply(m0.matrixWorld), p0 = m0.geometry.attributes.position, v = new T.Vector3();
    let cx = 0, cy = box.min.y + H * .45, cz = front ? box.max.z - .3 : box.min.z + .3;
    for (let k = 0; k < 60; k++) {
      v.fromBufferAttribute(p0, Math.floor(Math.random() * p0.count)).applyMatrix4(rel0);
      if ((front ? v.z > box.max.z - .8 : v.z < box.min.z + .8) && v.y > box.min.y + H * .25 && v.y < box.min.y + H * .62) { cx = v.x; cy = v.y; cz = v.z; break; }
    }
    const r = .38 + Math.random() * .2, depth = .1 + Math.random() * .07;
    for (const m of body) {
      // work in the car's own frame (the frame box was measured in), wherever the car is in the city
      root.updateMatrixWorld(true);
      const pos = m.geometry.attributes.position, wp = new T.Vector3();
      const rel = new T.Matrix4().copy(root.matrixWorld).invert().multiply(m.matrixWorld), inv = rel.clone().invert();
      for (let i = 0; i < pos.count; i++) {
        wp.fromBufferAttribute(pos, i).applyMatrix4(rel);
        const d = Math.hypot(wp.x - cx, wp.y - cy, wp.z - cz); if (d > r) continue;
        const f = (1 - d / r) ** 2 * depth;
        wp.z -= Math.sign(wp.z - (box.min.z + box.max.z) / 2) * f; wp.x -= Math.sign(wp.x) * f * .6; wp.y -= f * .3;
        wp.applyMatrix4(inv); pos.setXYZ(i, wp.x, wp.y, wp.z);
      }
      pos.needsUpdate = true; m.geometry.computeVertexNormals();
    }
    dents++;
  }
  return {
    // hp: health left (0..100); amount: the hit that just landed
    update(hp, amount = 0) {
      if (amount >= 6 && dents < 8 && len > 2) dent();
      const wear = 1 - Math.max(0, hp) / 100;
      for (const f of paint) { const b = f.userData.base || { metalness: .34, roughness: .28, coat: 0 }; f.roughness = b.roughness + wear * .4; f.metalness = b.metalness * (1 - wear * .6); if (b.coat) f.clearcoat = b.coat * (1 - wear * .7); }
      const cracked = hp < 70 && last >= 70 || hp < 35 && last >= 35;
      if (cracked) {
        if (!glassOwn) { glassOwn = glass.map(m => { m.material = m.material.clone(); return m.material; }); }
        // the crack lines are white on black, so the glass turns light where it is cracked and stays dark between
        for (const g of glassOwn) { g.map = cracks(); g.map.repeat.set(hp < 35 ? 2.4 : 1.2, hp < 35 ? 2.4 : 1.2); g.color.set(0xdfe4e8); g.transmission = 0; g.opacity = hp < 35 ? .88 : .74; g.transparent = true; g.needsUpdate = true; }
      }
      if (hp <= 0) for (const m of glass) m.visible = false;   // blown out when the car burns
      last = hp;
      return cracked && glass.length && hp > 0 ? 'glass' : undefined;   // cars.js plays the shatter only then
    },
    dispose() { if (own) for (const m of body) m.geometry.dispose(); if (glassOwn) for (const g of glassOwn) g.dispose(); },
  };
}
