// The Sunreach Hills: the dry, scrubby range that rings the city on three sides, in place of the old faceted
// blobs. A smooth heightfield that stays flat inside the playable area and rises beyond it, coloured by slope and
// patchiness (golden grass, olive chaparral, bare rock in the steep cuts), dotted with scrub and oaks, with houses
// on the lower slopes whose windows light up at night, a hillside sign over the city, and radio masts on the
// ridge with blinking red lights. Static apart from the night switch; no shadows cast; its own random stream.
import { T, std, srgb } from './util.js';
import { scene, WORLD } from './world.js';
import { lumpyCrown } from './foliage.js';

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
  // the edges of the range wander: the rise from the city and the fall to the coast are bent by broad noise, so
  // the slopes meet in spurs and coves rather than straight-sided pyramids
  const w1 = fbm(x / 210 + 3.1, z / 210 - 5.7, 3) - .5, w2 = fbm(x / 170 - 9.3, z / 170 + 2.2, 3) - .5;
  const m = smoothstep(0, 280, Math.max(0, d + 140 * w1)) * smoothstep(175, -90, z + 150 * w2);   // stepping down to low bluffs well before the coast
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
  const nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3), sk = new Float32Array(pos.count), c = new T.Color();
  const grass = sc(.62, .5, .27), dry = sc(.78, .63, .34), scrub = sc(.19, .23, .1), rock = sc(.55, .48, .4), dark = sc(.17, .19, .09);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i), ny = nrm.getY(i), p = fbm(x / 60, z / 60, 4), q = fbm(x / 18 + 3, z / 18, 3);
    // curvature: gullies (concave) hold water and grow thick green chaparral, ridges (convex) dry to gold
    const e = 9, lap = (hillH(x + e, z) + hillH(x - e, z) + hillH(x, z + e) + hillH(x, z - e) - 4 * hillH(x, z)) / (e * e);
    c.copy(grass).lerp(dry, smoothstep(.45, .7, q));
    c.lerp(dry, smoothstep(.02, .12, -lap) * .5);
    const k = Math.max(smoothstep(.34, .52, p) * .85, smoothstep(.0, .1, lap) * .95) * (y > 2 ? 1 : 0);
    c.lerp(scrub, k * .35); sk[i] = k;   // the rest of the chaparral is drawn per pixel, in clumps (below)
    c.lerp(rock, smoothstep(.74, .5, ny) * .75);   // bare rock only in the steepest cuts; chaparral clings to the rest
    c.lerp(dark, smoothstep(.55, .3, fbm(x / 35 + 11, z / 35)) * .25);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setAttribute('aScrub', new T.BufferAttribute(sk, 1));
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 5000; k++) { const v = 150 + Math.floor(fr() * 105); g.fillStyle = `rgb(${v},${v},${v - 8})`; g.fillRect(fr() * 256, fr() * 256, 1 + fr() * 2, 1 + fr() * 4); }
  const grain = srgb(new T.CanvasTexture(cv)); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set((X1 - X0) / 22, (Z1 - Z0) / 22); grain.anisotropy = 8;
  const landMat = std(0xffffff, { vertexColors: true, map: grain, roughness: .97 });
  // Chaparral clumps: the vertices are 10 m apart, too coarse for bushes, so the scrub is laid on per pixel from
  // world-space noise with a hard-ish edge: dark olive clumps a few metres across over the gold grass, thick in the
  // gullies, thin on the ridges, with darker gaps and sunlit tops inside each clump.
  landMat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aScrub;\nvarying float vScrub;\nvarying vec3 vWp;\n' + sh.vertexShader
      .replace('#include <project_vertex>', '#include <project_vertex>\n vScrub = aScrub; vWp = transformed;');
    sh.fragmentShader = `varying float vScrub; varying vec3 vWp;
      float hH(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float hN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(hH(i), hH(i + vec2(1, 0)), f.x), mix(hH(i + vec2(0, 1)), hH(i + vec2(1, 1)), f.x), f.y); }
      // ridged noise: sharp crests (spurs) between rounded hollows (gullies), three sizes, bent so it never lines up
      float rdg(vec2 p) { return 1. - abs(hN(p) * 2. - 1.); }
      float erosion(vec2 w) { vec2 q = w + 14. * vec2(hN(w / 90.), hN(w / 90. + 4.1));
        return rdg(q / 75.) * .4 + rdg(q / 30. + 1.9) * .3 + rdg(q / 12. + 3.7) * .2 + rdg(q / 5.2 + 8.3) * .1; }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 w = vWp.xz;
        float n = hN(w / 11.) * .55 + hN(w / 4.3 + 17.) * .3 + hN(w / 1.7 + 5.) * .15;
        float d = length(fwidth(w)), edge = .03 + clamp(d * .02, 0., .2);   // softer far away, so it doesn't shimmer
        float th = .58 - vScrub * .34, m = smoothstep(th - edge, th + edge, n);   // some clumps everywhere, thick where the scrub is
        float t = hN(w / .9 + 3.);
        vec3 bush = mix(vec3(.045, .055, .022), vec3(.12, .13, .055), smoothstep(.3, .8, t)) * mix(.8, 1.2, hN(w / 30.));
        diffuseColor.rgb = mix(diffuseColor.rgb, bush, m * .92);
        diffuseColor.rgb *= mix(1., .82, smoothstep(.0, .2, m) * smoothstep(1., .5, m));   // shade where the clump meets the grass
        diffuseColor.rgb *= .9 + .2 * hN(w / 2.2 + 9.);
        // spurs and gullies (see the normal below): gullies hold shade and greener scrub, spurs dry out a little
        float gh = erosion(w), gk = 1. - smoothstep(.3, 1.5, d / 6.);
        diffuseColor.rgb *= mix(1., mix(.72, 1.1, smoothstep(.25, .75, gh)), gk);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.8, .95, .7), smoothstep(.35, .1, gh) * .5 * gk); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 w = vWp.xz; float d = length(fwidth(w)), e = 1.6;
        // the mesh is 10 m apart: carve finer spurs and gullies into the light, strongest on steep ground
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float steep = smoothstep(.97, .75, wn.y), fade = 1. - smoothstep(.4, 2.5, d / 6.);
        float h0 = erosion(w), gx = (erosion(w + vec2(e, 0.)) - h0) / e, gz = (erosion(w + vec2(0., e)) - h0) / e;
        normal = normalize(normal + (viewMatrix * vec4(-gx, 0., -gz, 0.)).xyz * 13. * (.35 + .65 * steep) * fade); }`);
  };
  const land = new T.Mesh(geo, landMat);
  land.receiveShadow = true; land.castShadow = false; land.matrixAutoUpdate = false; scene.add(land);

  // ---- scrub and oaks
  const spots = [];
  const nearSign = (x, z) => Math.abs(z + 470) < 45 && x > -50 && x < 135;
  for (let k = 0; k < 150000 && spots.length < 20000; k++) {
    const x = FR(X0 + 40, X1 - 40), z = FR(Z0 + 40, 160), y = hillH(x, z); if (y < 4 || nearSign(x, z)) continue;
    const p = fbm(x / 60, z / 60, 4); if (fr() > .025 + smoothstep(.36, .54, p) * .975) continue;   // few lone shrubs on the open grass
    spots.push([x, y - .6, z, p]);
  }
  const bushGeo = new T.IcosahedronGeometry(1, 0), treeGeo = lumpyCrown(1, 11);   // bushes are far off: 20 triangles each, lumpy
  const bp = bushGeo.attributes.position; for (let i = 0; i < bp.count; i++) { const k = .8 + .35 * hash(bp.getX(i) * 3, bp.getZ(i) * 3 + bp.getY(i)); bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k, bp.getZ(i) * k); } bushGeo.computeVertexNormals();
  const trees = spots.filter(() => fr() < .07), bushes = spots.filter(s => !trees.includes(s));
  const o = new T.Object3D(), ic = new T.Color();
  const inst = (list, geom, mat, fn) => { const m = new T.InstancedMesh(geom, mat, list.length); list.forEach((s, i) => { fn(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, ic); }); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
  inst(bushes, bushGeo, std(0xffffff, { roughness: .95, flatShading: false }), ([x, y, z]) => { const s = FR(.9, 2.3); o.position.set(x, y - s * .22, z); o.scale.set(s * FR(1, 1.5), s * FR(.55, .85), s * FR(1, 1.5)); o.rotation.set(0, FR(0, 6.3), 0); { const k = fr(); ic.setRGB(FR(.08, .13) + k * .07, FR(.11, .16) + k * .05, FR(.045, .07) + k * .02, T.SRGBColorSpace); } });   // dark olive, like the chaparral they grow in
  inst(trees, treeGeo, std(0xffffff, { roughness: .9 }), ([x, y, z]) => { const s = FR(2.2, 4); o.position.set(x, y + s * .45, z); o.scale.set(s * FR(1.1, 1.5), s * FR(.55, .75), s * FR(1.1, 1.5)); o.rotation.set(0, FR(0, 6.3), 0); ic.setRGB(FR(.18, .26), FR(.25, .32), FR(.12, .17), T.SRGBColorSpace); });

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
  // terracotta hip roofs (a four-sided cone turned square to the walls) and pools on the downhill side
  const roofGeo = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, .5, 0), poolGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const rm = new T.InstancedMesh(roofGeo, std(0xffffff, { roughness: .75 }), homes.length * 2), pm = new T.InstancedMesh(poolGeo, std(0x2fa3c4, { roughness: .08, metalness: .1, envMapIntensity: 1.4 }), homes.length);
  const deckM = new T.InstancedMesh(poolGeo, std(0xd9cdb6, { roughness: .85 }), homes.length);
  let rn = 0, pn = 0;
  const hm = new T.InstancedMesh(houseGeo, std(0xffffff, { roughness: .8 }), homes.length * 2), wm = new T.InstancedMesh(winGeo, winMat = new T.MeshBasicMaterial({ color: 0x2a2c30, map: wtex, alphaTest: .5 }), homes.length * 2);
  let n = 0, wn = 0;
  for (const [x, y, z, ry] of homes) {
    const w = FR(12, 22), d = FR(9, 15), h = FR(4.5, 7.5), tint = [[.95, .93, .88], [.92, .86, .76], [.86, .62, .5], [.8, .82, .8], [.93, .84, .66], [.7, .66, .6]][Math.floor(fr() * 6)], tiled = fr() < .62;
    const parts = [[0, 0, 0, w, h, d], [FR(-w / 3, w / 3), h, FR(-1.5, 1.5), w * FR(.45, .65), h * .75, d * .8]];
    for (const [ox, oy, oz, pw, ph, pd] of parts) {
      o.position.set(x + Math.cos(ry) * ox + Math.sin(ry) * oz, y - .5 + oy, z - Math.sin(ry) * ox + Math.cos(ry) * oz); o.rotation.set(0, ry, 0); o.scale.set(pw, ph, pd); o.updateMatrix(); hm.setMatrixAt(n, o.matrix); ic.setRGB(...tint, T.SRGBColorSpace); hm.setColorAt(n++, ic);
      if (tiled) { const top = o.position.y + ph; o.position.y = top; o.scale.set(pw * 1.08, Math.min(pw, pd) * .32, pd * 1.1); o.updateMatrix(); rm.setMatrixAt(rn, o.matrix);
        const v = FR(.8, 1.05); ic.setRGB(.72 * v, .36 * v, .24 * v, T.SRGBColorSpace); rm.setColorAt(rn++, ic); o.position.y = top - ph; }
      const fx = Math.sin(ry), fz = Math.cos(ry);
      o.position.set(o.position.x + fx * (pd / 2 + .05), y - .5 + oy + ph * .55, o.position.z + fz * (pd / 2 + .05)); o.scale.set(pw * .8, ph * .32, 1); o.updateMatrix(); wm.setMatrixAt(wn, o.matrix);
      const lit = fr() < .65; ic.setRGB(lit ? 1 : .03, lit ? .72 : .035, lit ? .4 : .04); wm.setColorAt(wn++, ic);
    }
  }
  // pools: a terrace and a pool on the downhill side of about half the houses
  for (const [x, y, z, ry] of homes) { if (fr() > .5) continue; const fx = Math.sin(ry), fz = Math.cos(ry), dd = FR(9, 12), px = x + fx * dd, pz = z + fz * dd;
    o.rotation.set(0, ry, 0); o.position.set(px, y - .35, pz); o.scale.set(FR(9, 13), 1, FR(5, 7)); o.updateMatrix(); deckM.setMatrixAt(pn, o.matrix);
    o.position.y += .03; o.scale.set(o.scale.x * .6, 1, o.scale.z * .55); o.updateMatrix(); pm.setMatrixAt(pn++, o.matrix); }
  // gardens: a few broad trees round each house, and the odd tall, narrow cypress
  const garden = [];
  for (const [x, , z, ry] of homes) for (let k = 0, m = 3 + (fr() * 3 | 0); k < m; k++) {
    const a = ry + Math.PI * .35 + fr() * Math.PI * 1.3, r = FR(10, 17), gx = x + Math.sin(a) * r, gz = z + Math.cos(a) * r;
    garden.push([gx, hillH(gx, gz) - .6, gz, fr() < .25]);
  }
  inst(garden, treeGeo, std(0xffffff, { roughness: .9 }), ([x, y, z, tall]) => {
    const s = tall ? FR(1.1, 1.5) : FR(2.4, 3.8); o.position.set(x, y + (tall ? s * 3.2 : s * .5), z);
    o.scale.set(s * (tall ? 1 : FR(1.1, 1.4)), tall ? s * 3.6 : s * FR(.6, .8), s * (tall ? 1 : FR(1.1, 1.4))); o.rotation.set(0, FR(0, 6.3), 0);
    ic.setRGB(FR(.13, .2), FR(.22, .3), FR(.09, .14), T.SRGBColorSpace); });
  rm.count = rn; pm.count = deckM.count = pn; rm.frustumCulled = pm.frustumCulled = deckM.frustumCulled = false; rm.receiveShadow = deckM.receiveShadow = true; scene.add(rm, pm, deckM);
  hm.count = n; wm.count = wn; hm.frustumCulled = wm.frustumCulled = false; hm.receiveShadow = true; scene.add(hm, wm);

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
