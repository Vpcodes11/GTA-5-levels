// The working half of the docks: ship-to-shore gantry cranes on the quay and the container ship alongside.
// Everything is merged into a few meshes per material. Uses no random numbers, so the seeded city plan is
// untouched; districts.js places them and owns the collision boxes and the containers on the deck.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { weathered } from './weathering.js';

const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
const box = (l, x, y, z, w, h, d, ry = 0) => l.push(new T.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z));
// a square steel member between two points
function beam(l, a, b, w, h = w) {
  const d = b.clone().sub(a), g = new T.BoxGeometry(w, d.length(), h);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize())); l.push(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
}
const flat = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
const add = (scene, l, mat) => { if (!l.length) return; const m = new T.Mesh(flat(l), mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

// one crane: a portal on rail bogies, a lattice boom out over the water hung from an A-frame, a machinery house
// at the back, and a trolley with the driver's cab and a spreader on its cables (tz: where the trolley stands)
function crane(L, x, tz) {
  const { paint, dark, white, glass, cable, lamp, load } = L, LX = 6, ZA = 158, ZB = 170, TOP = 31;
  for (const s of [-1, 1]) {
    const px = x + s * LX;
    for (const z of [ZA, ZB]) { beam(paint, V(px, 1.6, z), V(px, TOP, z), 1.15, 1.35); box(dark, px, .55, z, .8, .9, 4.2); box(paint, px, 1.5, z, 1, .8, 5); for (const w of [-1.4, -.5, .5, 1.4]) dark.push(new T.CylinderGeometry(.42, .42, .5, 12).rotateZ(Math.PI / 2).translate(px, .44, z + w)); }
    beam(paint, V(px, 13, ZA), V(px, 13, ZB), 1.1, .9); beam(paint, V(px, 30.6, ZA), V(px, 30.6, ZB), 1.2, .9);
    beam(paint, V(px, 13.4, ZA), V(px, 30, ZB), .5);                                                      // the long diagonal in each side frame
    beam(paint, V(px, TOP, ZB), V(x + s * 1.6, 47, 168), .75); beam(paint, V(px, TOP, ZA), V(x + s * 1.6, 47, 168), .55);   // A-frame
    const gx = x + s * 2.3;                                                                               // boom: twin lattice girders
    for (const y of [31.2, 33.2]) beam(paint, V(gx, y, 139), V(gx, y, 217), .38, .5);
    for (let k = 0; k < 26; k++) { const z = 139 + k * 3; beam(paint, V(gx, k % 2 ? 31.2 : 33.2, z), V(gx, k % 2 ? 33.2 : 31.2, z + 3), .18); }
    for (const y of [34.2, 33.75]) beam(white, V(x + s * 2.9, y, 141), V(x + s * 2.9, y, 217), .05);         // walkway rail
    for (let z = 141; z <= 217; z += 4) beam(white, V(x + s * 2.9, 33.3, z), V(x + s * 2.9, 34.2, z), .05);
    for (const z of [192, 213]) beam(cable, V(x + s * 1.6, 46.8, 168), V(gx, 33.3, z), .2);                  // forestays and backstay
    beam(cable, V(x + s * 1.6, 46.8, 168), V(gx, 33.3, 142), .2);
    for (const z of [180, 200, 215]) box(lamp, gx, 30.85, z, .4, .14, .6);                                  // floodlights under the boom
  }
  for (const z of [ZA, ZB]) { beam(paint, V(x - LX, 13, z), V(x + LX, 13, z), 1, 1); beam(paint, V(x - LX, 30.6, z), V(x + LX, 30.6, z), 1.1, .9); }
  for (let z = 139; z <= 217; z += 6) beam(paint, V(x - 2.3, 33.2, z), V(x + 2.3, 33.2, z), .26);
  beam(paint, V(x - 1.6, 47, 168), V(x + 1.6, 47, 168), .7); box(lamp, x, 47.6, 168, .3, .5, .3);
  // machinery house with louvres
  box(white, x, 35.6, 147, 5.4, 4, 9.5); box(dark, x, 37.7, 147, 5.7, .25, 9.8); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) box(dark, x + s * 2.71, 35.8, 143.8 + k * 2.1, .06, 1.7, 1.4);
  // stairs zigzagging up one landside leg
  for (let k = 0; k < 9; k++) {
    const y = 1.8 + k * 3.2, a = k % 2 ? 1 : -1, len = Math.hypot(3.2, 3.8), sx = x + LX + 1.2 + (k % 2) * .75;
    dark.push(new T.BoxGeometry(.7, .1, len).rotateX(-a * Math.atan2(3.2, 3.8)).translate(sx, y + 1.6, ZA)); box(dark, x + LX + 1.55, y + 3.2, ZA + a * 2.4, 1.5, .08, 1.1);
    beam(white, V(sx + .33, y + 1, ZA - a * 1.9), V(sx + .33, y + 4.2, ZA + a * 1.9), .05);
  }
  // trolley, cab, cables, spreader and the box it carries
  box(dark, x, 31, tz, 4.4, .7, 3); box(white, x + 1.7, 29.1, tz + 3, 2, 2.4, 2.2); box(glass, x + 1.7, 28.7, tz + 3.75, 1.86, 1.7, .85);
  const sy = tz > 172 ? 21 : 17; for (const s of [-1, 1]) for (const q of [-1, 1]) beam(cable, V(x + s * 1.2, 30.8, tz + q * .8), V(x + s * 1.7, sy, tz + q * .7), .06);
  box(paint, x, sy - .2, tz, 6.1, .4, .7); for (const s of [-1, 1]) box(paint, x + s * 2.95, sy - .35, tz, .3, .5, 2.4); load.push([x, sy - 1.9, tz]);
}

// the ship's hull: cross-sections lofted from bow (u = 0) to stern, flared at the bow, with sheer in the deck line
const beamAt = (u, y) => { const k = T.MathUtils.clamp((y + 1.5) / 9.5, 0, 1), fine = .34 - .16 * k, off = .05 * (1 - k); return 7.6 * Math.min(1, Math.pow(Math.max(0, u - off) / fine, .62)) * (u > .93 ? 1 - (u - .93) * (1.6 - k) : 1); };
const sheer = u => 2.6 * Math.pow(Math.max(0, 1 - u / .28), 2) + .5 * Math.pow(Math.max(0, (u - .85) / .15), 2);
function hull({ x, z0, z1 }) {
  const N = 56, rows = [[-1.5, 0], [1.3, 0], [1.3, 1], [6.6, 1], [6.6, 2], [7.3, 2], [7.3, 3], [8.1, 3]], pos = [], col = [], idx = [];
  const C = [0x7c2a22, 0x1d2c40, 0xd8d3c6, 0x1d2c40].map(c => new T.Color(c));
  for (const s of [-1, 1]) for (let i = 0; i <= N; i++) { const u = Math.pow(i / N, 1.35); for (const [y, c] of rows) { const Y = y > 2 ? y + sheer(u) * (y - 2) / 6 : y; pos.push(x + s * beamAt(u, y), Y, z0 + u * (z1 - z0) - (1 - u) * Math.max(0, y) * (u < .3 ? .45 * (1 - u / .3) : 0)); col.push(C[c].r, C[c].g, C[c].b); } }
  const M = rows.length, side = (N + 1) * M;
  for (let q = 0; q < 2; q++) for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j += 2) { const a = q * side + i * M + j, b = a + M; q ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let j = 0; j < M - 1; j += 2) { const a = N * M + j, b = side + N * M + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }   // the flat transom
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function deckGeo({ x, z0, z1 }) {
  const N = 40, pos = [], idx = []; for (let i = 0; i <= N; i++) { const u = Math.pow(i / N, 1.35), w = beamAt(u, 7) - .1; for (const s of [-1, 1]) pos.push(x + s * w, 7 + sheer(u) * .8, z0 + u * (z1 - z0)); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function nameTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#e6e1d4'; g.font = '700 92px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('C O R M O R A N T   L I N E', 512, 66); const t = new T.CanvasTexture(c); srgb(t); t.anisotropy = 8; return t;
}
// rows of cabin windows, some of them lit after dark
function cabinTex(glow) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'); g.fillStyle = glow ? '#000' : '#c9c8c2'; g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 12; i++) { const lit = (i * 7 + 3) % 5 < 2; g.fillStyle = glow ? (lit ? '#ffcf8a' : '#000') : '#1d272e'; g.fillRect(12 + i * 42, 18, 22, 24); }
  if (!glow) { g.fillStyle = 'rgba(120,70,35,.22)'; for (let i = 0; i < 26; i++) g.fillRect((i * 97) % 512, 44, 2 + i % 3, 6 + (i * 13) % 14); }
  const t = new T.CanvasTexture(c); if (!glow) srgb(t); t.anisotropy = 4; return t;
}
function buildShip(scene, S, L, mats) {
  const { x, z1 } = S, hullM = new T.Mesh(hull(S), weathered(std(0xffffff, { vertexColors: true, roughness: .55, metalness: .15, side: T.DoubleSide }), .8)); hullM.castShadow = hullM.receiveShadow = true; scene.add(hullM);
  const dk = new T.Mesh(deckGeo(S), std(0x6d3f34, { roughness: .9, side: T.DoubleSide })); dk.receiveShadow = true; scene.add(dk);
  const name = std(0xffffff, { map: nameTex(), transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(30, 3.75), name); m.position.set(x + s * 7.63, 4.2, 222); m.rotation.y = s * Math.PI / 2; scene.add(m); }
  // superstructure: stacked cabin decks, each with a walkway, and the bridge across the full beam on top
  const zc = z1 - 8, cab = [];
  for (let k = 0; k < 4; k++) { const y = 7 + k * 2.7, w = 12.6 - k * .5, d = 8.6 - k * .6; box(cab, x, y + 1.3, zc, w, 2.6, d); box(L.white, x, y + 2.68, zc, w + 1.7, .16, d + 1.6);
    for (const s of [-1, 1]) { beam(L.white, V(x + s * (w / 2 + .8), y + 3.7, zc - d / 2 - .7), V(x + s * (w / 2 + .8), y + 3.7, zc + d / 2 + .7), .06); for (let q = 0; q <= 4; q++) beam(L.white, V(x + s * (w / 2 + .8), y + 2.7, zc - d / 2 - .7 + q * (d + 1.4) / 4), V(x + s * (w / 2 + .8), y + 3.7, zc - d / 2 - .7 + q * (d + 1.4) / 4), .06); }
    beam(L.white, V(x - w / 2 - .8, y + 3.7, zc - d / 2 - .7), V(x + w / 2 + .8, y + 3.7, zc - d / 2 - .7), .06); }
  const by = 7 + 4 * 2.7, wins = std(0xffffff, { map: cabinTex(false), emissiveMap: cabinTex(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: .6 }), cm = add(scene, cab, wins);
  box(L.white, x, by + 1.35, zc - .8, 15.2, 2.7, 5); box(L.white, x, by + 2.85, zc - .8, 15.8, .3, 5.6); box(L.glass, x, by + 1.65, zc - .8, 15.3, 1.15, 5.1);
  for (let k = -7; k <= 7; k++) for (const s of [-1, 1]) box(L.white, x + k * 1.05, by + 1.65, zc - .8 + s * 2.56, .14, 1.2, .06);
  beam(L.white, V(x, by + 3, zc - .6), V(x, by + 8.5, zc - .6), .35); for (const [y, w] of [[5.4, 3.4], [6.8, 2.4]]) box(L.white, x, by + y, zc - .8, w, .16, .3); box(L.lamp, x, by + 8.7, zc - .6, .3, .4, .3);
  // funnel with a house band, lifeboats, hatch coamings, foremast and winches
  box(L.dark, x, by + 1, zc + 5.4, 3, 6.4, 2.6); box(L.boat, x, by + 2.4, zc + 5.4, 3.06, 1.4, 2.66); for (const s of [-.7, .7]) L.dark.push(new T.CylinderGeometry(.28, .28, 1.6, 10).translate(x + s, by + 4.8, zc + 5.4));
  for (const s of [-1, 1]) { L.boat.push(new T.CapsuleGeometry(.85, 3.6, 4, 10).rotateX(Math.PI / 2).translate(x + s * 7.1, 13.4, zc + 1)); for (const q of [-1.6, 1.6]) beam(L.white, V(x + s * 6.2, 12.4, zc + 1 + q), V(x + s * 7.1, 15, zc + 1 + q), .16); }
  for (let k = 0; k < 7; k++) box(L.dark, x, 7.06, 192 + k * 7, 9.6, .5, 6.5);
  beam(L.white, V(x, 8, 188), V(x, 17, 188), .34, .34); box(L.white, x, 14.6, 188, 2.2, .14, .5); box(L.lamp, x, 17.2, 188, .3, .4, .3); for (const s of [-1, 1]) L.dark.push(new T.CylinderGeometry(.5, .5, 1.6, 12).rotateZ(Math.PI / 2).translate(x + s * 1.8, 8.6, 185.6));
  return wins;
}

// Quay and yard concrete: poured slabs with tarred joints, each a slightly different grey, with oil, tyre dirt and
// rust. In world space, on upward faces only; fades out before the joints get thinner than a pixel.
export function slabs(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.vertexShader = 'varying vec3 vSlP; varying float vSlN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
        #endif
        vSlP = (modelMatrix * wp).xyz; vSlN = normalize(mat3(modelMatrix) * wn).y; }`);
    sh.fragmentShader = `varying vec3 vSlP; varying float vSlN;
      float slH(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float slN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(slH(i), slH(i + vec2(1, 0)), f.x), mix(slH(i + vec2(0, 1)), slH(i + vec2(1, 1)), f.x), f.y); }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float slOil = 0.;
      if (vSlN > .6) {
        vec2 p = vSlP.xz, q = p / 6., f = abs(fract(q) - .5), c = floor(q); float w = length(fwidth(p)), near = 1. - smoothstep(.15, 1.2, w);
        float joint = smoothstep(.5 - .009 - w / 6., .5 - .004, max(f.x, f.y));
        diffuseColor.rgb *= .74 + .13 * slH(c + 7.) + .2 * slN(p / 9.) + .1 * slN(p / 1.7 + 5.);
        diffuseColor.rgb *= 1. + (slN(p * 9.) - .5) * .16 * near;
        slOil = smoothstep(.66, .82, slN(p / 2.6 + 31.) * .7 + slN(p / .8 + 3.) * .3);
        float lane = smoothstep(.55, .8, slN(vec2(p.x / 26., p.y / 1.1) + 11.));                          // tyre dirt along the quay
        float crack = (1. - smoothstep(.0, .018 + w * .3, abs(slN(p / 3.1 + 60.) - .5))) * step(.72, slH(c + 19.)) * near;
        diffuseColor.rgb *= (1. - .5 * slOil) * (1. - .28 * lane) * (1. - .55 * joint * max(near, .25)) * (1. - .45 * crack);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, .82, .62), smoothstep(.7, .85, slN(p / 3.4 + 90.)) * .5);
      }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .42, slOil * .7);');
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => ''; m.customProgramCacheKey = () => key() + 'slabs'; m.needsUpdate = true; return m;
}

export function buildDocks(scene, { cranes, ship, lampMat }) {
  const L = { paint: [], dark: [], white: [], glass: [], cable: [], lamp: [], boat: [], load: [] };
  const xs = [Math.min(...cranes) - 26, Math.max(...cranes) + 30], mid = (xs[0] + xs[1]) / 2, len = xs[1] - xs[0];
  for (const z of [158, 170]) { box(L.cable, mid, .1, z, len, .1, .16); box(L.dark, mid, .075, z, len, .03, .7); }    // crane rails in their channels
  for (let q = xs[0] + 3; q < xs[1]; q += 9) { L.dark.push(new T.CylinderGeometry(.28, .36, .75, 10).translate(q, .45, 171), new T.CylinderGeometry(.45, .45, .16, 10).translate(q, .85, 171)); box(L.dark, q + 4.5, -.7, 172, 1.4, 1.6, .5); }   // bollards and fenders
  cranes.forEach((x, i) => crane(L, x, [163.5, 192, 178][i % 3]));
  const wins = buildShip(scene, ship, L);
  add(scene, L.paint, weathered(std(0xa23a26, { roughness: .5, metalness: .15 }), .35)); add(scene, L.dark, std(0x2c3036, { roughness: .7, metalness: .3 }));
  add(scene, L.white, std(0xb9b8b1, { roughness: .6 })); add(scene, L.boat, std(0xc4541c, { roughness: .5 })); add(scene, L.cable, std(0x3a3d42, { roughness: .6, metalness: .5 }));
  add(scene, L.glass, std(0x18242c, { roughness: .12, metalness: .5, envMapIntensity: 1.4 })); add(scene, L.lamp, lampMat);
  const boxes = L.load.map(([x, y, z]) => new T.BoxGeometry(6.1, 2.6, 2.44).translate(x, y, z)); add(scene, boxes, weathered(std(0x2b5f7a, { roughness: .6, metalness: .2 }), 1));
  return (t, nf) => { wins.emissiveIntensity = nf * .9; };
}
