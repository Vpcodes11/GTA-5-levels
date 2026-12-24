// Broadleaf street and park trees: a forked trunk, limbs, and crowns made of leaf-spray cards gathered round the limb
// ends, so the edge is leafy, light comes through the gaps and the inside is dark. A dense evergreen (ficus) in two
// shapes and the jacaranda, whose crown is mostly violet flowers. Instanced by world.js; leaf shading and wind are
// shared with the palms (js/palms.js). Its own random stream: the seeded city plan is untouched.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { windy, barkMat } from './palms.js';

let seed = 90211;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a), TAU = Math.PI * 2, V = (x, y, z) => new T.Vector3(x, y, z);

// a spray of small leaves on forking twigs, seen from outside the crown
function sprayTex(leafCol, n, size, bg) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.strokeStyle = 'rgb(84,72,54)'; g.lineWidth = 2; const tips = [];
  for (let i = 0; i < 15; i++) { const a = FR(0, TAU), l = FR(50, 104), x = 128 + Math.cos(a) * l, y = 128 + Math.sin(a) * l; g.beginPath(); g.moveTo(128, 128); g.quadraticCurveTo(128 + Math.cos(a + .3) * l * .5, 128 + Math.sin(a + .3) * l * .5, x, y); g.stroke(); tips.push([x, y, l]); }
  for (let i = 0; i < n; i++) {
    const [tx, ty] = tips[i % tips.length], k = Math.sqrt(fr()), x = 128 + (tx - 128) * k + FR(-17, 17), y = 128 + (ty - 128) * k + FR(-17, 17), a = FR(0, TAU), L = size * FR(.7, 1.2), w = L * FR(.36, .5);
    g.fillStyle = leafCol(i / n); g.beginPath(); g.ellipse(x, y, L, w, a, 0, TAU); g.fill();
  }
  const d = g.getImageData(0, 0, 256, 256), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = bg[0]; p[i + 1] = bg[1]; p[i + 2] = bg[2]; p[i + 3] = 1; } g.putImageData(d, 0, 0);
  const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 8; return t;
}
const greenLeaf = u => { const k = .6 + u * .5 + FR(-.08, .08); return `rgb(${88 * k | 0},${112 * k | 0},${52 * k | 0})`; };
const violetLeaf = u => { const k = .72 + u * .36 + FR(-.08, .08); return fr() < .13 ? `rgb(${104 * k | 0},${122 * k | 0},${62 * k | 0})` : `rgb(${150 * k | 0},${132 * k | 0},${174 * k | 0})`; };

function limb(L, a, b, r0, r1, sag = 0, n = 5) {
  const d = b.clone().sub(a), m = a.clone().lerp(b, .5); m.y += sag; const curve = new T.QuadraticBezierCurve3(a, m, b), S = 7, pos = [], uv = [], idx = [], len = d.length();
  const up = Math.abs(d.y) > Math.abs(d.x) + Math.abs(d.z) ? V(1, 0, 0) : V(0, 1, 0), side = d.clone().cross(up).normalize(), nor = side.clone().cross(d).normalize();
  for (let i = 0; i <= n; i++) { const t = i / n, c = curve.getPoint(t), r = r0 + (r1 - r0) * t; for (let k = 0; k <= S; k++) { const q = k / S * TAU, cs = Math.cos(q) * r, sn = Math.sin(q) * r; pos.push(c.x + side.x * cs + nor.x * sn, c.y + side.y * cs + nor.y * sn, c.z + side.z * cs + nor.z * sn); uv.push(k / S, t * len * .6); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) { const p = i * (S + 1) + k, q = p + S + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); L.push(g);
}
// wide: crown radius; top: height; fork: where the limbs leave the trunk; blobs: leaf masses; cards: sprays in each
function tree({ wide, top, fork, blobs, cards, flat, card }) {
  const W = [], pos = [], uv = [], col = [], nor = [], idx = [], base = V(0, -.2, 0), f = V(FR(-.15, .15), fork, FR(-.15, .15)), mid = V(0, (fork + top) / 2 + .5, 0);
  limb(W, base, f, .27, .17); limb(W, V(0, -.2, 0), V(0, .45, 0), .4, .22, 0, 2);
  const u = V(0, 0, 0), v = V(0, 0, 0), n = V(0, 0, 0), q = new T.Quaternion();
  for (let b = 0; b < blobs; b++) {
    const crownTop = b === 0, az = b * 2.39996 + FR(-.25, .25), rr = crownTop ? 0 : wide * FR(.5, .66), h = crownTop ? top - 1.1 : fork + (top - fork) * (.38 + .36 * (1 - b / blobs)) + FR(-.2, .3), c = V(Math.cos(az) * rr, h, Math.sin(az) * rr), R = wide * FR(.46, .58);
    limb(W, f, c, .11, .03, -.25);
    for (let i = 0; i < cards; i++) {
      const y = 1 - (i + .5) / cards * 1.85, a = i * 2.39996 + b, s = Math.sqrt(Math.max(0, 1 - y * y)); n.set(Math.cos(a) * s, y, Math.sin(a) * s);
      const k = FR(.62, 1), p = c.clone().add(V(n.x * R * k, n.y * R * k * flat, n.z * R * k)), sz = card * FR(.8, 1.2);
      // a card faces roughly outward, tilted at random, so the crown never shows one flat sheet
      q.setFromUnitVectors(V(0, 0, 1), n.clone().add(V(FR(-.75, .75), FR(-.4, .9), FR(-.75, .75))).normalize()); const sp = FR(0, TAU); u.set(Math.cos(sp), Math.sin(sp), 0).applyQuaternion(q); v.set(-Math.sin(sp), Math.cos(sp), 0).applyQuaternion(q);
      const out = p.clone().sub(mid); out.y *= 1.2; out.normalize().multiplyScalar(.55).addScaledVector(n, .6).normalize();
      const depth = Math.min(1, Math.hypot(p.x, (p.y - mid.y) * 1.1, p.z) / wide), ao = (.42 + .58 * depth) * (.72 + .28 * Math.min(1, Math.max(0, (p.y - fork) / (top - fork)))) * FR(.88, 1.12), o = pos.length / 3;
      for (const [x, yy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p.x + (u.x * x + v.x * yy) * sz, p.y + (u.y * x + v.y * yy) * sz, p.z + (u.z * x + v.z * yy) * sz); uv.push(x * .5 + .5, yy * .5 + .5); nor.push(out.x, out.y, out.z); col.push(ao, ao, ao); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new T.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3], ['normal', nor, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, m)); g.setIndex(idx);
  return { trunk: mergeGeometries(W), leaves: g };
}
const leafMat = (tex, k) => windy(std(0xffffff, { map: tex, vertexColors: true, alphaTest: .4, side: T.DoubleSide, roughness: .7, envMapIntensity: .5 }), true, k);
const bark = barkMat(90, 0xd6ccbc), ficus = [bark, leafMat(sprayTex(greenLeaf, 330, 11, [70, 88, 42]), .5)], jaca = [bark, leafMat(sprayTex(violetLeaf, 300, 9, [118, 100, 150]), .5)];
export const TREES = {
  ficusA: { id: 'fiA', ...tree({ wide: 2.3, top: 5.6, fork: 2.3, blobs: 8, cards: 24, flat: .8, card: .62 }), mats: ficus },
  ficusB: { id: 'fiB', ...tree({ wide: 2.7, top: 5.2, fork: 2.1, blobs: 9, cards: 22, flat: .7, card: .64 }), mats: ficus },
  jacaranda: { id: 'jac', ...tree({ wide: 2.8, top: 6, fork: 2.2, blobs: 9, cards: 19, flat: .62, card: .62 }), mats: jaca },
};
