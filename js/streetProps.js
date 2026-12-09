// Street props: palms, trees, lamps, traffic signals, hydrants, benches, bins and bus shelters.
// One glTF holds every part as its own mesh (one material each) so world.js can instance them.
// assets/props/street-props.glb is original to Sunreach Bay (tools/props/build_props.py). Missing file: the
// built-in shapes in world.js are used instead.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const props = {};
try {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/props/street-props.glb', import.meta.url).href);
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (/Frond|Leaves/.test(m.name)) { m.alphaTest = .5; m.transparent = false; m.depthWrite = true; m.side = T.DoubleSide; }
    if (/Glass/.test(m.name)) { m.transparent = true; m.depthWrite = false; }
    // bake the part's own placement into its geometry: world.js positions whole props, not parts
    props[o.name] = { geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: m };
  });
} catch (error) {
  console.warn('Using built-in street props', error);
}
// separate CC0 props (sources in assets/props/README.md): one mesh each, used only when its file loads
for (const [file, name] of [['utility-box.glb', 'utility_box'], ['window-frame.glb', 'window_frame']]) {
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/props/' + file, import.meta.url).href);
    scene.updateMatrixWorld(true); let mesh = null; scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
    if (mesh) props[name] = { geo: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), mat: mesh.material };
  } catch (error) { console.warn('Skipping street prop ' + file, error); }
}
export const hasProps = () => !!props.palm_trunk;
// part names that make up each prop
export const PROP = {
  palm: ['palm_trunk', 'palm_fronds', 'palm_nuts'],
  tree: ['tree_trunk', 'tree_leaves'],
  lamp: ['lamp_pole', 'lamp_lens'],
  signal: ['signal_pole', 'signal_body', 'signal_red', 'signal_amber', 'signal_green'],
  hydrant: ['hydrant', 'hydrant_caps'],
  bench: ['bench_wood', 'bench_iron'],
  bin: ['bin_body', 'bin_trim'],
  shelter: ['shelter_base', 'shelter_frame', 'shelter_glass', 'shelter_ad'],
};

PROP.dumpster = ['dumpster_body', 'dumpster_lids'];
PROP.utility = ['utility_box'];
PROP.meter = ['meter_post', 'meter_glass'];
PROP.news = ['news_box', 'news_front'];
PROP.planter = ['planter_box', 'planter_shrub'];
PROP.kiosk = ['kiosk_frame', 'kiosk_panel'];
PROP.bags = ['trash_bags'];
PROP.moped = ['moped_body', 'moped_trim', 'moped_tyres', 'moped_chrome'];
const SMALL = /meter|news|bags|moped_(trim|chrome)/;

// Shop-street clutter: planters, dumpsters with trash bags and phone kiosks against shop walls; parking meters,
// newspaper boxes and parked mopeds along the curb. Uses its own random stream, so the seeded city layout and the
// furniture districts.js places stay where they are. Pedestrians walk a square 14.4 m from each block's centre.
export function dressStreets({ scene, blocks, bldgs, addBox, HB, P }) {
  if (!props.dumpster_body) return 0;
  let seed = 4421; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const mats = {}, o = new T.Object3D(), PATH = 14.4 - .45, CURB = HB - .45;
  const put = (kind, x, z, ry, box) => {
    o.position.set(x, .18, z); o.rotation.set(0, ry, 0); o.updateMatrix();
    for (const k of PROP[kind]) (mats[k] = mats[k] || []).push(o.matrix.clone());
    if (box) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx = box[0] * c + box[1] * s, hz = box[0] * s + box[1] * c; addBox({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top: .18 + box[2] }); }
  };
  for (const b of blocks) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (Math.abs(b.x1 - b.x0 - 2 * HB) > 1) continue;
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      // shop walls facing this street: [from, to] along the edge and their distance from the block centre
      const faces = [];
      for (const w of bldgs) {
        if (Math.round(w.x / P) * P !== cx || Math.round(w.z / P) * P !== cz || w.glass || (w.base ?? .18) > .3) continue;
        const d = nx ? (w.x - cx) * nx + w.w / 2 : (w.z - cz) * nz + w.d / 2, half = nx ? w.d / 2 : w.w / 2, mid = nx ? (w.z - cz) * -nx : (w.x - cx) * nz;
        if (d > HB - 4.5 && d < PATH - .6) faces.push([mid - half + .6, mid + half - .6, d]);
      }
      if (!faces.length) continue;
      const ry = Math.atan2(nx, nz), at = (u, d) => [cx + nx * d + nz * u, cz + nz * d - nx * u];
      const wall = (u, depth) => { const f = faces.find(f => u > f[0] && u < f[1]); return f && f[2] + depth + .1 < PATH ? f[2] + depth / 2 + .08 : null; };
      // against the walls
      for (const u of [-10.5, -4.5, 1.5, 7.5]) {
        const r = rnd();
        if (r < .14) { const d = wall(u, 1.1); if (d !== null) { put('dumpster', ...at(u, d), ry, [.95, .55, 1.3]); if (rnd() < .75) { const d2 = wall(u + 1.6, .8); if (d2 !== null) put('bags', ...at(u + 1.6, d2), ry + rnd() * 6); } } }
        else if (r < .5) { const d = wall(u, 1.25); if (d !== null) put('planter', ...at(u, d), ry, [.62, .62, .6]); }
        else if (r < .58) { const d = wall(u, .6); if (d !== null) put('kiosk', ...at(u, d), ry, [.38, .32, 2.3]); }
      }
      // along the curb, between the benches, bins and hydrants districts.js places at -9, -3, 3 and 9
      for (const u of [-6, 0, 6]) if (rnd() < .55) put('meter', ...at(u, CURB), ry + Math.PI);
      if (rnd() < .4) put('news', ...at(-12.3, CURB - .1), ry + Math.PI, [.25, .22, 1.1]);
      if (rnd() < .22) put('moped', ...at(12.4, CURB - .15), ry + Math.PI / 2 + (rnd() - .5) * .4, [.3, .25, 1.1]);
    }
  }
  // Downtown (the blocks around the bank and Sunreach Tower): utility cabinets at the back of the pavement, against
  // any building wall, glass towers included. Own random stream, so the clutter above stays exactly where it was.
  if (props.utility_box) {
    let s2 = 5153; const r2 = () => { s2 = s2 + 0x6D2B79F5 | 0; let t = Math.imul(s2 ^ s2 >>> 15, 1 | s2); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    for (const b of blocks) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (Math.abs(b.x1 - b.x0 - 2 * HB) > 1 || Math.abs(cx) > P + 1 || cz < -2 * P - 1 || cz > P + 1) continue;
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const ry = Math.atan2(nx, nz), at = (u, d) => [cx + nx * d + nz * u, cz + nz * d - nx * u];
        for (const u of [-13.2, 4.5]) {
          if (r2() > .5) continue;
          // the wall of whichever building is behind this spot, if it stands near the pavement
          let best = null;
          for (const w of bldgs) {
            if (Math.round(w.x / P) * P !== cx || Math.round(w.z / P) * P !== cz || (w.base ?? .18) > .3) continue;
            const d = nx ? (w.x - cx) * nx + w.w / 2 : (w.z - cz) * nz + w.d / 2, half = nx ? w.d / 2 : w.w / 2, mid = nx ? (w.z - cz) * -nx : (w.x - cx) * nz;
            if (u > mid - half + .7 && u < mid + half - .7 && d > HB - 4.5 && d < PATH - .8 && (best === null || d > best)) best = d;
          }
          if (best !== null) put('utility', ...at(u, best + .24), ry, [.48, .24, 1.12]);
        }
      }
    }
  }
  let n = 0;
  for (const k in mats) {
    const im = new T.InstancedMesh(props[k].geo, props[k].mat, mats[k].length);
    mats[k].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = !SMALL.test(k); im.receiveShadow = true; scene.add(im); n += mats[k].length;
  }
  return n;
}
