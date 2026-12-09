// Boardwalk After Dark: the block around the Ferris wheel on the Coral Strand.
// - a Big Wave Burgers kiosk (original signage; food props from Kenney's Food Kit, CC0, in assets/props/kenney-food)
// - a boardwalk deck with a sea railing and string lights, benches, and a boarding platform under the wheel
// - one ride: press E at the foot of the platform stairs, go once round, and step off at the stairs again
// - a few pedestrians borrowed from the existing pool (the global count does not change) queue at the kiosk and
//   idle at the rail by day; after dusk the queue thins and people gather at the foot of the lit-up wheel
// Signs and bulbs are emissive only: this adds no lights, so nothing new casts shadows.
import { T, std, srgb, $ } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, addBox, ground, solid, nf } from './world.js';
import { S } from './state.js';
import { peds, pl, animate, spawnPed, posePed, heldTick } from './people.js';
import { WHEEL } from './districts.js';
import { toast, money$ } from './hud.js';

const KIOSK = { x: 78, z: 142 };                  // window faces the beach road (-z)
const BOARD = { x: 60, z: 145.2 };                // foot of the platform stairs
const DECK = { x0: 38, x1: 86, z0: 157.5, z1: 164 };
const NEAR = { x: 66, z: 150 }, RECRUIT = 140, RELEASE = 175, FARE = 5;

// ---------- build ----------
const glow = [];                                  // [material, intensity at full night, intensity by day]
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 4; return t; }
function batch() {
  const by = new Map();
  return {
    add(geo, mat, x, y, z, ry = 0) { const g = geo.clone(); if (ry) g.rotateY(ry); g.translate(x, y, z); if (!by.has(mat)) by.set(mat, []); by.get(mat).push(g.index ? g.toNonIndexed() : g); },
    done(shadow = true) { for (const [mat, gs] of by) { const m = new T.Mesh(mergeGeometries(gs), mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); } },
  };
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d);

function signTexture() {
  return canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f5c8c'); gr.addColorStop(1, '#0a3d63'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd34d'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
    // the wave mark
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(60, 190); g.bezierCurveTo(90, 60, 200, 50, 230, 120); g.bezierCurveTo(190, 95, 160, 120, 175, 150); g.bezierCurveTo(140, 160, 110, 175, 60, 190); g.fill();
    g.fillStyle = '#ffd34d'; g.font = 'bold 92px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('BIG WAVE', 255, 100);
    g.fillStyle = '#ffffff'; g.font = 'bold 64px Arial, sans-serif'; g.fillText('BURGERS', 262, 185);
    g.fillStyle = '#9fe3ff'; g.font = 'bold 30px Arial, sans-serif'; g.fillText('OPEN LATE', 760, 186);
  });
}
function menuTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#1b1d22'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd34d'; g.font = 'bold 52px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('MENU', w / 2, 70);
    g.textAlign = 'left'; g.font = '30px Arial, sans-serif';
    [['Classic Wave', '$6'], ['Cheese Wave', '$7'], ['Double Swell', '$9'], ['Boardwalk Dog', '$5'], ['Sea Salt Fries', '$3'], ['Soda', '$2']].forEach(([n, p], i) => {
      g.fillStyle = '#ffffff'; g.fillText(n, 36, 150 + i * 56); g.fillStyle = '#9fe3ff'; g.fillText(p, 410, 150 + i * 56);
    });
  });
}
function plankTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 8; i++) { const v = 150 + Math.random() * 40; g.fillStyle = `rgb(${v},${v * .74 | 0},${v * .52 | 0})`; g.fillRect(0, i * 32, w, 30); g.fillStyle = 'rgba(40,25,10,.6)'; g.fillRect(0, i * 32 + 30, w, 2); }
    for (let k = 0; k < 220; k++) { g.fillStyle = 'rgba(60,40,20,.12)'; g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 1); }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(12, 2); return t;
}

function buildKiosk(B, food) {
  const { x, z } = KIOSK, W = 3.6, D = 2.6;
  const white = std(0xf3efe6, { roughness: .6 }), teal = std(0x1f7f8c, { roughness: .45, metalness: .2 }), dark = std(0x23262b, { roughness: .6 }), steel = std(0xb8bcc0, { metalness: .8, roughness: .3 });
  B.add(box(W, 1.0, D), teal, x, .52, z);                                       // cabinet
  B.add(box(W + .06, .06, D + .06), steel, x, 1.05, z);                         // counter top
  B.add(box(W, 1.2, .12), white, x, 1.7, z + D / 2 - .06);                      // back wall
  for (const s of [-1, 1]) B.add(box(.12, 1.2, D), white, x + s * (W / 2 - .06), 1.7, z);
  B.add(box(W, .35, .12), white, x, 2.13, z - D / 2 + .06);                     // header above the window
  B.add(box(W + 1.0, .14, D + 1.2), white, x, 2.38, z - .25);                  // roof with an overhang
  B.add(box(W + .2, .06, .5), steel, x, 1.08, z - D / 2 - .2);                  // serving shelf
  for (const s of [-1, 1]) B.add(box(.1, 2.3, .1), steel, x + s * (W / 2 + .45), 1.17, z - D / 2 - .7);   // canopy posts
  // striped awning over the window
  const stripes = canvasTex(256, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e8452c'; g.fillRect(i * 32, 0, 32, h); } }); stripes.wrapS = T.RepeatWrapping;
  const aw = new T.Mesh(new T.PlaneGeometry(W + .3, 1.0), std(0xffffff, { map: stripes, side: T.DoubleSide, roughness: .8 }));
  aw.position.set(x, 2.02, z - D / 2 - .42); aw.rotation.x = -Math.PI / 2 + .55; aw.castShadow = true; scene.add(aw);
  // the sign on the roof, lit after dusk
  const signMat = std(0xffffff, { map: signTexture(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .5 });
  signMat.emissiveMap = signMat.map; glow.push([signMat, 1.25, .05]);
  const sign = new T.Mesh(box(W + .6, .95, .14), [dark, dark, dark, dark, signMat, signMat]); sign.position.set(x, 2.95, z - D / 2 + .05); sign.rotation.y = Math.PI; sign.castShadow = true; scene.add(sign);
  // menu board on the side
  const menuMat = std(0xffffff, { map: menuTexture(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .6 }); menuMat.emissiveMap = menuMat.map; glow.push([menuMat, .9, 0]);
  const menu = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), menuMat); menu.position.set(x - W / 2 - .07, 1.75, z - .2); menu.rotation.y = -Math.PI / 2; scene.add(menu);
  // warm light inside the window
  const inner = std(0x30240f, { emissive: 0xffc56a, emissiveIntensity: 0 }); glow.push([inner, 1.1, .15]);
  const pane = new T.Mesh(new T.PlaneGeometry(W - .5, .8), inner); pane.position.set(x, 1.6, z + D / 2 - .13); pane.rotation.y = Math.PI; scene.add(pane);
  addBox({ x0: x - W / 2 - .1, x1: x + W / 2 + .1, z0: z - D / 2 - .1, z1: z + D / 2 + .1, top: 2.45 });
  // Kenney food on the shelf and a giant burger on the roof
  const put = (name, px, py, pz, s, ry = 0) => { const t = food[name]; if (!t) return; const o = t.clone(); o.position.set(px, py, pz); o.scale.setScalar(s); o.rotation.y = ry; o.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(o); };
  const sy = 1.115, fz = z - D / 2 - .2;
  put('burger-cheese', x - 1.2, sy, fz, .7, .4); put('fries', x - .7, sy, fz, .7, -.3); put('soda', x - .25, sy, fz, .7); put('hot-dog', x + .35, sy, fz, .7, 1.2);
  put('soda-can', x + .85, sy, fz, .7); put('bottle-ketchup', x + 1.25, sy, fz - .05, .7); put('bottle-musterd', x + 1.45, sy, fz + .05, .7);
  put('burger', x + .9, 2.45, z + .4, 5.5, .6);
  return { W, D };
}

function buildBoardwalk(B) {
  const { x0, x1, z0, z1 } = DECK, L = x1 - x0;
  const deck = new T.Mesh(box(L, .1, z1 - z0), std(0xffffff, { map: plankTexture(), roughness: .85 })); deck.position.set((x0 + x1) / 2, .07, (z0 + z1) / 2); deck.receiveShadow = true; scene.add(deck);
  addBox({ x0, x1, z0, z1, top: .12 });
  const rail = std(0xf2f2ee, { roughness: .45, metalness: .3 });
  for (let px = x0 + .3; px <= x1; px += 2) B.add(box(.08, 1.05, .08), rail, px, .6, z1 - .15);
  for (const y of [.62, 1.1]) B.add(box(L, .06, .06), rail, (x0 + x1) / 2, y, z1 - .15);
  addBox({ x0, x1, z0: z1 - .25, z1: z1 - .05, top: 1.15 });
  // string lights along the rail and the kiosk canopy: emissive bulbs, one instanced mesh, no lights
  const bulbMat = new T.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffc46b, emissiveIntensity: 0, roughness: .4 }); glow.push([bulbMat, 3.2, 0]);
  const pts = [];
  for (let px = x0 + .6; px < x1; px += .8) pts.push([px, 1.22 + Math.sin(px * 1.3) * .03, z1 - .15]);
  for (let k = 0; k <= 10; k++) pts.push([KIOSK.x - 2.25 + k * .45, 2.5 - Math.sin(k / 10 * Math.PI) * .18, KIOSK.z - 2.0]);
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(.09, 8, 6), bulbMat, pts.length), o = new T.Object3D();
  pts.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.updateMatrix(); bulbs.setMatrixAt(i, o.matrix); }); scene.add(bulbs);
  // two benches on the deck, facing the sea
  const wood = std(0x8a5c34, { roughness: .75 }), iron = std(0x26292b, { roughness: .5, metalness: .5 });
  for (const bx of [46, 53]) {
    B.add(box(1.8, .05, .45), wood, bx, .58, 160.2); B.add(box(1.8, .4, .05), wood, bx, .9, 159.95);
    for (const s of [-1, 1]) B.add(box(.06, .58, .5), iron, bx + s * .8, .4, 160.15);
    addBox({ x0: bx - .9, x1: bx + .9, z0: 159.9, z1: 160.45, top: .6 });
  }
}

function buildPlatform(B) {
  const steel = std(0xcfd3d6, { metalness: .6, roughness: .4 }), deckMat = std(0x8a5c34, { roughness: .8 }), red = std(0xc23a2b, { roughness: .5 });
  // the platform under the lowest gondola, and stairs up from the beach
  B.add(box(5.2, .14, 3.6), deckMat, 60, 1.01, 152); addBox({ x0: 57.4, x1: 62.6, z0: 150.2, z1: 153.8, top: 1.08 });
  B.add(box(5.2, .94, 3.6), steel, 60, .5, 152);
  for (let k = 0; k < 4; k++) { const top = .27 * (k + 1), z = 146.2 + k * 1.0; B.add(box(2.4, top, 1.0), k % 2 ? steel : deckMat, 60, top / 2, z + .5); addBox({ x0: 58.8, x1: 61.2, z0: z, z1: z + 1.0, top }); }
  for (const s of [-1, 1]) { B.add(box(.06, .9, 3.6), red, 60 + s * 2.6, 1.53, 152); B.add(box(.06, .06, 4.1), red, 60 + s * 1.25, 1.0 + .27 * 2, 148.2); }
  // the RIDE sign by the stairs
  const t = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#c23a2b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('RIDE', w / 2, 72); g.font = 'bold 26px Arial, sans-serif'; g.fillText('$' + FARE + ' · ONE TURN', w / 2, 112); });
  const m = std(0xffffff, { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }); glow.push([m, 1.2, .05]);
  B.add(box(.08, 2.2, .08), steel, 62.4, 1.1, 145.6);
  const sign = new T.Mesh(new T.PlaneGeometry(1.0, .5), m); sign.position.set(62.4, 2.3, 145.55); sign.rotation.y = Math.PI; scene.add(sign);
}

// ---------- pedestrians borrowed from the pool ----------
// spot: x, z, f (facing), pose: 'stand' | 'phone' | 'sit'
const sp = (x, z, f, pose = 'stand') => ({ x, z, f, pose, who: null });
const SPOTS = {
  day: [sp(78, 139.4, 0), sp(78.1, 138.3, 0, 'phone'), sp(77.9, 137.2, 0), sp(78.2, 136.1, .1, 'phone'),
        sp(44, 163.3, 0), sp(57.5, 163.3, -.2), sp(71, 163.3, .25, 'phone'), sp(53, 160.2, 0, 'sit')],
  night: [sp(78, 139.4, 0), sp(78.1, 138.3, 0, 'phone'),
          sp(56.2, 145.4, .5), sp(55.4, 143.9, .35, 'phone'), sp(64, 145.2, -.45),
          sp(66, 163.3, 0), sp(46, 160.2, 0, 'sit'), sp(53, 160.2, 0, 'sit')],
};
const held = [];
let mode = null, built = false;
function heldUpdate(p, dt) {
  const H = p.hold, s = H.spot, dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
  if (d > .06) {
    const h = stepToward(p, s.x, s.z, Math.min(d, 1.3 * dt), d); p.g.rotation.y += Math.atan2(Math.sin(h - p.g.rotation.y), Math.cos(h - p.g.rotation.y)) * Math.min(1, dt * 8);
    p.pose = Math.max(0, p.pose - dt * 3); p.idle = null; animate(p, 1.3, false, dt);
  } else {
    const cur = p.g.rotation.y; let df = s.f - cur; df = Math.atan2(Math.sin(df), Math.cos(df)); p.g.rotation.y = cur + df * Math.min(1, dt * 5);
    p.idle = { kind: s.pose === 'stand' ? null : s.pose }; p.pose = Math.min(1, p.pose + dt * 2);
    animate(p, 0, false, dt); posePed(p, dt, p.pose, true);
  }
  // sit: the seat is a little behind the bench's front edge
  const back = p.idle?.kind === 'sit' ? -.12 * p.pose : 0;
  p.y = ground(p.x, p.z, .3); p.g.position.set(p.x + Math.sin(s.f) * back, p.y, p.z + Math.cos(s.f) * back);
}
heldTick.fn = heldUpdate;
// at dusk and dawn: each spot takes the nearest person still without one, so nobody crosses the whole block
function assign(spots) {
  for (const s of spots) s.who = null;
  const left = held.slice();
  for (const s of spots) {
    let bi = -1, bd = 1e9; left.forEach((p, i) => { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd) { bd = d; bi = i; } });
    if (bi < 0) break; const p = left.splice(bi, 1)[0]; s.who = p; p.hold.spot = s;
  }
  // more people than spots: those left over go back to the pool
  for (const p of left) { held.splice(held.indexOf(p), 1); p.hold = null; p.idle = null; spawnPed(p, true); }
}
// walk toward the spot; if a step would run into the kiosk, the platform or a bench, try angles either side
const pt = { x: 0, y: .5, z: 0 };
function stepToward(p, tx, tz, st, d) {
  const h0 = Math.atan2(tx - p.x, tz - p.z);
  if (d > 1.2) for (const o of [0, .5, -.5, 1, -1, 1.5, -1.5]) {
    const h = h0 + o; pt.x = p.x + Math.sin(h) * .6; pt.z = p.z + Math.cos(h) * .6;
    if (!solid(pt)) { p.x += Math.sin(h) * st; p.z += Math.cos(h) * st; return h; }
  }
  p.x += Math.sin(h0) * st; p.z += Math.cos(h0) * st; return h0;
}
function recruit(spots) {
  const P = S.pos, want = spots.length - held.length;
  if (want <= 0) return;
  // people far from the player (out of sight), not crossing or sitting elsewhere
  const pool = peds.filter(p => p.state === 'walk' && !p.cross && !p.idle && Math.hypot(p.x - P.x, p.z - P.z) > 70)
    .sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z)).slice(0, want);
  for (const p of pool) {
    const s = spots[held.length]; held.push(p);
    Object.assign(p, { state: 'held', hold: { spot: s }, idle: null, x: s.x, z: s.z, pose: 1 }); s.who = p;
    p.g.rotation.y = s.f;
  }
}
function release(scared) {
  for (const p of held) {
    p.idle = null; p.hold = null; p.pose = 0;
    if (p.state !== 'held') continue;
    if (scared) { p.state = 'free'; p.fh = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); p.t = 6; } else spawnPed(p, true);
  }
  held.length = 0; mode = null;
}

// ---------- the ride ----------
const ride = { on: false, cab: 0, start: 0, prompt: false };
const cabAngle = (k, t) => t * WHEEL.spin + k / WHEEL.cabs * Math.PI * 2;
function cabPos(k, t, out) { const b = cabAngle(k, t); return out.set(WHEEL.x + Math.cos(b) * WHEEL.R, WHEEL.hub + Math.sin(b) * WHEEL.R - 1.4, WHEEL.z); }
const v3 = new T.Vector3();
export const riding = () => ride.on;
function board() {
  // the gondola now closest to the bottom of the wheel
  let best = 0, bd = 9;
  for (let k = 0; k < WHEEL.cabs; k++) { let d = (cabAngle(k, S.t) + Math.PI / 2) % (Math.PI * 2); if (d < 0) d += Math.PI * 2; d = Math.min(d, Math.PI * 2 - d); if (d < bd) { bd = d; best = k; } }
  Object.assign(ride, { on: true, cab: best, start: cabAngle(best, S.t) });
  if (S.money >= FARE) { S.money -= FARE; money$(); }
  S.vel.set(0, 0, 0); S.aiming = S.firing = false; $('prompt').hidden = true;
  toast('Enjoy the view');
}
function leave() {
  ride.on = false;
  // the foot of the stairs, on the sand, facing the beach road; nudge clear if anything solid is there
  const p = S.pos; p.set(BOARD.x, 0, BOARD.z - .6);
  for (let k = 0; k < 8 && solid({ x: p.x, y: .5, z: p.z }); k++) p.z -= .5;
  p.y = ground(p.x, p.z, 1); S.vel.set(0, 0, 0); S.onGround = true; S.face = Math.PI;
  pl.g.position.copy(p); pl.g.rotation.set(0, S.face, 0); toast('Thanks for riding');
}
function rideTick(dt) {
  cabPos(ride.cab, S.t, v3);
  // stand in the gondola: feet on its floor, facing out of the wheel's plane
  S.pos.set(v3.x, v3.y - .85, v3.z); S.vel.set(0, 0, 0); S.onGround = true;
  pl.g.position.copy(S.pos); pl.g.rotation.y = S.face = 0; animate(pl, 0, false, dt);
  if (cabAngle(ride.cab, S.t) - ride.start >= Math.PI * 2) leave();
}

// ---------- per frame ----------
// built the first time the player comes within 260 m (the kiosk's food props load then, not at startup)
let loading = false;
export const boardwalkReady = () => built;
export function initBoardwalk() { }
async function loadBoardwalk() {
  const food = {}, loader = new GLTFLoader();
  await Promise.all(['burger', 'burger-cheese', 'fries', 'soda', 'soda-can', 'hot-dog', 'bottle-ketchup', 'bottle-musterd'].map(async n => {
    try { food[n] = (await loader.loadAsync(new URL('../assets/props/kenney-food/' + n + '.glb', import.meta.url).href)).scene; } catch (e) { console.warn('Kenney food prop missing: ' + n); }
  }));
  const B = batch(); buildKiosk(B, food); buildBoardwalk(B); buildPlatform(B); B.done(true);
  built = true;
}
// before the player moves: the ride and boarding. Returns true while the player is on the wheel (main.js then skips walking)
let atStairs = false;
export function boardwalkTick(dt) {
  if (!built) { if (!loading && Math.hypot(S.pos.x - NEAR.x, S.pos.z - NEAR.z) < 260) { loading = true; loadBoardwalk(); } return false; }
  for (const [m, night, day] of glow) m.emissiveIntensity = day + (night - day) * nf;
  if (ride.on) {
    if (S.dying > 0 || S.myCar || !S.playing) { ride.on = false; return false; }
    rideTick(dt); return ride.on;
  }
  const P = S.pos, free = S.playing && !S.myCar && !(S.dying > 0) && !S.shopOpen && !S.freeze;
  atStairs = free && S.wanted === 0 && Math.hypot(P.x - BOARD.x, P.z - BOARD.z - .6) < 2.2;
  if (atStairs && S.useQ) { board(); S.useQ = false; crowdTick(); return true; }
  crowdTick();
  return false;
}
// after the player moves: the prompt (onFoot hides it each frame when no car is near)
export function boardwalkPrompt() {
  if (!built) return;
  if (ride.on) { $('prompt').hidden = true; return; }
  if (atStairs && $('prompt').hidden) { $('prompt').hidden = false; $('prompt').textContent = 'Press E to ride the Ferris wheel ($' + FARE + ')'; }
}
// the crowd: borrow people when the player comes near, give them back when they leave or trouble starts
function crowdTick() {
  const P = S.pos, d = Math.hypot(P.x - NEAR.x, P.z - NEAR.z);
  for (let i = held.length - 1; i >= 0; i--) if (held[i].state !== 'held') { const p = held[i]; if (p.hold?.spot) p.hold.spot.who = null; p.hold = null; held.splice(i, 1); }
  if (S.wanted > 0 && d < 40 && held.length) return release(true);
  if (d > RELEASE && held.length) return release(false);
  if (d < RECRUIT && S.wanted === 0) {
    const want = nf > .5 ? 'night' : 'day';
    if (want !== mode) { mode = want; assign(SPOTS[want]); }
    recruit(SPOTS[mode]);
  }
}
export const boardwalkCrowd = () => held.map(p => ({ x: p.x, z: p.z, pose: p.hold?.spot.pose }));
