// Motorbikes, box trucks and the emergency services.
// - Traffic: a few of the ordinary traffic cars out of the player's view are rebuilt as delivery box trucks or
//   motorbikes (with a rider who leans into the turns). Underneath they stay ordinary traffic cars: aiCar drives
//   them, they stop at lights, can be hijacked and wrecked; only the body, length and width are their own.
// - Emergencies: a wrecked car keeps burning, and a fire engine comes with its siren going, parks by the wreck and
//   hoses the fire out. People left lying in the street bring an ambulance: a paramedic gets out, kneels by them,
//   and they are taken away. Both ignore red lights on the way and rejoin traffic afterwards.
// All bodies are original, built here from boxes and cylinders and shared between vehicles of a kind.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb, R, pick } from './util.js';
import { S, plPos } from './state.js';
import { scene, camera, headMat, nearestNode, nbrs, node, same, lanePt, GX0, GX1, GZ0, GZ1, nodeX, nodeZ } from './world.js';
import { cars, makeCar, removeCar, resetAI } from './cars.js';
import { peds, animate, posePed, spawnPed } from './people.js';
import { makeRig, rigUpdate, pedModels } from './characters.js';
import { emit, smoke } from './fx.js';

const V = new T.Vector3();
const offscreen = (x, z, m = 1.15) => { V.set(x, 1.2, z).project(camera); return !(Math.abs(V.x) < m && Math.abs(V.y) < 1.2 && V.z < 1); };

// ---------------------------------------------------------------- materials and liveries
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 4; return t; };
let M = null;
function mats() {
  if (M) return M;
  const livery = (bg, stripe, line1, line2, ink) => canvas(1024, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = stripe; g.fillRect(0, h - 58, w, 26);
    g.fillStyle = ink; g.textAlign = 'center'; g.font = 'bold 82px "Archivo", Arial, sans-serif'; g.fillText(line1, w / 2, 112);
    g.font = '600 34px "Archivo", Arial, sans-serif'; g.fillText(line2, w / 2, 160);
    g.fillStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);           // panel seams
  });
  const ems = canvas(1024, 256, (g, w, h) => {
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d0202a'; g.fillRect(0, 150, w, 34); g.fillStyle = '#f0a020'; g.fillRect(0, 186, w, 8);
    g.fillStyle = '#c81e28'; g.textAlign = 'center'; g.font = 'bold 76px "Archivo", Arial, sans-serif'; g.fillText('AMBULANCE', w / 2 + 60, 112);
    g.fillStyle = '#1f5fb8'; g.save(); g.translate(150, 82); for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.fillRect(-14, -52, 28, 104); } g.restore();
    g.fillStyle = '#fff'; g.fillRect(146, 50, 8, 64);
    g.fillStyle = '#333'; g.font = '600 26px "Archivo", Arial, sans-serif'; g.fillText('SUNREACH BAY FIRE RESCUE  ·  MEDIC 7', w / 2 + 60, 232);
  });
  const fireSide = canvas(1024, 256, (g, w, h) => {
    g.fillStyle = '#b5121b'; g.fillRect(0, 0, w, h);
    for (let x = 18; x < w; x += 168) { g.fillStyle = '#9a9ea4'; g.fillRect(x, 26, 150, 150); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 30; y < 176; y += 9) g.fillRect(x, y, 150, 2); }
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 196, w, 16); g.fillStyle = '#f0c020'; g.fillRect(0, 214, w, 6);
    g.fillStyle = '#f4f1e8'; g.font = 'bold 30px "Archivo", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('SUNREACH BAY FIRE DEPT  ·  ENGINE 4', w / 2, 246);
  });
  const doorCab = canvas(256, 256, (g, w, h) => { g.fillStyle = '#b5121b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f1e8'; g.fillRect(0, 196, w, 16); g.fillStyle = '#f0c020'; g.fillRect(0, 214, w, 6);
    g.strokeStyle = '#f0c020'; g.lineWidth = 6; g.beginPath(); g.arc(128, 110, 52, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#f0c020'; g.font = 'bold 40px "Archivo", Arial'; g.textAlign = 'center'; g.fillText('4', 128, 125); });
  const st = (c, o = {}) => std(c, { roughness: .5, ...o });
  M = {
    cab: [0xf2f2ee, 0x1d4e7a, 0xa3262a, 0x2b2b2b, 0xd8c9a3].map(c => st(c, { roughness: .32, metalness: .3 })),
    liveries: [['#f4f1e8', '#1d4e7a', 'BAYLINE MOVERS', 'Local & long distance · 555-0142', '#1d4e7a'], ['#2e7d5b', '#f0c020', 'COASTLINE PRODUCE', 'Fresh from the valley every morning', '#fff8e6'],
      ['#f2efe6', '#e8452c', 'BIG WAVE BURGERS', 'Supply · Sunreach Bay', '#e8452c'], ['#1f2328', '#ff8a3d', 'SUNREACH FREIGHT', 'Harbor · Ironworks · Midtown', '#f4f1e8'],
      ['#f4f4f0', '#16807a', 'KESTREL PARTS', 'Auto parts delivered', '#16807a']].map(a => st(0xffffff, { map: livery(...a), roughness: .55 })),
    box: st(0xe9e6de, { roughness: .6 }),
    ems: st(0xffffff, { map: ems, roughness: .4 }), white: st(0xf4f4f0, { roughness: .32, metalness: .25 }),
    fire: st(0xb5121b, { roughness: .3, metalness: .35 }), fireSide: st(0xffffff, { map: fireSide, roughness: .45 }), fireDoor: st(0xffffff, { map: doorCab, roughness: .35, metalness: .3 }),
    glass: std(0x0d141a, { roughness: .08, metalness: .45 }), trim: st(0x202226, { roughness: .7 }), chrome: std(0xd8dbe0, { metalness: .9, roughness: .22 }),
    under: st(0x111214, { roughness: .9 }), tyre: st(0x18191c, { roughness: .92 }), hub: std(0xb9bec4, { metalness: .8, roughness: .3 }),
    tail: std(0x701010, { emissive: 0xff2a2a, emissiveIntensity: .5 }), amber: std(0x805010, { emissive: 0xffa020, emissiveIntensity: .3 }),
    ladder: std(0xc9ccd0, { metalness: .8, roughness: .35 }), hose: st(0xe8e0c8),
    seat: st(0x141416, { roughness: .75 }), engine: std(0x55585e, { metalness: .7, roughness: .4 }),
    bike: [0xc8312b, 0x1d1f24, 0x2f6db3, 0xe6b422, 0xf2f2ee, 0x2e7d5b].map(c => std(c, { roughness: .22, metalness: .5 })),
    helmet: [0x111214, 0xf2f2ee, 0xc8312b, 0x2f6db3].map(c => std(c, { roughness: .15, metalness: .2 })),
  };
  return M;
}

// ---------------------------------------------------------------- geometry
const B = (w, h, l, x, y, z) => new T.BoxGeometry(w, h, l).translate(x, y, z);
const Cy = (r, h, x, y, z, ax = 'x', seg = 14) => { const g = new T.CylinderGeometry(r, r, h, seg); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
function kit(parts) {                       // [[materialKey|material, geometry], ...] -> merged per material
  const by = new Map();
  for (const [m, g] of parts) { if (!by.has(m)) by.set(m, []); by.get(m).push(g.index ? g.toNonIndexed() : g); }
  return [...by].map(([m, gs]) => [m, mergeGeometries(gs.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }))]);
}
// a cab in front of z0 (z0..z0+len): body, windscreen, side windows, grille, bumper, lamps and mirrors
function cab(P, paint, z0, len, W, top, crew = 0) {
  const zf = z0 + len, y0 = .55;
  P.push([paint, B(W, top - y0, len, 0, (top + y0) / 2, z0 + len / 2)]);
  P.push(['glass', B(W - .14, (top - y0) * .36, .06, 0, top - (top - y0) * .25, zf + .005)]);
  P.push(['glass', B(W + .02, (top - y0) * .32, len * (crew ? .8 : .45), 0, top - (top - y0) * .27, zf - len * (crew ? .45 : .3))]);
  P.push(['trim', B(W * .66, .5, .05, 0, y0 + .5, zf + .02)]);
  P.push(['chrome', B(W + .06, .3, .26, 0, y0 + .02, zf + .06)]);
  P.push(['trim', B(W - .1, .12, .05, 0, top + .03, zf - .1)]);
  for (const s of [-1, 1]) {
    P.push([headMat, B(.36, .2, .05, s * (W / 2 - .32), y0 + .48, zf + .03)]);
    P.push(['amber', B(.16, .12, .05, s * (W / 2 - .08), y0 + .48, zf + .03)]);
    P.push(['trim', B(.07, .38, .16, s * (W / 2 + .2), top - .45, zf - .15)]); P.push(['trim', B(.2, .04, .04, s * (W / 2 + .1), top - .32, zf - .15)]);
  }
  P.push(['under', B(W - .2, .3, len, 0, .45, z0 + len / 2)]);
}
function lightbar(P, y, z, W) {
  P.push(['trim', B(W, .08, .32, 0, y, z)]);
  P.push(['sirA', B(W * .44, .13, .28, -W * .27, y + .1, z)]); P.push(['sirB', B(W * .44, .13, .28, W * .27, y + .1, z)]);
}
const SPEC = {
  // delivery box truck, 8.2 m
  truck(liv) {
    const P = [], W = 2.3, L = 8.2, HL = L / 2;
    cab(P, 'cab', HL - 2.1, 2.1, W, 2.75);
    P.push([liv, B(2.46, 2.7, 5.9, 0, 2.3, -HL + 2.95)]);
    P.push(['box', B(2.5, .08, 5.98, 0, 3.69, -HL + 2.95)]); P.push(['box', B(2.5, 2.7, .06, 0, 2.3, -HL - .01)]);
    P.push(['trim', B(.04, 2.5, .04, 0, 2.3, -HL - .05)]); P.push(['chrome', B(.05, .3, .05, .5, 2.0, -HL - .07)]);
    P.push(['under', B(1.2, .26, 7.5, 0, .72, -.3)]); P.push(['trim', B(2.4, .22, .2, 0, .7, -HL + .05)]);
    for (const s of [-1, 1]) { P.push(['tail', B(.26, .16, .05, s * 1.0, 1.02, -HL - .03)]); P.push(['tail', B(.1, .1, .04, s * 1.2, 3.55, -HL - .03)]); P.push(['under', B(.1, .5, 1.6, s * 1.1, .72, -.4)]); }
    return { P, L, W: 2.46, maxV: 23, wheels: [[1.02, HL - 1.1, .5, 1], [1.02, -HL + 1.65, .5, 0, 1]] };
  },
  // type-III ambulance on a cab chassis, 6.9 m
  ambulance() {
    const P = [], W = 2.2, L = 6.9, HL = L / 2;
    cab(P, 'white', HL - 1.85, 1.85, W, 2.55);
    P.push(['ems', B(2.38, 2.45, 4.9, 0, 2.15, -HL + 2.45)]); P.push(['white', B(2.42, .08, 4.96, 0, 3.41, -HL + 2.45)]);
    P.push(['white', B(2.38, 2.45, .06, 0, 2.15, -HL - .01)]); P.push(['glass', B(.9, .55, .03, 0, 2.6, -HL - .05)]); P.push(['trim', B(.04, 2.2, .04, 0, 2.05, -HL - .06)]);
    lightbar(P, 2.62, HL - 1.0, 1.5);
    for (const s of [-1, 1]) {
      P.push([s < 0 ? 'sirA' : 'sirB', B(.18, .18, .06, s * 1.05, 3.25, HL - 1.88)]); P.push([s < 0 ? 'sirA' : 'sirB', B(.06, .18, .18, s * 1.2, 3.25, -HL + .2)]);
      P.push(['tail', B(.2, .3, .05, s * 1.0, 1.1, -HL - .03)]); P.push(['amber', B(.2, .14, .05, s * .7, 3.25, -HL - .03)]);
    }
    P.push(['trim', B(2.3, .22, .3, 0, .62, -HL + .1)]);
    return { P, L, W: 2.38, maxV: 30, siren: 'ambulance', wheels: [[1.0, HL - .95, .42, 1], [1.0, -HL + 1.7, .42, 0, 1]] };
  },
  // fire engine: crew cab, equipment lockers, ladder rack, 9.6 m
  fire() {
    const P = [], W = 2.45, L = 9.6, HL = L / 2;
    cab(P, 'fire', HL - 2.7, 2.7, W, 3.0, 1);
    P.push(['fireDoor', B(W + .02, 1.4, 1.0, 0, 1.3, HL - 1.15)]);
    P.push(['fireSide', B(2.5, 2.1, 6.7, 0, 1.95, -HL + 3.35)]); P.push(['fire', B(2.52, .1, 6.8, 0, 3.05, -HL + 3.35)]);
    P.push(['fire', B(2.5, 2.1, .06, 0, 1.95, -HL - .01)]); P.push(['chrome', B(2.4, .12, .4, 0, .62, -HL + .1)]);
    P.push(['hose', Cy(.38, 1.6, 0, 3.4, -HL + 1.6, 'x', 16)]); P.push(['trim', B(1.7, .5, .9, 0, 3.15, -HL + 1.6)]);
    // ladder: two rails and rungs, from over the cab to past the tail
    const lz0 = -HL - .4, lz1 = HL - .5;
    for (const s of [-1, 1]) { P.push(['ladder', B(.08, .22, lz1 - lz0, s * .55, 3.75, (lz0 + lz1) / 2)]); P.push(['trim', B(.1, .55, .1, s * .55, 3.35, lz0 + 1.2)]); P.push(['trim', B(.1, .55, .1, s * .55, 3.35, lz1 - .8)]); }
    for (let z = lz0 + .2; z < lz1; z += .45) P.push(['ladder', Cy(.025, 1.1, 0, 3.75, z, 'x', 6)]);
    lightbar(P, 3.07, HL - 1.2, 1.9);
    for (const s of [-1, 1]) { P.push([s < 0 ? 'sirA' : 'sirB', B(.2, .2, .06, s * .95, 1.15, HL + .04)]); P.push(['tail', B(.22, .3, .05, s * 1.0, 1.15, -HL - .03)]); P.push([s < 0 ? 'sirB' : 'sirA', B(.2, .2, .05, s * 1.05, 2.8, -HL - .03)]); }
    return { P, L, W: 2.52, maxV: 25, siren: 'fire', wheels: [[1.06, HL - 1.25, .55, 1], [1.06, -HL + 2.55, .55, 0, 1], [1.06, -HL + 1.35, .55, 0, 1]] };
  },
  // a road bike: frame, tank, seat, forks, bars, lamps and exhaust; the rider is added separately
  bike(paint) {
    const P = [], L = 2.1;
    P.push([paint, B(.3, .24, .62, 0, .95, .18)]); P.push([paint, B(.26, .3, .5, 0, .78, .55).rotateX(-.4)]);   // tank, front fairing
    P.push(['seat', B(.3, .11, .66, 0, .93, -.36)]); P.push([paint, B(.24, .14, .5, 0, .9, -.78).rotateX(.25)]);
    P.push(['engine', B(.3, .32, .46, 0, .55, .02)]); P.push(['trim', B(.08, .08, 1.2, 0, .72, -.1).rotateX(.12)]);
    P.push(['chrome', B(.05, .62, .05, .09, .72, .72).rotateX(-.42)]); P.push(['chrome', B(.05, .62, .05, -.09, .72, .72).rotateX(-.42)]);
    P.push(['trim', B(.72, .04, .04, 0, 1.12, .48)]); P.push(['chrome', Cy(.06, .7, .2, .46, -.45, 'z', 10)]);
    P.push([headMat, Cy(.09, .06, 0, .98, .83, 'z', 12)]); P.push(['tail', B(.14, .06, .04, 0, .9, -1.05)]);
    P.push(['trim', B(.16, .04, .5, 0, .66, .72).rotateX(-.3)]); P.push(['trim', B(.16, .04, .45, 0, .64, -.72).rotateX(.35)]);
    return { P, L, W: .8, maxV: 36, wheels: [[0, .72, .32, 1], [0, -.7, .32, 0]], bike: true };
  },
};
const built = new Map();
const bodyOf = (kind, arg) => { const k = kind + ':' + (arg?.uuid || arg || ''); if (!built.has(k)) { const s = SPEC[kind](arg); s.parts = kit(s.P); delete s.P; built.set(k, s); } return built.get(k); };
const tyreGeo = new Map(), hubGeo = new Map();
const tyre = r => tyreGeo.get(r) || (tyreGeo.set(r, new T.TorusGeometry(r * .74, r * .26, 8, 22).rotateY(Math.PI / 2)), tyreGeo.get(r));
const hub = r => hubGeo.get(r) || (hubGeo.set(r, new T.CylinderGeometry(r * .5, r * .5, r * .56, 12).rotateZ(Math.PI / 2)), hubGeo.get(r));

// ---------------------------------------------------------------- the rider: a borrowed character, seated, hands on the bars
const qa = new T.Quaternion(), qb = new T.Quaternion(), AX = new T.Vector3();
function turn(b, ax, ang) { if (!b || !b.parent) return; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qa); qb.setFromAxisAngle(ax, ang); b.quaternion.premultiply(qa.clone().invert().multiply(qb).multiply(qa)); }
function rider(c, lean) {
  const slots = pedModels(); if (!slots.length) return null;
  const r = makeRig(pick(slots)); if (!r) return null;
  lean.add(r.obj); r.obj.position.set(0, .2, -.32);
  for (let i = 0; i < 4; i++) rigUpdate(r, .5, 0, false, false, 0, 0, false);
  lean.updateWorldMatrix(true, true);            // the mixer is never updated again, so the pose holds
  const pseudo = { rig: r, pk: 'sit', turned: new Map() }; posePed(pseudo, 0, 1, false);
  r.obj.position.set(0, .3, -.32);
  const Bn = r.bones; r.obj.getWorldQuaternion(qa); AX.set(1, 0, 0).applyQuaternion(qa);
  turn(Bn.spine, AX, .32); turn(Bn.arm, AX, -.75); turn(Bn.lArm, AX, -.75); turn(Bn.fore, AX, .2); turn(Bn.lFore, AX, .2);
  for (const [up] of [[Bn.lUp], [Bn.rUp]]) turn(up, AX, .35);
  if (Bn.head) { const h = new T.Mesh(new T.SphereGeometry(.15, 14, 10), pick(mats().helmet)); h.scale.set(1, 1.05, 1.12); h.position.y = .1; h.castShadow = true; Bn.head.add(h); r.obj.updateMatrixWorld(true); h.scale.divideScalar(Bn.head.getWorldScale(new T.Vector3()).x); h.position.y = .1 / Bn.head.getWorldScale(new T.Vector3()).x; }
  r.obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return r;
}

// ---------------------------------------------------------------- rebuilding a car as one of these
const heavy = [];
export const heavyStats = () => heavy.map(c => c.heavy + (c.siren ? '!' : '') + (c.ems ? ':' + c.ems.phase : ''));
function rebuild(c, kind, arg) {
  const m = mats(), S0 = bodyOf(kind, arg);
  c.model?.dispose?.(); if (c.lod) c.lod = null; c.far = false;
  while (c.g.children.length) c.g.remove(c.g.children[0]); c.hz = null;
  const lean = new T.Group(); c.g.add(lean);
  const sirA = std(0x400000, { emissive: 0xff1818, emissiveIntensity: 0 }), sirB = std(0x404040, { emissive: kind === 'fire' ? 0xff1818 : 0xffffff, emissiveIntensity: 0 });
  const mat = k => k === 'sirA' ? sirA : k === 'sirB' ? sirB : k === 'cab' ? (c.cabMat || (c.cabMat = pick(m.cab))) : typeof k === 'string' ? m[k] : k;
  let main = null;
  for (const [k, g] of S0.parts) { const o = new T.Mesh(g, mat(k)); o.castShadow = k !== 'glass'; o.receiveShadow = true; lean.add(o); if (!main || g.attributes.position.count > main.geometry.attributes.position.count) main = o; }
  c.wheels = [];
  for (const [x, z, r, front, dual] of S0.wheels) for (const sx of x ? [-x, x] : [0]) {
    const piv = new T.Group(); piv.position.set(sx, r, z); const w = new T.Group(), t = new T.Mesh(tyre(r), m.tyre), h = new T.Mesh(hub(r), m.hub);
    t.castShadow = true; w.add(t, h); if (dual) { const t2 = t.clone(); t2.position.x = -Math.sign(sx) * r * .5; w.add(t2); } piv.add(w); lean.add(piv); c.wheels.push([piv, w, !!front]);
  }
  Object.assign(c, { model: null, body: main, style: kind, heavy: kind, hl: S0.L / 2, hw: S0.W / 2, maxV: S0.maxV, lean, sirA, sirB, repaint: () => { } });
  delete c.pts;
  if (S0.bike) c.rider = rider(c, lean);
  if (!heavy.includes(c)) heavy.push(c);
  return c;
}

// ---------------------------------------------------------------- traffic: trucks and bikes in the mix
const WANT = { truck: 3, bike: 3 };
let mixT = 2;
function mixTick(dt) {
  if ((mixT -= dt) > 0) return; mixT = 2.5;
  const P0 = plPos();
  for (let i = heavy.length - 1; i >= 0; i--) if (!cars.includes(heavy[i])) heavy.splice(i, 1);
  for (const kind of ['truck', 'bike']) {
    if (heavy.filter(c => c.heavy === kind && !c.dead).length >= WANT[kind]) continue;
    const c = cars.find(c => c.kind === 'traffic' && c.driver && !c.dead && !c.keep && !c.heavy && !c.route && !c.race && c !== S.myCar && c.style !== 'bus' &&
      Math.hypot(c.x - P0.x, c.z - P0.z) > 75 && offscreen(c.x, c.z));
    if (c) rebuild(c, kind, kind === 'truck' ? pick(mats().liveries) : pick(mats().bike));
  }
}

// ---------------------------------------------------------------- incidents: burning wrecks and people down
const wrecks = new Map();          // car -> { t, burn }
const calls = [];                  // { kind: 'fire' | 'ambulance', x, z, t, unit, wreck, victims }
const handled = new WeakSet();
function watch(dt) {
  const P0 = plPos();
  for (const c of cars) if (c.dead && !wrecks.has(c) && Math.hypot(c.x - P0.x, c.z - P0.z) < 160) {
    wrecks.set(c, { burn: 45 });
    if (!calls.some(k => k.kind === 'fire' && Math.hypot(k.x - c.x, k.z - c.z) < 25)) calls.push({ kind: 'fire', x: c.x, z: c.z, t: R(6, 10), wreck: c });
  }
  for (const [c, w] of wrecks) {
    if (!cars.includes(c)) { wrecks.delete(c); continue; }
    if (w.burn > 0) {
      w.burn -= dt;
      if (Math.hypot(c.x - P0.x, c.z - P0.z) < 130 && Math.random() < dt * 30) {
        const s = (c.hl || 2.2) * .5;
        emit(c.x + R(-s, s), 1.1 + R(0, .4), c.z + R(-s, s), Math.random() < .5 ? 0xff7a20 : 0xffc040, R(.8, 1.5), R(.4, .8), R(-.3, .3), R(1.5, 3), R(-.3, .3), 1.05);
        if (Math.random() < .4) smoke(c.x, 1.8, c.z, true);
      }
    } else if ((w.smoulder = (w.smoulder ?? 40) - dt) > 0 && Math.random() < dt * 3) smoke(c.x, 1.3, c.z, false);
  }
  for (const p of peds) if (p.state === 'down' && p.hp <= 0 && !handled.has(p) && Math.hypot(p.x - P0.x, p.z - P0.z) < 120) {
    handled.add(p);
    const k = calls.find(k => k.kind === 'ambulance' && !k.unit && Math.hypot(k.x - p.x, k.z - p.z) < 20);
    if (k) k.victims.push(p); else calls.push({ kind: 'ambulance', x: p.x, z: p.z, t: R(8, 12), victims: [p] });
  }
}
// a route of lane points from a node to the junction nearest (x, z), then a stop on the kerb lane by the scene
function route(from, x, z) {
  const goal = nearestNode(x, z), key = a => a[0] + ',' + a[1], prev = new Map([[key(from), null]]), q = [from];
  while (q.length) { const a = q.shift(); if (same(a, goal)) break; for (const b of nbrs(a)) if (!prev.has(key(b))) { prev.set(key(b), a); q.push(b); } }
  const path = []; for (let a = goal; a; a = prev.get(key(a))) path.unshift(a);
  if (path.length < 2) return null;
  const cps = []; for (let i = 0; i + 1 < path.length; i++) { cps.push(lanePt(path[i], path[i + 1], false), lanePt(path[i], path[i + 1], true)); }
  // last leg: from the goal junction toward the neighbour on the scene's side, stopping level with the scene
  const G = node(goal); let best = null, bd = 1e9;
  for (const n of nbrs(goal)) { const N = node(n), ux = (N.x - G.x) / 44, uz = (N.z - G.z) / 44, along = (x - G.x) * ux + (z - G.z) * uz, lat = Math.abs((x - G.x) * uz - (z - G.z) * ux); if (along > -2 && lat < bd) { bd = lat; best = { n, ux, uz, along }; } }
  if (best) { const a = Math.min(36, Math.max(10, best.along)), stop = lanePt(goal, best.n, false), k = a - 8; cps.push({ x: stop.x + best.ux * k, z: stop.z + best.uz * k }); }
  return cps;
}
function dispatch(k) {
  const P0 = plPos(); let pickN = null;
  for (let tries = 0; tries < 60 && !pickN; tries++) {
    const a = [GX0 + Math.floor(Math.random() * (GX1 - GX0 + 1)), GZ0 + Math.floor(Math.random() * (GZ1 - GZ0 + 1))], A = node(a), d = Math.hypot(A.x - k.x, A.z - k.z);
    if (d > 95 && d < 200 && Math.hypot(A.x - P0.x, A.z - P0.z) > 70 && (tries > 40 || offscreen(A.x, A.z))) pickN = a;
  }
  if (!pickN) return false;
  const cps = route(pickN, k.x, k.z); if (!cps) return false;
  const nb = nbrs(pickN), next = nb.reduce((b, n) => Math.hypot(node(n).x - cps[1].x, node(n).z - cps[1].z) < Math.hypot(node(b).x - cps[1].x, node(b).z - cps[1].z) ? n : b), p = lanePt(pickN, next, false), A = node(pickN), N = node(next);
  const c = makeCar(p.x, p.z, Math.atan2(N.x - A.x, N.z - A.z), 'traffic', 0xf4f4f0);
  rebuild(c, k.kind === 'fire' ? 'fire' : 'ambulance');
  c.keep = true; c.siren = k.kind; c.race = { cps, i: 1, skill: .78 }; c.ems = { phase: 'drive', t: 0, call: k };
  k.unit = c; return true;
}
const sprayV = new T.Vector3();
function onScene(c, dt) {
  const E = c.ems, k = E.call;
  if (E.phase === 'drive') {
    if (c.race && c.race.i >= c.race.cps.length && Math.abs(c.v) < .6) { E.phase = 'work'; E.t = 0; }
    if (c.race && c.race.i < c.race.cps.length && Math.hypot(c.x - k.x, c.z - k.z) < 13 && Math.abs(c.v) < 9) { c.race.i = c.race.cps.length; }
    E.dt = (E.dt || 0) + dt; if (E.dt > 120) leave(c);                    // stuck somewhere: give up
    return;
  }
  if (E.phase === 'work') {
    E.t += dt;
    if (k.kind === 'fire') {
      const w = k.wreck && wrecks.get(k.wreck);
      if (E.t > 2 && w && w.burn > 0 && E.t < 14) {
        // the hose: a jet of water from the side lockers onto the wreck
        const fx = Math.sin(c.h), fz = Math.cos(c.h), sx = c.x - fx * 1.5, sz = c.z - fz * 1.5, dx = k.wreck.x - sx, dz = k.wreck.z - sz, d = Math.hypot(dx, dz) || 1;
        for (let i = 0; i < 4; i++) { const tt = (.6 + d * .045) * R(.95, 1.05); emit(sx, 1.7, sz, 0xe6f0f6, R(.3, .5), tt, dx / tt * 1.5 + R(-.3, .3), 4.5 * tt + 1 + R(0, .5), dz / tt * 1.5 + R(-.3, .3), .9); }   // grow < 1: particles fall
        if (Math.random() < dt * 4) emit(k.wreck.x, 1.2, k.wreck.z, 0xeef2f4, R(.8, 1.4), R(1, 1.8), R(-.4, .4), R(1, 2), R(-.4, .4), 2.4);   // steam
        if (E.t > 11) w.burn = 0;
      } else if (E.t > 16 || !w || w.burn <= 0 && E.t > 4) leave(c);
    } else {
      if (!E.medic) E.medic = medic(c, k);
      if (E.t > 40 || (E.medic && E.medic.done)) leave(c);
      if (!E.medic && E.t > 3) leave(c);
    }
  }
}
function leave(c) {
  const E = c.ems; if (E.medic && !E.medic.done) freeMedic(E.medic);
  if (E.call) calls.splice(calls.indexOf(E.call), 1);
  c.ems = null; c.siren = null; c.race = null; c.keep = false; c.gone = true; resetAI(c, false);
}
// paramedic: a borrowed pedestrian who steps out at the back, kneels by each casualty in turn, then gets back in
function medic(c, k) {
  const P0 = plPos(), p = peds.find(p => p.state === 'walk' && !p.cross && !p.idle && !p.hold && p.rig && Math.hypot(p.x - P0.x, p.z - P0.z) > 45);
  if (!p) return null;
  const m = { p, c, k, i: 0, t: 0, done: false, back: false };
  const fx = Math.sin(c.h), fz = Math.cos(c.h), x = c.x - fx * (c.hl + .8), z = c.z - fz * (c.hl + .8);
  Object.assign(p, { state: 'held', hold: { tick: (pp, dt) => medicTick(m, dt) }, idle: null, x, z, pose: 0 }); p.g.position.set(x, .18, z); p.g.visible = true;
  return m;
}
function freeMedic(m) { const p = m.p; p.hold = null; p.pk = null; p.pose = 0; if (p.state === 'held') spawnPed(p, true); m.done = true; }
function medicTick(m, dt) {
  const p = m.p, k = m.k, v = k.victims.filter(q => q.state === 'down')[m.i] || null;
  const tx = m.back || !v ? m.c.x - Math.sin(m.c.h) * (m.c.hl + .8) : v.x + .7, tz = m.back || !v ? m.c.z - Math.cos(m.c.h) * (m.c.hl + .8) : v.z;
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (!v && !m.back) m.back = true;
  if (d > .5) {
    const sp = m.back ? 1.4 : 2.6, st = Math.min(d, sp * dt); p.x += dx / d * st; p.z += dz / d * st; p.g.rotation.y = Math.atan2(dx, dz);
    p.g.position.set(p.x, .18, p.z); p.pk = null; p.pose = Math.max(0, p.pose - dt * 3); animate(p, sp, false, dt); posePed(p, dt, p.pose, true);
    return;
  }
  if (m.back) { freeMedic(m); return; }
  // kneel by the casualty, then they are taken away
  p.g.rotation.y = Math.atan2(v.x - p.x, v.z - p.z); p.pk = 'duck'; p.pose = Math.min(.75, p.pose + dt * 2); animate(p, 0, false, dt); posePed(p, dt, p.pose, true);
  if ((m.t += dt) > 6) { m.t = 0; spawnPed(v, true); }
}

// ---------------------------------------------------------------- per frame
let flashT = 0;
export function heavyTick(dt) {
  if (!dt) return;
  mixTick(dt); watch(dt);
  for (const k of calls) if (!k.unit && (k.t -= dt) < 0) { if (!dispatch(k)) k.t = 3; }
  // casualties wait for the ambulance (people.js would otherwise clear them away once the player is 40 m off);
  // a call far from the player with no unit on the way yet is dropped
  for (let i = calls.length - 1; i >= 0; i--) {
    const k = calls[i]; if (k.kind !== 'ambulance') continue;
    const far = Math.hypot(k.x - plPos().x, k.z - plPos().z) > 170;
    if (far && !k.unit) { calls.splice(i, 1); continue; }
    if (!far) for (const v of k.victims) if (v.state === 'down') v.t = Math.max(v.t, 2);
  }
  flashT += dt;
  const P0 = plPos();
  for (let i = heavy.length - 1; i >= 0; i--) {
    const c = heavy[i];
    if (!cars.includes(c)) { heavy.splice(i, 1); continue; }
    if (c.ems && c !== S.myCar) onScene(c, dt);
    if (c.ems && c === S.myCar) leave(c);
    const on = !!c.siren && !c.dead, ph = Math.floor(flashT * 6) % 2;
    c.sirA.emissiveIntensity = on ? (ph ? 4 : .2) : 0; c.sirB.emissiveIntensity = on ? (ph ? .2 : 4) : 0;
    if (c.rider) { c.rider.obj.visible = c.driver && c !== S.myCar && !c.dead; c.lean.rotation.z += (Math.max(-.45, Math.min(.45, -c.steer * Math.abs(c.v) * .045)) - c.lean.rotation.z) * Math.min(1, dt * 5); }
    if (c.gone && Math.hypot(c.x - P0.x, c.z - P0.z) > 220 && c !== S.myCar) removeCar(c);
  }
}
export const emergencyCalls = () => calls.map(k => ({ kind: k.kind, x: k.x, z: k.z, unit: !!k.unit, t: +k.t.toFixed(1) }));
export const heavyCars = () => heavy;
export { rebuild as rebuildAs };
