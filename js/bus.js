// The Downtown bus: a city bus on a fixed loop around Sunreach Tower and the bank. It pulls in at the bus
// stops on its side of the road, opens up for a few seconds while the people waiting there get on (and
// someone gets off), then rejoins traffic. It is an ordinary car underneath (aiCar drives it, it obeys the
// lights and can be hijacked); only the body, length and the stops are its own.
import { T, std, srgb } from './util.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { S } from './state.js';
import { makeCar, cars } from './cars.js';
import { lanePt, node } from './world.js';
import { spots } from './districts.js';
import { boardBus, alightBus } from './people.js';
import { sfx } from './audio.js';

// the loop, clockwise round the tower and bank blocks: Bayfront Ave (x = -22) south to Coral St (z = 22), east to
// Sunreach Ave (x = 22), north to Marigold St (z = -66) and west back to Bayfront. This way round, the bus
// shelters on Sunreach Ave and Marigold St are on its kerb.
export const ROUTE = [[3, 2], [3, 3], [3, 4], [4, 4], [4, 3], [4, 2]];
const L = 10.6, W = 2.5, HL = L / 2, DWELL = 6;
let geo = null;
function busParts() {
  if (geo) return geo;
  // the body's faces are drawn: 193 px a metre along the sides (10.6 m), the body box is 2.6 m high (y .45 to 3.05)
  const PX = 1024 / L, PY = 512 / 2.6, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const glassFill = (g, x, y, w, h) => {   // tinted glass with a soft sky reflection, darker at the bottom
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#8696a3'); gr.addColorStop(.3, '#46525d'); gr.addColorStop(1, '#1e262d');
    g.fillStyle = gr; g.fillRect(x, y, w, h); g.save(); g.globalAlpha = .12; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + w * .2, y); g.lineTo(x + w * .45, y); g.lineTo(x + w * .25, y + h); g.lineTo(x, y + h); g.fill(); g.restore();
  };
  // side: u runs from the front (u = 0) to the back on the right side, the other way on the left
  const side = kerb => {
    const [c, g] = cv(1024 * 2, 512), [f, fg] = cv(1024 * 2, 512);   // colour, finish (green: roughness)
    g.scale(2, 1); fg.scale(2, 1);
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 1024, 512); fg.fillStyle = 'rgb(0,110,0)'; fg.fillRect(0, 0, 1024, 512);
    const U = m => m * PX, V = y => (3.05 - y) * PY;                    // metres from the front / height above ground to pixels
    // the window band, y 1.95-2.92, pillars between the panes
    g.fillStyle = '#16191c'; g.fillRect(U(.25), V(2.95), U(10.1), V(1.92) - V(2.95));
    for (let m = .3; m < 10.3; m += 1.28) { const w = Math.min(1.08, 10.3 - m); glassFill(g, U(m), V(2.88), U(w), V(2.0) - V(2.88)); fg.fillStyle = 'rgb(0,18,0)'; fg.fillRect(U(m), V(2.88), U(w), V(2.0) - V(2.88)); }
    // livery: a teal band and a yellow pinstripe, the name, the fleet number
    g.fillStyle = '#16807a'; g.fillRect(0, V(1.62), 1024, V(1.22) - V(1.62)); g.fillStyle = '#f0b429'; g.fillRect(0, V(1.22), 1024, 9);
    g.fillStyle = '#f2efe6'; g.font = 'bold 44px "Archivo", sans-serif'; g.textAlign = 'center'; g.fillText('SUNREACH TRANSIT', U(3.4), V(1.3));   // between the doors
    g.fillStyle = '#2a2c30'; g.font = 'bold 26px "Archivo", sans-serif'; g.fillText('2 1 7', U(9.6), V(1.75));
    // doors on the kerb side: front (behind the front wheel) and middle, glazed nearly to the floor
    if (kerb) for (const [m, w] of [[.35, 1.15], [5.3, 1.25]]) {
      g.fillStyle = '#1b1e21'; g.fillRect(U(m), V(2.95), U(w), V(.5) - V(2.95));
      for (const k of [0, 1]) { glassFill(g, U(m + .06 + k * w / 2), V(2.88), U(w / 2 - .1), V(.62) - V(2.88)); fg.fillStyle = 'rgb(0,18,0)'; fg.fillRect(U(m + .06 + k * w / 2), V(2.88), U(w / 2 - .1), V(.62) - V(2.88)); }
    }
    // wheel arches, a skirt line and road grime low on the body
    g.fillStyle = '#141516'; for (const m of [2.1, L - 2.4]) { g.beginPath(); g.arc(U(m), V(.45) + 4, .62 * PY, Math.PI, 0); g.fill(); }
    g.fillStyle = 'rgba(40,36,30,.18)'; g.fillRect(0, V(.95), 1024, V(.45) - V(.95));
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, V(.95), 1024, 3);
    const t = srgb(new T.CanvasTexture(c)), r = new T.CanvasTexture(f); t.anisotropy = r.anisotropy = 8; return [t, r];
  };
  // front: the big windscreen, the route sign above it, a grille and the plate; back: a small window, the engine grille
  const end = front => {
    const [c, g] = cv(512, 512), [f, fg] = cv(512, 512), U = m => m * 512 / W, V = y => (3.05 - y) * PY;
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 512, 512); fg.fillStyle = 'rgb(0,110,0)'; fg.fillRect(0, 0, 512, 512);
    g.fillStyle = '#16807a'; g.fillRect(0, V(1.62), 512, V(1.22) - V(1.62));
    if (front) {
      g.fillStyle = '#16191c'; g.fillRect(U(.06), V(3.0), U(2.38), V(1.25) - V(3.0)); glassFill(g, U(.12), V(2.68), U(2.26), V(1.32) - V(2.68));
      fg.fillStyle = 'rgb(0,15,0)'; fg.fillRect(U(.12), V(2.68), U(2.26), V(1.32) - V(2.68)); g.fillStyle = '#2a2c30'; g.fillRect(U(1.24), V(2.68), 4, V(1.32) - V(2.68));
      g.fillStyle = '#26282b'; g.fillRect(U(.5), V(.95), U(1.5), V(.62) - V(.95)); g.fillStyle = '#ddd'; g.fillRect(U(.95), V(.58), U(.6), 22);
    } else {
      g.fillStyle = '#16191c'; g.fillRect(U(.3), V(2.9), U(1.9), V(2.25) - V(2.9)); glassFill(g, U(.36), V(2.85), U(1.78), V(2.3) - V(2.85));
      g.fillStyle = '#2b2d30'; for (let k = 0; k < 7; k++) g.fillRect(U(.55), V(1.05) + k * 9, U(1.4), 4);
      g.fillStyle = '#ddd'; g.fillRect(U(.95), V(.6), U(.6), 22);
    }
    const t = srgb(new T.CanvasTexture(c)), r = new T.CanvasTexture(f); t.anisotropy = r.anisotropy = 8; return [t, r];
  };
  const s = document.createElement('canvas'); s.width = 256; s.height = 64; const sg = s.getContext('2d');
  sg.fillStyle = '#111'; sg.fillRect(0, 0, 256, 64); sg.fillStyle = '#ffb22e'; sg.font = 'bold 34px monospace'; sg.textAlign = 'center'; sg.fillText('12 LOOP', 128, 44);
  const sign = srgb(new T.CanvasTexture(s));
  const paint = ([map, rough]) => std(0xffffff, { map, roughnessMap: rough, roughness: 1, metalness: 0, envMapIntensity: 1.2 });
  const [R, Lf, F, B] = [side(true), side(false), end(true), end(false)], roof = std(0xe6e2d8, { roughness: .55 });
  geo = {
    body: new RoundedBoxGeometry(W, 2.6, L, 3, .16).translate(0, 1.75, 0),
    pod: new RoundedBoxGeometry(1.7, .32, 3.2, 2, .1).translate(0, 3.18, -1.2),
    sign: new T.BoxGeometry(1.4, .24, .05).translate(0, 2.84, HL + .02),
    bump: new RoundedBoxGeometry(W + .02, .24, .14, 2, .05),
    mirror: new T.BoxGeometry(.08, .34, .16), arm: new T.BoxGeometry(.4, .04, .04),
    lamps: new RoundedBoxGeometry(.26, .12, .05, 2, .02),
    tyre: new T.TorusGeometry(.36, .14, 8, 22).rotateY(Math.PI / 2),
    hub: new T.CylinderGeometry(.24, .24, .3, 12).rotateZ(Math.PI / 2),
    mats: {
      body: [paint(R), paint(Lf), roof, roof, paint(F), paint(B)], roof,
      trim: std(0x2a2c30, { roughness: .6 }), sign: std(0xffffff, { map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: .8 }),
      head: std(0xfff6d8, { emissive: 0xfff2c8, emissiveIntensity: .6 }), tail: std(0x701010, { emissive: 0xff2a2a, emissiveIntensity: .5 }),
      tyre: std(0x1b1c20, { roughness: .92 }), hub: std(0xb9bec4, { metalness: .8, roughness: .3 })
    }
  };
  return geo;
}
// a bus at route position k (0..5), heading for the next node on the loop
export function makeBus(k) {
  const a = ROUTE[k % ROUTE.length], b = ROUTE[(k + 1) % ROUTE.length], p = lanePt(a, b, false), A = node(a), B = node(b);
  const c = makeCar(p.x, p.z, Math.atan2(B.x - A.x, B.z - A.z), 'traffic', 0xf2efe6);
  // swap the car body for the bus body
  c.model?.dispose?.(); while (c.g.children.length) c.g.remove(c.g.children[0]);
  const G = busParts(), add = (gm, m, sh) => { const o = new T.Mesh(gm, m); o.castShadow = !!sh; o.receiveShadow = true; c.g.add(o); return o; };
  c.body = add(G.body, G.mats.body, true); add(G.pod, G.mats.roof, true); add(G.sign, G.mats.sign);
  add(G.bump, G.mats.trim).position.set(0, .55, HL + .08); add(G.bump, G.mats.trim).position.set(0, .55, -HL - .08);
  for (const sx of [-1, 1]) { add(G.arm, G.mats.trim).position.set(sx * (W / 2 + .18), 2.75, HL - .25); add(G.mirror, G.mats.trim).position.set(sx * (W / 2 + .38), 2.6, HL - .25); }
  for (const sx of [-.85, .85]) { add(G.lamps, G.mats.head).position.set(sx, .9, HL + .03); add(G.lamps, G.mats.tail).position.set(sx, 1.0, -HL - .03); }
  c.wheels = [];
  for (const sx of [-1.12, 1.12]) for (const sz of [HL - 2.1, -HL + 2.4]) {
    const piv = new T.Group(); piv.position.set(sx, .5, sz); const w = new T.Group(); const ty = new T.Mesh(G.tyre, G.mats.tyre), hub = new T.Mesh(G.hub, G.mats.hub);
    w.add(ty, hub); piv.add(w); c.g.add(piv); c.wheels.push([piv, w, sz > 0]);
  }
  c.model = null; c.style = 'bus'; c.hl = HL; c.hw = W / 2; c.maxV = 20; c.keep = true; c.repaint = () => { };
  c.route = ROUTE; c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false };
  c.bus = { dwell: 0, served: new Map() };
  return c;
}

// stops on the loop: each bus shelter whose kerb lane runs the way the bus goes there
let stops = null;
function busStops() {
  if (stops) return stops;
  stops = [];
  const seen = new Set();
  for (const sp of spots) {
    if (sp.kind !== 'stop') continue;
    const key = sp.cx + ',' + sp.cz + ',' + sp.side; if (seen.has(key)) continue; seen.add(key);
    const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][sp.side], same = spots.filter(o => o.kind === 'stop' && o.cx === sp.cx && o.cz === sp.cz && o.side === sp.side);
    const mx = same.reduce((a, o) => a + o.x, 0) / same.length, mz = same.reduce((a, o) => a + o.z, 0) / same.length;
    // the kerb lane in front of the shelter, and the direction traffic takes in it
    const lx = mx + nx * 3.7, lz = mz + nz * 3.7, fx = -nz, fz = nx;
    stops.push({ x: lx, z: lz, fx, fz, spots: same });
  }
  return stops;
}
// Before aiCar each frame: pull in at stops. Returns true while the bus is standing at a stop.
export function busTick(c, dt) {
  const B = c.bus; if (!B || !c.driver || c === S.myCar || c.dead) return false;
  if (B.dwell > 0) {
    const was = B.dwell; B.dwell -= dt; c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 12 * dt); c.cap = 0;
    if (was > 1.6 && B.dwell <= 1.6) sfx('busWarn', c.x, c.z, 2);   // the door buzzer, just before the doors shut
    if (!B.boarded && B.dwell < DWELL - 1) { B.boarded = true; const dx = Math.sin(c.h) * (HL - 1.2) + Math.cos(c.h) * 1.4, dz = Math.cos(c.h) * (HL - 1.2) - Math.sin(c.h) * 1.4; boardBus(B.at.spots, c.x + dx, c.z + dz); alightBus(B.at.spots, c.x + dx, c.z + dz); }
    if (B.dwell <= 0) { c.cap = undefined; sfx('busDoor', c.x, c.z, 1.5); }
    return B.dwell > 0;
  }
  c.cap = undefined;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  for (const st of busStops()) {
    if (st.fx * fx + st.fz * fz < .9 || S.t - (B.served.get(st) ?? -99) < 40) continue;
    const dx = st.x - c.x, dz = st.z - c.z, a = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
    if (a < -1 || a > 32 || lat > 2.6) continue;
    c.cap = Math.max(0, a * .9);
    if (a < 1.2) { B.dwell = DWELL; B.at = st; B.boarded = false; B.served.set(st, S.t); sfx('busStop', c.x, c.z, .6); }
    break;
  }
  return false;
}
export const buses = () => cars.filter(c => c.style === 'bus');
