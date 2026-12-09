// Street-level façade pieces from an imported kit (assets/props/facade-pieces.glb, cut from Poly Haven's
// "modular_urban_apartments_facade", CC0; see assets/props/README.md and tools/facade-pieces/). The file holds
// one mesh per role, named by role: balcony, frame (a window surround), ac (a wall air-conditioner), door.
// They go on the street faces of Downtown's brick-and-plaster buildings, lined up with the window bays the
// wall texture paints (bays about 4 m wide, one per floor of about 4 m). Each role is one instanced mesh.
// No file, no pieces: the game looks as before. Own random stream, so the city plan is untouched.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { detailed } from './streets.js';

const ROLES = { balcony: [2.6, 1.0], frame: [1.9, 2.4], ac: [.9, .6], door: [1.9, 2.7] }; // target width, height (m)
const kit = {};
export const facadeStats = { loaded: false, placed: {} };
export async function loadFacadeKit() {
  if (new URLSearchParams(location.search).has('nofacade')) return;
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/props/facade-pieces.glb', import.meta.url).href);
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if (o.isMesh) { const role = Object.keys(ROLES).find(r => o.name.toLowerCase().startsWith(r)); if (role && !kit[role]) kit[role] = { geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: o.material }; } });
  } catch (e) { return; }
  for (const r in kit) fit(r);
  facadeStats.loaded = Object.keys(kit).length > 0;
}
// stand-in shapes, for checking the placement without the kit (tests only: ?facadeStandIn)
export function standInKit() {
  const m = new T.MeshStandardMaterial({ color: 0xd6cfc0, roughness: .7 }), dark = new T.MeshStandardMaterial({ color: 0x3a3c40, roughness: .5 });
  kit.balcony = { geo: new T.BoxGeometry(2.6, 1, .9), mat: dark }; kit.frame = { geo: new T.BoxGeometry(1.9, 2.4, .12), mat: m };
  kit.ac = { geo: new T.BoxGeometry(.9, .6, .5), mat: dark }; kit.door = { geo: new T.BoxGeometry(1.9, 2.7, .2), mat: m };
  for (const r in kit) fit(r); facadeStats.loaded = true; facadeStats.standIn = true;
}
// scale a piece to its role's size, centred left-right, its back on the wall (z = 0), its bottom at y = 0
function fit(role) {
  const g = kit[role].geo; g.computeBoundingBox(); const b = g.boundingBox, s = ROLES[role][0] / Math.max(.01, b.max.x - b.min.x);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -b.min.z).scale(s, s, s);
}

let seed = 77123;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const o = new T.Object3D();
// bldgs: [{ x, z, w, d, h, base, glass }] from world.js; P: block pitch; HB: half block
export function buildFacadePieces({ scene, bldgs, P, HB }) {
  if (!facadeStats.loaded) return facadeStats;
  const lists = { balcony: [], frame: [], ac: [], door: [] };
  const put = (role, x, y, z, ry) => { if (!kit[role]) return; o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); lists[role].push(o.matrix.clone()); };
  for (const b of bldgs) {
    if (b.glass || b.base > 1 || b.h < 8 || b.h > 60 || !detailed(b.x, b.z)) continue;
    const cx = Math.round(b.x / P) * P, cz = Math.round(b.z / P) * P, floors = Math.max(1, Math.round(b.h / 4)), fh = b.h / floors;
    const style = fr(); // per building: some get balconies, some window surrounds, some both
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const half = nx ? b.w / 2 : b.d / 2, len = nx ? b.d : b.w, fx = b.x + nx * half, fz = b.z + nz * half;
      // street faces only: the wall is near the block edge and faces outwards
      if ((fx - cx) * nx + (fz - cz) * nz < HB - 7) continue;
      const bays = Math.max(1, Math.round(len / 4)), bw = len / bays, ry = Math.atan2(nx, nz), tx = -nz, tz = nx;
      const at = (k, y, role) => { const u = -len / 2 + (k + .5) * bw; put(role, fx + tx * u, b.base + y, fz + tz * u, ry); };
      // ground floor: a doorway in the middle of a wide wall without a shopfront pass
      if (len > 7 && fr() < .5) at(Math.floor(bays / 2), 0, 'door');
      for (let j = 1; j < Math.min(floors, 6); j++) {
        const y0 = j * fh;
        for (let k = 0; k < bays; k++) {
          if (style < .7) at(k, y0 + fh * .2, 'frame');
          if (style > .4 && j % 2 === 1 && (k % 2 === 0) && fr() < .7) at(k, y0 - .05, 'balcony');
          else if (fr() < .08) at(k, y0 - .15, 'ac');
        }
      }
    }
  }
  for (const r in lists) {
    if (!lists[r].length) continue;
    const im = new T.InstancedMesh(kit[r].geo, kit[r].mat, lists[r].length); lists[r].forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = r === 'balcony'; im.receiveShadow = true; scene.add(im); facadeStats.placed[r] = lists[r].length;
  }
  return facadeStats;
}
