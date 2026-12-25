// Overhead power lines, the way they run through the older and outer parts of a Southern California city: wooden
// poles down one side of the street, cross-arms with insulators, three wires sagging between poles, a
// transformer can on every few poles and a street drop to the houses. Down the alleys of downtown blocks too.
// Poles are merged into two meshes, the wires are one line set; its own random stream.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std } from './util.js';
import { scene, blocks, bldgs, parks, HB } from './world.js';
import { homeDrops } from './palmGrove.js';

let seed = 88211;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
const H = 9.2, SAG = .55;
export const powerStats = { poles: 0, spans: 0 };
let built = false;
export function buildPowerLines() {
  if (built) return; built = true;
  const wood = [], metal = [], wire = [];
  const inside = (x, z, p = .6) => bldgs.some(b => Math.abs(x - b.x) < b.w / 2 + p && Math.abs(z - b.z) < b.d / 2 + p);
  const isPark = b => parks.some(([x, z]) => x === b.cx && z === b.cz);
  const g = (geo, x, y, z, ry = 0) => { geo.rotateY(ry); geo.translate(x, y, z); return strip(geo); };
  // a line of poles from (x0,z0) to (x1,z1) (axis aligned), cross-arms across the line
  function run(x0, z0, x1, z1, spacing = 30) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / spacing)), ux = (x1 - x0) / len, uz = (z1 - z0) / len, ry = Math.atan2(ux, uz);   // turns a cross-arm (local x) square to the line
    const tops = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (inside(x, z)) { tops.push(null); continue; }
      const lean = (fr() - .5) * .04;
      wood.push(g(new T.CylinderGeometry(.13, .19, H, 7).rotateZ(lean).translate(0, H / 2, 0), x, 0, z));
      wood.push(g(new T.BoxGeometry(2.4, .14, .14), x, H - .5, z, ry));
      if (fr() < .5) wood.push(g(new T.BoxGeometry(1.8, .12, .12), x, H - 1.5, z, ry));
      for (const o of [-1, 0, 1]) metal.push(g(new T.CylinderGeometry(.05, .06, .22, 6).translate(o * 1.05, 0, 0), x, H - .32, z, ry));
      if (i % 3 === 1) { metal.push(g(new T.CylinderGeometry(.32, .32, 1.0, 10).translate(.35, 0, 0), x, H - 2.6, z, ry)); }
      tops.push([x, z, ry]); powerStats.poles++;
    }
    // three wires between neighbouring poles, sagging (a parabola in 8 segments)
    for (let i = 0; i + 1 < tops.length; i++) {
      const a = tops[i], b = tops[i + 1]; if (!a || !b) continue; powerStats.spans++;
      for (const o of [-1.05, 0, 1.05]) {
        const ax = a[0] + Math.cos(a[2]) * o, az = a[1] - Math.sin(a[2]) * o, bx = b[0] + Math.cos(b[2]) * o, bz = b[1] - Math.sin(b[2]) * o;
        for (let k = 0; k < 8; k++) { const t0 = k / 8, t1 = (k + 1) / 8, y = t => H - .2 - SAG * 4 * t * (1 - t) * (Math.hypot(bx - ax, bz - az) / 30);
          wire.push(ax + (bx - ax) * t0, y(t0), az + (bz - az) * t0, ax + (bx - ax) * t1, y(t1), az + (bz - az) * t1); }
      }
    }
    return tops;
  }
  for (const b of blocks) {
    if (isPark(b)) continue;
    if (b.kind === 'houses' || b.kind === 'villas' || b.kind === 'works' || b.kind === 'port') {
      // poles down one street side of the block, at the back of the kerb; a drop line to the nearest house
      const side = fr() < .5 ? 1 : -1, z = b.cz + side * (HB - .5);
      const tops = run(b.cx - HB + 1, z, b.cx + HB - 1, z);
      if (b.kind === 'houses' || b.kind === 'villas') for (const t of tops) if (t && fr() < .6) {
        // to the weatherhead of the nearest house (js/palmGrove.js), sagging a little; the villas have none, theirs just heads for the roof
        const u = (fr() - .5) * 6, near = b.kind === 'houses' ? homeDrops.filter(q => Math.abs(q[0] - b.cx) < HB && Math.abs(q[2] - b.cz) < HB).sort((p, q) => Math.hypot(p[0] - t[0], p[2] - t[1]) - Math.hypot(q[0] - t[0], q[2] - t[1]))[0] : null;
        if (near) { const at = k => [t[0] + (near[0] - t[0]) * k, H - 1.4 + (near[1] - H + 1.4) * k - 1.4 * k * (1 - k), t[1] + (near[2] - t[1]) * k]; for (let k = 0; k < 8; k++) wire.push(...at(k / 8), ...at((k + 1) / 8)); }
        else wire.push(t[0], H - 1.4, t[1], t[0] + u, 4.6, b.cz + side * (HB - 9));
      }
    } else if (!b.kind) {
      // downtown: the line runs down the block's alley where there is one (the gap between the two halves)
      for (const axis of ['x', 'z']) {
        const x0 = axis === 'x' ? b.cx - HB + 1 : b.cx, z0 = axis === 'x' ? b.cz : b.cz - HB + 1, x1 = axis === 'x' ? b.cx + HB - 1 : b.cx, z1 = axis === 'x' ? b.cz : b.cz + HB - 1;
        let clear = 0; for (let k = 0; k <= 10; k++) if (!inside(x0 + (x1 - x0) * k / 10, z0 + (z1 - z0) * k / 10, .9)) clear++;
        if (clear >= 9 && fr() < .7) { run(x0, z0, x1, z1, 15); break; }
      }
    }
  }
  const add = (list, mat, shadow) => { if (!list.length) return; const m = new T.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); };
  add(wood, std(0x5e4a36, { roughness: .95 }), true); add(metal, std(0x8e9296, { metalness: .5, roughness: .5 }), false);
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wire, 3));
  const lines = new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x15161a })); lines.matrixAutoUpdate = false; lines.frustumCulled = false; scene.add(lines);
}
