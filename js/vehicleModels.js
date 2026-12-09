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
for (const [key, name] of [['suv', 'Sunreach SUV'], ['pickup', 'Sunreach pickup'], ['van', 'Sunreach courier van']])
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
        templates[key] = prepare(scene, spec); return;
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
const MIX = { sedan: .42, taxi: .14, suv: .2, pickup: .12, van: .12 };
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
  return { root, wheels, repaint, radius: template.radius,
    dispose() { for (const finish of paint) finish.dispose(); } };
}
