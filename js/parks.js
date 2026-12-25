// The city's lawns up close: tufts of grass near the camera, a gravel path that winds between the trunks, bare earth
// and fallen leaves round every tree, and flowering shrubs at the edges. Its own random stream. Nothing here collides.
import { T, std, srgb } from './util.js';
import { windy } from './palms.js';
import { TREES } from './trees.js';

let seed = 4127;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a), HALF = 12.8, TOP = .23;   // half the lawn's side; its height
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 8; return t; };

const tuftTex = () => canvas(128, 64, (g, w, h) => {
  for (let i = 0; i < 46; i++) { const x = FR(8, w - 8), l = FR(.4, .96) * h, b = FR(-14, 14), k = FR(.72, 1.15), dry = fr() < .12;
    g.fillStyle = dry ? `rgb(${158 * k | 0},${146 * k | 0},${88 * k | 0})` : `rgb(${96 * k | 0},${118 * k | 0},${50 * k | 0})`; g.beginPath(); g.moveTo(x - 1.9, h); g.quadraticCurveTo(x - 1 + b * .3, h - l * .6, x + b, h - l); g.quadraticCurveTo(x + 1.6 + b * .3, h - l * .6, x + 1.9, h); g.fill(); }
  const d = g.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 88; p[i + 1] = 106; p[i + 2] = 48; p[i + 3] = 1; } g.putImageData(d, 0, 0);
});
const gravelTex = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#a89a82'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) { const k = FR(.7, 1.2); g.fillStyle = `rgba(${176 * k | 0},${162 * k | 0},${138 * k | 0},.75)`; g.beginPath(); g.ellipse(fr() * w, fr() * h, FR(.6, 2.2), FR(.5, 1.6), fr() * 3, 0, 7); g.fill(); }
});
const earthTex = () => canvas(256, 256, (g, w, h) => {   // soft-edged patch of trodden earth with leaf litter
  const r = g.createRadialGradient(128, 128, 20, 128, 128, 122); r.addColorStop(0, 'rgba(92,72,50,.95)'); r.addColorStop(.55, 'rgba(100,80,55,.8)'); r.addColorStop(1, 'rgba(104,88,58,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) { const a = fr() * 6.28, q = Math.sqrt(fr()) * 112, k = FR(.6, 1.15); g.fillStyle = `rgba(${142 * k | 0},${112 * k | 0},${66 * k | 0},.8)`; g.beginPath(); g.ellipse(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, FR(1.5, 3.4), FR(.8, 1.6), fr() * 3, 0, 7); g.fill(); }
});

// of several winding routes corner to corner, the one that keeps furthest from the trunks
function route(cx, cz, trunks) {
  let best = null, score = -1;
  for (let k = 0; k < 60; k++) {
    const s = k % 2 ? 1 : -1, pts = [[-HALF, -s * HALF * FR(.55, .95)], [-HALF * .45, -s * FR(-2, 8)], [HALF * .1, FR(-6, 6)], [HALF * .5, s * FR(-2, 8)], [HALF, s * HALF * FR(.55, .95)]];
    const c = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(cx + x, 0, cz + z))), P = c.getSpacedPoints(44);
    const m = Math.min(...P.map(p => Math.min(9, ...trunks.map(([x, z]) => Math.hypot(p.x - x, p.z - z))))); if (m > score) { score = m; best = P; }
  }
  return best;
}
// one tuft and its material, shared with the front lawns of Palm Grove (js/palmGrove.js)
let tuft1 = null;
export const grassTuft = () => tuft1 || (tuft1 = {
  geo: (() => { const pos = [], uv = [], nor = [], idx = []; for (let k = 0; k < 2; k++) { const a = k * 1.57 + .4, x = Math.cos(a) * .22, z = Math.sin(a) * .22, o = pos.length / 3; pos.push(-x, 0, -z, x, 0, z, x, .15, z, -x, .15, -z); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(idx); return g; })(),
  mat: windy(std(0xffffff, { map: tuftTex(), alphaTest: .4, side: T.DoubleSide, roughness: .9, envMapIntensity: .4 }), true, .35),
});
export function buildParks(scene, parks, planted) {
  const lawns = [], dummy = new T.Object3D(), tint = new T.Color();
  const { geo: tuft, mat: tuftMat } = grassTuft();
  const gt = gravelTex(); gt.wrapS = gt.wrapT = T.RepeatWrapping;
  const gravel = std(0xe6dcc8, { map: gt, roughness: .98, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const earth = std(0xffffff, { map: earthTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const near = planted.filter(([x, z]) => parks.some(([cx, cz]) => Math.abs(x - cx) < HALF && Math.abs(z - cz) < HALF));
  const rings = new T.InstancedMesh(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2), earth, near.length);
  near.forEach(([x, z, r], i) => { dummy.position.set(x, TOP + .006, z); dummy.rotation.set(0, fr() * 6.28, 0); dummy.scale.setScalar(r * FR(.85, 1.2)); dummy.updateMatrix(); rings.setMatrixAt(i, dummy.matrix); }); rings.receiveShadow = true; scene.add(rings);
  const shrubs = [];
  for (const [cx, cz] of parks) {
    const trunks = near.filter(([x, z]) => Math.abs(x - cx) < HALF && Math.abs(z - cz) < HALF), P = route(cx, cz, trunks), W = .95, pos = [], uv = [], nor = [], idx = []; let run = 0;
    P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; if (i) run += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z);
      for (const s of [-1, 1]) { const w = W + Math.sin(run * 1.7 + s) * .07; pos.push(p.x + nx * s * w, TOP + .012, p.z + nz * s * w); uv.push(s * w * .5, run * .5); nor.push(0, 1, 0); } if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o, o - 1, o + 1); } });
    const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(idx); const path = new T.Mesh(g, gravel); path.receiveShadow = true; scene.add(path);
    const off = (x, z) => Math.min(...P.map(p => Math.hypot(p.x - x, p.z - z)));
    const N = 5200, im = new T.InstancedMesh(tuft, tuftMat, N); let n = 0;
    for (let i = 0; i < N * 1.6 && n < N; i++) {
      const x = cx + FR(-HALF, HALF), z = cz + FR(-HALF, HALF), d = off(x, z); if (d < W + .02 || trunks.some(([tx, tz, r]) => Math.hypot(tx - x, tz - z) < r * FR(.35, .8))) continue;
      const patch = .5 + .5 * Math.sin(x * .7 + Math.sin(z * .5) * 2) * Math.sin(z * .6 + 1), s = FR(.55, 1) * (.75 + patch * .5) * (d < W + .35 ? 1.25 : 1);   // longer where the mower misses, along the path
      dummy.position.set(x, TOP - .01, z); dummy.rotation.set(0, fr() * 6.28, 0); dummy.scale.set(FR(.9, 1.4), s, FR(.9, 1.4)); dummy.updateMatrix(); im.setMatrixAt(n, dummy.matrix); const v = FR(.8, 1.1); im.setColorAt(n++, tint.setRGB(v * (1.5 + patch * .14), v * 1.42, v * 1.3));
    }
    im.count = n; im.receiveShadow = true; im.computeBoundingSphere(); im.visible = false; scene.add(im); lawns.push([cx, cz, im]);
    for (let i = 0; i < 90 && shrubs.length < 11 * (lawns.length); i++) { const e = FR(-HALF + 1, HALF - 1), s = fr() < .5 ? -1 : 1, x = cx + (i % 2 ? e : s * (HALF - FR(.7, 1.5))), z = cz + (i % 2 ? s * (HALF - FR(.7, 1.5)) : e); if (off(x, z) > 2 && !trunks.some(([a, b]) => Math.hypot(a - x, b - z) < 1.4)) shrubs.push([x, z, fr()]); }
  }
  // the crowns of small trees, sunk into the ground, serve as shrubs
  for (const [kind, list] of [[TREES.ficusA, shrubs.filter(s => s[2] < .7)], [TREES.jacaranda, shrubs.filter(s => s[2] >= .7)]]) {
    const im = new T.InstancedMesh(kind.leaves, kind.mats[1], list.length);
    list.forEach(([x, z], i) => { const s = FR(.2, .29); dummy.position.set(x, TOP - 2.9 * s, z); dummy.rotation.set(0, fr() * 6.28, 0); dummy.scale.set(s * 1.2, s, s * 1.2); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); im.castShadow = im.receiveShadow = true; scene.add(im);
  }
  return cam => { for (const [x, z, im] of lawns) im.visible = Math.hypot(cam.x - x, cam.z - z) < 62 && cam.y < 30; };
}
