// Pigeons: small flocks peck about on the pavement by benches and bus stops on the finished streets (Downtown,
// Midtown, Old Mission). Walk or drive up to them and they burst into the air, flap off over the road and come
// down again at another spot nearby a few seconds later. Three instanced meshes (bodies and two wings), one
// draw call each; only birds within 160 m are updated. Uses its own random sequence (the city's is untouched).
import { T } from './util.js';
import { S, plPos } from './state.js';
import { scene } from './world.js';
import { spots } from './districts.js';
import { detailed } from './streets.js';
import { peds } from './people.js';
import { cars } from './cars.js';

let seed = 90210; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);
export const birds = [], roosts = [];
let body = null, wingL = null, wingR = null;
const PAV = .18, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), SC = new T.Vector3(1, 1, 1);

function geometry() {
  // a plump grey body (head, beak and tail merged in) and a flat wing; about 0.3 m long
  const parts = [
    new T.SphereGeometry(.075, 8, 6).scale(1, .85, 1.55),                                   // body
    new T.SphereGeometry(.042, 8, 6).translate(0, .075, .1),                                // head
    new T.ConeGeometry(.012, .035, 5).rotateX(Math.PI / 2).translate(0, .07, .155),         // beak
    new T.BoxGeometry(.07, .012, .09).translate(0, .015, -.14),                             // tail
  ].map(g => g.toNonIndexed());
  const pos = [], col = [];
  const tint = [[.42, .44, .48], [.3, .45, .36], [.85, .55, .2], [.42, .44, .48]];        // grey, the green neck sheen, the beak, the tail
  parts.forEach((g, i) => { const p = g.attributes.position; for (let k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); col.push(...tint[i]); } });
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); b.setAttribute('color', new T.Float32BufferAttribute(col, 3)); b.computeVertexNormals();
  const w = new T.PlaneGeometry(.2, .1).rotateX(-Math.PI / 2).translate(.1, 0, -.01);      // hinged at the shoulder (x = 0)
  return { b, w };
}

export function initPigeons() {
  const { b, w } = geometry();
  const roostSpots = spots.filter(s => detailed(s.x, s.z));
  // flocks by a third of the benches and stops, spread along the pavement in front of them
  for (let i = 0; i < roostSpots.length; i += 3) roosts.push({ x: roostSpots[i].x, z: roostSpots[i].z, cx: roostSpots[i].cx, cz: roostSpots[i].cz });
  for (const r of roosts) { const n = 4 + Math.floor(R(0, 7)); for (let k = 0; k < n; k++) birds.push(newBird(r)); }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  const wmat = new T.MeshStandardMaterial({ color: 0x5d6168, roughness: .85, side: T.DoubleSide });
  body = new T.InstancedMesh(b, mat, birds.length); wingL = new T.InstancedMesh(w, wmat, birds.length); wingR = new T.InstancedMesh(w, wmat, birds.length);
  for (const m of [body, wingL, wingR]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  birds.forEach((d, i) => { const c = .75 + R(0, .4); body.setColorAt(i, new T.Color(c, c, c * 1.04)); });
  pigeonsTick(0, true);   // place every bird once, near or far
}
function newBird(r) { return { r, x: r.x + R(-2.2, 2.2), z: r.z + R(-2.2, 2.2), y: PAV, h: R(0, 6.28), st: 'ground', t: R(0, 3), peck: 0, vx: 0, vy: 0, vz: 0, to: null, ph: R(0, 6) }; }

// what scares them: the player on foot (more when running), any moving car, people walking right through
function threat(d) {
  const P = plPos(), mc = S.myCar;
  if (mc && Math.abs(mc.v) > 1.5 && Math.hypot(mc.x - d.x, mc.z - d.z) < 9) return [mc.x, mc.z];
  if (!mc && Math.hypot(P.x - d.x, P.z - d.z) < (Math.hypot(S.vel?.x || 0, S.vel?.z || 0) > 5 ? 5.5 : 3.2)) return [P.x, P.z];
  for (const c of cars) if (Math.abs(c.v) > 6 && Math.abs(c.x - d.x) < 5 && Math.abs(c.z - d.z) < 5) return [c.x, c.z];
  for (const p of peds) if (p.state === 'walk' && Math.abs(p.x - d.x) < 1 && Math.abs(p.z - d.z) < 1) return [p.x, p.z];
  return null;
}
function takeOff(d, from, to) {
  const ax = d.x - from[0], az = d.z - from[1], l = Math.hypot(ax, az) || 1, sp = R(5, 8);
  d.st = 'fly'; d.vx = ax / l * sp + R(-1.5, 1.5); d.vz = az / l * sp + R(-1.5, 1.5); d.vy = R(3.5, 5); d.t = R(2.5, 4.5);
  d.to = to;
}
// the whole flock comes down together at another roost within 90 m (or back where it was)
function landing(r) { const near = roosts.filter(o => o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 90); return near.length ? near[Math.floor(R(0, near.length))] : r; }
export function pigeonsTick(dt, all = false) {
  if (!body) return;
  const P = plPos(), scare = new Map();
  for (let i = 0; i < birds.length; i++) {
    const d = birds[i];
    if (!all && (Math.abs(d.x - P.x) > 160 || Math.abs(d.z - P.z) > 160)) continue;
    if (d.st === 'ground') {
      // one bird startled sets off the rest of the flock with it
      let sc = scare.get(d.r); if (!sc) { const th = threat(d); if (th) scare.set(d.r, sc = { th, to: landing(d.r) }); }
      if (sc) takeOff(d, sc.th, sc.to);
      else if ((d.t -= dt) < 0) { d.t = R(.6, 2.6); if (rnd() < .5) { d.h += R(-1.2, 1.2); d.hop = .35; } else d.peck = .5; }
      if (d.hop > 0) { d.hop -= dt; d.x += Math.sin(d.h) * .5 * dt; d.z += Math.cos(d.h) * .5 * dt; }
      if (Math.hypot(d.x - d.r.x, d.z - d.r.z) > 3) d.h = Math.atan2(d.r.x - d.x, d.r.z - d.z);   // stay near the roost
      d.peck = Math.max(0, d.peck - dt); d.y = PAV + (d.hop > 0 ? Math.abs(Math.sin(d.hop * 18)) * .03 : 0);
    } else {
      // flapping off, then gliding down to the next roost
      d.t -= dt; const tx = d.to.x - d.x, tz = d.to.z - d.z, l = Math.hypot(tx, tz) || 1;
      if (d.t < 0) { const sp = Math.min(6, .6 + l * .8); d.vx += (tx / l * sp - d.vx) * dt * 2.5; d.vz += (tz / l * sp - d.vz) * dt * 2.5; d.vy += ((l < 10 ? -Math.max(.8, d.y - PAV) : 0) - d.vy) * dt * 2; }   // slowing as they come in to land
      else d.vy -= dt * 1.2;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.h = Math.atan2(d.vx, d.vz);
      if (d.y > 9) d.vy = Math.min(d.vy, 0);
      if (d.t < 0 && l < 3.5 && d.y < PAV + .5) { d.st = 'ground'; d.r = d.to; d.y = PAV; d.t = R(.5, 2); }
      if (d.y < PAV) { d.y = PAV; d.vy = Math.max(d.vy, 0); }
    }
    // body: tilted down when pecking, nose up a little in the air
    const pitch = d.st === 'fly' ? -.15 : d.peck > 0 ? Math.sin((.5 - d.peck) * Math.PI * 2) * .45 : 0;
    M.compose(V.set(d.x, d.y + .065, d.z), Q.setFromEuler(E.set(pitch, d.h, 0)), SC); body.setMatrixAt(i, M);
    // wings: folded on the ground, beating in the air
    const flap = d.st === 'fly' ? Math.sin(performance.now() / 1000 * (d.t > 0 ? 26 : 9) + d.ph) * .9 : -1.35;
    for (const [m, s] of [[wingL, 1], [wingR, -1]]) { M.compose(V.set(d.x, d.y + .09, d.z), Q.setFromEuler(E.set(pitch, d.h, 0, 'YXZ')).multiply(new T.Quaternion().setFromEuler(E.set(0, s > 0 ? 0 : Math.PI, flap * s, 'XYZ'))), SC); m.setMatrixAt(i, M); }
  }
  body.instanceMatrix.needsUpdate = wingL.instanceMatrix.needsUpdate = wingR.instanceMatrix.needsUpdate = true;
}
