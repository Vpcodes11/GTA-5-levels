// The Old Mission block's upper floors and street finish (the beach block at (-132, 88)). oldMission.js tells the
// block's story at street level (the fish shop, the café, the cannery sign); this adds, from imported art:
// - the floors above the shops clad in Poly Haven's Modular Urban Apartments Facade (plaster on a 3 m grid with
//   recessed sash windows and a crown cornice), the plaster turned grey and tinted in coastal pastels. The
//   landmark building with the cannery sign is left alone, and on the two kit shopfronts the cladding starts
//   above them. Buildings, their collision boxes and the roads do not change.
// - concrete pavement with relief (normal and roughness maps) and grime along the wall bases,
// - shrubs, rusty bins, two buoys off the beach (Poly Haven, simplified), one parked showcase sedan (Vinish, CC BY 4.0).
// Loaded with oldMission.js when the player first comes near (world.js). ?noblock leaves the whole block as it was.
// Sources and licences: assets/oldmission/README.md. Built by tools/oldmission/build.mjs.
import { T, srgb } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene, bldgs, addBox, HB, P } from './world.js';

export const BLOCK = { cx: -132, cz: 88 };
// the beach-road row: the Old Mission block (with oldMission.js's shopfronts) and the next two blocks east along Strand Blvd
export const BLOCKS = [{ cx: -132, cz: 88, main: true }, { cx: -88, cz: 88 }, { cx: -44, cz: 88 }];
export const blockOn = !new URLSearchParams(location.search).has('noblock');
export const omStats = { loaded: false, pieces: 0, tris: 0, ms: 0 };
const at = f => new URL('../assets/oldmission/' + f, import.meta.url).href;
const parts = {};
async function load() {
  const t0 = performance.now(), L = new GLTFLoader();
  const files = { kit: 'facade-kit.glb', shrubs: 'shrubs.glb', can: 'trash-can.glb', buoy: 'buoy.glb', car: 'showcase-sedan.glb' };
  await Promise.all(Object.entries(files).map(async ([k, f]) => { try { const { scene } = await L.loadAsync(at(f)); scene.updateMatrixWorld(true); parts[k] = scene; } catch (e) { console.warn('Old Mission façades: missing ' + f); } }));
  const tl = new T.TextureLoader(), tex = u => new Promise(r => tl.load(u, r, undefined, () => r(null)));
  [parts.pavN, parts.pavR, parts.pavC] = await Promise.all([tex(at('pavement-normal.jpg')), tex(at('pavement-rough.jpg')), tex(new URL('../assets/sidewalk.jpg', import.meta.url).href)]);
  omStats.loaded = !!parts.kit; omStats.ms = Math.round(performance.now() - t0);
}
// Draw distance: the block's art is not drawn from more than 250 m away, the detailed sedan not beyond 120 m.
const far = []; let showcase = null;
export const facadesShown = () => ({ art: far[0]?.visible, car: showcase?.visible });
export function facadesTick(cam) {
  const d = Math.hypot(cam.x + 88, cam.z - 88), on = d < 300; // the middle of the row
  if (far.length && far[0].visible !== on) for (const m of far) m.visible = on;
  // window frames and glass only within 110 m of their block: further off they are a few pixels each
  if (on) for (const m of far) if (m.userData.bx !== undefined) m.visible = Math.hypot(cam.x - m.userData.bx, cam.z - m.userData.bz) < 110;
  if (showcase) showcase.visible = Math.hypot(cam.x - omStats.car.x, cam.z - omStats.car.z) < 120;
}
export async function initFacades() { if (!blockOn) return omStats; await load(); return buildOldMission(); }

// one instanced mesh per (piece, primitive); placements are matrices in world space
const o = new T.Object3D(), inst = new Map();
function piece(root, name) {
  const n = root.getObjectByName(name); if (!n) return null;
  // keep the piece's whole transform: tools/oldmission/build.mjs already moved each piece to the origin, so what is
  // left in the node is its rotation and scale and the offset that undoes the mesh quantization (dropping that
  // offset sank every panel 1.5 m and slid it half a panel along the wall)
  const list = []; root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(root.matrixWorld).invert();
  n.traverse(m => { if (m.isMesh) list.push({ geo: m.geometry, mat: m.material, local: new T.Matrix4().multiplyMatrices(inv, m.matrixWorld) }); });
  return list;
}
function put(key, prims, m, tint) {
  if (!prims) return;
  if (!inst.has(key)) inst.set(key, { prims, items: [] });
  inst.get(key).items.push([m.clone(), tint]);
}
function flush(scene) {
  // one set of instanced meshes per block (keys start with the block's x), so each block is culled on its own;
  // the wall and window panels lie flat on walls that already cast the building's shadow, so only the cornices,
  // sill bands and props draw into the shadow map
  for (const [key, { prims, items }] of inst) for (const p of prims) {
    const im = new T.InstancedMesh(p.geo, p.mat, items.length), mm = new T.Matrix4();
    items.forEach(([m, tint], i) => { im.setMatrixAt(i, mm.multiplyMatrices(m, p.local)); if (tint) im.setColorAt(i, tint); });
    im.castShadow = !p.mat.transparent && !/w_|i_/.test(key);
    if (/i_/.test(key)) { const bl = BLOCKS.find(b => key.startsWith(b.cx + 'i_')); if (bl) { im.userData.bx = bl.cx; im.userData.bz = bl.cz; } } im.receiveShadow = true; scene.add(im); far.push(im);
    omStats.pieces += items.length; omStats.tris += items.length * (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
  }
}
function greyPlaster(t) {
  const img = t.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let sum = 0;
  for (let k = 0; k < p.length; k += 4) sum += .3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2];
  const k0 = 222 / (sum / (p.length / 4)); // mean brightness to a light plaster grey, variation kept
  for (let k = 0; k < p.length; k += 4) { const L = Math.min(255, (.3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2]) * k0); p[k] = p[k + 1] = p[k + 2] = L; }
  g.putImageData(d, 0, 0); const n = new T.CanvasTexture(c); n.flipY = t.flipY; n.wrapS = t.wrapS; n.wrapT = t.wrapT; n.colorSpace = t.colorSpace; n.anisotropy = 4; return n;
}
const mat4 = (x, y, z, ry, sx = 1, sy = 1, sz = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix; };

// a soft dark band (grime where pavement meets wall, damp at the foot of walls)
function grimeTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(20,18,14,.55)'); gr.addColorStop(1, 'rgba(20,18,14,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 128); return srgb(new T.CanvasTexture(c));
}

// bldgs: world.js building records; addBox: collision; HB: half block; scene
// One cheap ground-contact batch for the prop bases and parked car, independent of sun shadow resolution.
function addContactShadows(points) {
  if (!points.length) return;
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = 2 * (i % size + .5) / size - 1, y = 2 * (Math.floor(i / size) + .5) / size - 1;
    const a = Math.max(0, 1 - x * x - y * y);
    data.fill(255, 4 * i, 4 * i + 3);
    data[4 * i + 3] = Math.round(110 * a * a);
  }
  const map = new T.DataTexture(data, size, size);
  map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
  const mat = new T.MeshBasicMaterial({ color: 0x15191d, map, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const contacts = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, points.length);
  contacts.name = 'Old Mission ground contacts';
  points.forEach(([x, y, z, w, d], i) => contacts.setMatrixAt(i, mat4(x, y, z, 0, w, 1, d)));
  scene.add(contacts); far.push(contacts);
}

function buildOldMission() {
  if (!blockOn || !parts.kit) return omStats;
  const K = parts.kit, pc = n => piece(K, n);
  // The kit's plaster photo is a dark terracotta. Turn it into light grey plaster (keeping its texture) so the
  // per-building tints read as painted pastel walls; lift the stone trim a little.
  K.traverse(m => {
    if (!m.isMesh || m.material.userData.done) return; const mt = m.material; mt.userData.done = true;
    if (/plaster/.test(mt.name) && mt.map) mt.map = greyPlaster(mt.map); else if (/trim/.test(mt.name)) mt.color.setScalar(1.12);
    else if (/glass/.test(mt.name)) { mt.metalness = .45; mt.envMapIntensity = .7; }
  });
  const W = { win: pc('wall_window_centered_small_01'), win2: pc('wall_window_centered_double_01'), door: pc('wall_door_centered_small_01'), doorwin: pc('wall_door_window_small_01'), plain: pc('wall_standard_standard_01') };
  const I = { win: pc('window_centered_small_01'), win2: pc('window_centered_double_01'), door: pc('door_centered_small_01'), doorwin: pc('door_window_small_01') };
  const base = pc('base_standard_01'), crown = pc('crown_standard_standard_01'), dado = pc('dado_standard_standard_01');
  // coastal pastels over the grey plaster
  const PASTEL = [0xf6efe4, 0xcfe8da, 0xf7d3d6, 0xd2e1f3, 0xf9e8b8, 0xf2d9c6].map(c => new T.Color(c));
  const OUT = .27; // the panels stand this far proud of the building box, so the window recesses show
  const grime = [], planters = [], contacts = []; let bi = 0;
  for (const { cx, cz, main } of BLOCKS) for (const b of bldgs) {
    if (Math.round(b.x / P) * P !== cx || Math.round(b.z / P) * P !== cz || b.glass) continue;
    if (main && Math.abs(b.x + 138.5) < 1.5 && Math.abs(b.z - 95.4) < 1.5) continue; // the cannery-sign landmark (oldMission.js)
    // the shopfront at street level (world.js) stays; the kit clads the floors above it
    const tint = PASTEL[bi++ % PASTEL.length], upper = bi % 2 ? 'win' : 'win2';
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // street level stays: the shopfronts (3.95 m), or oldMission.js's taller kit shopfronts on Cormorant Ave (4.55 m)
      const SHOP = main && nx === 1 && b.x + b.w / 2 > -121.5 ? 4.55 : 3.95, y0 = (b.base ?? .18) + SHOP, h = b.top - y0, floors = Math.round(h / 3), sy = floors ? h / (floors * 3) : 1;
      if (h < 1) continue;
      const half = nx ? b.w / 2 : b.d / 2, len = (nx ? b.d : b.w) + OUT * 2, fx = b.x + nx * (half + OUT), fz = b.z + nz * (half + OUT);
      if (Math.abs((nx ? fx - cx : fz - cz)) < HB - 5) continue; // street faces only
      const n = Math.max(1, Math.round(len / 3)), sx = len / (n * 3), ry = Math.atan2(nx, nz), tx = nz, tz = -nx;
      for (let k = 0; k < n; k++) {
        const u = -len / 2 + (k + 1) * 3 * sx, px = fx + tx * u, pz = fz + tz * u;
        for (let j = 0; j < floors; j++) {
          const y = y0 + j * 3 * sy, kind = (k === 0 || k === n - 1) && n > 2 && j % 2 ? 'plain' : upper;
          put(cx + 'w_' + kind, W[kind], mat4(px, y, pz, ry, sx, sy, 1), tint);
          if (I[kind]) put(cx + 'i_' + kind, I[kind], mat4(px, y, pz, ry, sx, sy, 1));
        }
        if (!floors) put(cx + 'w_plain', W.plain, mat4(px, y0, pz, ry, sx, h / 3, 1), tint);
        put(cx + 'dado', dado, mat4(px, y0, pz, ry, sx, .6, 1)); // a sill band at the first floor, above the shop signs
        put(cx + 'crown', crown, mat4(px, b.top - .62, pz, ry, sx, 1, 1));
      }
      grime.push([fx + nx * .27, fz + nz * .27, ry, len]);
      // planters against the wall at both ends of a long street face
      if (len > 7) for (const sgn of [-1, 1]) planters.push([fx + nx * .75 + tx * sgn * (len / 2 - 1.4), fz + nz * .75 + tz * sgn * (len / 2 - 1.4)]);
    }
  }
  // the block's pavement: concrete slabs with relief and a varied finish
  if (parts.pavC) for (const { cx, cz } of BLOCKS) {
    const slab = scene.children.find(m => m.isMesh && Math.abs(m.position.x - cx) < .1 && Math.abs(m.position.z - cz) < .1 && m.geometry.parameters?.width === HB * 2);
    if (slab) {
      const rep = t => { if (!t) return t; t = t.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(8, 8); t.needsUpdate = true; return t; };
      const m = new T.MeshStandardMaterial({ map: srgb(rep(parts.pavC)), normalMap: rep(parts.pavN), roughnessMap: rep(parts.pavR), roughness: 1, color: 0xf2eee8 });
      m.normalScale.set(.8, .8); slab.material = m;
    }
  }
  // grime along the foot of every clad wall
  if (grime.length) {
    const im = new T.InstancedMesh(new T.PlaneGeometry(1, .6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: grimeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), grime.length);
    grime.forEach(([x, z, ry, len], i) => im.setMatrixAt(i, mat4(x, .186, z, ry, len, 1, 1))); scene.add(im); far.push(im);
  }
  // planted shrubs along the walls, rusty bins at the kerb, buoys off the beach
  const shrubs = ['shrub_02_a', 'shrub_02_b', 'shrub_02_d'].map(nm => parts.shrubs && piece(parts.shrubs, nm));
  planters.forEach(([x, z], i) => { const s = shrubs[i % 3]; if (s) { put('shrub' + (i % 3), s, mat4(x, .18, z, i * 1.7, .55, .55, .55)); contacts.push([x, .182, z, .88, .88]); addBox({ x0: x - .5, x1: x + .5, z0: z - .5, z1: z + .5, top: 1.2 }); } });
  if (parts.can) { const can = [...parts.can.children].flatMap(c => piece(parts.can, c.name) || []); for (const [x, z, r] of [[-136.8, 103.4, .3], [-148.2, 79, 1.9]]) { put('can', can, mat4(x, .18, z, r)); contacts.push([x, .182, z, .92, .92]); addBox({ x0: x - .35, x1: x + .35, z0: z - .35, z1: z + .35, top: 1 }); } }
  if (parts.buoy) { const bu = piece(parts.buoy, 'ocean_buoy'); for (const [x, z] of [[-142, 190], [-118, 204]]) put('buoy', bu, mat4(x, -.9, z, x)); }
  flush(scene);
  // the showcase sedan, parked at the kerb on the beach road facing the traffic in that lane
  if (parts.car) {
    const car = parts.car, bb = new T.Box3().setFromObject(car), c = bb.getCenter(new T.Vector3());
    const g = new T.Group(); car.position.set(-c.x, -bb.min.y, -c.z); g.add(car);
    const x = BLOCK.cx + 9.5, z = BLOCK.cz + HB + 1.05; g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
    car.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = !m.material.transparent; m.receiveShadow = true;
      if (/^Paint_/.test(m.material.name) && m.material.isMeshPhysicalMaterial) {
        m.material.roughness = .33; m.material.metalness = .38;
        m.material.clearcoat = .8; m.material.clearcoatRoughness = .16;
      } else if (m.material.name === 'Glass') {
        m.material.roughness = .13; m.material.metalness = 0; m.material.envMapIntensity = .85;
      }
    });
    g.updateMatrixWorld(true);
    contacts.push([x, .002, z, 4.7, 1.85]);
    for (const id of ['FL', 'FR', 'RL', 'RR']) {
      const wheel = car.getObjectByName('Wheel_' + id);
      if (wheel) {
        const wc = new T.Box3().setFromObject(wheel, true).getCenter(new T.Vector3());
        contacts.push([wc.x, .004, wc.z, .68, .44]);
      }
    }
    scene.add(g); omStats.tris += 107398; omStats.car = { x, z }; showcase = g;
    addBox({ x0: x - 2.5, x1: x + 2.5, z0: z - 1.05, z1: z + 1.05, top: 1.45 });
  }
  addContactShadows(contacts);
  return omStats;
}
