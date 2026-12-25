// Road paint, Southern California style: double yellow lines down the middle of every street, white edge lines,
// stop bars before each crossing, straight-ahead arrows in the approach lanes, and red-painted kerbs at the
// corners (no stopping) with the odd yellow loading kerb mid-block. The paint is worn: a speckled texture eats
// into it, heavier where the wheels run. Merged into three meshes; replaces the old single dashed centre line.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { scene, CITY, GX0, GX1, GZ0, GZ1, nodeX, nodeZ, blocks, HB, LO, kerbRuns } from './world.js';

let seed = 41077;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function wornTex(col) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = col; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${.25 + fr() * .7})`; g.fillRect(fr() * 64, fr() * 256, 1 + fr() * 3, 1 + fr() * 6); }
  for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${.2 + fr() * .3})`; g.fillRect(0, fr() * 256, 64, 6 + fr() * 20); }   // tyre-worn bands
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
const mat = col => new T.MeshStandardMaterial({ map: wornTex(col), transparent: true, depthWrite: false, roughness: .75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
// a flat strip from (x0,z0) to (x1,z1), width w, at height y; texture repeats every 3 m along it
function strip(list, x0, z0, x1, z1, w, y = .014) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < .05) return;
  const g = new T.PlaneGeometry(w, len).rotateX(-Math.PI / 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * len / 3 + fr());
  g.rotateY(Math.atan2(x1 - x0, z1 - z0)); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); list.push(g);
}
// a straight-ahead arrow lying in the lane, pointing along (dx,dz)
function arrow(list, x, z, dx, dz) {
  const s = new T.Shape(); s.moveTo(-.12, -1.6); s.lineTo(.12, -1.6); s.lineTo(.12, .3); s.lineTo(.42, .3); s.lineTo(0, 1.4); s.lineTo(-.42, .3); s.lineTo(-.12, .3); s.closePath();
  const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2); g.rotateY(Math.atan2(dx, dz) + Math.PI); // shape +y becomes -z before the turn
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .3, uv.getY(i) * .3);
  g.translate(x, .015, z); list.push(g.index ? g.toNonIndexed() : g);
}
export const paintStats = { white: 0, yellow: 0, red: 0 };
let built = false;
export function buildRoadPaint() {
  if (built) return; built = true;
  const W = [], Y = [], Rd = [], CLEAR = 10.6;   // keep paint out of the junction boxes (crossings sit 7.4 to 9.8 m out)
  const xs = [], zs = []; for (let i = GX0; i <= GX1; i++) xs.push(nodeX(i)); for (let j = GZ0; j <= GZ1; j++) zs.push(nodeZ(j));
  // streets running along z (x fixed) and along x (z fixed): segments between neighbouring junctions
  const run = (fixed, cross, alongZ) => {
    for (let k = 0; k + 1 < cross.length; k++) {
      const a = cross[k] + CLEAR, b = cross[k + 1] - CLEAR; if (b - a < 4) continue;
      const P2 = (u, v) => alongZ ? [fixed + v, u] : [u, fixed + v];   // u: along the street, v: across it
      // double yellow centre
      for (const v of [-.17, .17]) { const [x0, z0] = P2(a, v), [x1, z1] = P2(b, v); strip(Y, x0, z0, x1, z1, .12); }
      // white edge lines (the parking and cycling margin)
      for (const v of [-5.15, 5.15]) { const [x0, z0] = P2(a, v), [x1, z1] = P2(b, v); strip(W, x0, z0, x1, z1, .14); }
      // stop bars and arrows for both directions
      for (const [end, dir] of [[b, 1], [a, -1]]) {
        const side = alongZ ? -dir : dir;   // right-hand traffic: heading +z keeps to -x, heading +x keeps to +z (lanePt)
        const [x0, z0] = P2(end, side * .3), [x1, z1] = P2(end, side * 5.1); strip(W, x0, z0, x1, z1, .45);
        if (b - a > 18) { const [ax, az] = P2(end - dir * 6.5, side * LO), [dx, dz] = alongZ ? [0, dir] : [dir, 0]; arrow(W, ax, az, dx, dz); }
      }
    }
  };
  for (const x of xs) run(x, zs, true);
  for (const z of zs) run(z, xs, false);
  // red kerbs at the corners of every block (6 m back from each corner), a yellow loading kerb on some sides
  for (const b of blocks) {
    if (Math.abs(b.cx) > 600) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ex = b.cx + nx * (HB + .02), ez = b.cz + nz * (HB + .02), tx = nz, tz = -nx;
      // u runs along the kerb; where a driveway comes through there is no kerb to paint
      const paint = (list, u0, u1) => { const runs = nx ? kerbRuns(b, nx, Math.min(tz * u0, tz * u1), Math.max(tz * u0, tz * u1)).map(([p, q]) => [p * tz, q * tz]) : [[u0, u1]]; for (const [p, q] of runs) strip(list, ex + tx * p, ez + tz * p, ex + tx * q, ez + tz * q, .22, .185); };
      for (const s of [-1, 1]) paint(Rd, s * (HB - .2), s * (HB - 6.2));
      if (fr() < .18) { const u = (fr() - .5) * 10; paint(Y, u - 3.5, u + 3.5); }
    }
  }
  const add = (list, col) => { if (!list.length) return 0; const m = new T.Mesh(mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g)), mat(col)); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 2; scene.add(m); return list.length; };
  paintStats.white = add(W, '#e9e7e1'); paintStats.yellow = add(Y, '#e8b52a'); paintStats.red = add(Rd, '#b3261e');
  // the old single dashed centre line gives way to the double yellow
  for (const o of scene.children) if (o.isInstancedMesh && o.geometry.parameters?.depth === 2.6 && o.geometry.parameters?.width === .22) o.visible = false;
}
