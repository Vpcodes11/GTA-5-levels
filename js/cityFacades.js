// Modelled facades across the whole city (Medium and up). The Old Mission row showed the difference: walls clad in
// Poly Haven's Modular Urban Apartments Facade kit (plaster on a 3 m grid, recessed sash windows with real depth,
// sill bands and a crown cornice) read as buildings, where a painted box reads as a box. This clads the street
// faces of every masonry building downtown, Midtown and around, above the shopfront line, in the same kit and
// the same coastal pastels. Built block by block as the player comes near and hidden again further off, so the
// cost follows the setting: about 90 m around the player on Medium, 150 m on High, 240 m on Ultra.
// The kit is CC0 (assets/oldmission/README.md); the Old Mission row keeps its own treatment (oldMissionFacades.js).
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene, bldgs, blocks, parks, HB, P } from './world.js';
import { Q, onQuality } from './quality.js';
import { weathered } from './weathering.js';
import { BLOCKS as OM_ROW } from './oldMissionFacades.js';

const RANGE = { low: 0, medium: 90, high: 150, ultra: 240 };
let kit = null, loading = false, W = null, I = null, crown = null, dado = null, range = 0;
const blockState = new Map();
export const cityFacadeStats = { blocks: 0, built: 0, shown: 0, pieces: 0, tris: 0 };
const o = new T.Object3D();
const mat4 = (x, y, z, ry, sx = 1, sy = 1, sz = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); return o.matrix.clone(); };
function piece(root, name) {
  const n = root.getObjectByName(name); if (!n) return null;
  const list = []; root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(root.matrixWorld).invert();
  n.traverse(m => { if (m.isMesh) list.push({ geo: m.geometry, mat: m.material, local: new T.Matrix4().multiplyMatrices(inv, m.matrixWorld) }); });
  return list;
}
function greyPlaster(t) {
  const img = t.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let sum = 0;
  for (let k = 0; k < p.length; k += 4) sum += .3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2];
  const k0 = 218 / (sum / (p.length / 4));
  for (let k = 0; k < p.length; k += 4) { const L = Math.min(255, (.3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2]) * k0); p[k] = p[k + 1] = p[k + 2] = L; }
  g.putImageData(d, 0, 0); const n = new T.CanvasTexture(c); n.flipY = t.flipY; n.wrapS = t.wrapS; n.wrapT = t.wrapT; n.colorSpace = t.colorSpace; n.anisotropy = 8; return n;
}
async function load() {
  loading = true;
  try {
    const { scene: root } = await new GLTFLoader().loadAsync(new URL('../assets/oldmission/facade-kit.glb', import.meta.url).href);
    root.updateMatrixWorld(true);
    root.traverse(m => { if (!m.isMesh || m.material.userData.done) return; const mt = m.material; mt.userData.done = true; if (/plaster/.test(mt.name) && mt.map) { mt.map = greyPlaster(mt.map); weathered(mt, .8); } else if (/trim/.test(mt.name)) mt.color.setScalar(1.3); });
    const pc = n => piece(root, n);
    W = { win: pc('wall_window_centered_small_01'), win2: pc('wall_window_centered_double_01'), plain: pc('wall_standard_standard_01') };
    I = { win: pc('window_centered_small_01'), win2: pc('window_centered_double_01') };
    crown = pc('crown_standard_standard_01'); dado = pc('dado_standard_standard_01');
    kit = root;
  } catch (e) { console.warn('City facades: kit not loaded', e); }
}
// the coastal pastels of the Old Mission row, and a few warmer city ones
const PASTEL = [0xf6efe4, 0xcfe8da, 0xf7d3d6, 0xd2e1f3, 0xf9e8b8, 0xf2d9c6, 0xe8d8c4, 0xd9d4cc].map(c => new T.Color(c));
const OUT = .27;
function buildBlock(st) {
  const { cx, cz } = st, items = new Map(), add = (k, prims, m, tint) => { if (!prims) return; if (!items.has(k)) items.set(k, { prims, list: [] }); items.get(k).list.push([m, tint]); };
  let bi = Math.abs(cx * 7 + cz * 13);
  for (const b of bldgs) {
    if (b.glass || Math.round(b.x / P) * P !== cx || Math.round(b.z / P) * P !== cz) continue;
    if (b.h < 6 || b.h > 46 || (b.base ?? .18) > .3) continue;
    const tint = PASTEL[bi++ % PASTEL.length], upper = bi % 2 ? 'win' : 'win2';
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const y0 = (b.base ?? .18) + 3.95, h = b.top - y0, floors = Math.round(h / 3), sy = floors ? h / (floors * 3) : 1;
      if (h < 2.4) continue;
      const half = nx ? b.w / 2 : b.d / 2, len = (nx ? b.d : b.w) + OUT * 2, fx = b.x + nx * (half + OUT), fz = b.z + nz * (half + OUT);
      if (Math.abs(nx ? fx - cx : fz - cz) < HB - 5) continue;     // street faces only
      const n = Math.max(1, Math.round(len / 3)), sx = len / (n * 3), ry = Math.atan2(nx, nz), tx = nz, tz = -nx;
      for (let k = 0; k < n; k++) {
        const u = -len / 2 + (k + 1) * 3 * sx, px = fx + tx * u, pz = fz + tz * u;
        for (let j = 0; j < floors; j++) {
          const y = y0 + j * 3 * sy, kind = (k === 0 || k === n - 1) && n > 2 && j % 2 ? 'plain' : upper;
          add('w_' + kind, W[kind], mat4(px, y, pz, ry, sx, sy, 1), tint);
          if (I[kind]) add('i_' + kind, I[kind], mat4(px, y, pz, ry, sx, sy, 1));
        }
        add('dado', dado, mat4(px, y0, pz, ry, sx, .6, 1));
        add('crown', crown, mat4(px, b.top - .62, pz, ry, sx, 1, 1));
      }
    }
  }
  const meshes = [];
  for (const [k, { prims, list }] of items) for (const p of prims) {
    const im = new T.InstancedMesh(p.geo, p.mat, list.length), mm = new T.Matrix4();
    list.forEach(([m, tint], i) => { im.setMatrixAt(i, mm.multiplyMatrices(m, p.local)); if (tint) im.setColorAt(i, tint); });
    im.castShadow = k === 'crown' || k === 'dado'; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); meshes.push(im);
    cityFacadeStats.pieces += list.length; cityFacadeStats.tris += list.length * (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
  }
  st.meshes = meshes; st.built = true; cityFacadeStats.built++;
}
let t = 0, init = false;
export function cityFacadesTick(dt, cam) {
  if (!init) { init = true; range = RANGE[Q.level] ?? 0; onQuality(() => { range = RANGE[Q.level] ?? 0; }); }
  if (!range) { for (const s of blockState.values()) for (const m of s.meshes || []) m.visible = false; return; }
  if (!kit) { if (!loading) load(); return; }
  if ((t -= dt) > 0) return; t = .4;
  if (!blockState.size) {
    const isPark = b => parks.some(([x, z]) => x === b.cx && z === b.cz);
    for (const b of blocks) if (!b.kind && !isPark(b) && !OM_ROW.some(r => r.cx === b.cx && r.cz === b.cz)) blockState.set(b.cx + ',' + b.cz, { cx: b.cx, cz: b.cz, built: false, meshes: [] });
    cityFacadeStats.blocks = blockState.size;
  }
  let builtNow = false, shown = 0;
  const near = [...blockState.values()].map(s => [s, Math.hypot(s.cx - cam.x, s.cz - cam.z)]).sort((a, b) => a[1] - b[1]);
  for (const [s, d] of near) {
    if (!s.built && d < range && !builtNow) { buildBlock(s); builtNow = true; }    // at most one block per tick
    const on = s.built && d < range + 25; for (const m of s.meshes) m.visible = on; if (on) shown++;
  }
  cityFacadeStats.shown = shown;
}
