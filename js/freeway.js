// The Sunreach Freeway: an elevated eight-lane freeway on concrete piers along the north edge of the city, just
// outside the playable area, with its own never-ending traffic. You see it from the northern streets, from the
// hills road and from any rooftop: decks and piers, jersey barriers, green sign gantries, tall twin lamps down the
// median (with pools of light on the deck at night) and cars and trucks streaming both ways, headlights white
// toward you and tail lights red away from you after dark. All instanced; the traffic is a handful of matrices
// moved each frame, never real cars.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { scene, nf, camera } from './world.js';

const Z = -278, Y = 9.5, X0 = -1150, X1 = 1150, LANE = 3.6, HALF = 4 * LANE + 1.5;  // deck centre line, height, extent
let seed = 30117;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a);
const o = new T.Object3D();
const put = (list, g, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { const q = g.clone(); o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); q.applyMatrix4(o.matrix); list.push(q.index ? q.toNonIndexed() : q); };
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const Bx = new T.BoxGeometry(1, 1, 1);

function signTex(lines, exit) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#0f6b3a'; g.fillRect(0, 0, 512, 192); g.strokeStyle = '#eef3ee'; g.lineWidth = 5; g.strokeRect(8, 8, 496, 176);
  if (exit) { g.fillStyle = '#e9c42a'; g.fillRect(372, 12, 128, 38); g.fillStyle = '#111'; g.font = 'bold 26px Arial'; g.textAlign = 'center'; g.fillText(exit, 436, 40); }
  g.fillStyle = '#f4f6f2'; g.textAlign = 'left'; g.font = 'bold 44px "Arial Narrow", Arial, sans-serif'; lines.forEach((l, i) => g.fillText(l, 28, 84 + i * 50));
  g.beginPath(); g.moveTo(450, 160); g.lineTo(470, 120); g.lineTo(490, 160); g.closePath(); g.fill();
  return srgb(new T.CanvasTexture(c));
}
function deckTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#55575a'; g.fillRect(0, 0, 64, 512);
  for (let k = 0; k < 1500; k++) { const v = 70 + Math.floor(fr() * 40); g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(fr() * 64, fr() * 512, 1, 1); }
  g.fillStyle = '#e8e6e0'; for (let y = 0; y < 512; y += 128) g.fillRect(0, y, 4, 64);   // lane dash on the lane line
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}

let cars = [], body = null, cab = null, heads = null, tails = null, headMat = null, tailMat = null, pools = null, poolMat = null;
export const freewayStats = () => ({ cars: cars.length, z: Z });
export function buildFreeway() {
  const C = { conc: [], dark: [], steel: [], sign: [], lamp: [] };
  const len = X1 - X0;
  // deck, edge beams and barriers
  put(C.conc, Bx, 0, Y - .6, Z, 0, len, 1.2, HALF * 2);
  put(C.dark, Bx, 0, Y - 1.6, Z, 0, len, 1, HALF * 2 - 3);
  for (const s of [-1, 1]) { put(C.conc, Bx, 0, Y + .45, Z + s * (HALF - .2), 0, len, .9, .4); put(C.conc, Bx, 0, Y - .2, Z + s * (HALF + .3), 0, len, 1.9, .5); }
  put(C.conc, Bx, 0, Y + .4, Z, 0, len, .8, .5);                                                       // median barrier
  // piers every 36 m: a hammerhead on a pair of columns
  for (let x = X0 + 18; x < X1; x += 36) { for (const s of [-1, 1]) put(C.conc, new T.CylinderGeometry(1.1, 1.25, 1, 14), x, (Y - 2.2) / 2, Z + s * 6, 0, 1, Y - 2.2, 1); put(C.conc, Bx, x, Y - 2.4, Z, 0, 2.6, 1.6, HALF * 2 - 1); }
  // lamps down the median, twin heads
  const lampAt = [];
  for (let x = X0 + 30; x < X1; x += 48) { put(C.steel, new T.CylinderGeometry(.12, .2, 1, 8), x, Y + 6, Z, 0, 1, 12, 1); for (const s of [-1, 1]) { put(C.steel, Bx, x, Y + 11.8, Z + s * 1.2, 0, .14, .14, 2.4); put(C.lamp, Bx, x, Y + 11.7, Z + s * 2.4, 0, .9, .18, .45); lampAt.push([x, Z + s * 4.5]); } }
  // sign gantries
  const signs = [[-160, ['Sunreach Fwy WEST', 'Palmera Heights'], 'EXIT 3'], [60, ['Downtown', 'Bayfront Ave'], 'EXIT 4'], [300, ['Ironworks  ·  Port', 'Harbor Rd'], 'EXIT 5'], [620, ['Sunreach Fwy EAST', 'Coast Hwy'], null]];
  const signMats = [];
  for (const [x, lines, exit] of signs) {
    for (const s of [-1, 1]) put(C.steel, Bx, x, Y + 3.6, Z + s * (HALF + .1), 0, .5, 7.2, .5);
    put(C.steel, Bx, x, Y + 7.1, Z, 0, .4, .5, HALF * 2 + .4);
    const m = new T.Mesh(new T.PlaneGeometry(12, 4.5), std(0xffffff, { map: signTex(lines, exit), roughness: .5, emissive: 0xffffff, emissiveIntensity: 0 }));
    m.material.emissiveMap = m.material.map; m.position.set(x, Y + 5.2, Z + HALF * .45); m.rotation.y = 0; scene.add(m); signMats.push(m.material);   // faces the city (+z)
    const back = m.clone(); back.material = std(0x6b7076); back.position.z -= .05; back.rotation.y = Math.PI; scene.add(back);
  }
  const MAT = { conc: std(0xbab4a8, { roughness: .9 }), dark: std(0x6e6a64, { roughness: .9 }), steel: std(0x8e9398, { metalness: .6, roughness: .45 }), lamp: std(0x333333, { emissive: 0xffe0a8, emissiveIntensity: 0 }) };
  for (const [k, list] of Object.entries(C)) if (list.length) { const m = new T.Mesh(mergeGeometries(list.map(strip)), MAT[k]); m.castShadow = k !== 'lamp'; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); if (k === 'lamp') lampMesh = m; }
  // the road surface with lane dashes (four lanes a side)
  const dt = deckTex(); dt.repeat.set(8, len / 24);
  const road = new T.Mesh(new T.PlaneGeometry(HALF * 2 - 1.2, len).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), std(0xffffff, { map: dt, roughness: .8 })); road.position.set(0, Y + .02, Z); road.receiveShadow = true; scene.add(road);
  // pools of lamp light on the deck at night
  const pc = document.createElement('canvas'); pc.width = pc.height = 64; const pg = pc.getContext('2d'), gr = pg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); pg.fillStyle = gr; pg.fillRect(0, 0, 64, 64);
  poolMat = new T.MeshBasicMaterial({ map: srgb(new T.CanvasTexture(pc)), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  pools = new T.InstancedMesh(new T.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), poolMat, lampAt.length);
  lampAt.forEach(([x, z], i) => { o.position.set(x, Y + .06, z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); pools.setMatrixAt(i, o.matrix); }); pools.frustumCulled = false; scene.add(pools);
  sMats = signMats;

  // traffic: 4 lanes each way; cars and the odd truck
  const N = 110;
  body = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), std(0xffffff, { metalness: .5, roughness: .3 }), N);
  cab = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), std(0x15181c, { metalness: .4, roughness: .15 }), N);
  headMat = new T.MeshBasicMaterial({ color: 0xfff4dc }); tailMat = new T.MeshBasicMaterial({ color: 0xff2a1a });
  heads = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), headMat, N); tails = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), tailMat, N);
  const cols = [0xf2f2ee, 0x1d1f24, 0x8a9096, 0xb8bcc0, 0x7a1d22, 0x1d3b6e, 0x2b2b2b, 0xd8c9a3, 0x2e5d4b, 0xc84b2a], c = new T.Color();
  for (let i = 0; i < N; i++) {
    const dir = i % 2 ? 1 : -1, lane = Math.floor(fr() * 4), truck = fr() < .14;
    const car = { dir, z: Z + dir * (1.3 + LANE * (lane + .5)), x: FR(X0, X1), v: FR(22, 32) * (truck ? .8 : 1) * (1 - lane * .04), L: truck ? FR(10, 15) : FR(4.2, 5), W: truck ? 2.5 : FR(1.8, 2), H: truck ? 3.6 : FR(1.35, 1.7), truck };
    cars.push(car); c.setHex(truck ? 0xe9e6de : cols[Math.floor(fr() * cols.length)]); body.setColorAt(i, c);
  }
  for (const m of [body, cab, heads, tails]) { m.frustumCulled = false; m.castShadow = m === body; scene.add(m); }
  return { cars: N, lamps: lampAt.length };
}
let lampMesh = null, sMats = [];
const M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Sc = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
function set(mesh, i, x, y, z, ry, sx, sy, sz) { Q.setFromAxisAngle(UP, ry); V.set(x, y, z); Sc.set(sx, sy, sz); M.compose(V, Q, Sc); mesh.setMatrixAt(i, M); }
export function freewayTick(dt) {
  if (!body) return;
  // only bother moving the traffic when it could be seen
  const far = Math.abs(camera.position.z - Z) > 900; if (far) return;
  const n = nf, span = X1 - X0;
  cars.forEach((c, i) => {
    c.x += c.dir * c.v * dt; if (c.x > X1) c.x -= span; if (c.x < X0) c.x += span;
    const ry = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2, fx = c.dir, y = Y + .3;
    set(body, i, c.x, y, c.z, ry, c.W, c.truck ? c.H : c.H * .55, c.L);
    if (c.truck) set(cab, i, c.x + fx * (c.L / 2 - 1.3), y + .2, c.z, ry, c.W + .02, 2.6, 2.4); else set(cab, i, c.x - fx * c.L * .05, y + c.H * .5, c.z, ry, c.W * .9, c.H * .45, c.L * .5);
    set(heads, i, c.x + fx * (c.L / 2 + .02), y + .6, c.z, ry, c.W * .85, .14, .06);
    set(tails, i, c.x - fx * (c.L / 2 + .02), y + .7, c.z, ry, c.W * .85, .14, .06);
  });
  for (const m of [body, cab, heads, tails]) m.instanceMatrix.needsUpdate = true;
  headMat.color.setRGB(.55 + n * 2.2, .53 + n * 2.1, .5 + n * 1.8); tailMat.color.setRGB(.45 + n * 2.4, .04 + n * .2, .03 + n * .1);
  poolMat.opacity = Math.max(0, (n - .15) / .6) * .7;
  if (lampMesh) lampMesh.material.emissiveIntensity = n * 3;
  for (const m of sMats) m.emissiveIntensity = n * .35;
}
