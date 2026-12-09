// Mission Cove: the west beach below Old Mission, dressed with Poly Haven models (CC0; assets/coast/README.md).
// - the shoreline: wave-worn rocks along the waterline, boulders and small sandy rocks on the beach, a rock groyne
//   and, at the west end, sea cliffs with an old shore battery (a small fort, its cannons facing the sea);
// - island trees, ferns and dune grass at the back of the beach; picnic tables, benches and a bronze whale on a
//   little plaza at the head of a wooden fishing pier with old lamps, crates, barrels, buckets, a ladder and a
//   lifebuoy; a pinnace moored at the pier, two tall ships riding at anchor offshore, buoys and channel markers;
// - shells on the sand, and inside the shops (shops.js): pot plants, and the fisherman's hat and compass in the
//   fish shop.
// Everything is placed by its size in metres (assets/coast/manifest.json), so the layout holds if a model is
// rebuilt. Repeated models are instanced; the cove is drawn up to 420 m away, small things up to 160 m. Loads a
// few seconds after the game starts (world.js), off the critical path; ?nocove leaves the beach as it was.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene, addBox, piers } from './world.js';

export const coveOn = !new URLSearchParams(location.search).has('nocove');
export const coveStats = { loaded: false, ms: 0, pieces: 0, tris: 0, missing: [] };
const at = f => new URL('../assets/coast/' + f, import.meta.url).href;
const nodes = {}, size = {};
let ready = null;
// the cove's own random sequence, so the city's layout (util.js rnd) is untouched
let seed = 7177; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)];

export function loadCove() {
  if (ready) return ready;
  return ready = (async () => {
    const t0 = performance.now(), man = await (await fetch(at('manifest.json'))).json(), L = new GLTFLoader();
    const files = [...new Set(Object.values(man).map(m => m.file))];
    await Promise.all(files.map(async f => {
      try { const { scene: s } = await L.loadAsync(at(f)); s.updateMatrixWorld(true); for (const n of s.children) nodes[n.name] = n; }
      catch (e) { console.warn('Mission Cove: missing ' + f, e); }
    }));
    for (const [k, m] of Object.entries(man)) { size[k] = m.size; if (!nodes[k]) coveStats.missing.push(k); }
    coveStats.ms = Math.round(performance.now() - t0);
    return nodes;
  })();
}

// ---------- instancing: one InstancedMesh per (model, primitive), in groups that are culled by distance ----------
// A piece keeps its node's whole transform (the build moved each model to the origin; what is left is its own
// rotation and scale and the offset that undoes the mesh quantization).
function piece(name) {
  const n = nodes[name]; if (!n) return null;
  const list = [], inv = new T.Matrix4().copy(n.parent.matrixWorld).invert();
  n.traverse(m => { if (m.isMesh) list.push({ geo: m.geometry, mat: m.material, local: new T.Matrix4().multiplyMatrices(inv, m.matrixWorld) }); });
  return list;
}
const inst = new Map(), groups = [];
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Sc = new T.Vector3();
const mat4 = (x, y, z, ry, s, rx = 0, rz = 0) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(s, s, s));
// put a model by a target size: h (height), w (largest width) or s (plain scale)
function scaleFor(name, o) {
  const z = size[name]; if (!z) return 1;
  return o.s ?? (o.h ? o.h / z[1] : o.w ? o.w / Math.max(z[0], z[2]) : 1);
}
function put(group, name, x, z, o = {}) {
  const prims = piece(name); if (!prims) return 0;
  const s = scaleFor(name, o), key = group + '|' + name;
  if (!inst.has(key)) inst.set(key, { group, prims, items: [] });
  inst.get(key).items.push(mat4(x, o.y ?? 0, z, o.ry ?? 0, s, o.rx, o.rz));
  return s;
}
// solid: a collision box for people and cars, from the model's scaled footprint
function solid(name, x, z, s, ry = 0, top) {
  const q = size[name]; if (!q) return;
  const hx = q[0] * s / 2, hz = q[2] * s / 2, c = Math.abs(Math.cos(ry)), si = Math.abs(Math.sin(ry)), ex = hx * c + hz * si, ez = hx * si + hz * c;
  addBox({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, top: top ?? q[1] * s });
}
function flush() {
  for (const [, { group, prims, items }] of inst) for (const p of prims) {
    const im = new T.InstancedMesh(p.geo, p.mat, items.length), mm = new T.Matrix4();
    items.forEach((m, i) => im.setMatrixAt(i, mm.multiplyMatrices(m, p.local)));
    im.computeBoundingSphere(); im.castShadow = !p.mat.transparent; im.receiveShadow = true;
    if (p.mat.transparent || p.mat.alphaTest > 0) { p.mat.alphaTest = Math.max(p.mat.alphaTest, .5); p.mat.transparent = false; p.mat.side = T.DoubleSide; }
    scene.add(im); groups.push({ im, group });
    coveStats.pieces += items.length; coveStats.tris += items.length * (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
  }
  inst.clear();
}
