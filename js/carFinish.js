// What makes the car models look driven rather than displayed: paint with metal flake, clear coat and road dust, tinted
// glass, lamps that switch (running lights at night, brake lights), a number plate of its own for every car, a person
// at the wheel and the soft dark patch under the body. vehicleModels.js calls this; materials are shared by all cars
// except the paint, which each car owns.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 8; return t; };
export const POLICE_PAINT = 0x15171c;

// ---------- paint ----------
const VARY = sh => { sh.vertexShader = 'varying vec3 vCarP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCarP = position;'); };
const GLSL = /* glsl */`
varying vec3 vCarP;
float cH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cH(i), cH(i + vec3(1, 0, 0)), f.x), mix(cH(i + vec3(0, 1, 0)), cH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cH(i + vec3(0, 0, 1)), cH(i + vec3(1, 0, 1)), f.x), mix(cH(i + vec3(0, 1, 1)), cH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
// m: the car's own copy of the paint. police: white doors and roof on the black body
export function carPaint(m, police) {
  const u = { uDirt: { value: police ? .15 : Math.pow(Math.random(), 1.6) * .9 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); VARY(sh);
    sh.fragmentShader = 'uniform float uDirt;\n' + GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${police ? 'float white = max(step(-1.17, vCarP.z) * step(vCarP.z, 1.26) * step(.34, vCarP.y) * step(vCarP.y, .955), step(1.375, vCarP.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .8, .77), white);' : ''}
      // dust thrown up by the wheels: thick along the sills, thinning out by the door handles
      float dust = uDirt * smoothstep(.85, .28, vCarP.y + (cN(vCarP * 3.5) - .5) * .35) * (.55 + .45 * cN(vCarP * 26.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .165, .12), dust * .75);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .92, dust);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1. - dust;')
      // flake: each speck of aluminium in the base coat faces its own way. Only close up; smaller than a pixel it is noise
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float near = 1. - smoothstep(.0015, .006, length(fwidth(vCarP))); vec3 c = floor(vCarP * 420.0); normal = normalize(normal + (vec3(cH(c), cH(c + 7.1), cH(c + 3.7)) - .5) * .16 * near * metalnessFactor); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= 1. - dust * .9;');
  };
  m.customProgramCacheKey = () => 'carPaint' + !!police;
  return m;
}
// solid colours have no metal in them; silvers, greys and deep colours do
export function paintColour(m, hex) {
  m.color.setHex(hex); const { r, g, b } = m.color, l = r * .3 + g * .59 + b * .11, solid = l > .55 || hex === POLICE_PAINT;
  Object.assign(m, { metalness: solid ? .05 : .42, roughness: solid ? .42 : .36, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15 });
  m.userData.base = { metalness: m.metalness, roughness: m.roughness, coat: 1 };
}

// ---------- lamps and glass: shared, finished once per model ----------
// Sunreach headlamps are one plain face: draw two projectors in a dark housing with a daytime strip along the bottom
function headlamp(m, box, on) {
  const u = { uLo: { value: box.min }, uHi: { value: box.max } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); VARY(sh);
    sh.fragmentShader = 'uniform vec3 uLo, uHi; varying vec3 vCarP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 sz = uHi.xy - uLo.xy, q = (vec2(abs(vCarP.x), vCarP.y) - uLo.xy) / sz; float asp = sz.x / sz.y;
      vec2 a = vec2((q.x - .3) * asp, q.y - .55), b = vec2((q.x - .68) * asp, q.y - .55); float d = min(length(a), length(b));
      float bulb = 1. - smoothstep(.17, .2, d), ring = smoothstep(.2, .22, d) * (1. - smoothstep(.3, .33, d)), strip = smoothstep(.04, .07, q.y) * (1. - smoothstep(.13, .17, q.y));
      diffuseColor.rgb = vec3(.035) + vec3(.7) * ring + vec3(.5, .53, .56) * bulb + vec3(.8) * strip + .1 * smoothstep(.8, 1., sin(q.x * 90.));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance = vec3(1., .95, .84) * (${on ? 'bulb * 3. + ring * .8 + strip * 1.2' : 'strip * .12'});`);
  };
  m.customProgramCacheKey = () => 'headlamp' + on; return m;
}
// the materials a lamp switches between. Cloning a mesh copies its userData as JSON, so meshes carry an index into this
const SETS = [], set = mats => SETS.push(mats) - 1;
const TAIL = [0, .3, 1.15].map(e => { const m = new T.MeshPhysicalMaterial({ name: 'Tail lamp', side: T.DoubleSide, color: 0x7a0a08, roughness: .18, clearcoat: 1, clearcoatRoughness: .05, emissive: 0xff000a, emissiveIntensity: e }); return m; }), TAILS = set(TAIL);
const lensSet = pair => { const i = SETS.indexOf(pair); return i < 0 ? set(pair) : i; };
// the Sunreach bodies have ragged edges where the wheel arches were cut: cover them with the black plastic lips such
// cars have. front axle z, rear axle z, wheel centre y, half width, arch radius (tools/vehicles/build_vehicle.py)
const ARCHES = { suv: [1.45, -1.42, .37, .96, .445], hatch: [1.27, -1.27, .33, .88, .4], pickup: [1.66, -1.62, .385, .97, .46], van: [1.88, -1.58, .36, 1, .43] };
function archTrim(zf, zr, y, hw, r) {
  const L = [], a0 = -.12, a1 = Math.PI + .12;
  for (const z of [zf, zr]) for (const s of [-1, 1]) {
    const sh = new T.Shape(); sh.absarc(0, 0, r + .05, a0, a1, false); sh.absarc(0, 0, r - .022, a1, a0, true); sh.closePath();
    const g = new T.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 22 });
    g.rotateY(Math.PI / 2).translate(s > 0 ? hw - .062 : -hw - .008, y, z); L.push(g);
  }
  const m = new T.Mesh(mergeGeometries(L), std(0x15161a, { roughness: .7 })); m.castShadow = m.receiveShadow = true; return m;
}
// after the parts are merged: gives the template its finished materials, and the lamps that each car switches
export function finishTemplate(root, key) {
  if (ARCHES[key]) root.add(archTrim(...ARCHES[key]));
  const done = new Map(), half = new T.Vector3();
  const swap = (m, make) => done.get(m) || (done.set(m, make(m)), done.get(m));
  root.traverse(node => {
    if (!node.isMesh) return; const m = node.material, n = m.name;
    if (/^glass/i.test(n)) node.material = swap(m, () => new T.MeshPhysicalMaterial({ name: n, side: m.name === 'Glass' ? T.DoubleSide : T.FrontSide, color: 0x070b0d, roughness: .03, metalness: 0, transparent: true, opacity: .5, depthWrite: false, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0 }));
    else if (/^clearlens/.test(n)) {
      node.material = swap(m, () => [0, 1.5].map(e => new T.MeshPhysicalMaterial({ name: 'Lens', color: 0xdfe8ee, roughness: .04, transparent: true, opacity: e ? .62 : .22, depthWrite: false, clearcoat: 1, emissive: 0xfff0d2, emissiveIntensity: e })))[0]; node.userData.lamp = 'head'; node.userData.set ??= lensSet(done.get(m)); }
    else if (n === 'Headlight') {
      const g = node.geometry, p = g.attributes.position, box = new T.Box3(); for (let i = 0; i < p.count; i++) if (p.getX(i) > 0 && p.getZ(i) > 0) box.expandByPoint(half.fromBufferAttribute(p, i));
      const pair = [false, true].map(on => headlamp(new T.MeshPhysicalMaterial({ name: 'Headlamp', side: T.DoubleSide, roughness: .12, metalness: .3, clearcoat: 1, clearcoatRoughness: .03 }), box, on)); node.userData.set = set(pair); node.material = pair[0]; node.userData.lamp = 'head';
    }
    else if (/^(redlens|Taillight)/.test(n)) { node.material = TAIL[0]; node.userData.set = TAILS; node.userData.lamp = 'tail'; }
    else if (/^rubber/.test(n) && !done.has(m)) { done.set(m, m); m.clearcoat = 0; m.roughness = .92; m.metalness = 0; m.color.multiplyScalar(.85); }
    else if (/^chrome/i.test(n) && !done.has(m)) { done.set(m, m); m.roughness = .12; m.envMapIntensity = 1.2; }
    if (/^Lens$|^glass/i.test(node.material.name)) node.castShadow = false;
  });
}

// ---------- number plates ----------
const PLATES = 32, COLS = 4, ROWS = 8;
let plateMat = null;
function plateMaterial() {
  if (plateMat) return plateMat;
  const L = 'ABCDEFGHJKLMNPRSTVWXYZ', d = () => Math.floor(Math.random() * 10), l = () => L[Math.floor(Math.random() * L.length)];
  const map = canvas(1024, 1024, g => {
    for (let i = 0; i < PLATES; i++) {
      const x = i % COLS * 256, y = Math.floor(i / COLS) * 128, cop = i >= PLATES - 4; g.save(); g.translate(x, y);
      g.fillStyle = '#dfe0dc'; g.fillRect(0, 0, 256, 128); const s = g.createLinearGradient(0, 0, 0, 60); s.addColorStop(0, 'rgba(240,160,90,.55)'); s.addColorStop(1, 'rgba(240,190,130,0)'); g.fillStyle = s; g.fillRect(0, 0, 256, 60);
      g.strokeStyle = '#6d747c'; g.lineWidth = 5; g.strokeRect(4, 4, 248, 120); g.textAlign = 'center';
      g.fillStyle = '#b5322a'; g.font = 'italic bold 25px Georgia, serif'; g.fillText('Sunreach', 128, 31);
      g.fillStyle = '#1c2c55'; g.font = 'bold 60px "Arial Narrow", Arial, sans-serif'; g.fillText(cop ? 'SB ' + (110 + d() * 10 + d()) + ' P' : `${1 + Math.floor(Math.random() * 9)}${l()}${l()}${l()}${d()}${d()}${d()}`, 128, 88, 232);
      g.font = 'bold 13px Arial, sans-serif'; g.fillText(cop ? 'CITY EXEMPT' : 'THE BAY STATE', 128, 113); g.fillStyle = '#7d8288'; for (const [a, b] of [[28, 16], [228, 16], [28, 112], [228, 112]]) { g.beginPath(); g.arc(a, b, 4, 0, 7); g.fill(); }
      g.restore();
    }
  });
  return plateMat = std(0xffffff, { map, roughness: .45, metalness: .1 });
}
// spots: where the model's own blank plates were, [x, y, z, front]
const plateGeo = new Map();
function plates(key, spots, i) {
  const id = key + i; if (plateGeo.has(id)) return plateGeo.get(id);
  const list = spots.map(([x, y, z, front, h]) => { const g = new T.PlaneGeometry(.33, h); if (!front) g.rotateY(Math.PI); g.translate(x, y, z + (front ? .014 : -.014)); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % COLS + uv.getX(k)) / COLS, 1 - (Math.floor(i / COLS) + 1 - uv.getY(k)) / ROWS); return g; });
  const g = mergeGeometries(list); plateGeo.set(id, g); return g;
}

// ---------- the driver ----------
// a seated figure from the hips up, hands on the wheel; hip at the origin, facing +z, seated height about .86 m
function person({ skin, top, hair, sleeve = top, long = false, cap = null, cop = false }) {
  const L = [], c = new T.Color(), put = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); c.setHex(hex); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); L.push(g); };
  const ball = (x, y, z, sx, sy, sz, hex, w = 12, h = 8) => put(new T.SphereGeometry(1, w, h).scale(sx, sy, sz).translate(x, y, z), hex);
  const seg = (a, b, r0, r1, hex) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A); const g = new T.CapsuleGeometry(1, 1, 3, 8); g.scale((r0 + r1) / 2, d.length() / 3, (r0 + r1) / 2); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); put(g, hex); };
  ball(0, .1, -.02, .17, .14, .14, 0x23262e); ball(0, .33, -.05, .185, .25, .12, top); ball(0, .5, -.07, .205, .09, .1, top);
  for (const s of [-1, 1]) { seg([s * .09, .06, .02], [s * .13, .06, .42], .085, .07, 0x23262e); seg([s * .2, .5, -.06], [s * .25, .26, .1], .055, .048, top); seg([s * .25, .26, .1], [s * .15, .37, .33], .046, .036, sleeve); ball(s * .14, .39, .36, .04, .045, .05, skin, 8, 6); }
  seg([0, .52, -.05], [0, .68, -.03], .055, .05, skin); ball(0, .745, -.005, .075, .11, .092, skin); ball(0, .715, .035, .055, .06, .06, skin, 8, 6); ball(0, .735, .09, .014, .02, .018, skin, 6, 4);
  ball(0, .775, -.022, .084, .096, .098, hair); if (long) ball(0, .66, -.075, .09, .14, .055, hair);
  if (cap) { ball(0, .81, -.01, .09, .06, .102, cap); put(new T.CylinderGeometry(.075, .075, .012, 12, 1, false, -1.57, 3.14).translate(0, .8, .06), cap); }
  if (cop) ball(.07, .42, .055, .02, .025, .012, 0xd8b04a, 6, 4);
  return mergeGeometries(L);
}
const CAST = [
  { skin: 0xc68e68, top: 0x3d5a80, hair: 0x241a14 }, { skin: 0x7a4f35, top: 0xd9d4c7, sleeve: 0x7a4f35, hair: 0x120d0b }, { skin: 0xe0ac86, top: 0x8c3b45, hair: 0x6b4322, long: true }, { skin: 0x9d6a47, top: 0x2f3b34, hair: 0x17110e, cap: 0x7c2b27 },
  { skin: 0xd9a47c, top: 0x9aa3ab, sleeve: 0xd9a47c, hair: 0x9a8f84 }, { skin: 0x5e3b29, top: 0xc99a3b, hair: 0x0f0b0a, long: true }, { skin: 0xd8a27a, top: 0x26282d, hair: 0x2c1c13, long: true }, { skin: 0xb98259, top: 0x5c6f52, hair: 0x1b1310 }];
const COP = { skin: 0xb07c58, top: 0x1b2336, hair: 0x1a1411, cop: true }, ME = { skin: 0xc68e68, top: 0x8e1f22, hair: 0x15100d };
const people = new Map(), personMat = std(0xffffff, { vertexColors: true, roughness: .82 });
const figure = (id, spec) => people.get(id) || (people.set(id, person(spec)), people.get(id));

// ---------- the dark patch under a car ----------
let patchMat = null;
const patchGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function patch() {
  if (patchMat) return patchMat;
  const map = canvas(64, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fx = Math.min(1, (1 - Math.abs(x / (w - 1) * 2 - 1)) / .42), fy = Math.min(1, (1 - Math.abs(y / (h - 1) * 2 - 1)) / .24), s = k => k * k * (3 - 2 * k); d.data[(y * w + x) * 4 + 3] = 255 * s(fx) * s(fy); } g.putImageData(d, 0, 0); });
  return patchMat = new T.MeshBasicMaterial({ color: 0x000000, map, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
}

// ---------- per car ----------
// t: the template ({ root, plates, seat, size, key }). Returns look(car, dt, nf, mine), called while the car is drawn in full
export function dressCar(root, t, police) {
  const heads = [], tails = []; root.traverse(o => { if (o.isMesh && o.userData.lamp) (o.userData.lamp === 'head' ? heads : tails).push(o); });
  if (t.plates.length) { const m = new T.Mesh(plates(t.key, t.plates, police ? PLATES - 1 - Math.floor(Math.random() * 4) : Math.floor(Math.random() * (PLATES - 4))), plateMaterial()); m.receiveShadow = true; root.add(m); }
  const under = new T.Mesh(patchGeo, patch()); under.scale.set(t.size.x + .35, 1, t.size.z + .45); under.position.y = .03; root.add(under);
  let man = null, who = null; const pick = Math.floor(Math.random() * CAST.length);
  let h = 0, b = 0, hold = 0;
  return (c, dt, nf, mine) => {
    const seated = !c.dead && (mine || c.driver);
    if (seated && t.seat) {
      const id = mine ? 'me' : police ? 'cop' : pick; if (!man) { man = new T.Mesh(figure(id, mine ? ME : police ? COP : CAST[pick]), personMat); man.position.set(t.seat.x, t.seat.y, t.seat.z); man.scale.setScalar(t.seat.s); root.add(man); who = id; }
      if (who !== id) { man.geometry = figure(id, mine ? ME : police ? COP : CAST[pick]); who = id; }
    }
    if (man) man.visible = seated;
    const on = seated && nf > .3 ? 1 : 0; if (on !== h) { h = on; for (const m of heads) m.material = SETS[m.userData.set][on]; }
    // brakes: slowing down, or held still in traffic
    hold = seated && (c.ax < -2 && c.v > .4 || Math.abs(c.v) < .25) ? .2 : hold - dt; const s = hold > 0 ? 2 : on; if (s !== b) { b = s; for (const m of tails) m.material = SETS[m.userData.set][s]; }
    under.visible = !c.dead; under.rotation.set(-c.pitch, 0, -c.roll); under.position.y = .03 - Math.abs(c.roll) * .35 - c.by;
  };
}
