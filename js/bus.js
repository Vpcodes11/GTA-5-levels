// The Downtown bus: a city bus on a fixed loop around Sunreach Tower and the bank. It pulls in at the bus
// stops on its side of the road, opens up for a few seconds while the people waiting there get on (and
// someone gets off), then rejoins traffic. It is an ordinary car underneath (aiCar drives it, it obeys the
// lights and can be hijacked); only the body, length and the stops are its own.
import { T, std, srgb } from './util.js';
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
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#16807a'; g.fillRect(0, 150, 1024, 46); g.fillStyle = '#f0b429'; g.fillRect(0, 196, 1024, 10);
  g.fillStyle = '#0f5f5a'; g.font = 'bold 40px "Archivo", sans-serif'; g.textAlign = 'center'; g.fillText('SUNREACH TRANSIT', 600, 186);
  const side = srgb(new T.CanvasTexture(c));
  const s = document.createElement('canvas'); s.width = 256; s.height = 64; const sg = s.getContext('2d');
  sg.fillStyle = '#111'; sg.fillRect(0, 0, 256, 64); sg.fillStyle = '#ffb22e'; sg.font = 'bold 34px monospace'; sg.textAlign = 'center'; sg.fillText('12 LOOP', 128, 44);
  const sign = srgb(new T.CanvasTexture(s));
  geo = {
    body: new T.BoxGeometry(W, 2.6, L).translate(0, 1.75, 0),
    roof: new T.BoxGeometry(W - .3, .18, L - 1.2).translate(0, 3.12, -.2),
    glass: new T.BoxGeometry(W + .04, .95, L - 1.6).translate(0, 2.35, -.35),
    screen: new T.BoxGeometry(W - .2, 1.2, .06).translate(0, 2.2, HL + .01),
    sign: new T.BoxGeometry(1.4, .28, .05).translate(0, 2.92, HL + .03),
    bump: new T.BoxGeometry(W + .04, .3, L + .1).translate(0, .55, 0),
    lamps: new T.BoxGeometry(.3, .16, .05),
    tyre: new T.TorusGeometry(.36, .14, 8, 22).rotateY(Math.PI / 2),
    hub: new T.CylinderGeometry(.24, .24, .3, 12).rotateZ(Math.PI / 2),
    mats: {
      body: std(0xffffff, { map: side, roughness: .45 }), roof: std(0xdedad0, { roughness: .6 }), glass: std(0x0d141a, { roughness: .08, metalness: .4 }),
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
  c.body = add(G.body, G.mats.body, true); add(G.roof, G.mats.roof, true); add(G.glass, G.mats.glass); add(G.screen, G.mats.glass); add(G.sign, G.mats.sign); add(G.bump, G.mats.trim);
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
