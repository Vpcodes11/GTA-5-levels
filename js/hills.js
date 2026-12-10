// The Sunreach Hills: the dry, scrubby range that rings the city on three sides, in place of the old faceted
// blobs. A smooth heightfield that stays flat inside the playable area and rises beyond it, coloured by slope and
// patchiness (golden grass, olive chaparral, bare rock in the steep cuts), dotted with scrub and oaks, with houses
// on the lower slopes whose windows light up at night, a hillside sign over the city, and radio masts on the
// ridge with blinking red lights. Static apart from the night switch; no shadows cast; its own random stream.
import { T, std, srgb } from './util.js';
import { scene, WORLD } from './world.js';

let seed = 51721;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a);
// value noise
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const sm = t => t * t * (3 - 2 * t);
function vn(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = sm(x - xi), zf = sm(z - zi); const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf; }
const fbm = (x, z, o = 5) => { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * vn(x * f, z * f); f *= 2.05; a *= .5; } return s; };
const ridge = (x, z) => { let s = 0, a = .55, f = 1; for (let i = 0; i < 5; i++) { s += a * (1 - Math.abs(vn(x * f, z * f) * 2 - 1)) ** 2; f *= 2.1; a *= .5; } return s; };
// colours are written as sRGB, the way they would be picked
const sc = (r, g, b) => new T.Color().setRGB(r, g, b, T.SRGBColorSpace);
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// flat inside the playable area plus a margin; up to ~200 m high beyond it; down to the sea on the coast
let R = null;
export function hillH(x, z) {
  R ||= { x0: WORLD.x0 - 45, x1: WORLD.x1 + 45, z0: WORLD.z0 - 45 };
  const dx = Math.max(R.x0 - x, 0, x - R.x1), dz = Math.max(R.z0 - z, 0), d = Math.hypot(dx, dz);
  if (d <= 0) return 0;
  const m = smoothstep(0, 280, d) * smoothstep(175, 40, z);
  const h = m * (25 + 150 * ridge(x / 420, z / 420) + 40 * fbm(x / 140 + 7, z / 140)) + Math.min(d, 60) * .15 * m;
  return Math.min(h, Math.max(0, Math.abs(z + 278) - 24) * .75);   // the freeway's cutting through the hills (freeway.js runs along z = -278)
}

let winMat = null, beacons = null;
export function hillsTime(nf, t) {
  if (!winMat) return;
  winMat.color.setRGB(.16 + nf * 1.05, .17 + nf * .9, .19 + nf * .62);
  if (beacons) beacons.material.color.setScalar(nf > .05 && Math.sin(t * 2.6) > .2 ? 2.4 : .25);
}

export function buildHills() {
  // ---- terrain
  const X0 = -1150, X1 = 1150, Z0 = -1150, Z1 = 200, nx = 230, nz = 135;
  const geo = new T.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, hillH(pos.getX(i), pos.getZ(i)) - .6);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3), c = new T.Color();
  const grass = sc(.6, .49, .29), dry = sc(.7, .59, .38), scrub = sc(.27, .29, .16), rock = sc(.5, .45, .4), dark = sc(.24, .23, .15);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i), ny = nrm.getY(i), p = fbm(x / 60, z / 60, 4), q = fbm(x / 18 + 3, z / 18, 3);
    c.copy(grass).lerp(dry, smoothstep(.45, .7, q));
    c.lerp(scrub, smoothstep(.42, .58, p) * (y > 2 ? 1 : 0) * .9);
    c.lerp(rock, smoothstep(.86, .7, ny) * .8);
    c.lerp(dark, smoothstep(.55, .3, fbm(x / 35 + 11, z / 35)) * .25);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 5000; k++) { const v = 150 + Math.floor(fr() * 105); g.fillStyle = `rgb(${v},${v},${v - 8})`; g.fillRect(fr() * 256, fr() * 256, 1 + fr() * 2, 1 + fr() * 4); }
  const grain = srgb(new T.CanvasTexture(cv)); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set((X1 - X0) / 22, (Z1 - Z0) / 22); grain.anisotropy = 8;
  const land = new T.Mesh(geo, std(0xffffff, { vertexColors: true, map: grain, roughness: .97 }));
  land.receiveShadow = true; land.castShadow = false; land.matrixAutoUpdate = false; scene.add(land);

  // ---- scrub and oaks
  const spots = [];
  const nearSign = (x, z) => Math.abs(z + 470) < 45 && x > -50 && x < 135;
  for (let k = 0; k < 60000 && spots.length < 9000; k++) {
    const x = FR(X0 + 40, X1 - 40), z = FR(Z0 + 40, 160), y = hillH(x, z); if (y < 4 || nearSign(x, z)) continue;
    const p = fbm(x / 60, z / 60, 4); if (fr() > .08 + smoothstep(.42, .58, p) * .9) continue;
    spots.push([x, y - .6, z, p]);
  }
  const bushGeo = new T.IcosahedronGeometry(1, 0), treeGeo = new T.IcosahedronGeometry(1, 1);   // bushes are far off: 20 triangles each
  const bp = bushGeo.attributes.position; for (let i = 0; i < bp.count; i++) { const k = .8 + .35 * hash(bp.getX(i) * 3, bp.getZ(i) * 3 + bp.getY(i)); bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k, bp.getZ(i) * k); } bushGeo.computeVertexNormals();
  const trees = spots.filter(() => fr() < .16), bushes = spots.filter(s => !trees.includes(s));
  const o = new T.Object3D(), ic = new T.Color();
  const inst = (list, geom, mat, fn) => { const m = new T.InstancedMesh(geom, mat, list.length); list.forEach((s, i) => { fn(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, ic); }); m.userData.far = Infinity; m.userData.cell = 460; m.receiveShadow = true; scene.add(m); return m; };   // tiled by instanceChunks.js, never hidden by distance
  inst(bushes, bushGeo, std(0xffffff, { roughness: .95, flatShading: false }), ([x, y, z]) => { const s = FR(1.4, 3.4); o.position.set(x, y + s * .15, z); o.scale.set(s * FR(.9, 1.4), s * FR(.45, .7), s * FR(.9, 1.4)); o.rotation.set(0, FR(0, 6.3), 0); ic.setRGB(FR(.2, .3), FR(.24, .32), FR(.12, .18), T.SRGBColorSpace); });
  inst(trees, treeGeo, std(0xffffff, { roughness: .9 }), ([x, y, z]) => { const s = FR(3.5, 6.5); o.position.set(x, y + s * .75, z); o.scale.set(s * FR(1, 1.3), s * FR(.7, .9), s * FR(1, 1.3)); o.rotation.set(0, FR(0, 6.3), 0); ic.setRGB(FR(.18, .26), FR(.25, .32), FR(.12, .17), T.SRGBColorSpace); });

  // ---- houses on the lower slopes, facing the city; windows dark by day, lit at night
  const homes = [];
  for (let k = 0; k < 20000 && homes.length < 220; k++) {
    const x = FR(-900, 900), z = FR(-900, 120), y = hillH(x, z); if (y < 8 || y > 95 || nearSign(x, z)) continue;
    const e = 3, sl = Math.abs(hillH(x + e, z) - hillH(x - e, z)) + Math.abs(hillH(x, z + e) - hillH(x, z - e)); if (sl > 2.6) continue;
    if (homes.some(([hx, , hz]) => Math.hypot(hx - x, hz - z) < 26)) continue;
    homes.push([x, y - .6, z, Math.atan2(40 - x, -20 - z)]);
  }
  const houseGeo = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), winGeo = new T.PlaneGeometry(1, 1);
  // a row of four windows with frames between them; the lit/unlit colour comes per house
  const wc = document.createElement('canvas'); wc.width = 128; wc.height = 32; const wg = wc.getContext('2d'); for (let k = 0; k < 4; k++) { wg.fillStyle = '#fff'; wg.fillRect(6 + k * 31, 5, 22, 22); wg.fillStyle = 'rgba(0,0,0,.35)'; wg.fillRect(16 + k * 31, 5, 2, 22); }
  const wtex = srgb(new T.CanvasTexture(wc));
  const hm = new T.InstancedMesh(houseGeo, std(0xffffff, { roughness: .8 }), homes.length * 2), wm = new T.InstancedMesh(winGeo, winMat = new T.MeshBasicMaterial({ color: 0x2a2c30, map: wtex, alphaTest: .5 }), homes.length * 2);
  let n = 0, wn = 0;
  for (const [x, y, z, ry] of homes) {
    const w = FR(12, 22), d = FR(9, 15), h = FR(4.5, 7.5), tint = [[.95, .93, .88], [.92, .86, .76], [.86, .62, .5], [.8, .82, .8]][Math.floor(fr() * 4)];
    const parts = [[0, 0, 0, w, h, d], [FR(-w / 3, w / 3), h, FR(-1.5, 1.5), w * FR(.45, .65), h * .75, d * .8]];
    for (const [ox, oy, oz, pw, ph, pd] of parts) {
      o.position.set(x + Math.cos(ry) * ox + Math.sin(ry) * oz, y - .5 + oy, z - Math.sin(ry) * ox + Math.cos(ry) * oz); o.rotation.set(0, ry, 0); o.scale.set(pw, ph, pd); o.updateMatrix(); hm.setMatrixAt(n, o.matrix); ic.setRGB(...tint, T.SRGBColorSpace); hm.setColorAt(n++, ic);
      const fx = Math.sin(ry), fz = Math.cos(ry);
      o.position.set(o.position.x + fx * (pd / 2 + .05), y - .5 + oy + ph * .55, o.position.z + fz * (pd / 2 + .05)); o.scale.set(pw * .8, ph * .32, 1); o.updateMatrix(); wm.setMatrixAt(wn, o.matrix);
      const lit = fr() < .65; ic.setRGB(lit ? 1 : .03, lit ? .72 : .035, lit ? .4 : .04); wm.setColorAt(wn++, ic);
    }
  }
  hm.count = n; wm.count = wn; hm.userData.far = wm.userData.far = Infinity; hm.userData.cell = wm.userData.cell = 460; hm.receiveShadow = true; scene.add(hm, wm);

  // ---- the sign: SUNREACH BAY on a slope north of downtown, facing the city
  const word = 'SUNREACH BAY', sx = 40 - (word.length - 1) * 5.5, sz0 = -470, face = new T.Vector3(40, 0, -60);
  word.split('').forEach((ch, i) => {
    if (ch === ' ') return;
    const lc = document.createElement('canvas'); lc.width = 128; lc.height = 160; const lg = lc.getContext('2d');
    lg.fillStyle = '#f4f2ec'; lg.font = '900 170px "Arial Black", Impact, sans-serif'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillText(ch, 64, 88);
    lg.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 60; k++) { lg.fillStyle = `rgba(120,105,80,${fr() * .25})`; lg.fillRect(fr() * 128, fr() * 160, 2 + fr() * 6, 1 + fr() * 3); }
    const tx = srgb(new T.CanvasTexture(lc));
    const x = sx + i * 11, z = sz0 + Math.sin(i * .7) * 4, y = hillH(x, z) - .6;
    const L = new T.Mesh(new T.PlaneGeometry(10, 12.5), std(0xffffff, { map: tx, alphaTest: .5, side: T.DoubleSide, roughness: .7 }));
    L.position.set(x, y + 6.8, z); L.lookAt(face.x, y + 4, face.z); L.rotateX(-.12); L.castShadow = false; scene.add(L);
    const post = new T.Mesh(new T.BoxGeometry(.4, 7, .4), std(0x4a4640)); post.position.set(x, y + 2.8, z - 1.2); scene.add(post);
  });

  // ---- radio masts on the highest ground, red lights blinking at night
  const peaks = [];
  for (let k = 0; k < 4000; k++) { const x = FR(-800, 800), z = FR(-900, -420), y = hillH(x, z); if (!peaks.some(p => Math.hypot(p[0] - x, p[2] - z) < 250)) peaks.push([x, y, z]); else { const p = peaks.find(p => Math.hypot(p[0] - x, p[2] - z) < 250); if (y > p[1]) p.splice(0, 3, x, y, z); } }
  peaks.sort((a, b) => b[1] - a[1]);
  const mastMat = std(0xb8bcc0, { metalness: .6, roughness: .5 }), tops = [];
  for (const [x, y, z] of peaks.slice(0, 4)) {
    const hgt = FR(38, 55), m = new T.Mesh(new T.CylinderGeometry(.25, 1.3, hgt, 4, 1, true), mastMat); m.position.set(x, y - .6 + hgt / 2, z); scene.add(m);
    for (let b = 1; b < 4; b++) { const r = new T.Mesh(new T.CylinderGeometry(1.3 - b * .27, 1.3 - b * .27, .5, 8), std(b % 2 ? 0xd23a2a : 0xf0efe8)); r.position.set(x, y - .6 + hgt * b / 4, z); scene.add(r); }
    tops.push([x, y - .6 + hgt + .6, z]);
  }
  beacons = new T.InstancedMesh(new T.SphereGeometry(.9, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff }), tops.length);
  const base = sc(1, .12, .08); beacons.frustumCulled = false;
  tops.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); beacons.setMatrixAt(i, o.matrix); ic.copy(base); beacons.setColorAt(i, ic); });
  scene.add(beacons);
  return { homes: homes.length, plants: spots.length, masts: tops.length };
}
