// Façade extras for the older masonry buildings: black steel fire escapes zig-zagging down the walls (platforms at
// every floor, railings, stairs between them, a drop ladder over the pavement) and stacks of small balconies with
// railings on the apartment walls. They start above the shopfront ledge, so shop signs and windows stay clear.
// Static and merged into two meshes; its own random stream. Built once, on the first frame.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std } from './util.js';
import { scene, bldgs, blocks, HB } from './world.js';

let seed = 64319;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a);
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
const box = (w, h, d, x, y, z, rx = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); return g.translate(x, y, z); };
const FLOOR = 3.5, START = 4.6;

// one fire escape in wall space: x along the wall, y up from the ground, z out from the wall face
function fireEscape(top, W) {
  const P = [], D = 1.2;
  let flip = 1;
  for (let y = START; y < top - 1.2; y += FLOOR) {
    P.push(box(W, .07, D, 0, y, D / 2));                                               // grating platform
    P.push(box(W, .05, .05, 0, y + 1.0, D)); P.push(box(W, .05, .05, 0, y + .5, D));  // rails
    for (const s of [-1, 1]) { P.push(box(.05, 1.0, D, s * W / 2, y + .5, D / 2)); P.push(box(.05, 1.0, .05, s * W / 2, y + .5, D)); }
    for (let u = -W / 2 + .6; u < W / 2; u += .6) P.push(box(.03, 1.0, .03, u, y + .5, D));   // balusters
    if (y + FLOOR < top - 1.2) {                                                       // stair up to the next platform
      const run = W - .9, rise = FLOOR, ang = Math.atan2(rise, run), len = Math.hypot(run, rise), cx = flip * .1;
      const st = new T.BoxGeometry(len, .06, .7).rotateZ(flip * ang).translate(cx, y + rise / 2, D * .62); P.push(st);
      const rl = new T.BoxGeometry(len, .04, .04).rotateZ(flip * ang).translate(cx, y + rise / 2 + .9, D * .62 + .36); P.push(rl);
      flip = -flip;
    }
  }
  // the drop ladder, drawn up under the first platform (it stays clear of the shop sign below)
  for (const s of [-1, 1]) P.push(box(.05, 1.6, .05, W / 2 - .5 + s * .22, START + .3, D - .1));
  for (let y = START - .45; y < START + 1.1; y += .3) P.push(box(.44, .03, .03, W / 2 - .5, y, D - .1));
  return P;
}
function balconies(top, n) {
  const P = [];
  for (let y = START + .2; y < top - 1.5; y += FLOOR) {
    P.push(box(2.4, .16, 1.1, 0, y, .55)); P.push(box(2.4, .06, .06, 0, y + 1.0, 1.08));
    for (const s of [-1, 1]) P.push(box(.06, 1.0, 1.1, s * 1.2, y + .5, .55));
    for (let u = -1.05; u <= 1.06; u += .3) P.push(box(.03, .9, .03, u, y + .55, 1.08));
  }
  return P;
}
export const extrasStats = { escapes: 0, balconies: 0, at: [] };
let built = false;
export function buildFacadeExtras() {
  if (built) return; built = true;
  const steel = [], conc = [], m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  const place = (list, parts, x, y, z, ry) => { m.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(up, ry), new T.Vector3(1, 1, 1)); for (const g of parts) list.push(strip(g.applyMatrix4(m))); };
  const blockOf = (x, z) => blocks.find(b => Math.abs(x - b.cx) <= HB + .5 && Math.abs(z - b.cz) <= HB + .5);
  const inside = (x, z) => bldgs.some(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
  for (const b of bldgs) {
    if (b.glass || b.h < 9 || b.h > 34 || (b.base ?? .18) > .3) continue;
    const blk = blockOf(b.x, b.z); if (!blk || blk.kind === 'villas' || blk.kind === 'houses') continue;
    const faces = [[1, 0, b.w / 2, b.d], [-1, 0, b.w / 2, b.d], [0, 1, b.d / 2, b.w], [0, -1, b.d / 2, b.w]].sort(() => fr() - .5);
    let did = 0;
    for (const [nx, nz, off, len] of faces) {
      if (did >= 2 || len < 7) continue;
      const ry = Math.atan2(nx, nz), u = FR(-len / 2 + 2.5, len / 2 - 2.5), px = b.x + nx * off + nz * u, pz = b.z + nz * off - nx * u;
      if (inside(px + nx * 1.5, pz + nz * 1.5)) continue;                              // wall faces another building
      const r = fr();
      if (r < .32) { place(steel, fireEscape(b.h, Math.min(4.2, len - 2)), px, b.base ?? .18, pz, ry); extrasStats.escapes++; extrasStats.at.push([px, pz, nx, nz, b.h]); did++; }
      else if (r < .6) { const cols = len > 12 ? 2 : 1; for (let c = 0; c < cols; c++) { const uu = cols > 1 ? (c ? 1 : -1) * len / 4 : u; place(conc, balconies(b.h, 0), b.x + nx * off + nz * uu, b.base ?? .18, b.z + nz * off - nx * uu, ry); extrasStats.balconies++; } did++; }
    }
  }
  const add = (list, mat) => { if (!list.length) return; const me = new T.Mesh(mergeGeometries(list), mat); me.castShadow = me.receiveShadow = true; me.matrixAutoUpdate = false; scene.add(me); };
  add(steel, std(0x1e1f22, { metalness: .6, roughness: .55 }));
  add(conc, std(0xd6d0c4, { roughness: .8 }));
}
