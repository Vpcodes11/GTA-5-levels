// Roofs and skyline: what a city looks like from above and what its towers look like against the sky.
// - Every flat roof gets a parapet and a tar-and-gravel membrane with patches; masonry roofs get a stair
//   bulkhead, clusters of air-conditioning condensers, pipe runs, satellite dishes and aerials.
// - The towers get crowns: a mechanical penthouse with louvred fins, a stepped setback, or a slim spire; the
//   tallest carry helipads; their corners and spires carry red aviation lights that blink at night.
// Static and merged (one mesh per material) apart from the blinking lights; its own random stream, so the seeded
// city plan is untouched. Built once, on the first frame.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeTiled } from './instanceChunks.js';
import { T, std, srgb } from './util.js';
import { scene, bldgs, nf } from './world.js';

let seed = 77031;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a), PK = a => a[Math.floor(fr() * a.length)];
const o = new T.Object3D();
const put = (list, g, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { const q = g.clone(); o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); q.applyMatrix4(o.matrix); list.push(q.index ? q.toNonIndexed() : q); };
const Bx = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0);
const Cyl = new T.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0);
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };

function membraneTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#6f6d69'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 9000; k++) { const v = 80 + Math.floor(fr() * 70); g.fillStyle = `rgb(${v},${v - 2},${v - 5})`; g.fillRect(fr() * 256, fr() * 256, 1 + fr() * 2, 1 + fr() * 2); }  // gravel
  for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(${PK([40, 55, 30])},${PK([40, 52, 30])},${PK([42, 50, 32])},${FR(.25, .45)})`; g.fillRect(fr() * 200, fr() * 200, FR(30, 90), FR(20, 70)); }  // patches
  g.strokeStyle = 'rgba(30,30,30,.4)'; g.lineWidth = 2; for (let y = 0; y < 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }  // membrane seams
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
function heliTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4a4c50'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f2d23a'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
  g.fillStyle = '#f4f4f0'; g.font = '900 150px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136);
  return srgb(new T.CanvasTexture(c));
}

export const roofStats = { roofs: 0, crowns: 0, helipads: 0, lights: 0 };
let lights = null, lightMat = null, built = false, t = 0;
export function buildRooftops() {
  if (built) return; built = true;
  const L = { parapet: [], membrane: [], metal: [], dark: [], unit: [], white: [], fin: [], heli: [] };
  // the three tallest towers carry a helipad instead of a crown
  const heli = new Set(bldgs.filter(b => b.glass && b.h > 55).sort((a, b) => b.h - a.h).slice(0, 3));
  for (const b of bldgs) {
    const top = b.top, tower = b.glass && b.h > 40, big = b.w * b.d;
    if (b.h < 3) continue;
    roofStats.roofs++;
    // parapet: a low wall round the roof edge (glass towers: a metal band)
    const pt = tower ? .25 : .18, ph = tower ? 1.4 : FR(.7, 1.1), pk = tower ? 'metal' : 'parapet';
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const len = nx ? b.d : b.w; put(L[pk], Bx, b.x + nx * (b.w / 2 - pt / 2), top, b.z + nz * (b.d / 2 - pt / 2), Math.atan2(nx, nz), len, ph, pt);
    }
    // membrane, slightly above the roof, UVs scaled to metres
    const m = new T.PlaneGeometry(b.w - pt * 2, b.d - pt * 2).rotateX(-Math.PI / 2), uv = m.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * b.w / 8 + fr() * 0, uv.getY(i) * b.d / 8);
    m.translate(b.x, top + .03, b.z); L.membrane.push(m);
    if (!tower) {
      // stair bulkhead with a door
      if (b.h > 9 && big > 120) { const sx = b.x + FR(-b.w / 4, b.w / 4), sz = b.z + FR(-b.d / 4, b.d / 4), r = Math.floor(fr() * 4) * Math.PI / 2; put(L.parapet, Bx, sx, top, sz, r, 3.2, 3, 3.6); put(L.dark, Bx, sx + Math.sin(r) * 1.82, top, sz + Math.cos(r) * 1.82, r, 1.1, 2.2, .06); }
      // condenser clusters: a row of boxes with fan grilles on top
      const rows = Math.min(3, Math.floor(big / 140));
      for (let k = 0; k < rows; k++) {
        const cx = b.x + FR(-b.w / 2 + 3, b.w / 2 - 3), cz = b.z + FR(-b.d / 2 + 3, b.d / 2 - 3), r = fr() < .5 ? 0 : Math.PI / 2, n = 2 + Math.floor(fr() * 3);
        for (let j = 0; j < n; j++) { const ox = (j - (n - 1) / 2) * 1.5, x = cx + Math.cos(r) * ox, z = cz - Math.sin(r) * ox; put(L.unit, Bx, x, top, z, r, 1.2, 1.0, 1.2); put(L.dark, Cyl, x, top + 1.0, z, 0, .9, .04, .9); }
      }
      // pipe run across the roof
      if (fr() < .55 && b.w > 8) { const z = b.z + FR(-b.d / 3, b.d / 3); put(L.metal, Cyl.clone().rotateZ(Math.PI / 2).translate(0, .5, 0), b.x, top + .1, z, 0, b.w - 2, .28, .28); }
      // satellite dish and aerials
      if (fr() < .5) { const x = b.x + FR(-b.w / 2 + 1.5, b.w / 2 - 1.5), z = b.z + FR(-b.d / 2 + 1.5, b.d / 2 - 1.5); put(L.metal, Cyl, x, top, z, 0, .08, 1.1, .08); const d = new T.SphereGeometry(.55, 12, 6, 0, 6.3, 0, 1.0).rotateX(-1.1); put(L.white, d, x, top + 1.25, z, FR(0, 6.3)); }
      if (fr() < .4) { const x = b.x + FR(-b.w / 2 + 1, b.w / 2 - 1), z = b.z + FR(-b.d / 2 + 1, b.d / 2 - 1), hgt = FR(3, 6); put(L.metal, Cyl, x, top, z, 0, .06, hgt, .06); put(L.metal, Bx, x, top + hgt * .8, z, FR(0, 3), 1.4, .04, .04); }
    } else {
      const kind = fr();
      if (heli.has(b)) {
        const sz = Math.min(b.w, b.d) * .78; L.heli.push(new T.PlaneGeometry(sz, sz).rotateX(-Math.PI / 2).translate(b.x, top + .06, b.z)); roofStats.helipads++;
      } else if (kind < .4) {            // mechanical penthouse with louvred fins
        const pw = b.w * FR(.5, .7), pd = b.d * FR(.5, .7), phh = FR(4, 7);
        put(L.dark, Bx, b.x, top, b.z, 0, pw, phh, pd);
        for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const len = nx ? pd : pw; for (let u = -len / 2 + .5; u < len / 2; u += .9) put(L.fin, Bx, b.x + nx * (pw / 2 + .08) + nz * u, top, b.z + nz * (pd / 2 + .08) - nx * u, Math.atan2(nx, nz), .12, phh, .3); }
      } else if (kind < .7) {     // stepped setback in two tiers
        const s1 = FR(.72, .82), s2 = s1 * FR(.6, .75), h1 = FR(5, 9), h2 = FR(4, 7);
        put(L.metal, Bx, b.x, top, b.z, 0, b.w * s1, h1, b.d * s1); put(L.dark, Bx, b.x, top + h1, b.z, 0, b.w * s2, h2, b.d * s2);
        put(L.fin, Bx, b.x, top + h1 + h2, b.z, 0, b.w * s2 + .3, .4, b.d * s2 + .3);
      } else {                    // slim spire on a plinth
        const sh = FR(14, 26); put(L.dark, Bx, b.x, top, b.z, 0, b.w * .35, 3, b.d * .35); put(L.metal, new T.CylinderGeometry(.12, .6, 1, 8).translate(0, .5, 0), b.x, top + 3, b.z, 0, 1, sh, 1);
        lightsAt.push([b.x, top + 3 + sh + .3, b.z, 1.2]);
      }
      if (!heli.has(b)) roofStats.crowns++;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) lightsAt.push([b.x + sx * (b.w / 2 - .3), top + 1.6, b.z + sz * (b.d / 2 - .3), .5]);
    }
  }

  const memb = std(0xffffff, { map: membraneTex(), roughness: .95 });
  const MAT = {
    parapet: std(0xb9b2a6, { roughness: .85 }), membrane: memb, metal: std(0x9ea3a8, { metalness: .7, roughness: .4 }), dark: std(0x2d3034, { metalness: .5, roughness: .55 }),
    unit: std(0xd8d6d0, { roughness: .6 }), white: std(0xeeeeea, { roughness: .4 }), fin: std(0x7b8086, { metalness: .6, roughness: .45 }),
    heli: new T.MeshStandardMaterial({ map: heliTex(), roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  for (const [k, list] of Object.entries(L)) {
    if (!list.length) continue;
    // tiled, so off-screen roofs are skipped; tower crowns stay visible from anywhere on the skyline
    mergeTiled(scene, list.map(g => strip(g.index ? g.toNonIndexed() : g)), MAT[k], { castShadow: k !== 'membrane' && k !== 'heli', far: /fin|metal|dark|heli/.test(k) ? Infinity : 420 });
  }
  // aviation lights
  lightMat = new T.MeshBasicMaterial({ color: 0xff2414 });
  lights = new T.InstancedMesh(new T.SphereGeometry(.35, 8, 6), lightMat, lightsAt.length);
  lightsAt.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(s); o.updateMatrix(); lights.setMatrixAt(i, o.matrix); });
  lights.frustumCulled = false; scene.add(lights); roofStats.lights = lightsAt.length;
}
const lightsAt = [];
export function rooftopsTick(dt) {
  if (!lights) return;
  t += dt; const on = Math.sin(t * Math.PI * 1.1) > .35;     // ~0.55 Hz flash
  lightMat.color.setRGB(on ? 1.6 + nf * 2 : .35, on ? .14 : .05, on ? .08 : .03);
}
